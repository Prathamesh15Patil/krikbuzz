import mongoose from "mongoose";

const predictionRoundSchema = new mongoose.Schema(
  {
    matchId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Match",
      required: true,
    },
    cycleId: {
      type: String,
      required: true,
    },
    innings: {
      type: Number,
      required: true,
      enum: [1, 2],
    },
    over: {
      type: Number,
      required: true,
      min: 1,
      max: 20,
    },
    status: {
      type: String,
      enum: ["open", "locked", "completed"],
      default: "open",
    },
    opensAt: {
      type: Date,
      required: true,
    },
    locksAt: {
      type: Date,
      required: true,
    },
    actualRuns: {
      type: Number,
      default: null,
      min: 0,
    },
    completedAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
  },
);

// Only one prediction round per over in a replay cycle
predictionRoundSchema.index(
  { cycleId: 1, innings: 1, over: 1 },
  { unique: true },
);

const PredictionRound = mongoose.model(
  "PredictionRound",
  predictionRoundSchema,
);

export default PredictionRound;
