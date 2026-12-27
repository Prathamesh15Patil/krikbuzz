// What fans receive, shared by the REST API and the WebSocket
import Ball from "../models/Ball.model.js";
import ChatMessage from "../models/ChatMessage.model.js";
import Match from "../models/Match.model.js";

export const findMatch = (code) => Match.findOne({ code }).lean();

export const toMatchSummary = (match) => {
  const data = match.toObject?.() ?? match;

  return {
    id: data.code,
    teams: data.teams,
    venue: data.venue,
    status: data.status,
    cycleId: data.cycleId,
    cycleNumber: data.cycleNumber,
    currentInnings: data.currentInnings,
    score: data.score,
    lastSeq: data.lastSeq,
    startedAt: data.startedAt,
    completedAt: data.completedAt,
  };
};

export const toBallMessage = (ball) => {
  const data = ball.toObject?.() ?? ball;

  return {
    type: "ball",
    seq: data.seq,
    cycleId: data.cycleId,
    innings: data.innings,
    over: data.over,
    ballInOver: data.ballInOver,
    actualDelivery: data.actualDelivery,
    batter: data.batter,
    bowler: data.bowler,
    nonStriker: data.nonStriker,
    runs: data.runs,
    extras: data.extras,
    wickets: data.wickets.map(({ playerOut, kind, fielders }) => ({
      playerOut,
      kind,
      fielders,
    })),
    isLegalDelivery: data.isLegalDelivery,
    commentary: data.commentary,
    commentarySource: data.commentarySource,
  };
};

export const toChatMessage = (message) => ({
  type: "chat",
  simulated: false,
  id: String(message._id),
  name: message.name,
  text: message.text,
  createdAt: message.createdAt,
});

// The latest real messages of the current match, oldest first
export const findRecentChat = async (match) => {
  const messages = await ChatMessage.find({
    matchId: match._id,
    cycleId: match.cycleId,
  })
    .sort({ createdAt: -1 })
    .limit(50)
    .lean();

  return messages.reverse().map(toChatMessage);
};

// Without since, only the current match. With it, every stored ball after it,
// which may start in the previous match.
export const findBallsSince = async (match, since) => {
  const filter = since
    ? { matchId: match._id, seq: { $gt: since } }
    : { matchId: match._id, cycleId: match.cycleId };
  const balls = await Ball.find(filter).sort({ seq: 1 }).lean();

  return balls.map(toBallMessage);
};

// Returns null when the value is not a whole number of 0 or more
export const parseSince = (value) => {
  if (value === undefined || value === null) return 0;
  return typeof value === "string" && /^\d+$/.test(value)
    ? Number(value)
    : null;
};
