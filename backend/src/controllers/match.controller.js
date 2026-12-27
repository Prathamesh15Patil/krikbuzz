import Match from "../models/Match.model.js";
import {
  findBallsSince,
  findMatch,
  parseSince,
  toMatchSummary,
} from "../services/matchFeed.js";
import { ApiError } from "../utils/ApiError.js";
import { asyncHandler } from "../utils/asyncHandler.js";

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

export { getBalls, getMatches };
