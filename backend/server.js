import app from "./src/app.js";
import connectDb from "./src/db/db.js";
import { runSimulator } from "./src/ingestion/replayScheduler.js";
import { createMatchHub } from "./src/websocket/matchHub.js";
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
  runSimulator({
    onDelivery: (_item, { ball, match }) => hub.publish(ball, match),
  });
};

await startServer();
