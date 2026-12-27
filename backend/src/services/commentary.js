import Ball from "../models/Ball.model.js";
import Commentary from "../models/Commentary.model.js";
import { generateJson } from "./gemini.js";
import { hasBlockedWord } from "./moderation.js";

// Overs covered by one request, to stay within the daily quota
const OVERS_PER_CALL = 2;
// Wait this long before calling again once the quota is used up
const QUOTA_PAUSE_MS = 5 * 60 * 1000;

const INSTRUCTION = `You write live cricket commentary.
The input lists the deliveries of one or two overs, in order.
Return exactly one short line (under 25 words) for every delivery, with the same id.
Use only the facts given for that delivery. Never invent shot direction, ball speed, fielding positions, scores or statistics.

Also return 4 to 6 live chat messages per over from excited Indian fans reacting to the deliveries, each with the delivery id and a first name.
The chat must not sound like commentary. Write the way fans really type: very short (2 to 7 words), casual Hinglish or English, stretched words and exclamation marks, and 1 to 3 emojis in most messages.
Mix the styles: cheering a team by its short name ("GT jeetega!!!"), love for a player ("love you Prince"), praise for a shot ("shot man, what a shot"), nicknames ("King Kohli the GOAT!"), disappointment at a wicket or a dot ball, friendly teasing.
Use a different name and a different style for each message. No abuse, and no scores or statistics.`;

const text = { type: "STRING" };
const listOf = (properties) => ({
  type: "ARRAY",
  items: { type: "OBJECT", properties, required: Object.keys(properties) },
});
const SCHEMA = {
  type: "OBJECT",
  properties: {
    commentary: listOf({ id: text, line: text }),
    fanChat: listOf({ id: text, name: text, text }),
  },
  required: ["commentary", "fanChat"],
};

// Only ball data goes to the model
const toInput = (ball) => ({
  id: ball.sourceEventId,
  bowler: ball.bowler,
  batter: ball.batter,
  runsByBatter: ball.runs.batter,
  extras: Object.fromEntries(
    Object.entries(ball.extras).filter(([, runs]) => runs > 0),
  ),
  wickets: ball.wickets.map(({ playerOut, kind, fielders }) => ({
    playerOut,
    kind,
    fielders,
  })),
});

// Rejects lines that contradict the delivery
export const isAccurate = (line, ball) => {
  if (typeof line !== "string" || !line.trim() || line.length > 250) {
    return false;
  }
  if (/\bsix\b/i.test(line) && ball.runs.batter !== 6) return false;
  if (/\bfour\b/i.test(line) && ball.runs.total !== 4) return false;

  return ball.wickets.length
    ? /\b(out|wicket|caught|bowled|gone|dismiss\w*)\b/i.test(line)
    : !/\b(wicket|caught|dismiss\w*)\b/i.test(line);
};

// Not AI. Shown only when the model cannot supply a line.
const plainLine = (ball) => {
  const { total } = ball.runs;
  const wicket = ball.wickets.map((w) => ` ${w.playerOut} is out.`).join("");
  return `${ball.bowler} to ${ball.batter}, ${total} run${total === 1 ? "" : "s"}.${wicket}`;
};

export const createCommentator = (hub) => {
  let saved = new Map();
  let loadedCycle = null;
  let pausedUntil = 0;
  // Batches are written one at a time, off the live feed
  let queue = Promise.resolve();

  const sendFanChat = (messages) => {
    for (const { name, text } of messages) {
      hub.broadcast({ type: "chat", simulated: true, name, text });
    }
  };

  const askModel = async (balls, teams) => {
    if (Date.now() < pausedUntil) return null;

    for (let attempt = 1; attempt <= 2; attempt += 1) {
      try {
        return await generateJson({
          apiKey: process.env.COMMENTORY_API_KEY,
          instruction: `${INSTRUCTION}\nThe match is ${teams.join(" vs ")}.`,
          input: balls.map(toInput),
          schema: SCHEMA,
          timeoutMs: 20000,
        });
      } catch (error) {
        console.error(`Commentary unavailable: ${error.message}`);
        if (error.status === 429) {
          pausedUntil = Date.now() + QUOTA_PAUSE_MS;
          return null;
        }
      }
    }
    return null;
  };

  // lines is the saved map of this match, even if the next one has started
  const writeOvers = async (
    { sourceMatchId, teams },
    { matchId, cycleId, innings, over },
    lines,
  ) => {
    // The first over of the batch that ends here
    const from = over - ((over - 1) % OVERS_PER_CALL);
    const balls = await Ball.find({
      matchId,
      cycleId,
      innings,
      over: { $gte: from, $lte: over },
    })
      .sort({ seq: 1 })
      .lean();
    // A saved line may not have reached its ball yet, so both are checked
    const missing = balls.filter(
      (ball) =>
        ball.commentarySource !== "ai" && !lines.has(ball.sourceEventId),
    );
    if (!missing.length) return;

    const reply = await askModel(missing, teams);

    for (const ball of missing) {
      const { sourceEventId } = ball;
      const line = reply?.commentary.find((c) => c.id === sourceEventId)?.line;
      const isAi = isAccurate(line, ball);
      const fanChat = isAi
        ? reply.fanChat
            .filter((c) => c.id === sourceEventId && !hasBlockedWord(c.text))
            .map(({ name, text }) => ({ name, text }))
        : [];
      const commentary = isAi ? line.trim() : plainLine(ball);
      const commentarySource = isAi ? "ai" : "template";

      if (isAi) {
        const entry = { line: commentary, fanChat };
        await Commentary.updateOne(
          { sourceMatchId, sourceEventId },
          entry,
          { upsert: true },
        );
        lines.set(sourceEventId, entry);
      }
      await Ball.updateOne(
        { _id: ball._id },
        { commentary, commentarySource },
      );
      hub.broadcast({
        type: "commentary",
        seq: ball.seq,
        cycleId,
        commentary,
        commentarySource,
      });
      sendFanChat(fanChat);
    }
  };

  // Called for every saved delivery, in order
  const publish = async (item, { ball, match }) => {
    const { sourceMatchId } = match;
    if (loadedCycle !== match.cycleId) {
      const entries = await Commentary.find({ sourceMatchId }).lean();
      saved = new Map(entries.map((entry) => [entry.sourceEventId, entry]));
      loadedCycle = match.cycleId;
    }

    const entry = saved.get(ball.sourceEventId);
    if (entry) {
      ball.commentary = entry.line;
      ball.commentarySource = "ai";
    }
    hub.publish(ball, match);

    if (entry) {
      sendFanChat(entry.fanChat);
      // Stored after sending, so the ball is never held back
      Ball.updateOne(
        { _id: ball._id },
        { commentary: entry.line, commentarySource: "ai" },
      ).catch((error) => console.error(`Commentary save: ${error.message}`));
    }

    const isOverDone = ball.isLegalDelivery && ball.ballInOver === 6;
    const isBatchDone = isOverDone && ball.over % OVERS_PER_CALL === 0;
    if (isBatchDone || item.isLastOfInnings) {
      const lines = saved;
      queue = queue
        .then(() => writeOvers(match, ball, lines))
        .catch((error) => console.error(`Commentary: ${error.message}`));
    }
  };

  // Resolves when the batches queued so far are written
  const idle = () => queue;

  return { publish, idle };
};
