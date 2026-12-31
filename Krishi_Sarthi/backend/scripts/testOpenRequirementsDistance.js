import db from "../config/db.js";
import { getOpenRequirements } from "../controllers/buyerController.js";

async function testWithUser(userId, role, description) {
  console.log(`\n--- Testing getOpenRequirements for ${description} (User ID: ${userId}, Role: ${role}) ---`);
  
  const req = {
    user: { id: userId, role },
    query: {}
  };

  let responseData = null;
  const res = {
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(data) {
      responseData = data;
      return this;
    }
  };

  await getOpenRequirements(req, res);

  console.log(`Response status: ${res.statusCode || 200}`);
  console.log(`Caller location configured: ${responseData.caller_location_configured}`);
  console.log(`Requirements returned: ${responseData.requirements.length}`);

  for (const r of responseData.requirements) {
    console.log(`  [REQ #${r.id}] ${r.crop_name} in "${r.location}" -> coords: (${r.latitude}, ${r.longitude}) -> distance_km: ${r.distance_km} -> display: "${r.distance_text}"`);
    
    // Safety assertions
    if (r.distance_km === 0 && r.location !== "Bilaspur") {
      console.warn(`    WARNING: 0 km reported for non-matching location!`);
    }
    if (r.distance_text.includes("NaN") || r.distance_text.includes("undefined") || r.distance_text.includes("null km")) {
      throw new Error(`CRITICAL ERROR: Corrupted distance string: "${r.distance_text}"`);
    }
  }
}

async function run() {
  // Test 1: User 5 (Farmer with configured location in Bilaspur)
  await testWithUser(5, "farmer", "Farmer with known Bilaspur location");

  // Test 2: User 6 (Farmer with NO configured location)
  await testWithUser(6, "farmer", "Farmer with unknown location");

  await db.end();
  process.exit(0);
}

run().catch(err => {
  console.error("Test failed:", err);
  process.exit(1);
});
