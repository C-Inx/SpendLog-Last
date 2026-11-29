// db.js - Database layer using better-sqlite3.
const Database = require("better-sqlite3");
const path = require("path");
const fs = require("fs");

// Determine database path - use TMP_DIR on serverless platforms (Vercel), data/ on Render
const isServerless = process.env.VERCEL_ENV !== undefined;
const dbDir = isServerless
  ? process.env.TMP_DIR || '/tmp'
  : path.join(__dirname, "data");

// Ensure database directory exists
if (!fs.existsSync(dbDir)) {
  fs.mkdirSync(dbDir, { recursive: true });
}

const dbPath = path.join(dbDir, "spendlog.db");
const db = new Database(dbPath);

// Create table if not exists
db.exec(`
  CREATE TABLE IF NOT EXISTS expenses (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    date TEXT NOT NULL,
    description TEXT NOT NULL,
    category TEXT NOT NULL,
    amountCents INTEGER NOT NULL,
    createdAt TEXT DEFAULT CURRENT_TIMESTAMP
  );
`);

// Database functions
function listExpenses(startDate, endDate) {
  let sql = "SELECT * FROM expenses";
  const params = [];
  if (startDate && endDate) {
    sql += " WHERE date BETWEEN ? AND ?";
    params.push(startDate, endDate);
  } else if (startDate) {
    sql += " WHERE date >= ?";
    params.push(startDate);
  } else if (endDate) {
    sql += " WHERE date <= ?";
    params.push(endDate);
  }
  sql += " ORDER BY date DESC, id DESC";
  return db.prepare(sql).all(params);
}

function addExpense({ date, description, category, amountCents }) {
  const info = db.prepare(
    "INSERT INTO expenses (date, description, category, amountCents) VALUES (?, ?, ?, ?)"
  ).run(date, description, category, amountCents);
  return info.lastInsertRowid;
}

function deleteExpense(id) {
  const info = db.prepare("DELETE FROM expenses WHERE id = ?").run(id);
  return info.changes > 0;
}

function categories() {
  return db.prepare("SELECT DISTINCT category FROM expenses ORDER BY category").all();
}

function reports(startDate, endDate) {
  const sql = `
    SELECT category, SUM(amountCents) as totalCents
    FROM expenses
    WHERE date BETWEEN ? AND ?
    GROUP BY category
    ORDER BY totalCents DESC
  `;
  return db.prepare(sql).all(startDate, endDate);
}

module.exports = { db, listExpenses, addExpense, deleteExpense, categories, reports };
