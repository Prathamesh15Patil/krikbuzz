import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import { normalizeDelivery } from "../src/ingestion/normalizeDelivery.js";
import { isGrounded } from "../src/services/ask.js";
import { buildFactSheet } from "../src/services/factSheet.js";

// Checks the calculated figures against the totals of a real fixture
const file = new URL("../../1529297_rcbVSmi.json", import.meta.url);
const { innings } = JSON.parse(readFileSync(file, "utf8"));
const balls = innings.flatMap((source, i) =>
  source.overs.flatMap((over) =>
    over.deliveries.map((raw, deliveryIndex) =>
      normalizeDelivery(raw, {
        sourceMatchId: "1",
        innings: i + 1,
        battingTeam: source.team,
        sourceOver: over.over,
        deliveryIndex,
      }),
    ),
  ),
);
const score = (number) => {
  const own = balls.filter((ball) => ball.innings === number);
  return {
    battingTeam: innings[number - 1].team,
    runs: own.reduce((sum, ball) => sum + ball.runs.total, 0),
    wickets: own.reduce((sum, ball) => sum + ball.wickets.length, 0),
    legalBalls: own.filter((ball) => ball.isLegalDelivery).length,
  };
};
const match = {
  status: "completed",
  score: { innings1: score(1), innings2: score(2) },
};
const facts = buildFactSheet(match, balls);

test("batting, bowling and extras add up to the innings total", () => {
  for (const entry of facts.innings) {
    const sum = (list, key) => list.reduce((n, item) => n + item[key], 0);
    const extras = Object.values(entry.extras).reduce((a, b) => a + b, 0);
    assert.equal(sum(entry.batting, "runs") + extras, entry.runs);

    const { byes, legbyes, penalty } = entry.extras;
    assert.equal(
      sum(entry.bowling, "runs") + byes + legbyes + penalty,
      entry.runs,
    );
    assert.equal(entry.fallOfWickets.length, entry.wickets);
    assert.equal(sum(entry.runsPerOver, "runs"), entry.runs);
  }
  assert.match(facts.secondInnings.result, /won by 2 wickets/);
});

test("an answer with an unknown number is rejected", () => {
  assert.equal(isGrounded("They scored 166 runs.", { runs: 166 }), true);
  assert.equal(isGrounded("They scored 200 runs.", { runs: 166 }), false);
});
