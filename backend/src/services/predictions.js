import { createHash } from "node:crypto";

import Ball from "../models/Ball.model.js";
import Prediction from "../models/Prediction.model.js";
import PredictionRound from "../models/PredictionRound.model.js";

export const BUCKETS = ["0-5", "6-10", "11+"];
const OVERS = 20;
// Only an estimate for display. The over starting is what really locks a round.
const WINDOW_MS = 14000;

const bucketOf = (runs) => BUCKETS[runs <= 5 ? 0 : runs <= 10 ? 1 : 2];

// 10 for the right bucket, 3 for the one next to it
export const pointsFor = (bucket, runs) => {
  const distance = Math.abs(
    BUCKETS.indexOf(bucket) - BUCKETS.indexOf(bucketOf(runs)),
  );
  return distance === 0 ? 10 : distance === 1 ? 3 : 0;
};

// Crowd for the demo, shown as simulated
const SIMULATED_FANS = ["Rahul", "Priya", "Amit", "Neha", "Arjun"];

// Random picks taken from a hash, so they never change and need no storage
const simulatedBucket = (roundId, name) =>
  BUCKETS[
    createHash("sha1").update(`${roundId}${name}`).digest()[0] % BUCKETS.length
  ];

const getSimulatedRows = async (match) => {
  const rounds = await PredictionRound.find({
    matchId: match._id,
    cycleId: match.cycleId,
    status: "completed",
    actualRuns: { $ne: null },
  }).lean();

  return SIMULATED_FANS.map((name) => {
    const awarded = rounds.map((round) =>
      pointsFor(simulatedBucket(round._id, name), round.actualRuns),
    );

    return {
      userId: `simulated-${name}`,
      name,
      simulated: true,
      points: awarded.reduce((sum, points) => sum + points, 0),
      predictions: awarded.length,
      exact: awarded.filter((points) => points === 10).length,
    };
  });
};

export const toRoundMessage = ({ cycleId, innings, over, status }) => ({
  type: "prediction_round",
  cycleId,
  innings,
  over,
  status,
});

export const findOpenRound = (match) =>
  PredictionRound.findOne({
    matchId: match._id,
    cycleId: match.cycleId,
    status: "open",
  }).lean();

export const getStandings = async (match) => {
  const rows = await Prediction.aggregate([
    { $match: { matchId: match._id, cycleId: match.cycleId } },
    {
      $group: {
        _id: "$userId",
        points: { $sum: "$pointsAwarded" },
        predictions: { $sum: 1 },
        exact: { $sum: { $cond: [{ $eq: ["$pointsAwarded", 10] }, 1, 0] } },
      },
    },
    {
      $lookup: {
        from: "users",
        localField: "_id",
        foreignField: "_id",
        as: "user",
      },
    },
    { $unwind: "$user" },
    { $sort: { points: -1, exact: -1, "user.name": 1 } },
    { $limit: 50 },
  ]);

  const real = rows.map((row) => ({
    userId: String(row._id),
    name: row.user.name,
    simulated: false,
    points: row.points,
    predictions: row.predictions,
    exact: row.exact,
  }));

  // On a tie, real fans come first
  return [...real, ...(await getSimulatedRows(match))]
    .sort(
      (a, b) =>
        b.points - a.points ||
        b.exact - a.exact ||
        a.simulated - b.simulated ||
        a.name.localeCompare(b.name),
    )
    .slice(0, 50)
    .map(({ exact: _exact, ...row }, index) => ({ rank: index + 1, ...row }));
};

// Scores one round. Safe to repeat, since only unscored predictions change.
const completeRound = async (round) => {
  const { matchId, cycleId, innings, over } = round;
  const balls = await Ball.find({ matchId, cycleId, innings, over }).lean();
  // An over that was never played earns nothing
  const runs = balls.length
    ? balls.reduce((sum, ball) => sum + ball.runs.total, 0)
    : null;

  if (runs !== null) {
    for (const bucket of BUCKETS) {
      await Prediction.updateMany(
        { roundId: round._id, bucket, scoredAt: null },
        { pointsAwarded: pointsFor(bucket, runs), scoredAt: new Date() },
      );
    }
  }
  await PredictionRound.updateOne(
    { _id: round._id },
    { status: "completed", actualRuns: runs, completedAt: new Date() },
  );
};

export const createPredictionRounds = (hub) => {
  // Rounds are handled one delivery at a time, off the live feed
  let queue = Promise.resolve();
  let startedOver = null;

  const open = async (matchId, cycleId, innings, over) => {
    const result = await PredictionRound.updateOne(
      { cycleId, innings, over },
      {
        $setOnInsert: {
          matchId,
          status: "open",
          opensAt: new Date(),
          locksAt: new Date(Date.now() + WINDOW_MS),
        },
      },
      { upsert: true },
    );
    if (result.upsertedCount) {
      hub.broadcast(
        toRoundMessage({ cycleId, innings, over, status: "open" }),
      );
    }
  };

  // Completes every round whose over is finished, or can no longer be played.
  // Looking at all of them also catches any missed during a restart.
  const settle = async (item, ball, match) => {
    const { innings, over } = ball;
    const isOverDone =
      (ball.isLegalDelivery && ball.ballInOver === 6) || item.isLastOfInnings;
    const rounds = await PredictionRound.find({
      cycleId: ball.cycleId,
      status: { $ne: "completed" },
    }).lean();
    const due = rounds.filter(
      (round) =>
        item.isLastOfMatch ||
        round.innings < innings ||
        (round.innings === innings &&
          (item.isLastOfInnings ||
            round.over < over ||
            (isOverDone && round.over === over))),
    );
    for (const round of due) await completeRound(round);

    if (due.length) {
      hub.broadcast({
        type: "leaderboard",
        cycleId: ball.cycleId,
        leaderboard: await getStandings(match),
      });
    }
  };

  const handle = async (item, { ball, match }) => {
    const { matchId, cycleId, innings, over } = ball;
    const key = `${cycleId}:${innings}:${over}`;

    // First ball seen of this over: lock its round and open the next one
    if (startedOver !== key) {
      await PredictionRound.updateOne(
        { cycleId, innings, over, status: "open" },
        { status: "locked", locksAt: new Date() },
      );
      if (over < OVERS && !item.isLastOfInnings) {
        await open(matchId, cycleId, innings, over + 1);
      } else if (innings === 1) {
        await open(matchId, cycleId, 2, 1);
      }
      startedOver = key;
    }

    const isOverDone = ball.isLegalDelivery && ball.ballInOver === 6;
    if (isOverDone || item.isLastOfInnings) {
      await settle(item, ball, match);
    }
  };

  const onDelivery = (item, outcome) => {
    queue = queue
      .then(() => handle(item, outcome))
      .catch((error) => console.error(`Predictions: ${error.message}`));
  };

  // Resolves when the deliveries queued so far are handled
  const idle = () => queue;

  return { onDelivery, idle };
};
