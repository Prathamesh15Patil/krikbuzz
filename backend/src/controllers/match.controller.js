import {
  getSimulatorState,
  pauseSimulator,
  resumeSimulator,
} from "../ingestion/replayScheduler.js";
import Ball from "../models/Ball.model.js";
import Match from "../models/Match.model.js";
import Prediction from "../models/Prediction.model.js";
import PredictionRound from "../models/PredictionRound.model.js";
import { answerQuestion } from "../services/ask.js";
import { buildFactSheet } from "../services/factSheet.js";
import {
  findBallsSince,
  findMatch,
  parseSince,
  toMatchSummary,
} from "../services/matchFeed.js";
import { BUCKETS, getStandings } from "../services/predictions.js";
import { ApiError } from "../utils/ApiError.js";
import { ApiResponse } from "../utils/ApiResponse.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { createRateLimiter } from "../utils/rateLimiter.js";

// Stops one fan from using up the AI quota
const isAskLimited = createRateLimiter(5, 60000);

const getMatches = asyncHandler(async (_req, res) => {
  const matches = await Match.find().lean();

  return res.status(200).json({ matches: matches.map(toMatchSummary) });
});

// The API contract wants { balls } at the top level
const getBalls = asyncHandler(async (req, res) => {
  const since = parseSince(req.query.since);
  if (since === null) {
    throw new ApiError(400, "since must be a whole number of 0 or more");
  }

  const match = await findMatch(req.params.id);
  if (!match) {
    throw new ApiError(404, "Match not found");
  }

  return res.status(200).json({ balls: await findBallsSince(match, since) });
});

// The API contract wants { answer } at the top level
const askMatch = asyncHandler(async (req, res) => {
  const question = req.body?.question;
  if (
    typeof question !== "string" ||
    !question.trim() ||
    question.trim().length > 200
  ) {
    throw new ApiError(400, "Question must be 1 to 200 characters");
  }

  const match = await findMatch(req.params.id);
  if (!match) {
    throw new ApiError(404, "Match not found");
  }

  if (isAskLimited(req.user.userId)) {
    throw new ApiError(429, "Too many questions. Try again in a minute");
  }

  const balls = await Ball.find({ matchId: match._id, cycleId: match.cycleId })
    .sort({ seq: 1 })
    .lean();
  const answer = await answerQuestion(
    question.trim(),
    buildFactSheet(match, balls),
  );
  if (answer === null) {
    throw new ApiError(503, "Ask the match is unavailable. Try again shortly");
  }

  return res.status(200).json({ answer });
});

const submitPrediction = asyncHandler(async (req, res) => {
  const { innings, over, bucket } = req.body ?? {};
  if (
    ![1, 2].includes(innings) ||
    !Number.isInteger(over) ||
    over < 1 ||
    over > 20 ||
    !BUCKETS.includes(bucket)
  ) {
    throw new ApiError(400, "Send innings (1 or 2), over (1-20) and bucket");
  }

  const match = await findMatch(req.params.id);
  if (!match) {
    throw new ApiError(404, "Match not found");
  }

  const key = { matchId: match._id, cycleId: match.cycleId, innings, over };
  const round = await PredictionRound.findOne(key).lean();
  // A saved ball means the over has started, even if the round is not locked yet
  if (round?.status !== "open" || (await Ball.exists(key))) {
    throw new ApiError(409, "Predictions are not open for this over");
  }

  let prediction;
  try {
    prediction = await Prediction.create({
      matchId: match._id,
      cycleId: match.cycleId,
      roundId: round._id,
      userId: req.user.userId,
      bucket,
    });
  } catch (error) {
    if (error.code === 11000) {
      throw new ApiError(409, "You have already predicted this over");
    }
    throw error;
  }

  return res
    .status(201)
    .json(
      new ApiResponse(
        201,
        { prediction: { innings, over, bucket: prediction.bucket } },
        "Prediction saved",
      ),
    );
});

const getLeaderboard = asyncHandler(async (req, res) => {
  const match = await findMatch(req.params.id);
  if (!match) {
    throw new ApiError(404, "Match not found");
  }

  return res.status(200).json({ leaderboard: await getStandings(match) });
});

// Admin only. A request without an action makes sure the replay is running.
const simulate = asyncHandler(async (req, res) => {
  const action = req.body?.action ?? "resume";
  if (action !== "pause" && action !== "resume") {
    throw new ApiError(400, "action must be pause or resume");
  }

  if (!(await findMatch(req.params.id))) {
    throw new ApiError(404, "Match not found");
  }

  if (action === "pause") pauseSimulator();
  else resumeSimulator();
  const state = getSimulatorState();
  req.app.locals.hub?.broadcast({ type: "simulator", ...state });

  return res
    .status(200)
    .json(new ApiResponse(200, state, `Simulator ${action}d`));
});

export {
  askMatch,
  getBalls,
  getLeaderboard,
  getMatches,
  simulate,
  submitPrediction,
};
