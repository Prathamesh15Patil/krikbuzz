import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, before, test } from "node:test";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";
import mongoose from "mongoose";

import {
  pauseSimulator,
  prepareMatch,
  resumeSimulator,
  runMatch,
} from "../src/ingestion/replayScheduler.js";
import Ball from "../src/models/Ball.model.js";
import Match from "../src/models/Match.model.js";

// Needs MONGO_URI. Uses its own database and drops it.
const DB_NAME = "krikbuzz_test_scheduler";
const folder = mkdtempSync(path.join(tmpdir(), "replay-"));

// A tiny two-innings match, so a whole replay takes only a few deliveries
const writeFixture = (name) => {
  const delivery = {
    actual_delivery: 0.1,
    batter: "A",
    bowler: "B",
    non_striker: "C",
    runs: { batter: 1, extras: 0, total: 1 },
  };
  const innings = ["One", "Two"].map((team) => ({
    team,
    overs: [{ over: 0, deliveries: [delivery, delivery] }],
  }));
  const file = path.join(folder, `${name}_test.json`);
  writeFileSync(
    file,
    JSON.stringify({
      info: { dates: ["2026-01-01"], venue: "Ground", teams: ["One", "Two"] },
      innings,
    }),
  );
  return file;
};
const files = [writeFixture("1"), writeFixture("2")];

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
  rmSync(folder, { recursive: true, force: true });
  if (mongoose.connection.name === DB_NAME) {
    await mongoose.connection.dropDatabase();
  }
  await mongoose.disconnect();
});

test("plays each fixture in turn, resumes, and cleans up the old cycle", async () => {
  const first = await prepareMatch(files);
  assert.equal(first.file, files[0]);
  assert.equal(first.match.cycleNumber, 1);

  // Stop after two deliveries, as a restart would
  let count = 0;
  await assert.rejects(
    runMatch({
      ...first,
      delayMs: 0,
      onDelivery: () => {
        count += 1;
        if (count === 2) throw new Error("stopped");
      },
    }),
    /stopped/,
  );

  const resumed = await prepareMatch(files);
  assert.equal(resumed.match.cycleId, first.match.cycleId);
  await runMatch({ ...resumed, delayMs: 0, onDelivery: () => (count += 1) });
  assert.equal(count, 4);
  assert.equal(await Ball.countDocuments(), 4);

  const second = await prepareMatch(files);
  assert.equal(second.file, files[1]);
  assert.equal(second.match.cycleNumber, 2);
  assert.notEqual(second.match.cycleId, first.match.cycleId);
  assert.equal(second.match.status, "scheduled");
  assert.equal(second.match.lastSeq, 4);
  assert.equal(second.match.score.innings1.runs, 0);
  assert.equal(second.match.completedAt, null);
  // The finished match stays for reconnecting fans
  assert.equal(await Ball.countDocuments(), 4);
  assert.equal(await Match.countDocuments(), 1);

  await runMatch({ ...second, delayMs: 0, onDelivery: () => {} });
  const third = await prepareMatch(files);
  assert.equal(third.file, files[0]);
  assert.equal(third.match.cycleNumber, 3);
  assert.equal(third.match.lastSeq, 8);
  // Only the match before the current one is kept
  assert.equal(await Ball.countDocuments({ cycleId: first.match.cycleId }), 0);
  assert.equal(await Ball.countDocuments(), 4);
});

test("saves nothing while paused and carries on after resume", async () => {
  const current = await prepareMatch(files);
  const start = current.match.lastSeq;
  pauseSimulator();
  let count = 0;
  const running = runMatch({ ...current, delayMs: 0, onDelivery: () => (count += 1) });

  await new Promise((resolve) => setTimeout(resolve, 1000));
  assert.equal(count, 0);
  assert.equal((await Match.findOne()).lastSeq, start);

  resumeSimulator();
  await running;
  assert.equal(count, 4);
});
