require("dotenv").config({ path: require("path").resolve(__dirname, "../.env") });

const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const cloud = process.env.CLOUDINARY_CLOUD_NAME;
const apiKey = process.env.CLOUDINARY_API_KEY;
const apiSecret = process.env.CLOUDINARY_API_SECRET;

if (!cloud || !apiKey || !apiSecret) throw new Error("Cloudinary credentials missing in backend/.env");
if (cloud !== "yvf288wf") throw new Error("Wrong Cloudinary account configured. Expected yvf288wf.");

const inputDir = path.resolve(__dirname, "../uploads/new-images");
const statePath = path.join(__dirname, "new-images-uploaded.json");
const reportPath = path.join(__dirname, "new-images-upload-report.csv");
const cloudinaryFolder = "stitchgrid/static/future";
const allowedExtensions = new Set([".jpg", ".jpeg", ".png", ".webp", ".gif", ".avif"]);

function sign(params) {
  const text = Object.keys(params).sort().map(key => `${key}=${params[key]}`).join("&");
  return crypto.createHash("sha1").update(text + apiSecret).digest("hex");
}

function safeSegment(value) {
  return value.normalize("NFKD").replace(/[\u0300-\u036f]/g, "")
    .toLowerCase().replace(/&/g, " and ").replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "") || "image";
}

function getFiles(dir) {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) return getFiles(fullPath);
    if (entry.isFile() && allowedExtensions.has(path.extname(entry.name).toLowerCase())) return [fullPath];
    return [];
  });
}

function csvEscape(value) {
  return `"${String(value ?? "").replace(/"/g, '""')}"`;
}

function saveState(state) {
  const tempPath = `${statePath}.tmp`;
  fs.writeFileSync(tempPath, JSON.stringify(state, null, 2), "utf8");
  fs.renameSync(tempPath, statePath);
}

async function uploadOne(filePath, relativePath, hash) {
  const timestamp = Math.floor(Date.now() / 1000);
  const withoutExtension = relativePath.slice(0, -path.extname(relativePath).length);
  const publicPath = withoutExtension.split(/[\\/]+/).map(safeSegment).join("/");
  const publicId = `${publicPath}-${hash.slice(0, 8)}`;

  const params = { folder: cloudinaryFolder, overwrite: "false", public_id: publicId, timestamp: String(timestamp) };
  const fileBuffer = fs.readFileSync(filePath);
  const form = new FormData();
  form.append("file", new Blob([fileBuffer]), path.basename(filePath));
  form.append("api_key", apiKey);
  form.append("timestamp", String(timestamp));
  form.append("folder", cloudinaryFolder);
  form.append("public_id", publicId);
  form.append("overwrite", "false");
  form.append("signature", sign(params));

  const response = await fetch(`https://api.cloudinary.com/v1_1/${cloud}/image/upload`, { method: "POST", body: form });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error?.message || `HTTP ${response.status}`);
  return { publicId, secureUrl: result.secure_url };
}

async function main() {
  fs.mkdirSync(inputDir, { recursive: true });
  const files = getFiles(inputDir);
  const state = fs.existsSync(statePath) ? JSON.parse(fs.readFileSync(statePath, "utf8")) : { uploaded: {} };
  state.uploaded ||= {};
  const uploadedHashes = new Set(Object.keys(state.uploaded));
  const report = [];
  let success = 0, skipped = 0, failed = 0;

  console.log(`Cloudinary account: ${cloud}`);
  console.log(`Image folder: ${inputDir}`);
  console.log(`Images found: ${files.length}`);

  if (files.length === 0) {
    console.log("\\nNo images found. Add images inside backend/uploads/new-images and run again.");
    return;
  }

  for (let i = 0; i < files.length; i++) {
    const filePath = files[i];
    const relativePath = path.relative(inputDir, filePath).split(path.sep).join("/");
    const hash = crypto.createHash("sha256").update(fs.readFileSync(filePath)).digest("hex");

    if (uploadedHashes.has(hash)) {
      skipped++;
      report.push({ File: relativePath, Status: "SKIPPED_DUPLICATE", URL: "", Error: "" });
      console.log(`[${i + 1}/${files.length}] SKIPPED (already uploaded): ${relativePath}`);
      continue;
    }

    try {
      const result = await uploadOne(filePath, relativePath, hash);
      state.uploaded[hash] = { file: relativePath, publicId: result.publicId, secureUrl: result.secureUrl, uploadedAt: new Date().toISOString() };
      saveState(state);
      uploadedHashes.add(hash);
      success++;
      report.push({ File: relativePath, Status: "SUCCESS", URL: result.secureUrl, Error: "" });
      console.log(`[${i + 1}/${files.length}] SUCCESS: ${relativePath}`);
    } catch (error) {
      failed++;
      report.push({ File: relativePath, Status: "FAILED", URL: "", Error: error.message });
      console.log(`[${i + 1}/${files.length}] FAILED: ${relativePath} — ${error.message}`);
    }
    await new Promise(resolve => setTimeout(resolve, 300));
  }

  const lines = ["File,Status,URL,Error", ...report.map(row => [row.File, row.Status, row.URL, row.Error].map(csvEscape).join(","))];
  fs.writeFileSync(reportPath, lines.join("\\n"), "utf8");

  console.log("\\n--- UPLOAD SUMMARY ---");
  console.log(`Total found: ${files.length}`);
  console.log(`Uploaded: ${success}`);
  console.log(`Skipped duplicates: ${skipped}`);
  console.log(`Failed: ${failed}`);
  console.log(`Report: ${reportPath}`);
}

main().catch(error => {
  console.error("Upload stopped:", error.message);
  process.exitCode = 1;
});
