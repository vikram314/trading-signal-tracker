const mongoose = require("mongoose");

const signalSchema = new mongoose.Schema(
  {
    symbol: {
      type: String,
      required: true,
      uppercase: true,
      trim: true,
    },
    direction: {
      type: String,
      required: true,
      enum: ["BUY", "SELL"],
    },
    entryPrice: {
      type: Number,
      required: true,
    },
    stopLoss: {
      type: Number,
      required: true,
    },
    targetPrice: {
      type: Number,
      required: true,
    },
    entryTime: {
      type: Date,
      required: true,
    },
    expiryTime: {
      type: Date,
      required: true,
    },
    status: {
      type: String,
      enum: ["OPEN", "TARGET_HIT", "STOPLOSS_HIT", "EXPIRED"],
      default: "OPEN",
    },
    realizedRoi: {
      type: Number,
      default: null,
    },
  },
  {
    timestamps: { createdAt: "createdAt", updatedAt: "updatedAt" },
  },
);

module.exports = mongoose.model("Signal", signalSchema);
