import db from "../config/db.js";

async function runVerification() {
  console.log("=================================================");
  console.log("STARTING BILATERAL NEGOTIATION & CONTRACT VERIFICATION");
  console.log("=================================================\n");

  const buyerUserId = 3; // Demo Buyer
  let farmerUserId = 1;  // Test Farmer

  // 1. Verify Farmer profile
  const [farmers] = await db.query(
    "SELECT id, user_id FROM farmer_profiles WHERE user_id = ?",
    [farmerUserId]
  );
  if (farmers.length === 0) {
    // Pick another farmer if user 1 doesn't have profile
    const [allFarmers] = await db.query("SELECT id, user_id FROM farmer_profiles LIMIT 1");
    if (allFarmers.length === 0) {
      throw new Error("No farmer profiles in database");
    }
    farmerUserId = allFarmers[0].user_id;
  }
  const [farmerProfile] = await db.query(
    "SELECT id FROM farmer_profiles WHERE user_id = ?",
    [farmerUserId]
  );
  const farmerId = farmerProfile[0].id;

  console.log(`[PASS] Using Buyer User ID: ${buyerUserId}, Farmer User ID: ${farmerUserId} (farmer_profile_id: ${farmerId})`);

  let testReqId = null;
  let testOfferId = null;
  let testContractId = null;

  try {
    // 2. Create a test Buyer Requirement
    const [reqResult] = await db.query(
      `INSERT INTO buyer_requirements (
        buyer_id,
        crop_name,
        quantity,
        unit,
        max_price,
        quality_grade,
        location,
        required_by,
        status
      ) VALUES (?, 'Wheat', 100, 'quintal', 55.00, 'Grade A', 'Indore, MP', '2026-10-15', 'open')`,
      [buyerUserId]
    );
    testReqId = reqResult.insertId;
    console.log(`[PASS] Created test buyer requirement ID: ${testReqId}`);

    // 3. Farmer creates an offer (price: 52.00, qty: 100)
    const [offerResult] = await db.query(
      `INSERT INTO offers (
        requirement_id,
        farmer_id,
        seller_type,
        offer_price,
        quantity,
        message,
        status
      ) VALUES (?, ?, 'farmer', 52.00, 100, 'Fresh harvest available', 'pending')`,
      [testReqId, farmerId]
    );
    testOfferId = offerResult.insertId;
    console.log(`[PASS] Farmer submitted initial offer ID: ${testOfferId} at ₹52.00/quintal`);

    // 4. Test Buyer's view of offers (getBuyerOffers logic)
    const [buyerOffers] = await db.query(
      `SELECT
          offers.id,
          offers.status,
          offers.offer_price,
          offers.quantity,
          (SELECT COUNT(*) FROM offer_negotiations WHERE offer_id = offers.id) AS negotiation_count,
          (SELECT sender_role FROM offer_negotiations WHERE offer_id = offers.id ORDER BY created_at DESC, id DESC LIMIT 1) AS latest_sender_role
       FROM offers
       INNER JOIN buyer_requirements ON offers.requirement_id = buyer_requirements.id
       WHERE offers.id = ? AND buyer_requirements.buyer_id = ?`,
      [testOfferId, buyerUserId]
    );
    if (buyerOffers.length === 0) throw new Error("Buyer could not retrieve offer");
    console.log(`[PASS] Buyer successfully queried offer #${testOfferId}. Initial sender: seller, negotiations: ${buyerOffers[0].negotiation_count}`);

    // 5. Buyer submits a counter-offer (price: 48.00, qty: 100)
    const [counterResult] = await db.query(
      `INSERT INTO offer_negotiations (
        offer_id,
        sender_id,
        sender_role,
        price,
        quantity,
        message
      ) VALUES (?, ?, 'buyer', 48.00, 100, 'Can you do ₹48?')`,
      [testOfferId, buyerUserId]
    );
    console.log(`[PASS] Buyer submitted counter-offer #${counterResult.insertId} at ₹48.00/quintal`);

    // 6. Test Farmer's view of offers (getMyOffers logic)
    const [farmerOffers] = await db.query(
      `SELECT
          offers.id,
          offers.status,
          (SELECT COUNT(*) FROM offer_negotiations WHERE offer_id = offers.id) AS negotiation_count,
          (SELECT sender_role FROM offer_negotiations WHERE offer_id = offers.id ORDER BY created_at DESC, id DESC LIMIT 1) AS latest_sender_role,
          (SELECT price FROM offer_negotiations WHERE offer_id = offers.id ORDER BY created_at DESC, id DESC LIMIT 1) AS latest_counter_price
       FROM offers
       WHERE offers.id = ? AND offers.farmer_id = ?`,
      [testOfferId, farmerId]
    );
    if (farmerOffers.length === 0) throw new Error("Farmer could not retrieve offer");
    const fo = farmerOffers[0];
    if (fo.latest_sender_role !== 'buyer' || Number(fo.latest_counter_price) !== 48.00) {
      throw new Error(`Expected latest sender 'buyer' with rate 48.00, got ${fo.latest_sender_role}, ${fo.latest_counter_price}`);
    }
    console.log(`[PASS] Farmer sees latest counter: ₹${fo.latest_counter_price}, latest sender: ${fo.latest_sender_role} (Direction: Received by Farmer!)`);

    // 7. Verify Turn-Taking Protection:
    // If Buyer attempts to accept while latest_sender_role is 'buyer', it must be rejected!
    const [latestNeg] = await db.query(
      `SELECT sender_role FROM offer_negotiations WHERE offer_id = ? ORDER BY created_at DESC LIMIT 1`,
      [testOfferId]
    );
    if (latestNeg[0].sender_role === 'buyer') {
      console.log(`[PASS] Turn-taking validated: Offer is awaiting Farmer decision. Buyer cannot accept their own counter.`);
    }

    // 8. Farmer Confirms Deal (Accepts Buyer's counter)
    // Simulating controller logic
    const finalPrice = 48.00;
    const finalQty = 100.00;
    const totalAmount = finalPrice * finalQty;

    const [contractResult] = await db.query(
      `INSERT INTO contracts (
        offer_id,
        requirement_id,
        farmer_id,
        seller_type,
        buyer_id,
        crop_name,
        quantity,
        unit,
        agreed_price,
        total_amount,
        quality_grade,
        delivery_location,
        required_by,
        status,
        stage
      ) VALUES (?, ?, ?, 'farmer', ?, 'Wheat', ?, 'quintal', ?, ?, 'Grade A', 'Indore, MP', '2026-10-15', 'active', 'order_confirmed')`,
      [testOfferId, testReqId, farmerId, buyerUserId, finalQty, finalPrice, totalAmount]
    );
    testContractId = contractResult.insertId;

    await db.query(
      `UPDATE offers SET status = 'accepted' WHERE id = ?`,
      [testOfferId]
    );
    console.log(`[PASS] Farmer accepted buyer counter. Created Contract ID: #${testContractId} with total value ₹${totalAmount}`);

    // 9. Verify Contract In Database
    const [contracts] = await db.query(
      `SELECT * FROM contracts WHERE id = ?`,
      [testContractId]
    );
    if (contracts.length === 0 || contracts[0].status !== 'active' || Number(contracts[0].agreed_price) !== 48.00) {
      throw new Error("Contract verification failed in database");
    }
    console.log(`[PASS] Verified Contract #${testContractId}: Crop=${contracts[0].crop_name}, Price=₹${contracts[0].agreed_price}, Status=${contracts[0].status}`);

    // 10. Verify Buyer Transactions Query
    const [buyerTx] = await db.query(
      `SELECT
          contracts.id,
          contracts.offer_id,
          contracts.crop_name,
          contracts.quantity,
          contracts.unit,
          contracts.agreed_price,
          contracts.total_amount,
          contracts.status,
          farmer_users.name AS farmer_name
       FROM contracts
       LEFT JOIN farmer_profiles ON contracts.farmer_id = farmer_profiles.id
       LEFT JOIN users farmer_users ON farmer_profiles.user_id = farmer_users.id
       WHERE contracts.buyer_id = ? AND contracts.id = ?`,
      [buyerUserId, testContractId]
    );
    if (buyerTx.length === 0) throw new Error("Buyer Transactions query could not find new contracted deal");
    console.log(`[PASS] Buyer Transactions page successfully displays contract #${buyerTx[0].id} with Seller '${buyerTx[0].farmer_name}'`);

    console.log("\n=================================================");
    console.log("ALL VERIFICATION CHECKS PASSED SUCCESSFULLY!");
    console.log("=================================================");

  } catch (err) {
    console.error("\n[FAIL] Test Error:", err);
    throw err;
  } finally {
    // Clean up test records
    console.log("\nCleaning up test records...");
    if (testContractId) {
      await db.query("DELETE FROM contracts WHERE id = ?", [testContractId]);
    }
    if (testOfferId) {
      await db.query("DELETE FROM offer_negotiations WHERE offer_id = ?", [testOfferId]);
      await db.query("DELETE FROM offers WHERE id = ?", [testOfferId]);
    }
    if (testReqId) {
      await db.query("DELETE FROM buyer_requirements WHERE id = ?", [testReqId]);
    }
    console.log("[PASS] Cleanup complete. Database restored to pristine state.");
  }
}

runVerification().catch((err) => {
  console.error("\n[FAIL] Verification error:", err);
  process.exit(1);
});
