import mongoose from "mongoose";

const ballSchema = new mongoose.Schema(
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
    seq: {
      type: Number,
      required: true,
      min: 1,
    },
    // Identifies the delivery at its provider, so a resent delivery is not stored twice
    sourceEventId: {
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
    ballInOver: {
      type: Number,
      required: true,
      min: 1,
      max: 6,
    },
    actualDelivery: {
      type: String,
      required: true,
    },
    batter: {
      type: String,
      required: true,
    },
    bowler: {
      type: String,
      required: true,
    },
    nonStriker: {
      type: String,
      required: true,
    },
    runs: {
      batter: {
        type: Number,
        default: 0,
        min: 0,
      },
      extras: {
        type: Number,
        default: 0,
        min: 0,
      },
      total: {
        type: Number,
        default: 0,
        min: 0,
      },
    },
    extras: {
      byes: {
        type: Number,
        default: 0,
        min: 0,
      },
      legbyes: {
        type: Number,
        default: 0,
        min: 0,
      },
      wides: {
        type: Number,
        default: 0,
        min: 0,
      },
      noballs: {
        type: Number,
        default: 0,
        min: 0,
      },
      penalty: {
        type: Number,
        default: 0,
        min: 0,
      },
    },
    wickets: [
      {
        playerOut: {
          type: String,
          required: true,
        },
        kind: {
          type: String,
          required: true,
        },
        fielders: {
          type: [String],
          default: [],
        },
      },
    ],
    isLegalDelivery: {
      type: Boolean,
      required: true,
    },
    // Filled in asynchronously, after the delivery is saved and broadcast
    commentary: {
      type: String,
      default: null,
      trim: true,
    },
    // "template" marks a plain line used when the AI could not supply one
    commentarySource: {
      type: String,
      enum: ["ai", "template", null],
      default: null,
    },
  },
  {
    timestamps: true,
  },
);

// A delivery sequence is unique within a replay cycle. Also serves catch-up reads.
ballSchema.index({ matchId: 1, cycleId: 1, seq: 1 }, { unique: true });

ballSchema.index(
  { matchId: 1, cycleId: 1, sourceEventId: 1 },
  { unique: true },
);

const Ball = mongoose.model("Ball", ballSchema);

export default Ball;
