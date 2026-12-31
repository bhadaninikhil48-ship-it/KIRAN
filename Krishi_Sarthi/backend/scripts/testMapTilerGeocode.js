import dotenv from "dotenv";
dotenv.config();

const key = process.env.MY_MAP_API_KEY ? process.env.MY_MAP_API_KEY.trim() : "";
if (!key) {
  console.error("[GEOCODE CONFIG ERROR] MY_MAP_API_KEY is not set in environment.");
  process.exit(1);
}

async function testGeocode(query) {
  try {
    const url = `https://api.maptiler.com/geocoding/${encodeURIComponent(query)}.json?key=${key}&country=in&limit=1`;
    const res = await fetch(url);
    const data = await res.json();
    const feature = data.features?.[0];
    if (feature) {
      console.log(`[GEOCODE SUCCESS] "${query}" -> place_name: "${feature.place_name}", center (lng, lat): [${feature.center[0]}, ${feature.center[1]}]`);
    } else {
      console.log(`[GEOCODE NO RESULT] "${query}"`);
    }
  } catch (err) {
    console.error(`[GEOCODE ERROR] "${query}":`, err.message);
  }
}

async function run() {
  await testGeocode("Gaya, Bihar");
  await testGeocode("Indore, Madhya Pradesh");
  await testGeocode("Nashik, Maharashtra");
  await testGeocode("Bilaspur, Chhattisgarh");
  process.exit(0);
}

run();
