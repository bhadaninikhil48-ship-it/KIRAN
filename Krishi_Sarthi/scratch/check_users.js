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
  const [users] = await db.query("SELECT id, name, email, role FROM users");
  console.log("Users:", users);

  const [contracts] = await db.query("SELECT id, farmer_id, buyer_id, crop_name, status FROM contracts");
  console.log("\nContracts:", contracts);

  const [reqs] = await db.query("SELECT id, buyer_id, crop_name, quantity, max_price, status FROM buyer_requirements");
  console.log("\nBuyer Requirements:", reqs);

  process.exit(0);
}

main().catch(console.error);
