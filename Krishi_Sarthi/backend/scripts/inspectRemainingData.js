import db from "../config/db.js";

async function check() {
  const [buyers] = await db.query("SELECT id, name, email, role FROM users WHERE role = 'buyer'");
  console.log("=== REMAINING BUYERS ===");
  console.table(buyers);

  const [reqs] = await db.query("SELECT id, buyer_id, crop_name, quantity, unit, max_price, location, status FROM buyer_requirements");
  console.log("=== REMAINING BUYER REQUIREMENTS ===");
  console.table(reqs);

  const [contracts] = await db.query("SELECT id, offer_id, requirement_id, buyer_id, farmer_id, crop_name, status, stage FROM contracts");
  console.log("=== REMAINING CONTRACTS ===");
  console.table(contracts);

  process.exit(0);
}
check();
