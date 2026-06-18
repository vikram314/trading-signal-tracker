const express = require("express");
const mongoose = require("mongoose");
const cors = require("cors");
const dotenv = require("dotenv");
const axios = require("axios");
const Signal = require("./models/signal");

dotenv.config();

const app = express();
const PORT = process.env.PORT || 5000;

app.use(
  cors({
    origin: process.env.CLIENT_URL || "http://localhost:5173",
  }),
);
app.use(express.json());

mongoose
  .connect(process.env.MONGODB_URI)
  .then(() => console.log("MongoDB connected"))
  .catch((err) => {
    console.error("MongoDB connection error:", err.message);
    process.exit(1);
  });

function validateSignalInput(data) {
  const {
    symbol,
    direction,
    entryPrice,
    stopLoss,
    targetPrice,
    entryTime,
    expiryTime,
  } = data;

  if (
    !symbol ||
    !direction ||
    entryPrice === undefined ||
    stopLoss === undefined ||
    targetPrice === undefined ||
    !entryTime ||
    !expiryTime
  ) {
    return "All fields are required";
  }

  if (!["BUY", "SELL"].includes(direction)) {
    return "Direction must be BUY or SELL";
  }

  const entry = Number(entryPrice);
  const stop = Number(stopLoss);
  const target = Number(targetPrice);

  if (
    Number.isNaN(entry) ||
    Number.isNaN(stop) ||
    Number.isNaN(target) ||
    entry <= 0 ||
    stop <= 0 ||
    target <= 0
  ) {
    return "Prices must be valid positive numbers";
  }

  const entryDate = new Date(entryTime);
  const expiryDate = new Date(expiryTime);
  const now = new Date();

  if (Number.isNaN(entryDate.getTime()) || Number.isNaN(expiryDate.getTime())) {
    return "Invalid entry or expiry date";
  }

  if (expiryDate <= entryDate) {
    return "Expiry time must be after entry time";
  }

  if (entryDate < now) {
    return "Entry time cannot be in the past";
  }

  if (direction === "BUY") {
    if (!(stop < entry)) {
      return "For BUY, stop loss must be less than entry price";
    }
    if (!(target > entry)) {
      return "For BUY, target price must be greater than entry price";
    }
  }

  if (direction === "SELL") {
    if (!(stop > entry)) {
      return "For SELL, stop loss must be greater than entry price";
    }
    if (!(target < entry)) {
      return "For SELL, target price must be less than entry price";
    }
  }

  return null;
}

async function getLivePrice(symbol) {
  const url = `https://api.binance.com/api/v3/ticker/price?symbol=${symbol}`;
  const response = await axios.get(url);
  return Number(response.data.price);
}

function calculateRoi(direction, entryPrice, currentPrice) {
  let roi = 0;

  if (direction === "BUY") {
    roi = ((currentPrice - entryPrice) / entryPrice) * 100;
  } else {
    roi = ((entryPrice - currentPrice) / entryPrice) * 100;
  }

  return Number(roi.toFixed(2));
}

function calculateStatus(signal, currentPrice) {
  const now = new Date();

  if (signal.status !== "OPEN") {
    return {
      status: signal.status,
      realizedRoi: signal.realizedRoi,
    };
  }

  if (now > new Date(signal.expiryTime)) {
    return {
      status: "EXPIRED",
      realizedRoi: calculateRoi(
        signal.direction,
        signal.entryPrice,
        currentPrice,
      ),
    };
  }

  if (signal.direction === "BUY") {
    if (currentPrice >= signal.targetPrice) {
      return {
        status: "TARGET_HIT",
        realizedRoi: calculateRoi(
          signal.direction,
          signal.entryPrice,
          currentPrice,
        ),
      };
    }

    if (currentPrice <= signal.stopLoss) {
      return {
        status: "STOPLOSS_HIT",
        realizedRoi: calculateRoi(
          signal.direction,
          signal.entryPrice,
          currentPrice,
        ),
      };
    }
  }

  if (signal.direction === "SELL") {
    if (currentPrice <= signal.targetPrice) {
      return {
        status: "TARGET_HIT",
        realizedRoi: calculateRoi(
          signal.direction,
          signal.entryPrice,
          currentPrice,
        ),
      };
    }

    if (currentPrice >= signal.stopLoss) {
      return {
        status: "STOPLOSS_HIT",
        realizedRoi: calculateRoi(
          signal.direction,
          signal.entryPrice,
          currentPrice,
        ),
      };
    }
  }

  return {
    status: "OPEN",
    realizedRoi: null,
  };
}

