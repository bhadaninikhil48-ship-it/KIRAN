import fs from "fs";
import path from "path";
import db from "../config/db.js";

// Load translation dictionaries
const enJson = JSON.parse(fs.readFileSync(path.resolve("../src/locales/en.json"), "utf8"));
const hiJson = JSON.parse(fs.readFileSync(path.resolve("../src/locales/hi.json"), "utf8"));
const mrJson = JSON.parse(fs.readFileSync(path.resolve("../src/locales/mr.json"), "utf8"));

const toTitleCase = (str) => {
  if (!str || typeof str !== "string") return "";
  return str.toLowerCase().replace(/(?:^|\s|-|\/)\S/g, (c) => c.toUpperCase());
};

const DISTRICT_ALIASES = {
  "ahilyanagar": "Ahmednagar",
  "ahmed nagar": "Ahmednagar",
  "chattrapati sambhajinagar": "Aurangabad",
  "chhatrapati sambhaji nagar": "Aurangabad",
  "dharashiv": "Osmanabad",
  "amarawati": "Amravati",
  "badwani": "Barwani",
  "anupur": "Anuppur",
  "purbi champaran": "East Champaran",
  "pashchim champaran": "West Champaran",
  "east champaran/ motihari": "East Champaran",
  "east champaran / motihari": "East Champaran",
  "west champaran/ bettiah": "West Champaran",
  "bhadohi(sant ravi nagar)": "Bhadohi",
  "kozhikode(calicut)": "Kozhikode",
  "garwal": "Garhwal",
  "nanital": "Nainital",
  "bhatinda": "Bathinda",
  "banaskanth": "Banaskantha",
  "sabarkanth": "Sabarkantha",
  "panchmahal": "Panchmahal",
  "panchmahals": "Panchmahal",
  "dohad": "Dahod",
  "bellary": "Ballari",
  "belagavi": "Belgaum",
  "bijapur": "Vijayapura",
  "gulbarga": "Kalaburagi",
  "shimoga": "Shivamogga",
  "chikmagalur": "Chikkamagaluru",
  "chikkamagaluru": "Chikkamagaluru",
  "mysore": "Mysuru",
  "mangalore": "Dakshina Kannada",
  "tumkur": "Tumakuru",
};

// Mirror exact translateDistrict logic from src/utils/translationHelpers.js
function translateDistrict(districtName, lang) {
  if (!districtName || typeof districtName !== "string") return districtName || "";
  const rawKey = districtName.trim();
  if (!rawKey) return "";

  const dict = lang === "hi" ? hiJson.districts : lang === "mr" ? mrJson.districts : enJson.districts;
  if (!dict) return districtName;

  // 1. Direct exact match
  if (dict[rawKey]) return dict[rawKey];

  // 2. Title-case match
  const titleCase = toTitleCase(rawKey);
  if (dict[titleCase]) return dict[titleCase];

  // 3. Alias match
  const lower = rawKey.toLowerCase();
  if (DISTRICT_ALIASES[lower] && dict[DISTRICT_ALIASES[lower]]) {
    return dict[DISTRICT_ALIASES[lower]];
  }

  // 4. Handle slashes
  if (rawKey.includes("/")) {
    const mainPart = toTitleCase(rawKey.split("/")[0].trim());
    if (dict[mainPart]) return dict[mainPart];
    if (DISTRICT_ALIASES[mainPart.toLowerCase()] && dict[DISTRICT_ALIASES[mainPart.toLowerCase()]]) {
      return dict[DISTRICT_ALIASES[mainPart.toLowerCase()]];
    }
  }

  // 5. Handle parentheses
  if (rawKey.includes("(")) {
    const mainPart = toTitleCase(rawKey.split("(")[0].trim());
    if (dict[mainPart]) return dict[mainPart];
    if (DISTRICT_ALIASES[mainPart.toLowerCase()] && dict[DISTRICT_ALIASES[mainPart.toLowerCase()]]) {
      return dict[DISTRICT_ALIASES[mainPart.toLowerCase()]];
    }
  }

  // 6. Safe fallback
  return districtName;
}

