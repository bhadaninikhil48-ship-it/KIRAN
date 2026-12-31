import fs from "fs";

const enPath = "../src/locales/en.json";
const en = JSON.parse(fs.readFileSync(enPath, "utf-8"));
const enCrops = Object.keys(en.crops || {});

console.log("=== EN.JSON CROPS ===");
console.log("Total crops in en.json:", enCrops.length);

const hiPath = "../src/locales/hi.json";
const hi = JSON.parse(fs.readFileSync(hiPath, "utf-8"));
const hiCrops = Object.keys(hi.crops || {});
console.log("Total crops in hi.json:", hiCrops.length);

const mrPath = "../src/locales/mr.json";
const mr = JSON.parse(fs.readFileSync(mrPath, "utf-8"));
const mrCrops = Object.keys(mr.crops || {});
console.log("Total crops in mr.json:", mrCrops.length);

console.log("\nFirst 10 crops:", enCrops.slice(0, 10));
console.log("Last 10 crops:", enCrops.slice(-10));

// Check cropImageMap.js
const mapText = fs.readFileSync("../src/utils/cropImageMap.js", "utf-8");
const regMatch = mapText.match(/const CROP_IMAGE_REGISTRY = \{([\s\S]*?)\n\};/);
if (regMatch) {
  const regKeys = [...regMatch[1].matchAll(/"([^"]+)":\s*\{/g)].map(m => m[1]);
  console.log("\nTotal keys in CROP_IMAGE_REGISTRY:", regKeys.length);
  const diff = enCrops.filter(k => !regKeys.includes(k));
  console.log("Crops in en.json but missing in CROP_IMAGE_REGISTRY:", diff.length, diff);
  const diff2 = regKeys.filter(k => !enCrops.includes(k));
  console.log("Crops in CROP_IMAGE_REGISTRY but missing in en.json:", diff2.length, diff2);
}
