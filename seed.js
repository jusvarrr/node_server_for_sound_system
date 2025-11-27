// seed.js
const mongoose = require("mongoose");
const bcrypt = require("bcrypt");
require("dotenv").config();

const MONGO_URL = process.env.MONGO_URL || "mongodb://localhost:27017/noise_monitoring";

// --- SCHEMAS ---
const UserSchema = new mongoose.Schema({
  username: String,
  password: String,
  role: { type: String, enum: ["systemAdmin", "buildingAdmin"] },
});
UserSchema.pre("save", async function () {
  if (this.isModified("password")) {
    this.password = await bcrypt.hash(this.password, 10);
  }
});
const User = mongoose.model("User", UserSchema);

const HouseSchema = new mongoose.Schema({
  postal_code: Number,
  address: String,
  owner: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
});
const House = mongoose.model("House", HouseSchema);

const SoundLogSchema = new mongoose.Schema({
  houseId: { type: mongoose.Schema.Types.ObjectId, ref: "House" },
  apt: Number,
  adc: Number,
  noise_level: String,
  time: Date,
});
const SoundLog = mongoose.model("SoundLog", SoundLogSchema);

// --- UTILS ---
function detectLevel(adc) {
  if (adc < 200) return "low";
  if (adc < 600) return "medium";
  return "high";
}

async function seed() {
  try {
    await mongoose.connect(MONGO_URL, { dbName: "noise_monitoring" });
    console.log("MongoDB connected");

    // Clear previous data
    await User.deleteMany({});
    await House.deleteMany({});
    await SoundLog.deleteMany({});
    console.log("Previous data cleared");

    // --- CREATE USERS ---
    const usersData = [
      { username: "admin1", password: "password", role: "systemAdmin" },
      { username: "admin2", password: "password", role: "buildingAdmin" },
      { username: "admin3", password: "password", role: "buildingAdmin" },
    ];

    const users = [];
    for (const u of usersData) {
      const user = new User(u);
      await user.save();
      users.push(user);
    }
    console.log("Users created");

    // --- CREATE HOUSES ---
    const housesData = [];
    const postalCodes = [1001, 1002, 1003, 1004];
    postalCodes.forEach((code, i) => {
      housesData.push({
        postal_code: code,
        address: `Street ${i + 1}, City`,
        owner: users[(i % users.length)]._id,
      });
    });

    const houses = [];
    for (const h of housesData) {
      const house = new House(h);
      await house.save();
      houses.push(house);
    }
    console.log("Houses created");

    // --- CREATE SOUND LOGS ---
    const logs = [];
    houses.forEach((house) => {
      for (let apt = 1; apt <= 5; apt++) {
        for (let i = 0; i < 5; i++) {
          const adc = Math.floor(Math.random() * 1024);
          const log = new SoundLog({
            houseId: house._id,
            apt,
            adc,
            noise_level: detectLevel(adc),
            time: new Date(Date.now() - Math.floor(Math.random() * 100000000)),
          });
          logs.push(log);
        }
      }
    });

    await SoundLog.insertMany(logs);
    console.log("Sound logs created");

    mongoose.connection.close();
    console.log("Seeding finished and connection closed");
  } catch (err) {
    console.error(err);
    mongoose.connection.close();
  }
}

seed();
