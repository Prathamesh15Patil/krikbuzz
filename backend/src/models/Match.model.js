import mongoose from "mongoose";

const inningsScoreSchema = new mongoose.Schema(
  {
    battingTeam: {
      type: String,
      default: null,
    },
    runs: {
      type: Number,
      default: 0,
      min: 0,
    },
    wickets: {
      type: Number,
      default: 0,
      min: 0,
      max: 10,
    },
    legalBalls: {
      type: Number,
      default: 0,
      min: 0,
    },
    overs: {
      type: String,
      default: "0.0",
    },
    runRate: {
      type: Number,
      default: 0,
      min: 0,
    },
  },
  { _id: false },
);

const matchSchema = new mongoose.Schema(
  {
    code: {
      type: String,
      required: true,
      unique: true,
      default: "demo",
      trim: true,
    },
    sourceMatchId: {
      type: String,
      required: true,
    },
    cycleId: {
      type: String,
      required: true,
    },
    // Its balls are kept, so reconnecting fans can catch up across matches
    previousCycleId: {
      type: String,
      default: null,
    },
    cycleNumber: {
      type: Number,
      default: 1,
      min: 1,
    },
    teams: {
      type: [String],
      validate: {
        validator: (teams) => teams.length === 2,
        message: "A match needs exactly two teams.",
      },
    },
    venue: {
      type: String,
      required: true,
      trim: true,
    },
    status: {
      type: String,
      enum: ["scheduled", "live", "paused", "completed"],
      default: "scheduled",
    },
    currentInnings: {
      type: Number,
      enum: [1, 2],
      default: 1,
    },
    score: {
      innings1: {
        type: inningsScoreSchema,
        default: () => ({}),
      },
      innings2: {
        type: inningsScoreSchema,
        default: () => ({}),
      },
    },
    lastSeq: {
      type: Number,
      default: 0,
      min: 0,
    },
    replayState: {
      inningsIndex: {
        type: Number,
        default: 0,
        min: 0,
      },
      overIndex: {
        type: Number,
        default: 0,
        min: 0,
      },
      deliveryIndex: {
        type: Number,
        default: 0,
        min: 0,
      },
    },
    startedAt: {
      type: Date,
      default: null,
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

const Match = mongoose.model("Match", matchSchema);

export default Match;
