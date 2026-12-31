import db from "./config/db.js";

async function checkAssam() {
  try {
    const [rows] = await db.query(`
      SELECT id, state, district, market, commodity, variety, grade, min_price, max_price, modal_price, arrival_date, fetched_at
      FROM market_price_history
      WHERE state = 'Assam'
      ORDER BY arrival_date DESC, modal_price DESC
      LIMIT 30
    `);
    console.log("Assam count:", rows.length);
    console.log(JSON.stringify(rows.slice(0, 10), null, 2));

    const [dupes] = await db.query(`
      SELECT market, commodity, arrival_date, COUNT(*) as c, GROUP_CONCAT(variety) as varieties, GROUP_CONCAT(modal_price) as prices
      FROM market_price_history
      WHERE state = 'Assam'
      GROUP BY market, commodity, arrival_date
      HAVING c > 1
    `);
    console.log("\nAssam duplicates within same date:", JSON.stringify(dupes, null, 2));

    // Check across dates for Assam
    const [acrossDates] = await db.query(`
      SELECT market, commodity, variety, grade, min_price, max_price, modal_price, COUNT(*) as c, GROUP_CONCAT(arrival_date) as dates
      FROM market_price_history
      WHERE state = 'Assam'
      GROUP BY market, commodity, variety, grade, min_price, max_price, modal_price
      HAVING c > 1
    `);
    console.log("\nAssam identical price across dates:", JSON.stringify(acrossDates, null, 2));

    process.exit(0);
  } catch (err) {
    console.error(err);
    process.exit(1);
  }
}

checkAssam();
