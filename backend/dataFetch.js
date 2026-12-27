// Replays the fixtures into MongoDB and prints them. Stop with Ctrl+C;
// the next run resumes from the last saved delivery.
import "dotenv/config";
import { setTimeout as sleep } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import mongoose from "mongoose";

import connectDb from "./src/db/db.js";
import { prepareMatch, runMatch } from "./src/ingestion/replayScheduler.js";
import Ball from "./src/models/Ball.model.js";
import Match from "./src/models/Match.model.js";
import { createReplayProvider } from "./src/providers/replayProvider.js";

// Replay order
const FILES = ["1529297_rcbVSmi.json", "1529289_gtVSpbks.json"].map((name) =>
  fileURLToPath(new URL(`../${name}`, import.meta.url)),
);
const DELAY_MS = Number(process.env.REPLAY_DELAY_MS ?? 2000);
const BREAK_MS = DELAY_MS * 10;

const EXTRA_NAMES = {
  wides: "wide",
  noballs: "no ball",
  byes: "bye",
  legbyes: "leg bye",
  penalty: "penalty",
};

const formatScore = (score) =>
  `${score.battingTeam} ${score.runs}/${score.wickets} (${score.overs} ov, RR ${score.runRate})`;

const printHeader = (file, match) => {
  const info = createReplayProvider(file).getMatch();
  console.log(`\n${"=".repeat(60)}`);
  console.log(`${info.event}, match ${info.matchNumber}, ${info.date}`);
  console.log(info.teams.join(" vs "));
  console.log(info.venue);
  if (info.toss) {
    console.log(
      `Toss: ${info.toss.winner} won and chose to ${info.toss.decision}`,
    );
  }
  console.log("=".repeat(60));
  if (match.lastSeq) {
    console.log(`Resuming after delivery ${match.lastSeq}`);
    console.log(formatScore(match.score[`innings${match.currentInnings}`]));
  }
};

const printDelivery = (item, { ball, match }) => {
  const score = match.score[`innings${ball.innings}`];

  if (item.isFirstOfInnings) {
    console.log(`\n--- Innings ${ball.innings}: ${score.battingTeam} ---`);
    if (item.target) console.log(`Target: ${item.target}`);
  }

  const extras = Object.entries(EXTRA_NAMES)
    .filter(([key]) => ball.extras[key])
    .map(([key, name]) => `${ball.extras[key]} ${name}`);
  const parts = [
    `${ball.actualDelivery}`.padEnd(5),
    `${ball.bowler} to ${ball.batter}:`,
    `${ball.runs.total} run${ball.runs.total === 1 ? "" : "s"}`,
  ];
  if (extras.length) parts.push(`(${extras.join(", ")})`);
  for (const wicket of ball.wickets) {
    const fielders = wicket.fielders.length
      ? `, ${wicket.fielders.join(", ")}`
      : "";
    parts.push(`WICKET ${wicket.playerOut} (${wicket.kind}${fielders})`);
  }
  console.log(`${parts.join(" ")}  | ${score.runs}/${score.wickets}`);

  const isOverDone = ball.isLegalDelivery && ball.ballInOver === 6;
  if (isOverDone || item.isLastOfInnings) {
    console.log(`      ${formatScore(score)}`);
  }

  if (item.result) {
    const { winner, by, result } = item.result;
    const margin = Object.entries(by ?? {})
      .map(([unit, n]) => `${n} ${unit}`)
      .join(", ");
    console.log(
      `\nResult: ${winner ? `${winner} won by ${margin}` : (result ?? "no result")}`,
    );
  }
};

await connectDb();
// The unique indexes must exist before the first delivery is saved
await Promise.all([Match.init(), Ball.init()]);

try {
  while (true) {
    const { match, file } = await prepareMatch(FILES);
    printHeader(file, match);
    await runMatch({
      match,
      file,
      delayMs: DELAY_MS,
      onDelivery: printDelivery,
    });
    console.log(`\nNext match in ${BREAK_MS / 1000} seconds...`);
    await sleep(BREAK_MS);
  }
} catch (error) {
  console.error(`Replay stopped: ${error.message}`);
  process.exitCode = 1;
  await mongoose.disconnect();
}
