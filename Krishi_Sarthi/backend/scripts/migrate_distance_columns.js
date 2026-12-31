import db from "../config/db.js";

async function runMigration() {
  console.log("=== Starting Distance System Schema Migration ===");

  const tablesToUpdate = [
    { table: "buyer_requirements", cols: ["latitude", "longitude"] },
    { table: "produce", cols: ["latitude", "longitude"] },
    { table: "farmer_profiles", cols: ["latitude", "longitude"] }
  ];

  for (const { table, cols } of tablesToUpdate) {
    try {
      const [columns] = await db.query(`DESCRIBE ${table}`);
      const existingColNames = new Set(columns.map(c => c.Field.toLowerCase()));

      for (const col of cols) {
        if (!existingColNames.has(col.toLowerCase())) {
          console.log(`Adding ${col} to ${table}...`);
          await db.query(`ALTER TABLE ${table} ADD COLUMN ${col} DECIMAL(10, 7) DEFAULT NULL`);
          console.log(`✓ Added ${col} to ${table}`);
        } else {
          console.log(`- ${col} already exists in ${table}`);
        }
      }
    } catch (err) {
      console.error(`Error migrating ${table}:`, err.message);
    }
  }

  console.log("=== Schema Migration Completed Successfully ===");
  process.exit(0);
}

runMigration().catch(err => {
  console.error("Migration fatal error:", err);
  process.exit(1);
});
