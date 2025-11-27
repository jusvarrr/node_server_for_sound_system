const mongoose = require('mongoose');

const noiseSchema = new mongoose.Schema({
  mac: String,     // buto ID
  db: Number,      // ADC (0–1023)
  level: String,   // low / medium / high
  time: Date
});

module.exports = mongoose.model("NoiseRecord", noiseSchema);
