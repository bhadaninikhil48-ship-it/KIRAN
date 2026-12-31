import fs from "fs";
import path from "path";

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

function translateDistrictSim(rawKey, lang) {
  const dict = lang === "hi" ? hiJson.districts : lang === "mr" ? mrJson.districts : enJson.districts;
  if (!dict) return rawKey;

  if (dict[rawKey]) return dict[rawKey];
  const tc = toTitleCase(rawKey);
  if (dict[tc]) return dict[tc];
  const alias = DISTRICT_ALIASES[rawKey.toLowerCase()];
  if (alias && dict[alias]) return dict[alias];
  return rawKey;
}

const testDistricts = ["PUNE", "NASHIK", "AHMEDNAGAR", "AURANGABAD", "PATNA", "GAYA", "BEGUSARAI", "NAGPUR", "KOLHAPUR", "SOLAPUR"];

console.log("=== Testing Aniket-Thapa District Names with Translation System ===");
testDistricts.forEach(d => {
  const en = translateDistrictSim(d, "en");
  const hi = translateDistrictSim(d, "hi");
  const mr = translateDistrictSim(d, "mr");
  console.log(`${d.padEnd(12)} -> EN: ${en.padEnd(12)} | HI: ${hi.padEnd(12)} | MR: ${mr}`);
});
