import { randomUUID } from "node:crypto";
import { setTimeout as sleep } from "node:timers/promises";
import { fileURLToPath } from "node:url";

import Ball from "../models/Ball.model.js";
import ChatMessage from "../models/ChatMessage.model.js";
import Match from "../models/Match.model.js";
import Prediction from "../models/Prediction.model.js";
import PredictionRound from "../models/PredictionRound.model.js";
import { createReplayProvider } from "../providers/replayProvider.js";
import { processDelivery } from "./processDelivery.js";

// Replay order
const FIXTURES = ["1529297_rcbVSmi.json", "1529289_gtVSpbks.json"].map((name) =>
  fileURLToPath(new URL(`../../../${name}`, import.meta.url)),
);
// Short enough that fans never wait 3 seconds for a ball between matches
const BREAK_MS = 1000;

// A pause ends by itself, so the demo cannot be left stopped
const MAX_PAUSE_MS = 60000;
let pausedUntil = 0;

export const pauseSimulator = () => {
  pausedUntil = Date.now() + MAX_PAUSE_MS;
};

export const resumeSimulator = () => {
  pausedUntil = 0;
};

export const getSimulatorState = () => {
  const paused = Date.now() < pausedUntil;
  return { paused, resumesAt: paused ? new Date(pausedUntil) : null };
};

// Fresh state for the demo match: a new cycle of the given fixture
const startCycle = async (file, previous) => {
  const { sourceMatchId, teams, venue } = createReplayProvider(file).getMatch();
  const match = previous ?? new Match();

  match.set({
    sourceMatchId,
    teams,
    venue,
    cycleId: randomUUID(),
    previousCycleId: previous?.cycleId ?? null,
    cycleNumber: previous ? previous.cycleNumber + 1 : 1,
    status: "scheduled",
    currentInnings: 1,
    score: { innings1: {}, innings2: {} },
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
  const oldCycles = {
    matchId: match._id,
    cycleId: { $nin: [match.cycleId, match.previousCycleId] },
  };
  await Promise.all([
    Ball.deleteMany(oldCycles),
    ChatMessage.deleteMany(oldCycles),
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
    while (getSimulatorState().paused) await sleep(200);
    const outcome = await processDelivery(
      match.cycleId,
      item,
      provider.getPosition(),
    );
    if (!outcome.duplicate) await onDelivery(item, outcome);
    if (!item.isLastOfMatch) await sleep(delayMs);
  }
};

// Loops through the fixtures for ever. After an error it carries on from the
// last saved delivery.
export const runSimulator = async ({ onMatch, onDelivery }) => {
  const delayMs = Number(process.env.REPLAY_DELAY_MS ?? 2000);
  // The unique indexes must exist before the first delivery is saved
  await Promise.all([Match.init(), Ball.init()]);

  while (true) {
    try {
      const { match, file } = await prepareMatch(FIXTURES);
      onMatch?.(file, match);
      await runMatch({ match, file, delayMs, onDelivery });
      await sleep(Math.min(BREAK_MS, delayMs));
    } catch (error) {
      console.error(`Simulator error: ${error.message}`);
      await sleep(BREAK_MS);
    }
  }
};
