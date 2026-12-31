import db from "./config/db.js";

async function testPrices() {
  const [bilaspurPrices] = await db.query(
    "SELECT state, district, market, commodity, modal_price, arrival_date FROM market_price_history WHERE LOWER(district) = ? ORDER BY arrival_date DESC LIMIT 10",
    ["bilaspur"]
  );
  console.log("Bilaspur prices in history (count: " + bilaspurPrices.length + "):", bilaspurPrices);

  const [wheatDistricts] = await db.query(
    "SELECT state, district, market, commodity, modal_price, arrival_date FROM market_price_history WHERE LOWER(commodity) = 'wheat' ORDER BY arrival_date DESC LIMIT 5"
  );
  console.log("Wheat districts in history:", wheatDistricts);

  const [indorePrices] = await db.query(
    "SELECT state, district, market, commodity, modal_price, arrival_date FROM market_price_history WHERE LOWER(district) = 'indore' LIMIT 5"
  );
  console.log("Indore history prices:", indorePrices);

  process.exit(0);
}

testPrices();
