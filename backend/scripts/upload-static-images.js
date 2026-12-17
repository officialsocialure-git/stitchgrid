require("dotenv").config();
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const cloud = process.env.CLOUDINARY_CLOUD_NAME;
const apiKey = process.env.CLOUDINARY_API_KEY;
const apiSecret = process.env.CLOUDINARY_API_SECRET;

if (!cloud || !apiKey || !apiSecret) {
  throw new Error("Cloudinary credentials missing in backend/.env");
}

if (cloud !== "yvf288wf") {
  throw new Error(`Wrong Cloudinary account: ${cloud}`);
}

const planPath = path.join(__dirname, "static-upload-plan.json");
const rows = JSON.parse(
  fs.readFileSync(planPath, "utf8").replace(/^\uFEFF/, "")
);

const reportPath = path.join(__dirname, "static-upload-report.csv");

function sign(params) {
  const text = Object.keys(params)
    .sort()
    .map(key => `${key}=${params[key]}`)
    .join("&");

  return crypto
    .createHash("sha1")
    .update(text + apiSecret)
    .digest("hex");
}

function csvEscape(value) {
  return `"${String(value ?? "").replace(/"/g, '""')}"`;
}

async function main() {
  const report = [];
  let success = 0;
  let failed = 0;

  console.log(`Account: ${cloud}`);
  console.log(`Images planned: ${rows.length}`);
  console.log("Overwrite: false");
  console.log("Starting sequential upload...\n");

  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];

    try {
      if (!fs.existsSync(row.SourcePath)) {
        throw new Error("Source file not found");
      }

      const fileBuffer = fs.readFileSync(row.SourcePath);
      const hash = crypto
        .createHash("sha256")
        .update(fileBuffer)
        .digest("hex")
        .toUpperCase();

      if (hash !== row.Hash.toUpperCase()) {
        throw new Error("File hash mismatch");
      }

      const timestamp = Math.floor(Date.now() / 1000);

      const params = {
        folder: row.CloudinaryFolder,
        overwrite: "false",
        public_id: row.PublicId,
        timestamp: String(timestamp)
      };

      const signature = sign(params);
      const form = new FormData();

      form.append("file", new Blob([fileBuffer]), row.OriginalName);
      form.append("api_key", apiKey);
      form.append("timestamp", String(timestamp));
      form.append("folder", row.CloudinaryFolder);
      form.append("public_id", row.PublicId);
      form.append("overwrite", "false");
      form.append("signature", signature);

      const response = await fetch(
        `https://api.cloudinary.com/v1_1/${cloud}/image/upload`,
        { method: "POST", body: form }
      );

      const result = await response.json();

      if (!response.ok) {
        throw new Error(
          result.error?.message || `HTTP ${response.status}`
        );
      }

      success++;
      report.push({
        File: row.OriginalName,
        PublicId: row.PublicId,
        Status: "SUCCESS",
        SecureUrl: result.secure_url || "",
        Error: ""
      });

      console.log(`[${i + 1}/${rows.length}] SUCCESS: ${row.OriginalName}`);
    } catch (error) {
      failed++;
      report.push({
        File: row.OriginalName,
        PublicId: row.PublicId,
        Status: "FAILED",
        SecureUrl: "",
        Error: error.message
      });

      console.log(`[${i + 1}/${rows.length}] FAILED: ${row.OriginalName} — ${error.message}`);
    }

    fs.writeFileSync(
      reportPath,
      [
        "File,PublicId,Status,SecureUrl,Error",
        ...report.map(item =>
          [
            item.File,
            item.PublicId,
            item.Status,
            item.SecureUrl,
            item.Error
          ].map(csvEscape).join(",")
        )
      ].join("\n"),
      "utf8"
    );

    await new Promise(resolve => setTimeout(resolve, 300));
  }

  console.log("\n--- UPLOAD SUMMARY ---");
  console.log(`Total: ${rows.length}`);
  console.log(`Success: ${success}`);
  console.log(`Failed: ${failed}`);
  console.log(`Report: ${reportPath}`);
}

main().catch(error => {
  console.error("Upload stopped:", error.message);
  process.exitCode = 1;
});
