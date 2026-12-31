import db from "../config/db.js";

async function cleanupDemoBuyers() {
  console.log("===============================================================");
  console.log("CLEANUP DEMO / TEST BUYER DATA");
  console.log("===============================================================\n");

  const connection = await db.getConnection();

  try {
    await connection.beginTransaction();

    // 1. Identify demo/test buyer users (User 3, 7, 8)
    const demoUserIds = [3, 7, 8];

    const [usersToDelete] = await connection.query(
      "SELECT id, name, email, role, created_at FROM users WHERE id IN (?)",
      [demoUserIds]
    );

    console.log("Demo / Test Buyer users to delete:");
    console.table(usersToDelete);

    if (usersToDelete.length === 0) {
      console.log("No demo users found. Already cleaned up!");
      await connection.rollback();
      return;
    }

    // Verify none of them are Ramesh Kumar (13) or Omkar Singh (12)
    const hasGenuine = usersToDelete.some(u => u.id === 13 || u.id === 12);
    if (hasGenuine) {
      throw new Error("ABORT: Attempted to delete a genuine buyer user!");
    }

    // 2. Identify demo requirements (1, 2, 3, 4, 5, 6, 7, 8, 9)
    const [reqsToDelete] = await connection.query(
      "SELECT id, buyer_id, crop_name, quantity, unit, location FROM buyer_requirements WHERE buyer_id IN (?)",
      [demoUserIds]
    );
    console.log(`Demo requirements to delete: ${reqsToDelete.length} rows`);
    console.table(reqsToDelete);

    const demoReqIds = reqsToDelete.map(r => r.id);

    // 3. Identify demo offers
    let demoOfferIds = [];
    if (demoReqIds.length > 0) {
      const [offers] = await connection.query(
        "SELECT id, requirement_id FROM offers WHERE requirement_id IN (?)",
        [demoReqIds]
      );
      demoOfferIds = offers.map(o => o.id);
      console.log(`Demo offers to delete: ${demoOfferIds.length} rows (IDs: ${demoOfferIds.join(", ")})`);
    }

    // 4. Delete offer negotiations for demo offers
    if (demoOfferIds.length > 0) {
      const [negResult] = await connection.query(
        "DELETE FROM offer_negotiations WHERE offer_id IN (?)",
        [demoOfferIds]
      );
      console.log(`Deleted ${negResult.affectedRows} offer negotiations`);
    }

    // 5. Delete demo contracts
    if (demoReqIds.length > 0 || demoOfferIds.length > 0) {
      let contractQuery = "DELETE FROM contracts WHERE buyer_id IN (?)";
      const params = [demoUserIds];
      if (demoReqIds.length > 0) {
        contractQuery += " OR requirement_id IN (?)";
        params.push(demoReqIds);
      }
      if (demoOfferIds.length > 0) {
        contractQuery += " OR offer_id IN (?)";
        params.push(demoOfferIds);
      }
      const [contractResult] = await connection.query(contractQuery, params);
      console.log(`Deleted ${contractResult.affectedRows} demo contracts`);
    }

    // 6. Delete demo offers
    if (demoOfferIds.length > 0) {
      const [offerResult] = await connection.query(
        "DELETE FROM offers WHERE id IN (?)",
        [demoOfferIds]
      );
      console.log(`Deleted ${offerResult.affectedRows} demo offers`);
    }

    // 7. Delete demo addresses for users 3, 7, 8
    const [addrResult] = await connection.query(
      "DELETE FROM addresses WHERE user_id IN (?)",
      [demoUserIds]
    );
    console.log(`Deleted ${addrResult.affectedRows} demo addresses`);

    // 8. Delete demo buyer requirements
    if (demoReqIds.length > 0) {
      const [reqResult] = await connection.query(
        "DELETE FROM buyer_requirements WHERE id IN (?)",
        [demoReqIds]
      );
      console.log(`Deleted ${reqResult.affectedRows} demo buyer requirements`);
    }

    // 9. Delete demo buyer users
    const [userResult] = await connection.query(
      "DELETE FROM users WHERE id IN (?)",
      [demoUserIds]
    );
    console.log(`Deleted ${userResult.affectedRows} demo users`);

    await connection.commit();
    console.log("\n[SUCCESS] Confirmed demo/test buyer data cleaned up from database successfully!");

  } catch (err) {
    await connection.rollback();
    console.error("Cleanup failed, transaction rolled back:", err);
    process.exit(1);
  } finally {
    connection.release();
    process.exit(0);
  }
}

cleanupDemoBuyers();
