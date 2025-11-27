const express = require("express");
const mongoose = require("mongoose");
const dotenv = require("dotenv");
const bcrypt = require("bcrypt");
const path = require("path");

dotenv.config();

const app = express();
app.use(express.json());

// --- MONGODB CONNECTION ---
mongoose
  .connect(process.env.MONGO_URL, { dbName: "noise_monitoring" })
  .then(() => console.log("MongoDB connected"))
  .catch((error) => console.error("MongoDB error:", error));

// --- USER SCHEMA ---
const UserSchema = new mongoose.Schema({
  username: String,
  password: String, // hashed
  role: { type: String, enum: ["systemAdmin", "buildingAdmin"] },
});
// FIXED: async pre-save hook without next()
UserSchema.pre("save", async function () {
  if (this.isModified("password")) {
    this.password = await bcrypt.hash(this.password, 10);
  }
});

const User = mongoose.model("User", UserSchema);

// --- HOUSE SCHEMA ---
const HouseSchema = new mongoose.Schema({
  postal_code: Number, //maybe postal code or undertsandable identifier?
  address: String,
  owner: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
});
const House = mongoose.model("House", HouseSchema);

// --- SOUND LOG SCHEMA ---
const SoundLogSchema = new mongoose.Schema({
  houseId: { type: mongoose.Schema.Types.ObjectId, ref: "House" },
  apt: Number, //room in the hosue, not house number
  adc: Number,
  noise_level: String,
  time: Date,
});
const SoundLog = mongoose.model("SoundLog", SoundLogSchema);

// --- ADC → NOISE LEVEL ---
function detectLevel(adc) {
  if (adc < 100) return "low";
  if (adc < 300) return "medium";
  return "high";
}

// --- IN-MEMORY SESSION TOKENS ---
let sessions = {}; // token: userId
function makeToken() {
  return Math.random().toString(36).substring(2);
}

// --- REGISTER (all buildingAdmin) ---
app.post("/api/register", async (req, res) => {
  const { username, password } = req.body;
  if (!username || !password)
    return res.status(400).json({ error: "Username and password are required" });

  const existing = await User.findOne({ username });
  if (existing) return res.status(400).json({ error: "Username already exists" });

  const user = new User({ username, password, role: "buildingAdmin" });
  await user.save();

  res.json({ status: "OK", user: { id: user._id, username: user.username, role: user.role } });
});

// server.js
app.get("/dashboard", (req, res) => {
  res.sendFile(path.join(__dirname, "UI/index.html"));
});

app.get("/register", (req, res) => {
  res.sendFile(path.join(__dirname, "UI/register.html"));
});

// --- LOGIN ---
app.post("/api/login", async (req, res) => {
  const { username, password } = req.body;
  if (!username || !password) return res.status(400).json({ error: "Username and password required" });

  const user = await User.findOne({ username });
  if (!user) return res.status(401).json({ error: "Invalid credentials" });

  const valid = await bcrypt.compare(password, user.password);
  if (!valid) return res.status(401).json({ error: "Invalid credentials" });

  const token = makeToken();
  sessions[token] = user._id;

  res.json({ token });
});

// --- AUTH MIDDLEWARE ---
function auth(req, res, next) {
  const token = req.headers["authorization"];
  if (!token || !sessions[token]) return res.status(401).json({ error: "Unauthorized" });
  req.userId = sessions[token];
  next();
}

// --- SERVE LOGIN PAGE ---
app.get("/", (req, res) => {
  res.sendFile(path.join(__dirname, "UI/login.html"));
});

// --- RASPBERRY PI SENSOR ---
app.post("/api/sensor", async (req, res) => {
  try {
    const { houseId, adc } = req.body;
    if (!houseId || adc === undefined) return res.status(400).json({ error: "houseId and adc required" });

    const house = await House.findById(houseId);
    if (!house) return res.status(404).json({ error: "House not found" });

    const log = new SoundLog({
      houseId,
      adc: Number(adc),
      noise_level: detectLevel(Number(adc)),
      time: new Date(),
    });

    await log.save();
    res.json({ status: "OK", saved: log });
  } catch (e) {
    console.error("HTTP error:", e);
    res.status(500).json({ error: "Server error" });
  }
});

// --- BULK SENSOR LOGS ---
app.post("/api/sensor/bulk", async (req, res) => {
  try {
    const { postal_code, logs } = req.body;
    if (!postal_code || !logs || !Array.isArray(logs)) {
      return res.status(400).json({ error: "Invalid data" });
    }

    // Find house by postal code
    const house = await House.findOne({ postal_code });
    if (!house) return res.status(404).json({ error: "House not found" });

    // Create all sound logs
    const savedLogs = [];
    for (const log of logs) {
      const sl = new SoundLog({
        houseId: house._id,
        apt: log.apt,
        adc: log.adc,
        noise_level: detectLevel(log.adc),
        time: new Date(log.time)
      });
      await sl.save();
      savedLogs.push(sl);
    }

    res.json({ status: "OK", saved: savedLogs });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: "Server error" });
  }
});

// --- GET LOGS (only user's houses) ---
app.get("/api/logs", auth, async (req, res) => {
  const houses = await House.find({ owner: req.userId });
  const allowedIds = houses.map((h) => h._id);

  const { houseId, level } = req.query;
  let filter = { houseId: { $in: allowedIds } };
  if (houseId) filter.houseId = houseId;
  if (level && ["low", "medium", "high"].includes(level)) filter.noise_level = level;

  const logs = await SoundLog.find(filter).sort({ time: -1 }).populate("houseId");
  res.json(logs);
});

// --- TEST ADD LOG ---
app.post("/api/test/add", async (req, res) => {
  const { houseId, adc, time } = req.body;
  if (!houseId || adc === undefined || !time) return res.status(400).json({ error: "Invalid data" });

  const log = new SoundLog({ houseId, adc: Number(adc), noise_level: detectLevel(Number(adc)), time: new Date(time) });
  await log.save();
  res.json({ status: "OK", saved: log });
});

// --- CLEAR ALL LOGS ---
app.delete("/api/test/clear", async (req, res) => {
  await SoundLog.deleteMany({});
  res.json({ status: "OK", message: "Database cleared" });
});

// --- SERVER START ---
app.listen(3000, () => console.log("Server running on http://localhost:3000"));
