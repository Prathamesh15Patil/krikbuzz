// Replays the fixtures into MongoDB and prints them. Stop with Ctrl+C;
// the next run resumes from the last saved delivery.
import "dotenv/config";

import connectDb from "./src/db/db.js";
import { runSimulator } from "./src/ingestion/replayScheduler.js";
import { createReplayProvider } from "./src/providers/replayProvider.js";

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
  if (match.status !== "scheduled") {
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
await runSimulator({ onMatch: printHeader, onDelivery: printDelivery });
