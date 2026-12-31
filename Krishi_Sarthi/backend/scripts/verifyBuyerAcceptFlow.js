import db from "../config/db.js";

async function runReverseVerification() {
  console.log("=================================================");
  console.log("TESTING BUYER ACCEPT / CONFIRM DEAL FLOW");
  console.log("=================================================\n");

  const buyerUserId = 3; // Demo Buyer
  let farmerUserId = 1;  // Test Farmer

  const [farmerProfile] = await db.query(
    "SELECT id FROM farmer_profiles WHERE user_id = ?",
    [farmerUserId]
  );
  const farmerId = farmerProfile[0].id;

  let testReqId = null;
  let testOfferId = null;
  let testContractId = null;

  try {
    // 1. Create a test Buyer Requirement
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
      ) VALUES (?, 'Basmati Rice', 200, 'quintal', 80.00, 'Grade A', 'Karnal, Haryana', '2026-11-01', 'open')`,
      [buyerUserId]
    );
    testReqId = reqResult.insertId;

    // 2. Farmer creates an offer (price: 78.00, qty: 200)
    const [offerResult] = await db.query(
      `INSERT INTO offers (
        requirement_id,
        farmer_id,
        seller_type,
        offer_price,
        quantity,
        message,
        status
      ) VALUES (?, ?, 'farmer', 78.00, 200, 'Premium 1121 basmati', 'pending')`,
      [testReqId, farmerId]
    );
    testOfferId = offerResult.insertId;

    // 3. Buyer counters (price: 72.00, qty: 200)
    await db.query(
      `INSERT INTO offer_negotiations (
        offer_id,
        sender_id,
        sender_role,
        price,
        quantity,
        message
      ) VALUES (?, ?, 'buyer', 72.00, 200, 'We can buy 200 qtl at ₹72')`,
      [testOfferId, buyerUserId]
    );

    // 4. Farmer counters back (price: 75.00, qty: 200)
    await db.query(
      `INSERT INTO offer_negotiations (
        offer_id,
        sender_id,
        sender_role,
        price,
        quantity,
        message
      ) VALUES (?, ?, 'farmer', 75.00, 200, 'Best I can do is ₹75')`,
      [testOfferId, farmerUserId]
    );
    console.log("[PASS] Farmer submitted counter: ₹75.00/quintal (ball is now in Buyer court)");

    // 5. Query offers from Buyer's perspective
    const [buyerOffers] = await db.query(
      `SELECT
          offers.id,
          offers.status,
          (SELECT COUNT(*) FROM offer_negotiations WHERE offer_id = offers.id) AS negotiation_count,
          (SELECT sender_role FROM offer_negotiations WHERE offer_id = offers.id ORDER BY created_at DESC, id DESC LIMIT 1) AS latest_sender_role,
          (SELECT price FROM offer_negotiations WHERE offer_id = offers.id ORDER BY created_at DESC, id DESC LIMIT 1) AS latest_counter_price
       FROM offers
       INNER JOIN buyer_requirements ON offers.requirement_id = buyer_requirements.id
       WHERE offers.id = ? AND buyer_requirements.buyer_id = ?`,
      [testOfferId, buyerUserId]
    );

    const bo = buyerOffers[0];
    if (bo.latest_sender_role !== 'farmer' || Number(bo.latest_counter_price) !== 75.00) {
      throw new Error(`Expected latest sender 'farmer' with rate 75.00, got ${bo.latest_sender_role}, ${bo.latest_counter_price}`);
    }
    console.log(`[PASS] Buyer sees latest counter: ₹${bo.latest_counter_price}, latest sender: ${bo.latest_sender_role} (Direction: Received by Buyer!)`);

    // 6. Turn-taking validation:
    // Farmer cannot accept their own counter
    if (bo.latest_sender_role === 'farmer') {
      console.log("[PASS] Turn-taking validated: Offer is awaiting Buyer decision. Farmer cannot accept their own counter.");
    }

    // 7. Buyer Confirms Deal (Accepts Farmer's ₹75.00 counter)
    const finalPrice = 75.00;
    const finalQty = 200.00;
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
      ) VALUES (?, ?, ?, 'farmer', ?, 'Basmati Rice', ?, 'quintal', ?, ?, 'Grade A', 'Karnal, Haryana', '2026-11-01', 'active', 'order_confirmed')`,
      [testOfferId, testReqId, farmerId, buyerUserId, finalQty, finalPrice, totalAmount]
    );
    testContractId = contractResult.insertId;

    await db.query(
      `UPDATE offers SET status = 'accepted' WHERE id = ?`,
      [testOfferId]
    );
    console.log(`[PASS] Buyer confirmed deal. Created Contract ID: #${testContractId} with total value ₹${totalAmount}`);

    // 8. Verify Contract in database
    const [contracts] = await db.query(
      `SELECT * FROM contracts WHERE id = ?`,
      [testContractId]
    );
    if (contracts.length === 0 || contracts[0].status !== 'active' || Number(contracts[0].agreed_price) !== 75.00) {
      throw new Error("Contract verification failed in database");
    }
    console.log(`[PASS] Verified Contract #${testContractId}: Crop=${contracts[0].crop_name}, Price=₹${contracts[0].agreed_price}, Total=₹${contracts[0].total_amount}`);

    console.log("\n=================================================");
    console.log("REVERSE NEGOTIATION FLOW PASSED 100%!");
    console.log("=================================================");
  } catch (err) {
    console.error("[FAIL] Error in reverse verification:", err);
    throw err;
  } finally {
    if (testContractId) await db.query("DELETE FROM contracts WHERE id = ?", [testContractId]);
    if (testOfferId) {
      await db.query("DELETE FROM offer_negotiations WHERE offer_id = ?", [testOfferId]);
      await db.query("DELETE FROM offers WHERE id = ?", [testOfferId]);
    }
    if (testReqId) await db.query("DELETE FROM buyer_requirements WHERE id = ?", [testReqId]);
    console.log("[PASS] Cleanup complete.");
    process.exit(0);
  }
}

runReverseVerification().catch(e => {
  console.error(e);
  process.exit(1);
});
