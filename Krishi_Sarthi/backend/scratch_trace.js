import db from "./config/db.js";

async function traceHistory() {
  try {
    const [rows] = await db.query(`
      SELECT id, state, district, market, commodity, variety, grade, min_price, max_price, modal_price, arrival_date, fetched_at
      FROM market_price_history
      WHERE market = 'Gingee(Uzhavar Sandhai )' AND commodity = 'Amaranthus'
      ORDER BY arrival_date ASC, id ASC
    `);
    console.log("Trace Gingee Amaranthus:", rows);

    const [changedRows] = await db.query(`
      SELECT market, commodity, variety, grade, COUNT(DISTINCT modal_price) as price_changes, COUNT(*) as total_obs
      FROM market_price_history
      GROUP BY state, district, market, commodity, variety, grade
      HAVING price_changes > 1
      LIMIT 5
    `);
    console.log("\nSample where price actually changed across dates:", changedRows);

    if (changedRows.length > 0) {
      const r = changedRows[0];
      const [history] = await db.query(`
        SELECT id, arrival_date, min_price, max_price, modal_price, fetched_at
        FROM market_price_history
        WHERE market = ? AND commodity = ? AND variety = ? AND grade = ?
        ORDER BY arrival_date ASC
      `, [r.market, r.commodity, r.variety, r.grade]);
      console.log(`\nHistory of changing commodity (${r.market} - ${r.commodity}):`, history);
    }

    process.exit(0);
  } catch (err) {
    console.error(err);
    process.exit(1);
  }
}

traceHistory();
