// server.js - Express backend API for Render (CORS enabled for Vercel)
const express = require("express");
const path = require("path");
const db = require("./db-mongo");

const app = express();
app.use(express.json());

// Serve static files from public directory
app.use(express.static(path.join(__dirname, "public")));

// Global error handler to return JSON instead of HTML for 500 errors
app.use((err, req, res, next) => {
  console.error("Server error:", err);
  if (!res.headersSent) {
    res.status(500).json({ error: "Internal server error", detail: err.message });
  }
});

// CORS so your Vercel frontend can call this Render backend API.
app.use("/api", (req, res, next) => {
  let origin = process.env.CORS_ORIGIN || "*";
  if (origin !== "*") {
    origin = origin.replace(/\/$/, "");
  }
  res.set("Access-Control-Allow-Origin", origin);
  res.set("Access-Control-Allow-Methods", "GET,POST,DELETE,OPTIONS");
  res.set("Access-Control-Allow-Headers", "Content-Type");
  if (req.method === "OPTIONS") return res.sendStatus(204);
  next();
});

// Lightweight health check for UptimeRobot (keeps the Render free instance awake).
app.get("/health", (req, res) => res.json({ ok: true }));

// ---------- validation helpers ----------
function isValidDate(s) {
  if (typeof s !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(s + "T00:00:00Z");
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}
const clean = (s) =>
  String(s ?? "")
    .trim()
    .replace(/\s+/g, " ");

function readRange(query) {
  const start = query.start || "";
  const end = query.end || "";
  if (start && !isValidDate(start)) return { error: "Invalid start date." };
  if (end && !isValidDate(end)) return { error: "Invalid end date." };
  if (start && end && start > end)
    return { error: "Start date must not be after end date." };
  return { start, end };
}

// ---------- routes ----------
app.get("/api/expenses", async (req, res) => {
  const r = readRange(req.query);
  if (r.error) return res.status(400).json({ error: r.error });
  res.json(await db.listExpenses(r.start, r.end));
});

app.post("/api/expenses", async (req, res) => {
  const date = clean(req.body?.date);
  const description = clean(req.body?.description);
  const category = clean(req.body?.category);
  const amount = Number(req.body?.amount);

  if (!isValidDate(date))
    return res.status(400).json({ error: "Enter a valid date." });
  if (!description || description.length > 200)
    return res
      .status(400)
      .json({ error: "Description is required (max 200 characters)." });
  if (!category || category.length > 50)
    return res
      .status(400)
      .json({ error: "Category is required (max 50 characters)." });
  if (!Number.isFinite(amount) || amount <= 0 || amount > 1e9)
    return res
      .status(400)
      .json({ error: "Amount must be a number greater than 0." });

  const amountCents = Math.round(amount * 100);
  const id = await db.addExpense({ date, description, category, amountCents });
  res.status(201).json({ id });
});

app.delete("/api/expenses/:id", async (req, res) => {
  const ok = await db.deleteExpense(req.params.id);
  res.status(ok ? 200 : 404).json({ ok });
});

app.get("/api/reports", async (req, res) => {
  const r = readRange(req.query);
  if (r.error) return res.status(400).json({ error: r.error });
  res.json(await db.reports(r.start, r.end));
});

app.get("/api/categories", async (req, res) => res.json(await db.categories()));

module.exports = app;

if (require.main === module) {
  const port = process.env.PORT || 3000;
  app.listen(port, () =>
    console.log(`SpendLog API running on http://localhost:${port}`),
  );
}