import { readFileSync } from "node:fs";
import path from "node:path";

import { normalizeDelivery } from "../ingestion/normalizeDelivery.js";

const START = { inningsIndex: 0, overIndex: 0, deliveryIndex: 0 };

// Plays a Cricsheet file named <matchId>_<teams>.json as a live data provider.
// The caller decides when to ask for the next delivery.
export const createReplayProvider = (file, position = START) => {
  const { info, innings } = JSON.parse(readFileSync(file, "utf8"));
  const sourceMatchId = path.basename(file).split("_")[0];
  // Index of the next delivery to supply. Same shape as Match.replayState.
  let { inningsIndex, overIndex, deliveryIndex } = position;

  const isExhausted = () => inningsIndex === innings.length;
  const isStart = overIndex === 0 && deliveryIndex === 0;
  const isValid = isExhausted()
    ? isStart
    : Boolean(
        innings[inningsIndex]?.overs[overIndex]?.deliveries[deliveryIndex],
      );
  if (!isValid) {
    throw new Error(
      `Position ${inningsIndex}:${overIndex}:${deliveryIndex} is not in match ${sourceMatchId}`,
    );
  }

  const getMatch = () => ({
    sourceMatchId,
    event: info.event?.name,
    matchNumber: info.event?.match_number,
    date: info.dates[0],
    venue: info.venue,
    teams: [...info.teams],
    toss: info.toss ? { ...info.toss } : null,
  });

  const getPosition = () => ({ inningsIndex, overIndex, deliveryIndex });

  const next = () => {
    if (isExhausted()) return null;

    const from = getPosition();
    const source = innings[inningsIndex];
    const over = source.overs[overIndex];
    const delivery = normalizeDelivery(over.deliveries[deliveryIndex], {
      sourceMatchId,
      innings: inningsIndex + 1,
      battingTeam: source.team,
      sourceOver: over.over,
      deliveryIndex,
    });

    const isFirstOfInnings = overIndex === 0 && deliveryIndex === 0;
    const isLastOfOver = deliveryIndex === over.deliveries.length - 1;
    const isLastOfInnings =
      isLastOfOver && overIndex === source.overs.length - 1;
    const isLastOfMatch =
      isLastOfInnings && inningsIndex === innings.length - 1;

    // Advance only after normalizing, so a bad delivery is not skipped
    if (isLastOfInnings) {
      inningsIndex += 1;
      overIndex = 0;
      deliveryIndex = 0;
    } else if (isLastOfOver) {
      overIndex += 1;
      deliveryIndex = 0;
    } else {
      deliveryIndex += 1;
    }

    return {
      delivery,
      // Where this delivery was read from, so a skipped one can be detected
      from,
      isFirstOfInnings,
      isLastOfInnings,
      isLastOfMatch,
      target: source.target?.runs ?? null,
      // The recorded outcome is revealed only with the final delivery
      result: isLastOfMatch ? info.outcome : null,
    };
  };

  return { getMatch, getPosition, next };
};
