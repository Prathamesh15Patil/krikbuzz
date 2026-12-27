import { randomUUID } from "node:crypto";
import { setTimeout as sleep } from "node:timers/promises";

import Ball from "../models/Ball.model.js";
import Match from "../models/Match.model.js";
import Prediction from "../models/Prediction.model.js";
import PredictionRound from "../models/PredictionRound.model.js";
import { createReplayProvider } from "../providers/replayProvider.js";
import { processDelivery } from "./processDelivery.js";

// Fresh state for the demo match: a new cycle of the given fixture
const startCycle = async (file, previous) => {
  const { sourceMatchId, teams, venue } = createReplayProvider(file).getMatch();
  const match = previous ?? new Match();

  match.set({
    sourceMatchId,
    teams,
    venue,
    cycleId: randomUUID(),
    cycleNumber: previous ? previous.cycleNumber + 1 : 1,
    status: "scheduled",
    currentInnings: 1,
    score: { innings1: {}, innings2: {} },
    lastSeq: 0,
    replayState: { inningsIndex: 0, overIndex: 0, deliveryIndex: 0 },
    startedAt: null,
    completedAt: null,
  });

  return match.save();
};

// Returns the match to play now. An unfinished one is resumed; a finished one
// is replaced by the next fixture in the list.
export const prepareMatch = async (files) => {
  let match = await Match.findOne({ code: "demo" });
  let index = match
    ? files.findIndex(
        (file) =>
          createReplayProvider(file).getMatch().sourceMatchId ===
          match.sourceMatchId,
      )
    : -1;

  if (!match || match.status === "completed" || index === -1) {
    index = (index + 1) % files.length;
    match = await startCycle(files[index], match);
  }

  // Runs on every start, so a cleanup cut short by a crash is finished here
  const oldCycles = { matchId: match._id, cycleId: { $ne: match.cycleId } };
  await Promise.all([
    Ball.deleteMany(oldCycles),
    Prediction.deleteMany(oldCycles),
    PredictionRound.deleteMany(oldCycles),
  ]);

  return { match, file: files[index] };
};

// Processes the rest of the match, one delivery per interval.
// onDelivery is called only after the delivery has been saved.
export const runMatch = async ({ match, file, delayMs, onDelivery }) => {
  const provider = createReplayProvider(file, match.replayState);

  for (let item = provider.next(); item; item = provider.next()) {
    const outcome = await processDelivery(
      match.cycleId,
      item,
      provider.getPosition(),
    );
    if (!outcome.duplicate) onDelivery(item, outcome);
    if (!item.isLastOfMatch) await sleep(delayMs);
  }
};
