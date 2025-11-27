const fs = require("fs");
const axios = require("axios");

const data = JSON.parse(fs.readFileSync("test_data.json", "utf8"));

async function sendAll() {
  for (const row of data) {
    await axios.post("http://localhost:3000/api/test/add", row);
    console.log("Išsiųsta:", row);
  }
}

sendAll();
