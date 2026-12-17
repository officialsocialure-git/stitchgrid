require("dotenv").config({ path: require("path").resolve(__dirname, "../.env") });

const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const cloud = process.env.CLOUDINARY_CLOUD_NAME;
const apiKey = process.env.CLOUDINARY_API_KEY;
const apiSecret = process.env.CLOUDINARY_API_SECRET;

if (!cloud || !apiKey || !apiSecret) throw new Error("Cloudinary credentials missing in backend/.env");
if (cloud !== "yvf288wf") throw new Error("Wrong Cloudinary account configured. Expected yvf288wf.");

const projectRoot = path.resolve(__dirname, "../..");
const cloudinaryFolder = "stitchgrid/static";
const statePath = path.join(__dirname, "central-image-upload-state.json");
const reportPath = path.join(__dirname, "central-image-upload-report.csv");
const legacyPlanPath = path.join(__dirname, "static-upload-plan-full-backup.json");
const retryPlanPath = path.join(__dirname, "static-upload-retry-plan.json");
const newImagesStatePath = path.join(__dirname, "new-images-uploaded.json");

const sources = [
  { key: "frontend", dir: path.join(projectRoot, "frontend/public/images") },
  { key: "mobile", dir: path.join(projectRoot, "mobile-app/assets") },
  { key: "backend", dir: path.join(projectRoot, "backend/uploads/new-images") }
];

const allowedExtensions = new Set([".jpg", ".jpeg", ".png", ".webp", ".gif", ".avif"]);
const ignoredRootFiles = new Set([
  "stitchgrid-logo.png", "stitchgrid-logo-dark.png", "stitchgrid-logo-transparent.png",
  "stitchgrid-symbol.png", "icon.png", "stitchgrid-app-icon.png"
]);

function readJson(filePath, fallback) {
  if (!fs.existsSync(filePath)) return fallback;
  return JSON.parse(fs.readFileSync(filePath, "utf8").replace(/^\uFEFF/, ""));
}

function sha256(filePath) {
  return crypto.createHash("sha256").update(fs.readFileSync(filePath)).digest("hex").toUpperCase();
}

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

function seedPreviouslyUploaded(state) {
  const legacyRows = readJson(legacyPlanPath, []);
  const retryRows = readJson(retryPlanPath, []);
  const correctedIds = new Map(retryRows.map(row => [String(row.Hash).toUpperCase(), row.PublicId]));

  for (const row of legacyRows) {
    if (!row.Hash) continue;
    const hash = String(row.Hash).toUpperCase();
    if (!state.uploaded[hash]) {
      state.uploaded[hash] = {
        source: "previous-static-upload",
        publicId: correctedIds.get(hash) || row.PublicId || "",
        secureUrl: "",
        uploadedAt: "previous-upload"
      };
    }
  }

  const oldState = readJson(newImagesStatePath, { uploaded: {} });
  for (const [hash, item] of Object.entries(oldState.uploaded || {})) {
    const normalizedHash = hash.toUpperCase();
    if (!state.uploaded[normalizedHash]) {
      state.uploaded[normalizedHash] = {
        source: item.file || "previous-new-images-upload",
        publicId: item.publicId || "",
        secureUrl: item.secureUrl || "",
        uploadedAt: item.uploadedAt || "previous-upload"
      };
    }
  }
}

async function uploadOne(filePath, sourceKey, relativePath, hash) {
  const timestamp = Math.floor(Date.now() / 1000);
  const withoutExtension = relativePath.slice(0, -path.extname(relativePath).length);
  const publicPath = withoutExtension.split(/[\\/]+/).map(safeSegment).join("/");
  const publicId = `${sourceKey}/${publicPath}-${hash.slice(0, 8)}`;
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

  const response = await fetch(
    `https://api.cloudinary.com/v1_1/${cloud}/image/upload`,
    { method: "POST", body: form }
  );
  const result = await response.json();
  if (!response.ok) throw new Error(result.error?.message || `HTTP ${response.status}`);
  return { publicId, secureUrl: result.secure_url };
}