async function enrichSignal(signalDoc) {
  const signal = signalDoc.toObject();

  try {
    const currentPrice = await getLivePrice(signal.symbol);
    const result = calculateStatus(signal, currentPrice);

    if (signal.status === "OPEN" && result.status !== "OPEN") {
      await Signal.findByIdAndUpdate(signal._id, {
        status: result.status,
        realizedRoi: result.realizedRoi,
      });
      signal.status = result.status;
      signal.realizedRoi = result.realizedRoi;
    }

    return {
      ...signal,
      currentPrice: Number(currentPrice.toFixed(2)),
      roi:
        signal.status === "OPEN"
          ? calculateRoi(signal.direction, signal.entryPrice, currentPrice)
          : signal.realizedRoi,
      timeRemainingMs:
        signal.status === "OPEN"
          ? Math.max(new Date(signal.expiryTime).getTime() - Date.now(), 0)
          : 0,
    };
  } catch (error) {
    return {
      ...signal,
      currentPrice: null,
      roi: signal.realizedRoi,
      timeRemainingMs:
        signal.status === "OPEN"
          ? Math.max(new Date(signal.expiryTime).getTime() - Date.now(), 0)
          : 0,
      priceError: "Failed to fetch live price",
    };
  }
}

app.get("/", (req, res) => {
  res.json({ message: "Trading Signal Tracker API running" });
});

app.post("/api/signals", async (req, res) => {
  try {
    const error = validateSignalInput(req.body);

    if (error) {
      return res.status(400).json({ message: error });
    }

    const newSignal = await Signal.create({
      symbol: req.body.symbol,
      direction: req.body.direction,
      entryPrice: Number(req.body.entryPrice),
      stopLoss: Number(req.body.stopLoss),
      targetPrice: Number(req.body.targetPrice),
      entryTime: new Date(req.body.entryTime),
      expiryTime: new Date(req.body.expiryTime),
    });

    res.status(201).json(newSignal);
  } catch (error) {
    console.error("CREATE SIGNAL ERROR:", error);

    res.status(500).json({
      message: error.message,
    });
  }
});

app.get("/api/signals", async (req, res) => {
  try {
    const signals = await Signal.find().sort({ createdAt: -1 });
    const enrichedSignals = await Promise.all(signals.map(enrichSignal));
    res.json(enrichedSignals);
  } catch (error) {
    res.status(500).json({ message: "Server error while fetching signals" });
  }
});

app.get("/api/signals/:id", async (req, res) => {
  try {
    const signal = await Signal.findById(req.params.id);

    if (!signal) {
      return res.status(404).json({ message: "Signal not found" });
    }

    const enrichedSignal = await enrichSignal(signal);
    res.json(enrichedSignal);
  } catch (error) {
    res.status(500).json({ message: "Server error while fetching signal" });
  }
});

app.get("/api/signals/:id/status", async (req, res) => {
  try {
    const signal = await Signal.findById(req.params.id);

    if (!signal) {
      return res.status(404).json({ message: "Signal not found" });
    }

    const enrichedSignal = await enrichSignal(signal);

    res.json({
      id: enrichedSignal._id,
      symbol: enrichedSignal.symbol,
      status: enrichedSignal.status,
      currentPrice: enrichedSignal.currentPrice,
      roi: enrichedSignal.roi,
      timeRemainingMs: enrichedSignal.timeRemainingMs,
    });
  } catch (error) {
    res.status(500).json({ message: "Server error while fetching status" });
  }
});

app.delete("/api/signals/:id", async (req, res) => {
  try {
    const deleted = await Signal.findByIdAndDelete(req.params.id);

    if (!deleted) {
      return res.status(404).json({ message: "Signal not found" });
    }

    res.json({ message: "Signal deleted successfully" });
  } catch (error) {
    res.status(500).json({ message: "Server error while deleting signal" });
  }
});

app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});
