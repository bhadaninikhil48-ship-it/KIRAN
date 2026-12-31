import db from "../config/db.js";

async function inspectTables() {
  for (const table of ['users', 'addresses', 'farmer_profiles', 'buyer_requirements', 'produce', 'offers']) {
    try {
      const [cols] = await db.query(`DESCRIBE ${table}`);
      console.log(`=== ${table} ===`);
      console.log(cols.map(c => `${c.Field} (${c.Type})`).join(', '));
    } catch (e) {
      console.log(`Error inspecting ${table}:`, e.message);
    }
  }
  process.exit(0);
}

inspectTables();
