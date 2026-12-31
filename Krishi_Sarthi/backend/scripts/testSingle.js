import db from "../config/db.js";

async function testSingle() {
  const [rows] = await db.query(
    "SELECT * FROM market_price_history WHERE market = 'Thattanchavady APMC' AND commodity = 'Paddy(Common)' AND variety = 'ADT 39'"
  );
  console.log("DB rows before:", rows.length);

  const testRecord = {
    state: 'Pondicherry',
    district: 'Pondicherry',
    market: 'Thattanchavady APMC',
    commodity: 'Paddy(Common)',
    variety: 'ADT 39',
    grade: 'Grade Range-1',
    min_price: '2288.00',
    max_price: '2288.00',
    modal_price: '2288.00',
    arrival_date: '23/09/2026'
  };

  // What does SELECT latest return?
  const [latestRows] = await db.query(
    `SELECT id, min_price, max_price, modal_price
     FROM market_price_history
     WHERE state = ? AND district = ? AND market = ? AND commodity = ? AND variety = ? AND grade = ?
     ORDER BY arrival_date DESC, id DESC
     LIMIT 1`,
    [
      testRecord.state,
      testRecord.district,
      testRecord.market,
      testRecord.commodity,
      testRecord.variety,
      testRecord.grade,
    ]
  );
  console.log("Latest row found:", latestRows[0]);

  const latest = latestRows[0];
  const isUnchanged =
    latest &&
    Number(latest.min_price) === Number(testRecord.min_price) &&
    Number(latest.max_price) === Number(testRecord.max_price) &&
    Number(latest.modal_price) === Number(testRecord.modal_price);

  console.log("isUnchanged:", isUnchanged);
  process.exit(0);
}

testSingle();
