const express = require("express");
const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const crypto = require("crypto");

// Without JWT_SECRET set, users must log in again after each restart
const SECRET = process.env.JWT_SECRET || crypto.randomBytes(32).toString("hex");

const app = express();
app.use(express.json());
app.use(express.static("public")); // frontend files

const User = mongoose.model("User", new mongoose.Schema({
  email: { type: String, required: true, unique: true },
  password: { type: String, required: true }
}));

const Transaction = mongoose.model("Transaction", new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  text: { type: String, required: true, trim: true },
  amount: { type: Number, required: true },
  category: { type: String, default: "Other" }
}, { timestamps: true }));

function credentials(body = {}) {
  const { email, password } = body;
  if (typeof email !== "string" || typeof password !== "string") return null;
  return { email: email.trim().toLowerCase(), password };
}
const token = user => jwt.sign({ id: user.id }, SECRET, { expiresIn: "7d" });

app.post("/api/signup", async (req, res) => {
  const c = credentials(req.body);
  if (!c || !c.email.includes("@") || c.password.length < 8) {
    return res.status(400).json({ error: "Enter a valid email and a password of 8+ characters" });
  }
  try {
    const user = await User.create({ email: c.email, password: await bcrypt.hash(c.password, 10) });
    res.status(201).json({ token: token(user) });
  } catch (err) {
    if (err.code === 11000) return res.status(409).json({ error: "Email already registered" });
    throw err;
  }
});

app.post("/api/login", async (req, res) => {
  const c = credentials(req.body);
  const user = c && await User.findOne({ email: c.email });
  if (!user || !(await bcrypt.compare(c.password, user.password))) {
    return res.status(401).json({ error: "Wrong email or password" });
  }
  res.json({ token: token(user) });
});

// Every transaction route below needs a valid token
app.use("/api/transactions", (req, res, next) => {
  try {
    req.userId = jwt.verify((req.headers.authorization || "").split(" ")[1], SECRET).id;
    next();
  } catch {
    res.status(401).json({ error: "Please log in" });
  }
});

app.get("/api/transactions", async (req, res) => {
  res.json(await Transaction.find({ user: req.userId }).sort({ createdAt: 1 }));
});

app.post("/api/transactions", async (req, res) => {
  try {
    const { text, amount, category } = req.body || {};
    res.status(201).json(await Transaction.create({ user: req.userId, text, amount, category }));
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.delete("/api/transactions/:id", async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(400).json({ error: "Invalid id" });
  }
  const found = await Transaction.findOneAndDelete({ _id: req.params.id, user: req.userId });
  res.status(found ? 204 : 404).end();
});

const url = process.env.MONGO_URL || "mongodb://127.0.0.1:27017/expenses";
mongoose.connect(url)
  .then(() => app.listen(5000, "127.0.0.1", () => console.log("http://127.0.0.1:5000")))
  .catch(err => console.error("MongoDB connection failed:", err.message));