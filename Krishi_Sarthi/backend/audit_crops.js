import fs from 'fs';
import mysql from 'mysql2/promise';

async function main() {
  const conn = await mysql.createConnection({
    host: 'localhost',
    user: 'root',
    password: 'MySQL@#823',
    database: 'kiran',
    port: 3306
  });

  const [commRows] = await conn.query("SELECT DISTINCT commodity FROM market_price_history WHERE commodity IS NOT NULL AND commodity != '' ORDER BY commodity");
  const commodities = commRows.map(r => r.commodity.trim()).filter(Boolean);
  console.log('Distinct commodity count in market_price_history:', commodities.length);

  const [mpRows] = await conn.query("SELECT DISTINCT crop_name FROM market_prices WHERE crop_name IS NOT NULL AND crop_name != ''");
  const mpCrops = mpRows.map(r => r.crop_name.trim()).filter(Boolean);
  console.log('Distinct crop_name in market_prices:', mpCrops.length);

  const [prodRows] = await conn.query("SELECT DISTINCT crop_name FROM produce WHERE crop_name IS NOT NULL AND crop_name != ''");
  const prodCrops = prodRows.map(r => r.crop_name.trim()).filter(Boolean);
  console.log('Distinct crop_name in produce:', prodCrops.length);

  const [reqRows] = await conn.query("SELECT DISTINCT crop_name FROM buyer_requirements WHERE crop_name IS NOT NULL AND crop_name != ''");
  const reqCrops = reqRows.map(r => r.crop_name.trim()).filter(Boolean);
  console.log('Distinct crop_name in buyer_requirements:', reqCrops.length);

  const [lotRows] = await conn.query("SELECT DISTINCT crop_name FROM fpo_lots WHERE crop_name IS NOT NULL AND crop_name != ''");
  const lotCrops = lotRows.map(r => r.crop_name.trim()).filter(Boolean);
  console.log('Distinct crop_name in fpo_lots:', lotCrops.length);

  const allCropsSet = new Set([...commodities, ...mpCrops, ...prodCrops, ...reqCrops, ...lotCrops]);
  const allCrops = [...allCropsSet].sort();
  console.log('Total unique crops across DB:', allCrops.length);

  fs.writeFileSync('C:/Users/mohit/.gemini/antigravity/brain/9fa5e235-6b13-493a-aa3a-e55b5ac4dedb/scratch/db_crops.json', JSON.stringify(allCrops, null, 2));

  // Check existing locales
  const enLoc = JSON.parse(fs.readFileSync('c:/SIH2026/KIRAN/Krishi_Sarthi/src/locales/en.json', 'utf-8'));
  const hiLoc = JSON.parse(fs.readFileSync('c:/SIH2026/KIRAN/Krishi_Sarthi/src/locales/hi.json', 'utf-8'));
  const mrLoc = JSON.parse(fs.readFileSync('c:/SIH2026/KIRAN/Krishi_Sarthi/src/locales/mr.json', 'utf-8'));

  console.log('Existing crops in en.json:', Object.keys(enLoc.crops || {}).length);
  console.log('Existing crops in hi.json:', Object.keys(hiLoc.crops || {}).length);
  console.log('Existing crops in mr.json:', Object.keys(mrLoc.crops || {}).length);

  // Check if exactly 259
  if (allCrops.length === 259) {
    console.log('MATCHES EXACTLY 259 CROPS FROM DB!');
  } else {
    console.log(`Difference from 259: ${allCrops.length} vs 259`);
  }

  await conn.end();
}

main().catch(console.error);
