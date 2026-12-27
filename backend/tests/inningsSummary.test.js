import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";
import mongoose from "mongoose";

import Ball from "../src/models/Ball.model.js";
import InningsSummary from "../src/models/InningsSummary.model.js";
import { createInningsSummaries } from "../src/services/inningsSummary.js";

// Needs MONGO_URI. Uses its own database and drops it. Gemini is faked.
const DB_NAME = "krikbuzz_test_summary";
const realFetch = globalThis.fetch;
const replies = [];
let calls = 0;

const match = {
  _id: new mongoose.Types.ObjectId(),
  sourceMatchId: "1",
  cycleId: "now",
  teams: ["One", "Two"],
  venue: "Ground",
  status: "live",
  score: { innings1: { battingTeam: "One", runs: 4, wickets: 0, overs: "0.1" } },
};

before(async () => {
  dotenv.config({
    path: fileURLToPath(new URL("../.env", import.meta.url)),
    quiet: true,
  });
  process.env.ASK_API_KEY = "fake";
  await mongoose.connect(process.env.MONGO_URI, { dbName: DB_NAME });
  assert.equal(mongoose.connection.name, DB_NAME);
  await mongoose.connection.dropDatabase();
  await Promise.all([Ball.init(), InningsSummary.init()]);

  await Ball.create({
    matchId: match._id,
    cycleId: "now",
    seq: 1,
    sourceEventId: "1:0:0",
    innings: 1,
    over: 1,
    ballInOver: 1,
    actualDelivery: "0.1",
    batter: "A",
    bowler: "B",
    nonStriker: "C",
    runs: { batter: 4, extras: 0, total: 4 },
    isLegalDelivery: true,
  });
  globalThis.fetch = async () => {
    calls += 1;
    const text = JSON.stringify(replies.shift());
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

const endInnings = async () => {
  const sent = [];
  const summaries = createInningsSummaries({ broadcast: (m) => sent.push(m) });
  summaries.onDelivery({ isLastOfInnings: false }, { ball: {}, match });
  summaries.onDelivery({ isLastOfInnings: true }, { ball: { innings: 1 }, match });
  await summaries.idle();
  return sent;
};

const reply = (runs) => ({
  summary: `One made ${runs}.`,
  highlights: ["A found the rope.", "B bowled.", "C watched."],
});

test("rejects invented numbers, then saves a grounded summary", async () => {
  replies.push(reply(999), reply(4));

  const sent = await endInnings();

  assert.equal(calls, 2);
  assert.equal(sent.length, 1);
  assert.equal(sent[0].summary, "One made 4.");
  assert.equal(sent[0].highlights.length, 3);
});

test("a replay reuses the saved summary without asking again", async () => {
  calls = 0;

  const sent = await endInnings();

  assert.equal(calls, 0);
  assert.equal(sent[0].score, "4/0 (0.1)");
});
