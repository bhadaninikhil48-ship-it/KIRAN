import db from "../config/db.js";

async function inspect() {
  const [rows] = await db.query(
    "SELECT id, state, district, market, commodity, variety, grade, arrival_date, created_at, modal_price FROM market_price_history WHERE id > 248200 ORDER BY id ASC"
  );
  console.log("Count:", rows.length);
  for (const r of rows) {
    console.log(r);
  }
  process.exit(0);
}

inspect();
