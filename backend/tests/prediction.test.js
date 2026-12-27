import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";
import jwt from "jsonwebtoken";
import mongoose from "mongoose";

import app from "../src/app.js";
import Ball from "../src/models/Ball.model.js";
import Match from "../src/models/Match.model.js";
import Prediction from "../src/models/Prediction.model.js";
import PredictionRound from "../src/models/PredictionRound.model.js";
import User from "../src/models/User.model.js";
import {
  createPredictionRounds,
  pointsFor,
} from "../src/services/predictions.js";

// Needs MONGO_URI and JWT_SECRET. Uses its own database and drops it.
const DB_NAME = "krikbuzz_test_prediction";
const sent = [];
const rounds = createPredictionRounds({ broadcast: (m) => sent.push(m) });
const tokens = {};
let server;
let base;
let match;
let seq = 0;

before(async () => {
  dotenv.config({
    path: fileURLToPath(new URL("../.env", import.meta.url)),
    quiet: true,
  });
  await mongoose.connect(process.env.MONGO_URI, { dbName: DB_NAME });
  assert.equal(mongoose.connection.name, DB_NAME);
  await mongoose.connection.dropDatabase();
  await Promise.all(
    [Match, Ball, User, Prediction, PredictionRound].map((m) => m.init()),
  );

  match = await Match.create({
    sourceMatchId: "1",
    cycleId: "now",
    teams: ["One", "Two"],
    venue: "Ground",
  });
  for (const name of ["Asha", "Ben", "Chen"]) {
    const user = await User.create({
      name,
      email: `${name}@example.com`,
      password: "password1",
    });
    tokens[name] = jwt.sign(
      { userId: String(user._id), role: "fan" },
      process.env.JWT_SECRET,
    );
  }
  server = app.listen(0);
  base = `http://localhost:${server.address().port}/api/matches/demo`;
});

after(async () => {
  server?.close();
  if (mongoose.connection.name === DB_NAME) {
    await mongoose.connection.dropDatabase();
  }
  await mongoose.disconnect();
});

const predict = async (name, over, bucket, innings = 1) => {
  const res = await fetch(`${base}/predictions`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(name && { Authorization: `Bearer ${tokens[name]}` }),
    },
    body: JSON.stringify({ innings, over, bucket }),
  });
  return res.status;
};

const play = async (over, ballInOver, total, flags = {}) => {
  seq += 1;
  const ball = await Ball.create({
    matchId: match._id,
    cycleId: "now",
    seq,
    sourceEventId: `1:${seq}`,
    innings: 1,
    over,
    ballInOver,
    actualDelivery: `${over - 1}.${ballInOver}`,
    batter: "A",
    bowler: "B",
    nonStriker: "C",
    runs: { batter: total, extras: 0, total },
    isLegalDelivery: true,
  });
  rounds.onDelivery(flags, { ball, match });
  await rounds.idle();
};

test("scores 10 for the right bucket and 3 for a neighbouring one", () => {
  assert.deepEqual(
    [5, 6, 10, 11].map((runs) => pointsFor("6-10", runs)),
    [3, 10, 10, 3],
  );
  assert.equal(pointsFor("0-5", 11), 0);
});

test("one prediction per fan, only for the next over", async () => {
  assert.equal(await predict("Asha", 1, "0-5"), 409);
  await play(1, 1, 1);

  assert.equal(await predict(null, 2, "6-10"), 401);
  assert.equal(await predict("Asha", 2, "lots"), 400);
  assert.equal(await predict("Asha", 3, "6-10"), 409);
  assert.equal(await predict("Asha", 2, "6-10"), 201);
  assert.equal(await predict("Asha", 2, "11+"), 409);
  assert.equal(await predict("Ben", 2, "0-5"), 201);
  assert.equal(sent.at(-1).over, 2);
});

test("locks when the over starts and scores when it ends", async () => {
  await play(2, 1, 1);
  assert.equal(await predict("Chen", 2, "6-10"), 409);
  assert.equal(await predict("Chen", 3, "11+"), 201);

  for (let ball = 2; ball <= 6; ball += 1) await play(2, ball, 1.0 * (ball < 4 ? 2 : 1));
  const round = await PredictionRound.findOne({ over: 2 });
  assert.equal(round.status, "completed");
  assert.equal(round.actualRuns, 8);

  const { leaderboard } = await (await fetch(`${base}/leaderboard`)).json();
  assert.deepEqual(
    leaderboard
      .filter((row) => !row.simulated)
      .map(({ name, points }) => [name, points]),
    [["Asha", 10], ["Ben", 3], ["Chen", 0]],
  );

  // Simulated fans are scored on the same completed over, and stay the same
  const simulated = leaderboard.filter((row) => row.simulated);
  assert.equal(simulated.length, 5);
  assert.ok(simulated.every((row) => [0, 3, 10].includes(row.points)));
  const again = await (await fetch(`${base}/leaderboard`)).json();
  assert.deepEqual(again.leaderboard, leaderboard);
  assert.equal(sent.at(-1).type, "leaderboard");
});

test("an over that is never played earns nothing", async () => {
  // The innings ends in over 3, after the round for over 4 has opened
  await play(3, 1, 12);
  await play(3, 2, 0, { isLastOfInnings: true });

  const third = await PredictionRound.findOne({ innings: 1, over: 3 });
  const fourth = await PredictionRound.findOne({ innings: 1, over: 4 });
  assert.equal(third.actualRuns, 12);
  assert.equal(fourth?.actualRuns ?? null, null);
  const chen = await Prediction.findOne({ roundId: third._id });
  assert.equal(chen.pointsAwarded, 10);
});
