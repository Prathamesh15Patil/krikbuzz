import mongoose from "mongoose";

const predictionSchema = new mongoose.Schema(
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
    roundId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "PredictionRound",
      required: true,
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    bucket: {
      type: String,
      enum: ["0-5", "6-10", "11+"],
      required: true,
    },
    pointsAwarded: {
      type: Number,
      default: 0,
      min: 0,
    },
    scoredAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
  },
);

// One prediction per fan per round
predictionSchema.index({ userId: 1, roundId: 1 }, { unique: true });

// Scoring looks up every prediction for a round
predictionSchema.index({ roundId: 1 });

// Efficient leaderboard aggregation
predictionSchema.index({ cycleId: 1, userId: 1 });

const Prediction = mongoose.model("Prediction", predictionSchema);

export default Prediction;
