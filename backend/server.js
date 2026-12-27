import app from "./src/app.js";
import connectDb from "./src/db/db.js";
import { runSimulator } from "./src/ingestion/replayScheduler.js";
import { createMatchHub } from "./src/websocket/matchHub.js";
import { createCommentator } from "./src/services/commentary.js";
import { createPredictionRounds } from "./src/services/predictions.js";
import { createInningsSummaries } from "./src/services/inningsSummary.js";
import dotenv from "dotenv";

dotenv.config();

const startServer = async () => {
  try {
    await connectDb();
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message.replace(
            /mongodb(?:\+srv)?:\/\/[^\s]*/gi,
            "[redacted MongoDB URI]",
          )
        : "Unknown MongoDB connection error";
    console.error("Failed to connect to MongoDB:", message);
    process.exitCode = 1;
    return;
  }

  const port = process.env.PORT || 3001;
  const server = app.listen(port, () => {
    console.log(`Server is running on port ${port}`);
  });

  const hub = createMatchHub(server);
  app.locals.hub = hub;
  const commentator = createCommentator(hub);
  const predictions = createPredictionRounds(hub);
  const summaries = createInningsSummaries(hub);
  runSimulator({
    onDelivery: async (item, outcome) => {
      await commentator.publish(item, outcome);
      // Not awaited, so scoring never delays the next ball
      predictions.onDelivery(item, outcome);
      summaries.onDelivery(item, outcome);
    },
  });
};

await startServer();
