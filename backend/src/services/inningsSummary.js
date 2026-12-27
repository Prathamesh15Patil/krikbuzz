import Ball from "../models/Ball.model.js";
import InningsSummary from "../models/InningsSummary.model.js";
import { isGrounded } from "./ask.js";
import { buildFactSheet } from "./factSheet.js";
import { generateJson } from "./gemini.js";

const INSTRUCTION = `You summarise one innings of a cricket match for fans.
The input holds the facts and is the only source of truth.
Return a summary of at most 2 sentences and exactly 3 highlights, each one short sentence.
Copy numbers exactly, write them as digits and do not calculate new ones.`;

const SCHEMA = {
  type: "OBJECT",
  properties: {
    summary: { type: "STRING" },
    highlights: { type: "ARRAY", items: { type: "STRING" } },
  },
  required: ["summary", "highlights"],
};

// Returns null unless the model gives a summary whose numbers are all real
export const summarise = async (facts) => {
  for (let attempt = 1; attempt <= 2; attempt += 1) {
    try {
      const { summary, highlights } = await generateJson({
        apiKey: process.env.ASK_API_KEY,
        instruction: INSTRUCTION,
        input: facts,
        schema: SCHEMA,
        timeoutMs: 15000,
      });
      const text = [summary, ...highlights].join(" ");
      if (summary && highlights.length === 3 && isGrounded(text, facts)) {
        return { summary, highlights };
      }
      console.error("Innings summary rejected");
    } catch (error) {
      console.error(`Innings summary unavailable: ${error.message}`);
    }
  }
  return null;
};

export const createInningsSummaries = (hub) => {
  let queue = Promise.resolve();

  const write = async (match, innings) => {
    const key = { sourceMatchId: match.sourceMatchId, innings };
    let saved = await InningsSummary.findOne(key).lean();

    if (!saved) {
      const balls = await Ball.find({
        matchId: match._id,
        cycleId: match.cycleId,
        innings,
      })
        .sort({ seq: 1 })
        .lean();
      const sheet = buildFactSheet(match, balls);
      const reply = await summarise({
        teams: sheet.teams,
        ...sheet.innings[0],
      });
      if (!reply) return;
      saved = { ...key, ...reply };
      await InningsSummary.updateOne(key, saved, { upsert: true });
    }

    const score = match.score[`innings${innings}`];
    hub.broadcast({
      type: "summary",
      innings,
      battingTeam: score.battingTeam,
      score: `${score.runs}/${score.wickets} (${score.overs})`,
      summary: saved.summary,
      highlights: saved.highlights,
    });
  };

  // Runs off the live feed, so it never delays a ball
  const onDelivery = (item, { ball, match }) => {
    if (!item.isLastOfInnings) return;
    queue = queue
      .then(() => write(match, ball.innings))
      .catch((error) => console.error(`Innings summary: ${error.message}`));
  };

  // Resolves when the summaries queued so far are sent
  const idle = () => queue;

  return { onDelivery, idle };
};
