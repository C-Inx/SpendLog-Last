// db.js - Database layer using better-sqlite3.
const Database = require("better-sqlite3");
const path = require("path");
const fs = require("fs");

// Use /tmp for SQLite database on Vercel (writable) and Render (fallback to data/)
const dbPath = process.env.SQLITE_DB_PATH || path.join(
  process.env.TMP_DIR || '/tmp',
  'spendlog.db'
);
const dbDir = path.dirname(dbPath);
if (!fs.existsSync(dbDir)) {
  fs.mkdirSync(dbDir, { recursive: true });
}

// Open (or create) the SQLite database file.
const db = new Database(dbPath);

// Create table if not exists.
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

// List expenses with optional date range filtering.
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

// Add a new expense.
function addExpense({ date, description, category, amountCents }) {
  const info = db.prepare(
    "INSERT INTO expenses (date, description, category, amountCents) VALUES (?, ?, ?, ?)"
  ).run(date, description, category, amountCents);
  return info.lastInsertRowid;
}

// Delete an expense by ID.
function deleteExpense(id) {
  const info = db.prepare("DELETE FROM expenses WHERE id = ?").run(id);
  return info.changes > 0;
}

// Get all unique categories.
function categories() {
  return db.prepare("SELECT DISTINCT category FROM expenses ORDER BY category").all();
}

// Report summary by category.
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
