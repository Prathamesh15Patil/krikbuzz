import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import { createReplayProvider } from "../src/providers/replayProvider.js";

const root = new URL("../../", import.meta.url);
const files = readdirSync(root).filter((name) => /^\d+_.*\.json$/.test(name));

const drain = (provider) => {
  const steps = [];
  for (;;) {
    const position = provider.getPosition();
    const item = provider.next();
    if (!item) return steps;
    steps.push({ position, item });
  }
};

test("finds match files to check", () => {
  assert.ok(files.length > 0);
});

for (const name of files) {
  const file = fileURLToPath(new URL(name, root));
  const data = JSON.parse(readFileSync(file, "utf8"));
  const key = (d) => [d.actual_delivery, d.batter, d.bowler].join("|");

  test(`${name} supplies every delivery once, in source order`, () => {
    const items = drain(createReplayProvider(file)).map((s) => s.item);
    const source = data.innings.flatMap((innings) =>
      innings.overs.flatMap((over) => over.deliveries.map(key)),
    );

    assert.deepEqual(
      items.map(({ delivery: d }) =>
        key({ ...d, actual_delivery: d.actualDelivery }),
      ),
      source,
    );
  });

  test(`${name} marks innings and match boundaries`, () => {
    const items = drain(createReplayProvider(file)).map((s) => s.item);
    const starts = items.filter((i) => i.isFirstOfInnings);
    const ends = items.filter((i) => i.isLastOfInnings);

    assert.deepEqual(
      starts.map((i) => i.delivery.battingTeam),
      data.innings.map((i) => i.team),
    );
    assert.equal(ends.length, data.innings.length);
    assert.deepEqual(
      starts.map((i) => i.target),
      data.innings.map((i) => i.target?.runs ?? null),
    );

    const last = items.at(-1);
    assert.ok(last.isLastOfMatch);
    assert.deepEqual(last.result, data.info.outcome);
    assert.ok(
      items.slice(0, -1).every((i) => !i.isLastOfMatch && i.result === null),
    );
  });

  test(`${name} resumes from any saved position`, () => {
    for (const { position, item } of drain(createReplayProvider(file))) {
      assert.deepEqual(createReplayProvider(file, position).next(), item);
    }
  });

  test(`${name} stays exhausted, including after a restart`, () => {
    const provider = createReplayProvider(file);
    drain(provider);

    assert.equal(provider.next(), null);
    assert.equal(
      createReplayProvider(file, provider.getPosition()).next(),
      null,
    );
  });

  test(`${name} rejects a position outside the match`, () => {
    for (const position of [
      { inningsIndex: 0, overIndex: 99, deliveryIndex: 0 },
      { inningsIndex: data.innings.length, overIndex: 0, deliveryIndex: 1 },
    ]) {
      assert.throws(
        () => createReplayProvider(file, position),
        /is not in match/,
      );
    }
  });

  test(`${name} describes the match before play`, () => {
    const match = createReplayProvider(file).getMatch();

    assert.equal(match.sourceMatchId, name.split("_")[0]);
    assert.deepEqual(match.teams, data.info.teams);
    assert.deepEqual(match.toss, data.info.toss);
    assert.equal(match.venue, data.info.venue);
    assert.equal(match.result, undefined);
  });
}
