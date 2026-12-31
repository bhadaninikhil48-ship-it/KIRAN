import db from "./config/db.js";

async function checkStateDupes() {
  try {
    // Check across all states: where the same (market, commodity) appears multiple times on the same arrival_date
    const [dupesSameDay] = await db.query(`
      SELECT state, market, commodity, arrival_date, COUNT(*) as c, 
             GROUP_CONCAT(id) as ids,
             GROUP_CONCAT(variety) as varieties, 
             GROUP_CONCAT(grade) as grades, 
             GROUP_CONCAT(modal_price) as prices,
             GROUP_CONCAT(min_price) as min_prices,
             GROUP_CONCAT(max_price) as max_prices
      FROM market_price_history
      GROUP BY state, market, commodity, arrival_date
      HAVING c > 1
      ORDER BY c DESC
      LIMIT 20
    `);
    console.log("Total same day (state, market, commodity, arrival_date) groups with c > 1 (limit 20):", dupesSameDay.length);
    console.log(JSON.stringify(dupesSameDay.slice(0, 10), null, 2));

    // Specifically: Are there cases where same (state, market, commodity, arrival_date) has IDENTICAL PRICES (min, max, modal)?
    const [identicalPrices] = await db.query(`
      SELECT state, market, commodity, arrival_date, min_price, max_price, modal_price, COUNT(*) as c,
             GROUP_CONCAT(id) as ids,
             GROUP_CONCAT(variety) as varieties,
             GROUP_CONCAT(grade) as grades
      FROM market_price_history
      GROUP BY state, market, commodity, arrival_date, min_price, max_price, modal_price
      HAVING c > 1
      ORDER BY c DESC
      LIMIT 20
    `);
    console.log("\nIdentical prices on same day for same market + commodity:", identicalPrices.length);
    console.log(JSON.stringify(identicalPrices.slice(0, 5), null, 2));

    // Count how many total records have identical (state, market, commodity, arrival_date, min_price, max_price, modal_price)
    const [totalIdentical] = await db.query(`
      SELECT SUM(c - 1) as total_redundant_same_day
      FROM (
        SELECT COUNT(*) as c
        FROM market_price_history
        GROUP BY state, market, commodity, arrival_date, min_price, max_price, modal_price
        HAVING c > 1
      ) as sub
    `);
    console.log("\nTotal redundant on SAME day with identical price:", totalIdentical[0]);

    // Check across CONSECUTIVE dates:
    // If Day 1 and Day 2 have the exact same price for (state, district, market, commodity, variety, grade)
    const [consecutiveSame] = await db.query(`
      SELECT state, district, market, commodity, variety, grade, min_price, max_price, modal_price,
             COUNT(*) as days_with_same_price,
             GROUP_CONCAT(arrival_date ORDER BY arrival_date) as dates
      FROM market_price_history
      GROUP BY state, district, market, commodity, variety, grade, min_price, max_price, modal_price
      HAVING days_with_same_price > 1
      ORDER BY days_with_same_price DESC
      LIMIT 10
    `);
    console.log("\nConsecutive / repeated days with exact same price:", consecutiveSame.length);
    console.log(JSON.stringify(consecutiveSame.slice(0, 5), null, 2));

    process.exit(0);
  } catch (err) {
    console.error(err);
    process.exit(1);
  }
}

checkStateDupes();
