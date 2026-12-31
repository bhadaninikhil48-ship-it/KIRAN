import db from "../config/db.js";

async function migrateIndex() {
  try {
    console.log("Checking current indexes on market_price_history...");
    const [keys] = await db.query("SHOW KEYS FROM market_price_history");
    const uniqueKeyExists = keys.some((k) => k.Key_name === "unique_price_record");
    const newIndexExists = keys.some((k) => k.Key_name === "idx_price_identity");

    if (uniqueKeyExists) {
      console.log("Dropping strict unique constraint 'unique_price_record'...");
      await db.query("ALTER TABLE market_price_history DROP INDEX unique_price_record");
      console.log("Successfully dropped 'unique_price_record'.");
    } else {
      console.log("'unique_price_record' already removed or does not exist.");
    }

    if (!newIndexExists) {
      console.log("Creating composite performance index 'idx_price_identity'...");
      await db.query(
        "ALTER TABLE market_price_history ADD INDEX idx_price_identity (state, district, market, commodity, variety, grade, arrival_date)"
      );
      console.log("Successfully created 'idx_price_identity'.");
    } else {
      console.log("'idx_price_identity' already exists.");
    }

    const [updatedKeys] = await db.query("SHOW KEYS FROM market_price_history");
    console.log(
      "Updated indexes:",
      [...new Set(updatedKeys.map((k) => k.Key_name))]
    );
    process.exit(0);
  } catch (err) {
    console.error("Migration failed:", err);
    process.exit(1);
  }
}

migrateIndex();