async function main() {
  const state = readJson(statePath, { uploaded: {} });
  state.uploaded ||= {};
  seedPreviouslyUploaded(state);
  saveState(state);

  const candidates = [];
  for (const source of sources) {
    fs.mkdirSync(source.dir, { recursive: true });
    for (const filePath of getFiles(source.dir)) {
      const relativePath = path.relative(source.dir, filePath).split(path.sep).join("/");
      if (ignoredRootFiles.has(path.basename(filePath).toLowerCase())) continue;
      candidates.push({ sourceKey: source.key, filePath, relativePath });
    }
  }

  const report = [];
  const seenThisRun = new Set();
  const dryRun = process.argv.includes("--dry-run");
  let success = 0, skipped = 0, failed = 0, planned = 0;

  console.log(`Cloudinary account: ${cloud}`);
  for (const source of sources) console.log(`${source.key}: ${source.dir}`);
  console.log(`Images found (excluding root logos/app icons): ${candidates.length}`);
  if (dryRun) console.log("DRY RUN: no images will be uploaded.");

  if (candidates.length === 0) {
    console.log("No eligible images found. Nothing to upload.");
    return;
  }

  for (let i = 0; i < candidates.length; i++) {
    const item = candidates[i];
    const hash = sha256(item.filePath);
    const displayPath = `${item.sourceKey}/${item.relativePath}`;

    if (seenThisRun.has(hash) || state.uploaded[hash]) {
      skipped++;
      const known = state.uploaded[hash];
      report.push({
        Source: item.sourceKey, File: item.relativePath, Hash: hash,
        PublicId: known?.publicId || "", Status: "SKIPPED_DUPLICATE",
        SecureUrl: known?.secureUrl || "", Error: ""
      });
      console.log(`[${i + 1}/${candidates.length}] SKIPPED DUPLICATE: ${displayPath}`);
      seenThisRun.add(hash);
      continue;
    }

    seenThisRun.add(hash);
    const withoutExtension = item.relativePath.slice(0, -path.extname(item.relativePath).length);
    const plannedPublicId = `${item.sourceKey}/${withoutExtension.split(/[\\\\/]+/).map(safeSegment).join("/")}-${hash.slice(0, 8)}`;

    if (dryRun) {
      planned++;
      report.push({
        Source: item.sourceKey, File: item.relativePath, Hash: hash,
        PublicId: plannedPublicId, Status: "WOULD_UPLOAD", SecureUrl: "", Error: ""
      });
      console.log(`[${i + 1}/${candidates.length}] WOULD UPLOAD: ${displayPath}`);
      continue;
    }

    try {
      const result = await uploadOne(item.filePath, item.sourceKey, item.relativePath, hash);
      state.uploaded[hash] = {
        source: displayPath, publicId: result.publicId,
        secureUrl: result.secureUrl, uploadedAt: new Date().toISOString()
      };
      saveState(state);
      success++;
      report.push({
        Source: item.sourceKey, File: item.relativePath, Hash: hash,
        PublicId: result.publicId, Status: "SUCCESS",
        SecureUrl: result.secureUrl, Error: ""
      });
      console.log(`[${i + 1}/${candidates.length}] SUCCESS: ${displayPath}`);
    } catch (error) {
      failed++;
      report.push({
        Source: item.sourceKey, File: item.relativePath, Hash: hash,
        PublicId: "", Status: "FAILED", SecureUrl: "", Error: error.message
      });
      console.log(`[${i + 1}/${candidates.length}] FAILED: ${displayPath} — ${error.message}`);
    }
    await new Promise(resolve => setTimeout(resolve, 300));
  }

  const headers = ["Source", "File", "Hash", "PublicId", "Status", "SecureUrl", "Error"];
  const lines = [headers.join(","), ...report.map(row => headers.map(key => csvEscape(row[key])).join(","))];
  fs.writeFileSync(reportPath, lines.join("\n"), "utf8");

  console.log("\n--- CENTRAL UPLOAD SUMMARY ---");
  console.log(`Total scanned: ${candidates.length}`);
  console.log(`Uploaded: ${success}`);
  console.log(`Would upload (dry run): ${planned}`);
  console.log(`Skipped duplicates/already uploaded: ${skipped}`);
  console.log(`Failed: ${failed}`);
  console.log(`State: ${statePath}`);
  console.log(`Report: ${reportPath}`);
}

main().catch(error => {
  console.error("Upload stopped:", error.message);
  process.exitCode = 1;
});
