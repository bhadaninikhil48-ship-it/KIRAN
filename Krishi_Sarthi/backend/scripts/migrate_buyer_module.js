import db from "../config/db.js";

async function runMigration() {
  console.log("=== STARTING BUYER MODULE SCHEMA MIGRATION ===");

  try {
    // 1. Inspect contracts table columns and constraints
    const [contractCols] = await db.query("DESCRIBE contracts");
    const colNames = contractCols.map((c) => c.Field);

    // Drop foreign keys on offer_id and requirement_id if needed, to make them nullable
    console.log("Checking contracts constraints...");
    const [fks] = await db.query(
      `SELECT CONSTRAINT_NAME, COLUMN_NAME 
       FROM information_schema.KEY_COLUMN_USAGE 
       WHERE TABLE_SCHEMA = DATABASE() 
         AND TABLE_NAME = 'contracts' 
         AND REFERENCED_TABLE_NAME IS NOT NULL`
    );
    console.log("Existing FKs on contracts:", fks);

    const offerFk = fks.find((f) => f.COLUMN_NAME === "offer_id");
    if (offerFk) {
      console.log(`Dropping FK ${offerFk.CONSTRAINT_NAME} on contracts.offer_id...`);
      await db.query(`ALTER TABLE contracts DROP FOREIGN KEY ${offerFk.CONSTRAINT_NAME}`);
    }

    const reqFk = fks.find((f) => f.COLUMN_NAME === "requirement_id");
    if (reqFk) {
      console.log(`Dropping FK ${reqFk.CONSTRAINT_NAME} on contracts.requirement_id...`);
      await db.query(`ALTER TABLE contracts DROP FOREIGN KEY ${reqFk.CONSTRAINT_NAME}`);
    }

    // Modify offer_id and requirement_id to be NULLABLE
    console.log("Making offer_id and requirement_id nullable in contracts...");
    await db.query("ALTER TABLE contracts MODIFY COLUMN offer_id INT NULL DEFAULT NULL");
    await db.query("ALTER TABLE contracts MODIFY COLUMN requirement_id INT NULL DEFAULT NULL");

    // Re-add safe foreign keys (allow NULL)
    console.log("Re-adding safe foreign keys on offer_id and requirement_id...");
    try {
      await db.query(
        "ALTER TABLE contracts ADD CONSTRAINT fk_contracts_offer FOREIGN KEY (offer_id) REFERENCES offers(id) ON DELETE CASCADE"
      );
    } catch (e) {
      console.log("fk_contracts_offer notice:", e.message);
    }
    try {
      await db.query(
        "ALTER TABLE contracts ADD CONSTRAINT fk_contracts_requirement FOREIGN KEY (requirement_id) REFERENCES buyer_requirements(id) ON DELETE CASCADE"
      );
    } catch (e) {
      console.log("fk_contracts_requirement notice:", e.message);
    }

    // Add produce_id if missing
    if (!colNames.includes("produce_id")) {
      console.log("Adding produce_id to contracts...");
      await db.query("ALTER TABLE contracts ADD COLUMN produce_id INT DEFAULT NULL AFTER fpo_lot_id");
      try {
        await db.query(
          "ALTER TABLE contracts ADD CONSTRAINT fk_contracts_produce FOREIGN KEY (produce_id) REFERENCES produce(id) ON DELETE SET NULL"
        );
      } catch (e) {
        console.log("fk_contracts_produce notice:", e.message);
      }
    } else {
      console.log("contracts.produce_id already exists.");
    }

    // Add stage if missing
    if (!colNames.includes("stage")) {
      console.log("Adding stage column to contracts...");
      await db.query("ALTER TABLE contracts ADD COLUMN stage VARCHAR(50) NOT NULL DEFAULT 'order_confirmed' AFTER status");
    } else {
      console.log("contracts.stage already exists.");
    }

    // Add cancelled_by, cancellation_reason, cancelled_at if missing
    if (!colNames.includes("cancelled_by")) {
      console.log("Adding cancelled_by to contracts...");
      await db.query("ALTER TABLE contracts ADD COLUMN cancelled_by INT DEFAULT NULL AFTER stage");
    }
    if (!colNames.includes("cancellation_reason")) {
      console.log("Adding cancellation_reason to contracts...");
      await db.query("ALTER TABLE contracts ADD COLUMN cancellation_reason TEXT DEFAULT NULL AFTER cancelled_by");
    }
    if (!colNames.includes("cancelled_at")) {
      console.log("Adding cancelled_at to contracts...");
      await db.query("ALTER TABLE contracts ADD COLUMN cancelled_at TIMESTAMP NULL DEFAULT NULL AFTER cancellation_reason");
    }

    // Backfill stage for existing contracts
    console.log("Backfilling stage for existing contracts...");
    await db.query("UPDATE contracts SET stage = 'payment_successful' WHERE status = 'completed' AND (stage IS NULL OR stage = '' OR stage = 'order_confirmed')");
    await db.query("UPDATE contracts SET stage = 'cancelled' WHERE status = 'cancelled' AND (stage IS NULL OR stage = '' OR stage = 'order_confirmed')");
    await db.query("UPDATE contracts SET stage = 'order_confirmed' WHERE status = 'active' AND (stage IS NULL OR stage = '')");

    // 2. Check produce table for expected_price
    const [produceCols] = await db.query("DESCRIBE produce");
    const pColNames = produceCols.map((c) => c.Field);
    if (!pColNames.includes("expected_price")) {
      console.log("Adding expected_price to produce table...");
      await db.query("ALTER TABLE produce ADD COLUMN expected_price DECIMAL(10, 2) DEFAULT NULL AFTER unit");
    } else {
      console.log("produce.expected_price already exists.");
    }

    // 3. Check buyer_requirements table for notes
    const [reqCols] = await db.query("DESCRIBE buyer_requirements");
    const rColNames = reqCols.map((c) => c.Field);
    if (!rColNames.includes("notes")) {
      console.log("Adding notes to buyer_requirements table...");
      await db.query("ALTER TABLE buyer_requirements ADD COLUMN notes TEXT DEFAULT NULL AFTER location");
    } else {
      console.log("buyer_requirements.notes already exists.");
    }

    console.log("=== MIGRATION COMPLETED SUCCESSFULLY ===");
    process.exit(0);
  } catch (error) {
    console.error("Migration failed:", error);
    process.exit(1);
  }
}

runMigration();
