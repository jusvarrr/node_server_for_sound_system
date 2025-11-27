const mongoose = require('mongoose');

const FlatSchema = new mongoose.Schema({
  number: { type: Number, required: true },   // buto numeris
  name: { type: String },                     // pvz. "1 aukštas / Butas 12"
  thresholdLow: { type: Number, default: 200 },
  thresholdMid: { type: Number, default: 400 },
  thresholdHigh: { type: Number, default: 700 }
});

module.exports = mongoose.model("Flat", FlatSchema);
