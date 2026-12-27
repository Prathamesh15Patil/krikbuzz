import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { after, before, mock, test } from "node:test";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";
import mongoose from "mongoose";

import { processDelivery } from "../src/ingestion/processDelivery.js";
import Ball from "../src/models/Ball.model.js";
import Match from "../src/models/Match.model.js";
import { createReplayProvider } from "../src/providers/replayProvider.js";

// These tests need MONGO_URI. They use their own database and drop it.
const DB_NAME = "krikbuzz_test";
const root = new URL("../../", import.meta.url);
const files = readdirSync(root).filter((name) => /^\d+_.*\.json$/.test(name));
const filePath = (name) => fileURLToPath(new URL(name, root));

before(async () => {
  dotenv.config({
    path: fileURLToPath(new URL("../.env", import.meta.url)),
    quiet: true,
  });
  await mongoose.connect(process.env.MONGO_URI, { dbName: DB_NAME });
  assert.equal(mongoose.connection.name, DB_NAME);
  await mongoose.connection.dropDatabase();
  await Promise.all([Match.init(), Ball.init()]);
});

after(async () => {
  if (mongoose.connection.name === DB_NAME) {
    await mongoose.connection.dropDatabase();
  }
  await mongoose.disconnect();
});

const startMatch = async (name, cycleId) => {
  await Promise.all([Match.deleteMany(), Ball.deleteMany()]);
  const provider = createReplayProvider(filePath(name));
  const { sourceMatchId, teams, venue } = provider.getMatch();
  await Match.create({ sourceMatchId, teams, venue, cycleId });
  return provider;
};

const step = (provider, cycleId) => {
  const item = provider.next();
  return item && { cycleId, item, next: provider.getPosition() };
};

const run = ({ cycleId, item, next }) => processDelivery(cycleId, item, next);

const savedState = async () => {
  const match = await Match.findOne().lean();
  return {
    balls: await Ball.countDocuments(),
    lastSeq: match.lastSeq,
    replayState: match.replayState,
    score: match.score,
  };
};

test("a resent delivery changes nothing", async () => {
  const provider = await startMatch(files[0], "c1");
  const first = step(provider, "c1");
  await run(first);
  const state = await savedState();

  assert.equal((await run(first)).duplicate, true);
  assert.deepEqual(await savedState(), state);
});

test("a skipped delivery is refused", async () => {
  const provider = await startMatch(files[0], "c1");
  provider.next();

  await assert.rejects(run(step(provider, "c1")), /out of order/);
  assert.equal(await Ball.countDocuments(), 0);
});

test("a failed save leaves nothing behind and can be retried", async () => {
  const provider = await startMatch(files[0], "c1");
  const first = step(provider, "c1");
  const state = await savedState();

  mock.method(Match.prototype, "save", async () => {
    throw new Error("database failed");
  });
  await assert.rejects(run(first), /database failed/);
  mock.restoreAll();
  assert.deepEqual(await savedState(), state);

  assert.equal((await run(first)).duplicate, false);
  assert.equal((await savedState()).lastSeq, 1);
});

test("a delivery for an old cycle is refused", async () => {
  const provider = await startMatch(files[0], "c2");

  await assert.rejects(run(step(provider, "c1")), /No match for cycle/);
});

for (const name of files) {
  test(`${name} replays to the recorded result`, async () => {
    const data = JSON.parse(readFileSync(filePath(name), "utf8"));
    const total = data.innings
      .flatMap((innings) => innings.overs)
      .reduce((n, over) => n + over.deliveries.length, 0);
    let provider = await startMatch(name, "c1");
    let processed = 0;

    for (let s = step(provider, "c1"); s; s = step(provider, "c1")) {
      const { ball } = await run(s);
      processed += 1;
      assert.equal(ball.seq, processed);
      assert.equal(ball.actualDelivery, `${ball.over - 1}.${ball.ballInOver}`);

      // Restart halfway from what the database holds
      if (processed === Math.floor(total / 2)) {
        const { replayState } = await Match.findOne().lean();
        provider = createReplayProvider(filePath(name), replayState);
      }
    }

    const match = await Match.findOne().lean();
    const { innings1, innings2 } = match.score;
    const { by } = data.info.outcome;

    assert.equal(processed, total);
    assert.equal(match.status, "completed");
    assert.ok(match.completedAt);
    assert.equal(innings1.battingTeam, data.innings[0].team);
    assert.equal(innings2.battingTeam, data.innings[1].team);
    assert.equal(innings1.runs + 1, data.innings[1].target.runs);
    if (by.wickets) assert.equal(10 - innings2.wickets, by.wickets);
    else assert.equal(innings1.runs - innings2.runs, by.runs);

    for (const score of [innings1, innings2]) {
      const [overs, balls] = score.overs.split(".").map(Number);
      assert.equal(overs * 6 + balls, score.legalBalls);
    }
    console.log(
      `${name}: ${innings1.runs}/${innings1.wickets} (${innings1.overs}), ${innings2.runs}/${innings2.wickets} (${innings2.overs})`,
    );
  });
}
