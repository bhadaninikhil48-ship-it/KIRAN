import db from "../config/db.js";
import {
  calculateHaversineDistance,
  formatDistanceText,
  geocodeAddress,
  resolveUserCoordinates,
  resolveRequirementCoordinates,
  resolveProduceCoordinates
} from "../services/locationService.js";
import { createBuyerRequirement, getOpenRequirements } from "../controllers/buyerController.js";
import { addProduce } from "../controllers/produceController.js";

let passed = 0;
let failed = 0;

function assert(condition, message) {
  if (condition) {
    console.log(`  ✓ ${message}`);
    passed++;
  } else {
    console.error(`  ✗ FAIL: ${message}`);
    failed++;
  }
}

async function runVerification() {
  console.log("==================================================");
  console.log("BUYER-FARMER LISTING DISTANCE SYSTEM VERIFICATION");
  console.log("==================================================");

  // 1. Schema check
  console.log("\n[TEST GROUP 1] Database Column Verification");
  for (const table of ["buyer_requirements", "produce", "farmer_profiles", "addresses"]) {
    const [cols] = await db.query(`DESCRIBE ${table}`);
    const colNames = cols.map(c => c.Field);
    assert(colNames.includes("latitude"), `${table} has latitude column`);
    assert(colNames.includes("longitude"), `${table} has longitude column`);
  }

  // 2. Haversine Math & Formatting
  console.log("\n[TEST GROUP 2] Haversine Distance Calculations & Display Safety");
  // Nashik (20.0059, 73.7910) to Bilaspur (22.0786, 82.1476) is approx 895 km
  const distNashikBilaspur = calculateHaversineDistance(20.0059, 73.7910, 22.0786, 82.1476);
  assert(distNashikBilaspur >= 880 && distNashikBilaspur <= 910, `Nashik to Bilaspur calculation within range (${distNashikBilaspur} km)`);
  
  // Same location
  const distSame = calculateHaversineDistance(22.1, 82.1, 22.1, 82.1);
  assert(distSame === 0.0, `Identical coordinates calculate to 0.0 km`);

  // Invalid / missing coordinates
  assert(calculateHaversineDistance(null, 82.1, 22.1, 82.1) === null, `Null lat1 returns null`);
  assert(calculateHaversineDistance(22.1, NaN, 22.1, 82.1) === null, `NaN lon1 returns null`);
  assert(calculateHaversineDistance(22.1, 82.1, undefined, 82.1) === null, `Undefined lat2 returns null`);

  // Formatter assertions
  assert(formatDistanceText(18.4) === "📍 ~18.4 km away", `formatDistanceText(18.4) renders "📍 ~18.4 km away"`);
  assert(formatDistanceText(0) === "📍 ~<1 km away", `formatDistanceText(0) renders "📍 ~<1 km away" (never raw 0 km)`);
  assert(formatDistanceText(0.4) === "📍 ~<1 km away", `formatDistanceText(0.4) renders "📍 ~<1 km away"`);
  assert(formatDistanceText(null) === "📍 Distance unavailable", `formatDistanceText(null) renders "📍 Distance unavailable"`);
  assert(formatDistanceText(NaN) === "📍 Distance unavailable", `formatDistanceText(NaN) renders "📍 Distance unavailable"`);

  // 3. MapTiler Geocoding & Cache
  console.log("\n[TEST GROUP 3] MapTiler Geocoding & Memory Cache");
  const startTime = Date.now();
  const indoreCoords = await geocodeAddress("Indore, Madhya Pradesh");
  const call1Time = Date.now() - startTime;
  assert(indoreCoords && Math.round(indoreCoords.lat) === 23, `Geocoded Indore correctly (~22.7° N)`);

  const cacheStartTime = Date.now();
  const cachedIndore = await geocodeAddress("Indore, Madhya Pradesh");
  const call2Time = Date.now() - cacheStartTime;
  assert(cachedIndore && cachedIndore.lat === indoreCoords.lat, `Cache returned exact match for Indore`);
  assert(call2Time <= 5, `Cached geocode call resolved in ${call2Time} ms (zero network overhead)`);

  const overseasNull = await geocodeAddress("London, UK");
  assert(overseasNull === null, `Overseas address (London) cleanly filtered out to null`);

  // 4. Existing Listings Distance Enrichment via getOpenRequirements
  console.log("\n[TEST GROUP 4] Existing Requirements Distance Enrichment");
  // Test with user 5 (farmer with default address in Bilaspur, Chhattisgarh)
  let resultFarmer5 = null;
  await getOpenRequirements(
    { user: { id: 5, role: "farmer" }, query: {} },
    { status() { return this; }, json(data) { resultFarmer5 = data; } }
  );

  assert(resultFarmer5 && resultFarmer5.requirements.length > 0, `Returned ${resultFarmer5?.requirements?.length} requirements`);
  assert(resultFarmer5.caller_location_configured === true, `Farmer 5 location configured in Bilaspur, Chhattisgarh`);

  // Verify Bilaspur to Bilaspur is local (~6 km)
  const reqBilaspur = resultFarmer5.requirements.find(r => r.location === "Bilaspur");
  assert(reqBilaspur && reqBilaspur.distance_km >= 0 && reqBilaspur.distance_km <= 15, `Farmer in Bilaspur (River View) to Buyer in Bilaspur center is ~6 km (${reqBilaspur?.distance_km} km)`);
  assert(reqBilaspur && reqBilaspur.distance_text === `📍 ~${reqBilaspur.distance_km.toFixed(1)} km away`, `Bilaspur distance formatted correctly`);

  // Verify Bilaspur to Patna is ~492 km
  const reqPatna = resultFarmer5.requirements.find(r => r.location === "Patna");
  assert(reqPatna && reqPatna.distance_km >= 480 && reqPatna.distance_km <= 510, `Bilaspur to Patna is ~492 km (${reqPatna?.distance_km} km)`);
  assert(reqPatna && reqPatna.distance_text === `📍 ~${reqPatna.distance_km.toFixed(1)} km away`, `Patna requirement distance formatted correctly`);

  // Verify London and null locations return "📍 Distance unavailable"
  const reqLondon = resultFarmer5.requirements.find(r => r.location === "London");
  assert(reqLondon && reqLondon.distance_km === null, `London requirement distance_km is null`);
  assert(reqLondon && reqLondon.distance_text === "📍 Distance unavailable", `London requirement distance_text is "📍 Distance unavailable"`);

  const reqNull = resultFarmer5.requirements.find(r => r.location === null);
  assert(reqNull && reqNull.distance_km === null, `Null location requirement distance_km is null`);
  assert(reqNull && reqNull.distance_text === "📍 Distance unavailable", `Null location requirement distance_text is "📍 Distance unavailable"`);

  // Test with user 6 (farmer with NO address configured)
  let resultFarmer6 = null;
  await getOpenRequirements(
    { user: { id: 6, role: "farmer" }, query: {} },
    { status() { return this; }, json(data) { resultFarmer6 = data; } }
  );
  assert(resultFarmer6.caller_location_configured === false, `Farmer 6 location recognized as unconfigured`);
  const allUnavailable = resultFarmer6.requirements.every(r => r.distance_km === null && r.distance_text === "📍 Distance unavailable");
  assert(allUnavailable, `All listings show "📍 Distance unavailable" when farmer location is unknown (never 0 km or NaN)`);

  // 5. Future Listing Creation with Automatic Geocoding
  console.log("\n[TEST GROUP 5] Future Listing Geocoding & Persistence");
  let newReqRes = null;
  await createBuyerRequirement(
    {
      user: { id: 7, role: "buyer" },
      body: {
        crop_name: "Soybean",
        quantity: 50,
        unit: "quintal",
        max_price: 4800,
        location: "Dewas, Madhya Pradesh"
      }
    },
    { status() { return this; }, json(data) { newReqRes = data; } }
  );

  assert(newReqRes && newReqRes.requirementId, `Created new buyer requirement with ID: ${newReqRes?.requirementId}`);
  assert(newReqRes.latitude != null && newReqRes.longitude != null, `New requirement automatically geocoded with coordinates (${newReqRes?.latitude}, ${newReqRes?.longitude})`);

  // Verify saved in DB
  const [savedReqRows] = await db.query(
    "SELECT latitude, longitude FROM buyer_requirements WHERE id = ?",
    [newReqRes.requirementId]
  );
  assert(savedReqRows.length > 0 && savedReqRows[0].latitude != null, `New requirement coordinates verified in MySQL database`);

  // Clean up test requirement
  await db.query("DELETE FROM buyer_requirements WHERE id = ?", [newReqRes.requirementId]);
  console.log("  ✓ Cleaned up test buyer requirement");

  // Future produce listing
  let newProdRes = null;
  await addProduce(
    {
      user: { id: 1, role: "farmer" },
      body: {
        crop_name: "Wheat",
        quantity: 120,
        unit: "quintal",
        location: "Koni, Bilaspur, Chhattisgarh"
      }
    },
    { status() { return this; }, json(data) { newProdRes = data; } }
  );

  assert(newProdRes && newProdRes.produceId, `Created new produce lot with ID: ${newProdRes?.produceId}`);
  assert(newProdRes.latitude != null && newProdRes.longitude != null, `New produce automatically geocoded (${newProdRes?.latitude}, ${newProdRes?.longitude})`);

  // Clean up test produce
  await db.query("DELETE FROM produce WHERE id = ?", [newProdRes.produceId]);
  console.log("  ✓ Cleaned up test produce lot");

  console.log("\n==================================================");
  console.log(`TOTAL TESTS: ${passed + failed}`);
  console.log(`PASSED: ${passed}`);
  console.log(`FAILED: ${failed}`);
  console.log("==================================================");

  await db.end();
  process.exit(failed > 0 ? 1 : 0);
}

runVerification().catch(err => {
  console.error("Verification execution crashed:", err);
  process.exit(1);
});
