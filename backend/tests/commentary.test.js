import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";
import mongoose from "mongoose";

import Ball from "../src/models/Ball.model.js";
import Commentary from "../src/models/Commentary.model.js";
import { createCommentator } from "../src/services/commentary.js";

// Needs MONGO_URI. Uses its own database and drops it. Gemini is faked.
const DB_NAME = "krikbuzz_test_commentary";
const realFetch = globalThis.fetch;
const requests = [];
const matchId = new mongoose.Types.ObjectId();

before(async () => {
  dotenv.config({
    path: fileURLToPath(new URL("../.env", import.meta.url)),
    quiet: true,
  });
  process.env.COMMENTORY_API_KEY = "fake";
  await mongoose.connect(process.env.MONGO_URI, { dbName: DB_NAME });
  assert.equal(mongoose.connection.name, DB_NAME);
  await mongoose.connection.dropDatabase();
  await Promise.all([Ball.init(), Commentary.init()]);

  globalThis.fetch = async (_url, { body }) => {
    const input = JSON.parse(JSON.parse(body).contents[0].parts[0].text);
    requests.push(input.map((ball) => ball.id));
    const reply = {
      commentary: input.map(({ id }) => ({ id, line: "Pushed for a single." })),
      fanChat: [],
    };
    const text = JSON.stringify(reply);
    return new Response(
      JSON.stringify({ candidates: [{ content: { parts: [{ text }] } }] }),
    );
  };
});

after(async () => {
  globalThis.fetch = realFetch;
  if (mongoose.connection.name === DB_NAME) {
    await mongoose.connection.dropDatabase();
  }
  await mongoose.disconnect();
});

// Three overs, the innings ending with the third
const playMatch = async (cycleId) => {
  const commentator = createCommentator({ publish() {}, broadcast() {} });
  const match = { sourceMatchId: "1", cycleId, teams: ["One", "Two"] };
  let seq = 0;

  for (let over = 1; over <= 3; over += 1) {
    for (let ballInOver = 1; ballInOver <= 6; ballInOver += 1) {
      seq += 1;
      const ball = await Ball.create({
        matchId,
        cycleId,
        seq,
        sourceEventId: `1:${seq}`,
        innings: 1,
        over,
        ballInOver,
        actualDelivery: `${over - 1}.${ballInOver}`,
        batter: "A",
        bowler: "B",
        nonStriker: "C",
        runs: { batter: 1, extras: 0, total: 1 },
        isLegalDelivery: true,
      });
      await commentator.publish(
        { isLastOfInnings: over === 3 && ballInOver === 6 },
        { ball, match },
      );
    }
  }
  await commentator.idle();
};

test("asks once for two overs, and once for the over left at the end", async () => {
  await playMatch("first");

  assert.deepEqual(
    requests.map((ids) => ids.length),
    [12, 6],
  );
  assert.equal(await Ball.countDocuments({ commentarySource: "ai" }), 18);
});

test("a replay reuses the saved lines without asking again", async () => {
  requests.length = 0;
  await playMatch("second");

  assert.equal(requests.length, 0);
});
