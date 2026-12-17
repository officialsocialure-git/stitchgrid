require("dotenv").config();
const fs = require("fs");
const crypto = require("crypto");

const rows = JSON.parse(
  fs.readFileSync("./scripts/static-upload-plan.json", "utf8").replace(/^\uFEFF/, "")
);

let missing = 0;
let hashMismatch = 0;
const ids = new Set();
let duplicateIds = 0;

for (const r of rows) {
  if (!fs.existsSync(r.SourcePath)) {
    missing++;
    continue;
  }

  const hash = crypto.createHash("sha256")
    .update(fs.readFileSync(r.SourcePath))
    .digest("hex").toUpperCase();

  if (hash !== r.Hash.toUpperCase()) hashMismatch++;

  if (ids.has(r.PublicId)) duplicateIds++;
  ids.add(r.PublicId);
}

console.log("Cloud:", process.env.CLOUDINARY_CLOUD_NAME);
console.log("API Key present:", !!process.env.CLOUDINARY_API_KEY);
console.log("API Secret present:", !!process.env.CLOUDINARY_API_SECRET);
console.log("Planned images:", rows.length);
console.log("Missing files:", missing);
console.log("Hash mismatches:", hashMismatch);
console.log("Duplicate Public IDs:", duplicateIds);
