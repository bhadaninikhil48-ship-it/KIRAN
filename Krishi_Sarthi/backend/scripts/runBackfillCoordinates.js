import db from "../config/db.js";
import { backfillAllExistingCoordinates } from "../services/locationService.js";

async function main() {
  console.log("=== Running Coordinate Backfill ===");
  await backfillAllExistingCoordinates();
  
  const [buyers] = await db.query("SELECT id, crop_name, location, latitude, longitude FROM buyer_requirements");
  console.log("Buyer Requirements after backfill:", buyers);

  const [prods] = await db.query("SELECT id, crop_name, location, latitude, longitude FROM produce");
  console.log("Produce after backfill:", prods);

  const [fps] = await db.query("SELECT id, user_id, district, state, latitude, longitude FROM farmer_profiles");
  console.log("Farmer Profiles after backfill:", fps);

  await db.end();
  process.exit(0);
}

main().catch(err => {
  console.error("Backfill failed:", err);
  process.exit(1);
});
