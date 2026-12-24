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
  },
  {
    timestamps: true,
  },
);

// A delivery sequence must be unique within a match
ballSchema.index({ matchId: 1, seq: 1 }, { unique: true });

// Efficient retrieval of deliveries for a replay cycle
ballSchema.index({ matchId: 1, cycleId: 1, seq: 1 });

const Ball = mongoose.model("Ball", ballSchema);

export default Ball;