async function verifyAll() {
  console.log("============================================================");
  console.log("  VERIFY RESTORED ANIKET-THAPA DISTRICT & TRANSLATION FLOW  ");
  console.log("============================================================\n");

  let passed = 0;
  let failed = 0;

  function assert(condition, message) {
    if (condition) {
      console.log(`[PASS] ${message}`);
      passed++;
    } else {
      console.error(`[FAIL] ${message}`);
      failed++;
    }
  }

  // TEST 1: Aniket-Thapa API Accessibility & District Population
  console.log("--- 1. Testing Aniket-Thapa District Population ---");
  const testStates = ["maharashtra", "bihar", "uttar-pradesh"];
  for (const s of testStates) {
    try {
      const res = await fetch(`https://aniket-thapa.github.io/india-pincode-api/states/${s}.json`);
      assert(res.ok, `Aniket-Thapa endpoint accessible for '${s}' (status ${res.status})`);
      const data = await res.json();
      assert(Array.isArray(data.districts) && data.districts.length > 0, `'${s}' populated ${data.districts?.length} districts with { name, slug }`);
    } catch (e) {
      assert(false, `Fetch failed for '${s}': ${e.message}`);
    }
  }

  // TEST 2: District Translations Across Languages (EN, HI, MR)
  console.log("\n--- 2. Testing District Translations in EN, HI, MR ---");
  const sampleDistricts = [
    { raw: "PUNE", expectedHi: "पुणे", expectedMr: "पुणे" },
    { raw: "NASHIK", expectedHi: "नाशिक", expectedMr: "नाशिक" },
    { raw: "NAGPUR", expectedHi: "नागपुर", expectedMr: "नागपूर" },
    { raw: "KOLHAPUR", expectedHi: "कोल्हापुर", expectedMr: "कोल्हापूर" },
    { raw: "AURANGABAD", expectedHi: "औरंगाबाद", expectedMr: "औरंगाबाद" },
    { raw: "PATNA", expectedHi: "पटना", expectedMr: "पाटणा" },
    { raw: "GAYA", expectedHi: "गया", expectedMr: "गया" },
    { raw: "BEGUSARAI", expectedHi: "बेगूसराय", expectedMr: "बेगूसराय" },
  ];

  for (const item of sampleDistricts) {
    const en = translateDistrict(item.raw, "en");
    const hi = translateDistrict(item.raw, "hi");
    const mr = translateDistrict(item.raw, "mr");

    assert(Boolean(en), `[EN] '${item.raw}' -> '${en}'`);
    assert(hi === item.expectedHi, `[HI] '${item.raw}' -> '${hi}' (expected '${item.expectedHi}')`);
    assert(mr === item.expectedMr, `[MR] '${item.raw}' -> '${mr}' (expected '${item.expectedMr}')`);
  }

  // TEST 3: Market Fetching After District Selection
  console.log("\n--- 3. Testing Market Selection After District Selection ---");
  // Test case: State = Maharashtra, District = PUNE
  const [puneMarkets] = await db.query(
    "SELECT DISTINCT market FROM market_price_history WHERE LOWER(state) = LOWER(?) AND LOWER(district) = LOWER(?) AND market IS NOT NULL",
    ["Maharashtra", "PUNE"]
  );
  assert(puneMarkets.length > 0, `Query with district='PUNE' matched ${puneMarkets.length} markets (case-insensitive)`);
  console.log(`Markets in Pune: ${puneMarkets.map(m => m.market).join(", ")}`);

  // Test case: State = Maharashtra, District = NASHIK
  const [nashikMarkets] = await db.query(
    "SELECT DISTINCT market FROM market_price_history WHERE LOWER(state) = LOWER(?) AND LOWER(district) = LOWER(?) AND market IS NOT NULL",
    ["Maharashtra", "NASHIK"]
  );
  assert(nashikMarkets.length > 0, `Query with district='NASHIK' matched ${nashikMarkets.length} markets (case-insensitive)`);
  console.log(`Markets in Nashik: ${nashikMarkets.map(m => m.market).join(", ")}`);

  // TEST 4: Price Fetching After District Selection
  console.log("\n--- 4. Testing Price Fetching with Selected District ---");
  const [prices] = await db.query(
    "SELECT COUNT(*) AS total, MIN(modal_price) as min_p, MAX(modal_price) as max_p FROM market_price_history WHERE LOWER(state) = LOWER(?) AND LOWER(district) = LOWER(?)",
    ["Maharashtra", "PUNE"]
  );
  assert(prices[0].total > 0, `Price query for district='PUNE' found ${prices[0].total} price records (modal prices: ₹${prices[0].min_p} - ₹${prices[0].max_p})`);

  // TEST 5: Verify /price/districts is Disabled
  console.log("\n--- 5. Verifying /price/districts Route Status ---");
  try {
    const res = await fetch("http://localhost:5000/price/districts?state=Maharashtra");
    assert(res.status === 404, `Route /price/districts is disabled/not found (status = ${res.status})`);
  } catch (e) {
    console.log("Fetch error (server not on 5000 or disabled):", e.message);
  }

  console.log("\n============================================================");
  console.log(`TOTAL: ${passed + failed} | PASSED: ${passed} | FAILED: ${failed}`);
  console.log("============================================================\n");

  process.exit(failed > 0 ? 1 : 0);
}

verifyAll();
