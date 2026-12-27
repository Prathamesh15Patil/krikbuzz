import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";
import mongoose from "mongoose";

import { normalizeDelivery } from "../src/ingestion/normalizeDelivery.js";
import Ball from "../src/models/Ball.model.js";

// Cricsheet files at the project root, named <matchId>_<teams>.json
const root = new URL("../../", import.meta.url);
const files = readdirSync(root).filter((name) => /^\d+_.*\.json$/.test(name));

const load = (file) => JSON.parse(readFileSync(new URL(file, root), "utf8"));

const normalizeMatch = (file, data) =>
  data.innings.flatMap((source, i) =>
    source.overs.flatMap((over) =>
      over.deliveries.map((raw, deliveryIndex) =>
        normalizeDelivery(raw, {
          sourceMatchId: file.split("_")[0],
          innings: i + 1,
          battingTeam: source.team,
          sourceOver: over.over,
          deliveryIndex,
        }),
      ),
    ),
  );

const sum = (events, pick) => events.reduce((n, e) => n + pick(e), 0);

test("finds match files to check", () => {
  assert.ok(files.length > 0);
});

for (const file of files) {
  // The expected values come from the file's own target and result
  test(`${file} scores agree with the recorded result`, () => {
    const data = load(file);
    const events = normalizeMatch(file, data);
    const [first, second] = [1, 2].map((innings) => {
      const balls = events.filter((e) => e.innings === innings);
      return {
        runs: sum(balls, (e) => e.runs.total),
        wickets: sum(balls, (e) => e.wickets.length),
      };
    });
    const { target } = data.innings[1];
    const { by } = data.info.outcome;

    assert.equal(first.runs + 1, target.runs);
    if (by.wickets) {
      assert.ok(second.runs >= target.runs);
      assert.equal(10 - second.wickets, by.wickets);
    } else {
      assert.equal(first.runs - second.runs, by.runs);
    }
  });

  // actual_delivery is the source's own ball count, so it checks isLegalDelivery
  test(`${file} events fit the Ball schema in source order`, async () => {
    const events = normalizeMatch(file, load(file));
    const matchId = new mongoose.Types.ObjectId();
    const legalInOver = new Map();

    assert.equal(
      new Set(events.map((e) => e.sourceEventId)).size,
      events.length,
    );

    for (const [index, event] of events.entries()) {
      const key = `${event.innings}:${event.over}`;
      const ballInOver = (legalInOver.get(key) ?? 0) + 1;
      if (event.isLegalDelivery) legalInOver.set(key, ballInOver);

      assert.equal(event.actualDelivery, `${event.over - 1}.${ballInOver}`);
      await new Ball({
        ...event,
        matchId,
        cycleId: "test",
        seq: index + 1,
        ballInOver,
      }).validate();
    }
  });
}

const context = {
  sourceMatchId: "1",
  innings: 1,
  battingTeam: "A",
  sourceOver: 2,
  deliveryIndex: 0,
};
const raw = {
  actual_delivery: "2.1",
  batter: "a",
  bowler: "b",
  non_striker: "c",
  runs: { batter: 0, extras: 1, total: 1 },
  extras: { wides: 1 },
};

test("maps a wide", () => {
  const event = normalizeDelivery(raw, context);

  assert.equal(event.over, 3);
  assert.equal(event.sourceEventId, "1:2:0");
  assert.equal(event.isLegalDelivery, false);
  assert.deepEqual(event.extras, {
    byes: 0,
    legbyes: 0,
    wides: 1,
    noballs: 0,
    penalty: 0,
  });
  assert.deepEqual(event.wickets, []);
});

test("flattens fielders and allows a wicket without any", () => {
  const event = normalizeDelivery(
    {
      ...raw,
      wickets: [
        { player_out: "a", kind: "caught", fielders: [{ name: "d" }] },
        { player_out: "c", kind: "bowled" },
      ],
    },
    context,
  );

  assert.deepEqual(event.wickets, [
    { playerOut: "a", kind: "caught", fielders: ["d"] },
    { playerOut: "c", kind: "bowled", fielders: [] },
  ]);
});

test("rejects inconsistent or unknown runs", () => {
  const normalize = (change) => () =>
    normalizeDelivery({ ...raw, ...change }, context);

  assert.throws(
    normalize({ runs: { batter: 0, extras: 1, total: 2 } }),
    /total is not/,
  );
  assert.throws(normalize({ extras: { wides: 2 } }), /do not add up/);
  assert.throws(normalize({ extras: { bonus: 1 } }), /unknown extras bonus/);
});
