import ChatMessage from "../models/ChatMessage.model.js";
import User from "../models/User.model.js";
import { findMatch, toChatMessage } from "../services/matchFeed.js";
import { isAbusive } from "../services/moderation.js";
import { ApiError } from "../utils/ApiError.js";
import { ApiResponse } from "../utils/ApiResponse.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { createRateLimiter } from "../utils/rateLimiter.js";

// 5 messages per 10 seconds for each user
const isRateLimited = createRateLimiter(5, 10000);

const sendMessage = asyncHandler(async (req, res) => {
  const text = req.body?.text;
  if (typeof text !== "string" || !text.trim() || text.trim().length > 300) {
    throw new ApiError(400, "Message must be 1 to 300 characters");
  }

  const match = await findMatch(req.params.id);
  if (!match) {
    throw new ApiError(404, "Match not found");
  }

  if (isRateLimited(req.user.userId)) {
    throw new ApiError(429, "Too many messages. Try again in a few seconds");
  }

  const user = await User.findById(req.user.userId);
  if (!user) {
    throw new ApiError(401, "User not found");
  }

  if (await isAbusive(text.trim())) {
    throw new ApiError(422, "Message blocked as abusive");
  }

  const saved = await ChatMessage.create({
    matchId: match._id,
    cycleId: match.cycleId,
    userId: user._id,
    name: user.name,
    text,
  });
  const message = toChatMessage(saved);
  req.app.locals.hub?.broadcast(message);

  return res
    .status(201)
    .json(new ApiResponse(201, { message }, "Message sent"));
});

export { sendMessage };
