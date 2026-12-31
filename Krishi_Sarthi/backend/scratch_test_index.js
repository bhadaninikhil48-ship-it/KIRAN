import db from "./config/db.js";

async function testIndex() {
  try {
    await db.query(`DELETE FROM market_price_history WHERE state = 'TestState'`);
    await db.query(`
      INSERT INTO market_price_history (state, district, market, commodity, variety, grade, min_price, max_price, modal_price, arrival_date)
      VALUES ('TestState', 'TestDistrict', 'TestMarket', 'TestCrop', 'TestVar', 'FAQ', 100, 200, 150, '2026-09-24')
    `);
    console.log("Insert 1 succeeded");
    
    try {
      await db.query(`
        INSERT INTO market_price_history (state, district, market, commodity, variety, grade, min_price, max_price, modal_price, arrival_date)
        VALUES ('TestState', 'TestDistrict', 'TestMarket', 'TestCrop', 'TestVar', 'FAQ', 120, 220, 170, '2026-09-24')
      `);
      console.log("Insert 2 succeeded");
    } catch (err) {
      console.log("Insert 2 failed with error:", err.code, err.message);
    }
  } finally {
    await db.query(`DELETE FROM market_price_history WHERE state = 'TestState'`);
    process.exit(0);
  }
}

testIndex();
