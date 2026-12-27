import mongoose from "mongoose";

// AI lines for one source delivery. Not tied to a replay cycle, so each
// delivery is generated once and reused when the match is replayed.
const commentarySchema = new mongoose.Schema(
  {
    sourceMatchId: {
      type: String,
      required: true,
    },
    sourceEventId: {
      type: String,
      required: true,
    },
    line: {
      type: String,
      required: true,
    },
    // Simulated crowd messages that react to this delivery
    fanChat: [{ _id: false, name: String, text: String }],
  },
  {
    timestamps: true,
  },
);

commentarySchema.index(
  { sourceMatchId: 1, sourceEventId: 1 },
  { unique: true },
);

const Commentary = mongoose.model("Commentary", commentarySchema);

export default Commentary;
