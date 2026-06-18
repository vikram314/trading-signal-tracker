import React from "react";
import { useEffect, useState } from "react";

const API_BASE = "http://localhost:5000";

const initialForm = {
  symbol: "",
  direction: "BUY",
  entryPrice: "",
  stopLoss: "",
  targetPrice: "",
  entryTime: "",
  expiryTime: "",
};

function formatTimeRemaining(ms) {
  if (!ms || ms <= 0) return "Expired";

  const totalSeconds = Math.floor(ms / 1000);
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  return `${days}d ${hours}h ${minutes}m ${seconds}s`;
}

function App() {
  const [form, setForm] = useState(initialForm);
  const [signals, setSignals] = useState([]);
  const [error, setError] = useState("");
  const [submitError, setSubmitError] = useState("");
  const [loading, setLoading] = useState(false);

  async function fetchSignals() {
    try {
      const res = await fetch(`${API_BASE}/api/signals`);
      const data = await res.json();
      setSignals(data);
    } catch (err) {
      setError("Failed to load signals");
    }
  }

  useEffect(() => {
    fetchSignals();

    const interval = setInterval(() => {
      fetchSignals();
    }, 15000);

    return () => clearInterval(interval);
  }, []);

  function validateForm() {
    const entry = Number(form.entryPrice);
    const stop = Number(form.stopLoss);
    const target = Number(form.targetPrice);
    const entryDate = new Date(form.entryTime);
    const expiryDate = new Date(form.expiryTime);
    const now = new Date();

    if (
      !form.symbol ||
      !form.direction ||
      !form.entryPrice ||
      !form.stopLoss ||
      !form.targetPrice ||
      !form.entryTime ||
      !form.expiryTime
    ) {
      return "All fields are required";
    }

    if (entry <= 0 || stop <= 0 || target <= 0) {
      return "Prices must be positive numbers";
    }

    if (expiryDate <= entryDate) {
      return "Expiry time must be after entry time";
    }

    if (entryDate < now) {
      return "Entry time cannot be in the past";
    }

    if (form.direction === "BUY") {
      if (!(stop < entry))
        return "For BUY, stop loss must be less than entry price";
      if (!(target > entry))
        return "For BUY, target price must be greater than entry price";
    }

    if (form.direction === "SELL") {
      if (!(stop > entry))
        return "For SELL, stop loss must be greater than entry price";
      if (!(target < entry))
        return "For SELL, target price must be less than entry price";
    }

    return "";
  }

  function handleChange(e) {
    const { name, value } = e.target;
    setForm((prev) => ({
      ...prev,
      [name]: name === "symbol" ? value.toUpperCase() : value,
    }));
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setSubmitError("");

    const validationError = validateForm();
    if (validationError) {
      setSubmitError(validationError);
      return;
    }

    try {
      setLoading(true);

      const res = await fetch(`${API_BASE}/api/signals`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });

      const data = await res.json();

      if (!res.ok) {
        setSubmitError(data.message || "Failed to create signal");
        return;
      }

      setForm(initialForm);
      fetchSignals();
    } catch (err) {
      setSubmitError("Server error while creating signal");
    } finally {
      setLoading(false);
    }
  }

  async function handleDelete(id) {
    try {
      await fetch(`${API_BASE}/api/signals/${id}`, {
        method: "DELETE",
      });
      fetchSignals();
    } catch (err) {
      setError("Failed to delete signal");
    }
  }

  return (
    <div className="container">
      <h1>Trading Signal Tracker</h1>

      <section className="card">
        <h2>Create Signal</h2>

        <form onSubmit={handleSubmit} className="form">
          <input
            name="symbol"
            placeholder="Trading Pair (e.g. BTCUSDT)"
            value={form.symbol}
            onChange={handleChange}
          />

          <select
            name="direction"
            value={form.direction}
            onChange={handleChange}
          >
            <option value="BUY">BUY</option>
            <option value="SELL">SELL</option>
          </select>

          <input
            name="entryPrice"
            type="number"
            step="0.0001"
            placeholder="Entry Price"
            value={form.entryPrice}
            onChange={handleChange}
          />

          <input
            name="stopLoss"
            type="number"
            step="0.0001"
            placeholder="Stop Loss"
            value={form.stopLoss}
            onChange={handleChange}
          />

          <input
            name="targetPrice"
            type="number"
            step="0.0001"
            placeholder="Target Price"
            value={form.targetPrice}
            onChange={handleChange}
          />

          <label>
            Entry Time
            <input
              name="entryTime"
              type="datetime-local"
              value={form.entryTime}
              onChange={handleChange}
            />
          </label>

          <label>
            Expiry Time
            <input
              name="expiryTime"
              type="datetime-local"
              value={form.expiryTime}
              onChange={handleChange}
            />
          </label>

          <button type="submit" disabled={loading}>
            {loading ? "Creating..." : "Create Signal"}
          </button>
        </form>

        {submitError && <p className="error">{submitError}</p>}
      </section>

      <section className="card">
        <h2>Signal Dashboard</h2>
        <p className="refresh-note">Auto-refreshes every 15 seconds</p>
        {error && <p className="error">{error}</p>}

        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Symbol</th>
                <th>Direction</th>
                <th>Entry</th>
                <th>Target</th>
                <th>Stop Loss</th>
                <th>Current Price</th>
                <th>Status</th>
                <th>ROI %</th>
                <th>Time Remaining</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {signals.length === 0 ? (
                <tr>
                  <td colSpan="10">No signals found</td>
                </tr>
              ) : (
                signals.map((signal) => (
                  <tr key={signal._id}>
                    <td>{signal.symbol}</td>
                    <td>{signal.direction}</td>
                    <td>{signal.entryPrice}</td>
                    <td>{signal.targetPrice}</td>
                    <td>{signal.stopLoss}</td>
                    <td>
                      {signal.currentPrice !== null
                        ? signal.currentPrice
                        : "N/A"}
                    </td>
                    <td>{signal.status}</td>
                    <td>
                      {signal.roi !== null && signal.roi !== undefined
                        ? signal.roi.toFixed(2)
                        : "N/A"}
                    </td>
                    <td>{formatTimeRemaining(signal.timeRemainingMs)}</td>
                    <td>
                      <button
                        className="delete-btn"
                        onClick={() => handleDelete(signal._id)}
                      >
                        Delete
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

export default App;
