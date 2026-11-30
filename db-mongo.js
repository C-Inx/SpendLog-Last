const { MongoClient, ObjectId } = require("mongodb");

const URI = process.env.MONGODB_URI || "mongodb+srv://francisgabrielgarciacatcollege_db_user:12345@cluster0.1xcxyag.mongodb.net/spendlog";
let client = null;
let db = null;

let connecting = null;

async function connect() {
  // Already connected and db is ready.
  if (db) return db;

  // If a connect attempt is already in flight, reuse it.
  if (connecting) return connecting;

  connecting = (async () => {
    try {
      if (!client) {
        client = new MongoClient(URI, {
          maxPoolSize: 10,
          serverSelectionTimeoutMS: 10000,
          socketTimeoutMS: 45000,
          connectTimeoutMS: 10000,
          tls: true,
        });
      }
      await client.connect();
      db = client.db("spendlog");
      return db;
    } catch (e) {
      // Reset so the next request retries a clean connection.
      try {
        if (client) await client.close();
      } catch (_) {
        /* ignore close errors */
      }
      client = null;
      db = null;
      throw e;
    } finally {
      connecting = null;
    }
  })();

  return connecting;
}

// Helper to wrap operations with better error messages
async function withDb(operation) {
  try {
    return await operation();
  } catch (e) {
    if (e.name === 'MongoServerSelectionError' || e.message.includes('ECONNREFUSED') || e.message.includes('ENOTFOUND')) {
      throw new Error(`MongoDB connection failed. Check MONGODB_URI is set correctly in Render environment variables. Original: ${e.message}`);
    }
    if (e.name === 'MongoAuthenticationError') {
      throw new Error(`MongoDB authentication failed. Check username/password in MONGODB_URI. Original: ${e.message}`);
    }
    throw e;
  }
}

let indexCreated = false;
async function ensureIndex() {
  if (indexCreated) return;
  const d = await connect();
  await d.collection("expenses").createIndex({ date: 1 });
  indexCreated = true;
}

async function listExpenses(start, end) {
  return withDb(async () => {
    await ensureIndex();
    const d = await connect();
    const filter = {};
    if (start) filter.date = { ...filter.date, $gte: start };
    if (end) {
      if (!filter.date) filter.date = {};
      filter.date.$lte = end;
    }
    const rows = await d.collection("expenses").find(filter).sort({ date: -1, _id: -1 }).toArray();
    return rows.map((r) => ({
      id: r._id.toString(),
      date: r.date,
      description: r.description,
      category: r.category,
      amount: r.amount_cents / 100,
    }));
  });
}

async function addExpense({ date, description, category, amountCents }) {
  return withDb(async () => {
    await ensureIndex();
    const d = await connect();
    const result = await d.collection("expenses").insertOne({
      date,
      description,
      category,
      amount_cents: amountCents,
    });
    return result.insertedId.toString();
  });
}

async function deleteExpense(id) {
  return withDb(async () => {
    await ensureIndex();
    const d = await connect();
    try {
      const result = await d.collection("expenses").deleteOne({ _id: new ObjectId(id) });
      return result.deletedCount > 0;
    } catch (e) {
      return false;
    }
  });
}

async function reports(start, end) {
  return withDb(async () => {
    await ensureIndex();
    const d = await connect();
    const filter = {};
    if (start) filter.date = { ...filter.date, $gte: start };
    if (end) {
      if (!filter.date) filter.date = {};
      filter.date.$lte = end;
    }

    const categoryRows = await d.collection("expenses").aggregate([
      { $match: filter },
      { $group: { _id: { $toLower: "$category" }, totalCents: { $sum: "$amount_cents" }, label: { $first: "$category" } } },
      { $sort: { totalCents: -1 } }
    ]).toArray();

    const dailyRows = await d.collection("expenses").aggregate([
      { $match: filter },
      { $group: { _id: "$date", totalCents: { $sum: "$amount_cents" } } },
      { $sort: { _id: 1 } }
    ]).toArray();

    const monthlyRows = await d.collection("expenses").aggregate([
      { $match: filter },
      { $group: { _id: { $substr: ["$date", 0, 7] }, totalCents: { $sum: "$amount_cents" } } },
      { $sort: { _id: 1 } }
    ]).toArray();

    const grand = await d.collection("expenses").aggregate([
      { $match: filter },
      { $group: { _id: null, totalCents: { $sum: "$amount_cents" } } }
    ]).toArray();

    return {
      category: categoryRows.map(r => ({ label: r.label, total: r.totalCents / 100 })),
      daily: dailyRows.map(r => ({ label: r._id, total: r.totalCents / 100 })),
      monthly: monthlyRows.map(r => ({ label: r._id, total: r.totalCents / 100 })),
      grandTotal: grand.length ? grand[0].totalCents / 100 : 0
    };
  });
}

async function categories() {
  return withDb(async () => {
    await ensureIndex();
    const d = await connect();
    const rows = await d.collection("expenses").aggregate([
      { $group: { _id: { $toLower: "$category" } } },
      { $sort: { _id: 1 } }
    ]).toArray();
    return rows.map(r => r._id);
  });
}

module.exports = { listExpenses, addExpense, deleteExpense, reports, categories };