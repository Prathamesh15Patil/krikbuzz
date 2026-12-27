import mongoose from "mongoose";

import Ball from "../models/Ball.model.js";
import Match from "../models/Match.model.js";

const isSamePosition = (a, b) =>
  a.inningsIndex === b.inningsIndex &&
  a.overIndex === b.overIndex &&
  a.deliveryIndex === b.deliveryIndex;

const addToScore = (score, delivery) => {
  score.battingTeam = delivery.battingTeam;
  score.runs += delivery.runs.total;
  score.wickets += delivery.wickets.length;
  if (delivery.isLegalDelivery) score.legalBalls += 1;

  const balls = score.legalBalls;
  score.overs = `${Math.floor(balls / 6)}.${balls % 6}`;
  score.runRate = balls ? Number(((score.runs * 6) / balls).toFixed(2)) : 0;
};

// Saves one delivery, the new score and the replay position together.
// item comes from the provider; nextPosition is where to resume after it.
export const processDelivery = async (cycleId, item, nextPosition) => {
  const { delivery } = item;
  let outcome;

  await mongoose.connection.transaction(async (session) => {
    const match = await Match.findOne({ code: "demo", cycleId }).session(
      session,
    );
    if (!match) throw new Error(`No match for cycle ${cycleId}`);

    const key = { matchId: match._id, cycleId };
    const saved = await Ball.exists({
      ...key,
      sourceEventId: delivery.sourceEventId,
    }).session(session);
    if (saved) {
      outcome = { duplicate: true, ball: null, match };
      return;
    }

    if (match.status === "completed" || match.status === "paused") {
      throw new Error(`Match is ${match.status}`);
    }
    if (delivery.sourceMatchId !== match.sourceMatchId) {
      throw new Error(
        `Delivery is from match ${delivery.sourceMatchId}, not ${match.sourceMatchId}`,
      );
    }
    if (!isSamePosition(item.from, match.replayState)) {
      throw new Error(
        `Delivery ${delivery.sourceEventId} is out of order. Resume from the saved replay position`,
      );
    }

    const legalBefore = await Ball.countDocuments({
      ...key,
      innings: delivery.innings,
      over: delivery.over,
      isLegalDelivery: true,
    }).session(session);

    const [ball] = await Ball.create(
      [
        {
          ...delivery,
          ...key,
          seq: match.lastSeq + 1,
          ballInOver: legalBefore + 1,
        },
      ],
      { session },
    );

    addToScore(match.score[`innings${delivery.innings}`], delivery);
    match.currentInnings = delivery.innings;
    match.lastSeq = ball.seq;
    match.replayState = nextPosition;
    match.status = item.isLastOfMatch ? "completed" : "live";
    match.startedAt ??= new Date();
    if (item.isLastOfMatch) match.completedAt = new Date();
    await match.save({ session });

    outcome = { duplicate: false, ball, match };
  });

  return outcome;
};
