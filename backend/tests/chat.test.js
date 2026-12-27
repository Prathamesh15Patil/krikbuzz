import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";
import mongoose from "mongoose";

import app from "../src/app.js";
import Ball from "../src/models/Ball.model.js";
import ChatMessage from "../src/models/ChatMessage.model.js";
import Commentary from "../src/models/Commentary.model.js";
import Match from "../src/models/Match.model.js";
import User from "../src/models/User.model.js";
import { createCommentator } from "../src/services/commentary.js";

// Needs MONGO_URI. Uses its own database, drops it, and never calls Gemini.
const DB_NAME = "krikbuzz_test_chat";
const realFetch = globalThis.fetch;
let modelReply;
let modelCalls = 0;
let server;
let base;
let match;

const gemini = (reply) =>
  new Response(
    JSON.stringify({
      candidates: [{ content: { parts: [{ text: JSON.stringify(reply) }] } }],
    }),
  );

before(async () => {
  dotenv.config({
    path: fileURLToPath(new URL("../.env", import.meta.url)),
    quiet: true,
  });
  process.env.COMMENTORY_API_KEY = "test-key";
  globalThis.fetch = async (url, options) => {
    if (!String(url).includes("generativelanguage")) {
      return realFetch(url, options);
    }
    modelCalls += 1;
    return modelReply(options);
  };

  await mongoose.connect(process.env.MONGO_URI, { dbName: DB_NAME });
  assert.equal(mongoose.connection.name, DB_NAME);
  await mongoose.connection.dropDatabase();
  await Promise.all([Match.init(), Ball.init(), Commentary.init(), User.init()]);

  match = await Match.create({
    sourceMatchId: "1",
    cycleId: "now",
    teams: ["One", "Two"],
    venue: "Ground",
  });
  server = app.listen(0);
  base = `http://localhost:${server.address().port}/api`;
});

after(async () => {
  globalThis.fetch = realFetch;
  server?.close();
  if (mongoose.connection.name === DB_NAME) {
    await mongoose.connection.dropDatabase();
  }
  await mongoose.disconnect();
});

const post = async (path, body, token) => {
  const res = await fetch(`${base}${path}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(token && { Authorization: `Bearer ${token}` }),
    },
    body: JSON.stringify(body),
  });
  return { status: res.status, data: await res.json() };
};

const signup = async (email) =>
  (await post("/auth/signup", { name: "Fan", email, password: "password1" }))
    .data.token;

const chat = (text, token) => post("/matches/demo/chat", { text }, token);

test("chat saves clean messages and blocks abuse with 422", async () => {
  const token = await signup("one@example.com");
  assert.equal((await chat("hello")).status, 401);

  modelReply = () => gemini({ abusive: false });
  const sent = await chat("Great shot", token);
  assert.equal(sent.status, 201);
  assert.equal(sent.data.data.message.text, "Great shot");

  modelReply = () => gemini({ abusive: true });
  assert.equal((await chat("something nasty", token)).status, 422);

  const before = modelCalls;
  assert.equal((await chat("you chutiya", token)).status, 422);
  assert.equal(modelCalls, before);
  assert.equal(await ChatMessage.countDocuments(), 1);
});

test("chat still works when the model is down", async () => {
  const token = await signup("two@example.com");
  modelReply = () => new Response("", { status: 500 });

  assert.equal((await chat("Come on!", token)).status, 201);
  assert.equal((await chat("you bastard", token)).status, 422);
});

test("allows 5 messages in 10 seconds", async () => {
  const token = await signup("three@example.com");
  modelReply = () => gemini({ abusive: false });
  const statuses = [];
  for (let i = 0; i < 6; i += 1) {
    statuses.push((await chat(`msg ${i}`, token)).status);
  }

  assert.deepEqual(statuses, [201, 201, 201, 201, 201, 429]);
});

const makeBall = (cycleId, seq) =>
  Ball.create({
    matchId: match._id,
    cycleId,
    seq,
    sourceEventId: `1:0:${seq}`,
    innings: 1,
    over: 1,
    ballInOver: seq,
    actualDelivery: `0.${seq}`,
    batter: "A",
    bowler: "B",
    nonStriker: "C",
    runs: { batter: 1, extras: 0, total: 1 },
    isLegalDelivery: true,
  });

const playOver = async (cycleId) => {
  const sent = [];
  const commentator = createCommentator({
    publish: (ball) => sent.push({ type: "ball", line: ball.commentary }),
    broadcast: (message) => sent.push(message),
  });
  for (let seq = 1; seq <= 6; seq += 1) {
    const ball = await makeBall(cycleId, seq);
    await commentator.publish(
      // One over only, so it is written when the innings ends
      { isLastOfInnings: seq === 6 },
      { ball, match: { sourceMatchId: "1", cycleId, teams: ["One", "Two"] } },
    );
  }
  await commentator.idle();
  return sent;
};

test("writes an over in one call and reuses it on replay", async () => {
  const lines = [1, 2, 3, 4, 5, 6].map((n) => ({
    id: `1:0:${n}`,
    // Ball 6 claims a six that never happened
    line: n === 6 ? "A huge six!" : `A single, ball ${n}.`,
  }));
  modelReply = () =>
    gemini({
      commentary: lines,
      fanChat: [{ id: "1:0:2", name: "Asha", text: "Nice running" }],
    });
  const start = modelCalls;

  const first = await playOver("first");
  assert.equal(modelCalls, start + 1);
  assert.equal(first.filter((m) => m.type === "ball" && m.line).length, 0);
  const written = first.filter((m) => m.type === "commentary");
  assert.deepEqual(
    written.map((m) => m.commentarySource),
    ["ai", "ai", "ai", "ai", "ai", "template"],
  );
  assert.equal(first.filter((m) => m.simulated).length, 1);
  assert.equal(await Commentary.countDocuments(), 5);

  modelReply = () => gemini({ commentary: [], fanChat: [] });
  const replay = await playOver("second");
  const balls = replay.filter((m) => m.type === "ball");
  assert.equal(balls.filter((m) => m.line).length, 5);
  assert.equal(replay.filter((m) => m.simulated).length, 1);
});
