import mongoose from "mongoose";

// One AI summary for each innings of a source match, reused on every replay
const inningsSummarySchema = new mongoose.Schema(
  {
    sourceMatchId: { type: String, required: true },
    innings: { type: Number, required: true, enum: [1, 2] },
    summary: { type: String, required: true },
    highlights: { type: [String], required: true },
  },
  { timestamps: true },
);

inningsSummarySchema.index({ sourceMatchId: 1, innings: 1 }, { unique: true });

const InningsSummary = mongoose.model("InningsSummary", inningsSummarySchema);

export default InningsSummary;
