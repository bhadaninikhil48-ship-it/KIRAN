import fs from "node:fs";
import path from "node:path";

const envContent = fs.readFileSync(path.resolve("backend/.env"), "utf-8");
envContent.split("\n").forEach((line) => {
  const trimmed = line.trim();
  if (!trimmed || trimmed.startsWith("#")) return;
  const eqIdx = trimmed.indexOf("=");
  if (eqIdx !== -1) {
    const k = trimmed.slice(0, eqIdx).trim();
    const v = trimmed.slice(eqIdx + 1).trim().replace(/^["']|["']$/g, "");
    process.env[k] = v;
  }
});

const db = (await import("../backend/config/db.js")).default;

async function main() {
  console.log("Setting up actual prices in buyer_requirements...");

  // Requirement #29: RajeshPatil_Trader -> 2450.00
  await db.query("UPDATE buyer_requirements SET max_price = 2450.00 WHERE id = 29");
  console.log("Updated Requirement #29 (RajeshPatil_Trader) max_price to 2450.00");

  // Requirement #28: Ramesh Kumar -> 2300.00
  await db.query("UPDATE buyer_requirements SET max_price = 2300.00 WHERE id = 28");
  console.log("Updated Requirement #28 (Ramesh Kumar) max_price to 2300.00");

  // Check if Omkar Singh (buyer 12) has a Sugarcane requirement with NULL price for testing the fallback
  const [existingOmkar] = await db.query(
    "SELECT * FROM buyer_requirements WHERE buyer_id = 12 AND LOWER(TRIM(crop_name)) = 'sugarcane'"
  );

  if (existingOmkar.length === 0) {
    await db.query(
      `INSERT INTO buyer_requirements 
       (buyer_id, crop_name, quantity, unit, quality_grade, max_price, required_by, location, status, created_at)
       VALUES (12, 'Sugarcane', 150.00, 'quintal', 'Grade A', NULL, '2026-10-05', 'Raipur, Chhattisgarh', 'open', NOW())`
    );
    console.log("Inserted Requirement for Omkar Singh with max_price = NULL to test 'Price not specified'");
  } else {
    await db.query("UPDATE buyer_requirements SET max_price = NULL, status = 'open' WHERE id = ?", [existingOmkar[0].id]);
    console.log(`Updated Omkar Singh requirement #${existingOmkar[0].id} max_price to NULL and status to open`);
  }

  const [rows] = await db.query(
    "SELECT id, buyer_id, crop_name, max_price, quantity, unit, status FROM buyer_requirements WHERE status = 'open' AND LOWER(TRIM(crop_name)) = 'sugarcane'"
  );
  console.log("\nOpen Sugarcane Requirements in DB:", rows);

  process.exit(0);
}

main().catch((err) => {
  console.error("Setup error:", err);
  process.exit(1);
});
