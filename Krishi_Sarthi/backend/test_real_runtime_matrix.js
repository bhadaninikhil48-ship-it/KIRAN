import jwt from "jsonwebtoken";
import db from "./config/db.js";
import { lookupMsp } from "./services/mspService.js";

const BASE_URL = "http://localhost:5000";
const JWT_SECRET = process.env.JWT_SECRET || "your_super_secret_key_change_this";

async function runRuntimeMatrix() {
  console.log("==================================================");
  console.log("KIRAN MSP FEATURE — REAL RUNTIME MATRIX VERIFICATION");
  console.log("==================================================\n");

  let passed = 0;
  let failed = 0;

  function assert(condition, testName, details = "") {
    if (condition) {
      console.log(`✓ PASS: ${testName} ${details ? "- " + details : ""}`);
      passed++;
    } else {
      console.error(`✗ FAIL: ${testName} ${details ? "- " + details : ""}`);
      failed++;
    }
  }

  // 1. Get test users (Farmer and Buyer)
  const [farmers] = await db.query(
    `SELECT fp.id as farmer_profile_id, fp.user_id, u.role
     FROM farmer_profiles fp
     INNER JOIN users u ON fp.user_id = u.id
     LIMIT 1`
  );
  const [buyers] = await db.query(
    `SELECT u.id as buyer_user_id, u.role
     FROM users u
     WHERE u.role = 'buyer'
     LIMIT 1`
  );

  const farmerUser = farmers[0];
  const buyerUser = buyers[0];

  const farmerToken = jwt.sign({ id: farmerUser.user_id, role: "farmer" }, JWT_SECRET, { expiresIn: "1h" });
  const buyerToken = jwt.sign({ id: buyerUser.buyer_user_id, role: "buyer" }, JWT_SECRET, { expiresIn: "1h" });

  // ----------------------------------------------------
  // TEST I: Equal to MSP (Wheat @ ₹2,585/q)
  // Expected: No below-MSP warning
  // ----------------------------------------------------
  const wheatMspRes = await lookupMsp({ crop: "Wheat", gradeVariant: "Grade A", marketingYear: "2026-27" });
  const isBelowI = 2585 < wheatMspRes.mspPerQuintal;
  assert(!isBelowI && wheatMspRes.found && wheatMspRes.mspPerQuintal === 2585, "TEST I: Equal to MSP", `Price ₹2585 vs MSP ₹${wheatMspRes.mspPerQuintal}`);

  // ----------------------------------------------------
  // TEST J: Above MSP (Wheat @ ₹2,700/q)
  // Expected: No below-MSP warning
  // ----------------------------------------------------
  const isBelowJ = 2700 < wheatMspRes.mspPerQuintal;
  assert(!isBelowJ, "TEST J: Above MSP", "Price ₹2700 vs MSP ₹2585");

  // ----------------------------------------------------
  // TEST K: Unmapped crop (Tomato)
  // Expected: found=false, no false warning
  // ----------------------------------------------------
  const tomatoRes = await lookupMsp({ crop: "Tomato", marketingYear: "2026-27" });
  assert(!tomatoRes.found && tomatoRes.status === "UNMAPPED", "TEST K: Unmapped crop", `Tomato found: ${tomatoRes.found}`);

  // ----------------------------------------------------
  // TEST D: Farmer creates listing below MSP (Wheat @ ₹2,400/q vs MSP ₹2,585/q)
  // First request: unconfirmed -> HTTP 409 + mspWarning
  // Second request: confirmed -> HTTP 201
  // ----------------------------------------------------
  const resD1 = await fetch(`${BASE_URL}/api/produce`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${farmerToken}` },
    body: JSON.stringify({ crop_name: "Wheat", quality_grade: "Grade A", quantity: 10, unit: "quintal", expected_price: 2400 })
  });
  const dataD1 = await resD1.json();
  assert(resD1.status === 409 && dataD1.mspWarning === true, "TEST D (1st req): Listing creation below MSP returns HTTP 409", `Status: ${resD1.status}, Diff: ₹${dataD1.mspData?.difference}`);

  // Second request with confirm_below_msp = true
  const resD2 = await fetch(`${BASE_URL}/api/produce`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${farmerToken}` },
    body: JSON.stringify({ crop_name: "Wheat", quality_grade: "Grade A", quantity: 10, unit: "quintal", expected_price: 2400, confirm_below_msp: true })
  });
  const dataD2 = await resD2.json();
  const createdProduceId = dataD2.produceId;
  assert(resD2.status === 201 && createdProduceId != null, "TEST D (2nd req): Listing creation with confirm_below_msp succeeds", `Status: ${resD2.status}, Produce ID: ${createdProduceId}`);

  // ----------------------------------------------------
  // TEST E: Farmer edits listing price below MSP (Wheat @ ₹2,350/q vs MSP ₹2,585/q)
  // First request: unconfirmed -> HTTP 409 + mspWarning
  // Second request: confirmed -> HTTP 200
  // ----------------------------------------------------
  const resE1 = await fetch(`${BASE_URL}/api/produce/${createdProduceId}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${farmerToken}` },
    body: JSON.stringify({ expected_price: 2350, confirm_below_msp: false })
  });
  const dataE1 = await resE1.json();
  assert(resE1.status === 409 && dataE1.mspWarning === true, "TEST E (1st req): Price reduction below MSP returns HTTP 409", `Status: ${resE1.status}, Diff: ₹${dataE1.mspData?.difference}`);

  const resE2 = await fetch(`${BASE_URL}/api/produce/${createdProduceId}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${farmerToken}` },
    body: JSON.stringify({ expected_price: 2350, confirm_below_msp: true })
  });
  assert(resE2.status === 200, "TEST E (2nd req): Price reduction with confirm_below_msp succeeds", `Status: ${resE2.status}`);

  // Setup a test requirement for Wheat to test Offers and Negotiations
  const [reqInsert] = await db.query(
    `INSERT INTO buyer_requirements (buyer_id, crop_name, quantity, unit, quality_grade, max_price, status)
     VALUES (?, 'Wheat', 50, 'quintal', 'Grade A', 2600, 'open')`,
    [buyerUser.buyer_user_id]
  );
  const testRequirementId = reqInsert.insertId;

  // ----------------------------------------------------
  // TEST F / G / H: Direct Requirement Offer / Buyer Offer creation below MSP (Wheat @ ₹2,400/q)
  // First request: unconfirmed -> HTTP 409 + mspWarning
  // Second request: confirmed -> HTTP 201 + offerId
  // ----------------------------------------------------
  const resF1 = await fetch(`${BASE_URL}/api/offers`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${farmerToken}` },
    body: JSON.stringify({ requirement_id: testRequirementId, offer_price: 2400, quantity: 20, message: "Offer below MSP", confirm_below_msp: false })
  });
  const dataF1 = await resF1.json();
  assert(resF1.status === 409 && dataF1.mspWarning === true, "TEST F/G/H (1st req): Offer to requirement below MSP returns HTTP 409", `Status: ${resF1.status}, Diff: ₹${dataF1.mspData?.difference}`);

  const resF2 = await fetch(`${BASE_URL}/api/offers`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${farmerToken}` },
    body: JSON.stringify({ requirement_id: testRequirementId, offer_price: 2400, quantity: 20, message: "Offer below MSP", confirm_below_msp: true })
  });
  const dataF2 = await resF2.json();
  const testOfferId = dataF2.offerId;
  assert(resF2.status === 201 && testOfferId != null, "TEST F/G/H (2nd req): Offer with confirm_below_msp succeeds", `Status: ${resF2.status}, Offer ID: ${testOfferId}`);

  // ----------------------------------------------------
  // TEST B: Farmer counter-offer below MSP (Proposing ₹2,200/q vs MSP ₹2,585/q)
  // First request: unconfirmed -> HTTP 409 + mspWarning
  // Second request: confirmed -> HTTP 201
  // ----------------------------------------------------
  const resB1 = await fetch(`${BASE_URL}/api/negotiations`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${farmerToken}` },
    body: JSON.stringify({ offerId: testOfferId, price: 2200, quantity: 20, message: "Farmer counter below MSP", confirm_below_msp: false })
  });
  const dataB1 = await resB1.json();
  assert(resB1.status === 409 && dataB1.mspWarning === true, "TEST B (1st req): Farmer counter below MSP returns HTTP 409", `Status: ${resB1.status}, Diff: ₹${dataB1.mspData?.difference}`);

  const resB2 = await fetch(`${BASE_URL}/api/negotiations`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${farmerToken}` },
    body: JSON.stringify({ offerId: testOfferId, price: 2200, quantity: 20, message: "Farmer counter below MSP", confirm_below_msp: true })
  });
  const dataB2 = await resB2.json();
  assert(resB2.status === 201 && dataB2.negotiation != null, "TEST B (2nd req): Farmer counter with confirm_below_msp succeeds", `Status: ${resB2.status}`);

  // Buyer counters with ₹2,350/q (buyer does not have MSP block, price is below MSP ₹2585)
  await fetch(`${BASE_URL}/api/negotiations`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${buyerToken}` },
    body: JSON.stringify({ offerId: testOfferId, price: 2350, quantity: 20, message: "Buyer counter ₹2350" })
  });

  // ----------------------------------------------------
  // TEST C / A: Farmer accepts buyer counter/offer below MSP (Agreed price ₹2,350/q vs MSP ₹2,585/q)
  // First request: unconfirmed -> HTTP 409 + mspWarning
  // Second request: confirmed -> HTTP 200 + Contract created
  // ----------------------------------------------------
  const resC1 = await fetch(`${BASE_URL}/api/offers/${testOfferId}/status`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${farmerToken}` },
    body: JSON.stringify({ status: "accepted", confirm_below_msp: false })
  });
  const dataC1 = await resC1.json();
  assert(resC1.status === 409 && dataC1.mspWarning === true, "TEST C/A (1st req): Farmer accepting deal below MSP returns HTTP 409", `Status: ${resC1.status}, Agreed: ₹${dataC1.mspData?.farmerPrice}`);

  const resC2 = await fetch(`${BASE_URL}/api/offers/${testOfferId}/status`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${farmerToken}` },
    body: JSON.stringify({ status: "accepted", confirm_below_msp: true })
  });
  const dataC2 = await resC2.json();
  assert(resC2.status === 200 && dataC2.contractId != null, "TEST C/A (2nd req): Farmer accepting deal with confirm_below_msp formalizes contract", `Status: ${resC2.status}, Contract ID: ${dataC2.contractId}`);

  // Verify exactly 1 contract created for this offer
  const [contracts] = await db.query("SELECT id FROM contracts WHERE offer_id = ?", [testOfferId]);
  assert(contracts.length === 1, "Duplicate prevention check", `Exactly 1 contract created (ID: ${contracts[0]?.id})`);

  // Cleanup test artifacts
  await db.query("DELETE FROM contracts WHERE id = ?", [dataC2.contractId]);
  await db.query("DELETE FROM offer_negotiations WHERE offer_id = ?", [testOfferId]);
  await db.query("DELETE FROM offers WHERE id = ?", [testOfferId]);
  await db.query("DELETE FROM buyer_requirements WHERE id = ?", [testRequirementId]);
  await db.query("DELETE FROM produce WHERE id = ?", [createdProduceId]);

  console.log("\n==================================================");
  console.log(`RUNTIME MATRIX RESULTS: ${passed} PASSED, ${failed} FAILED`);
  console.log("==================================================");

  process.exit(failed > 0 ? 1 : 0);
}

runRuntimeMatrix().catch((err) => {
  console.error("Test execution failed:", err);
  process.exit(1);
});
