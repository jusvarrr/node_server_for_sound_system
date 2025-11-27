const HouseSchema = new mongoose.Schema({
  apt: Number,
  address: String,
  owner: { type: mongoose.Schema.Types.ObjectId, ref: "User" }
});
