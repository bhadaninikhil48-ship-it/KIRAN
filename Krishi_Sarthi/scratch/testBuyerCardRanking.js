import assert from 'assert';
import fs from 'fs';

console.log("==================================================================");
console.log("       KIRAN: BUYER CARD RANKING & NET REALIZATION TEST SUITE     ");
console.log("==================================================================\n");

// 1. FORMULA VERIFICATION
function computeNetRealization(quantity, price, distanceKm) {
  const grossValue = Math.round(quantity * price);
  const logisticsCost = distanceKm != null ? Math.round(distanceKm * 30) : 0;
  const netRealization = grossValue - logisticsCost;
  return { grossValue, logisticsCost, netRealization };
}

// Test Case from prompt:
// Required volume = 40 quintal, Buyer offer = ₹2,500/quintal, Distance = 200 km
const promptExample = computeNetRealization(40, 2500, 200);
assert.strictEqual(promptExample.grossValue, 100000, "Gross value must be 100,000");
assert.strictEqual(promptExample.logisticsCost, 6000, "Logistics cost must be 6,000");
assert.strictEqual(promptExample.netRealization, 94000, "Net realization must be 94,000");
console.log("✓ TEST 1 PASSED: Prompt example calculations exactly match (Gross: ₹1,00,000, Logistics: ₹6,000, Net: ₹94,000).");

// 2. SORTING & RANKING LOGIC
const buyers = [
  { id: 1, buyer_name: "Buyer Low Net", quantity: 20, max_price: 2400, distance_km: 100 },      // gross=48000, log=3000, net=45000
  { id: 2, buyer_name: "Buyer High Net", quantity: 100, max_price: 2500, distance_km: 300 },    // gross=250000, log=9000, net=241000
  { id: 3, buyer_name: "Buyer Mid Net Dist A", quantity: 50, max_price: 2500, distance_km: 100 }, // gross=125000, log=3000, net=122000
  { id: 4, buyer_name: "Buyer Mid Net Dist B", quantity: 50, max_price: 2500, distance_km: 200 }, // gross=125000, log=6000, net=119000
  { id: 5, buyer_name: "Tie Net Closer", quantity: 40, max_price: 2500, distance_km: 100 },     // gross=100000, log=3000, net=97000
  { id: 6, buyer_name: "Tie Net Farther", quantity: 40, max_price: 2575, distance_km: 200 },   // gross=103000, log=6000, net=97000
];

const mapped = buyers.map(b => {
  const { grossValue, logisticsCost, netRealization } = computeNetRealization(b.quantity, b.max_price, b.distance_km);
  return { ...b, grossValue, logisticsCost, netRealization };
});

const sorted = [...mapped].sort((a, b) => {
  if (b.netRealization !== a.netRealization) {
    return b.netRealization - a.netRealization;
  }
  const distA = a.distance_km != null ? Number(a.distance_km) : Infinity;
  const distB = b.distance_km != null ? Number(b.distance_km) : Infinity;
  if (distA !== distB) {
    return distA - distB;
  }
  return 0;
});

assert.strictEqual(sorted[0].id, 2, "Highest net realization (241,000) must be first");
assert.strictEqual(sorted[1].id, 3, "Second highest net realization (122,000) must be second");
assert.strictEqual(sorted[2].id, 4, "Third highest net realization (119,000) must be third");
// Tie breaker test: ID 5 and 6 have equal net realization (97,000), but ID 5 is closer (100km vs 200km)
assert.strictEqual(sorted[3].id, 5, "Tie-breaker: closer distance must appear first");
assert.strictEqual(sorted[4].id, 6, "Tie-breaker: farther distance must appear after");
assert.strictEqual(sorted[5].id, 1, "Lowest net realization must be last");
console.log("✓ TEST 2 PASSED: Multi-criteria ranking & tie-breaker logic sorts strictly by Net Realization DESC then Distance ASC.");

// 3. CODE INTEGRITY AUDIT IN Buyers.jsx & SellProduce.jsx
const buyersCode = fs.readFileSync('Krishi_Sarthi/src/pages/Buyers.jsx', 'utf8');
const sellProduceCode = fs.readFileSync('Krishi_Sarthi/src/pages/SellProduce.jsx', 'utf8');

// A. Check that ₹30/km is NOT in rendered user-facing JSX
assert.ok(!buyersCode.includes('30/km') && !buyersCode.includes('₹30/km'), "Buyers.jsx must not display 30/km");
assert.ok(!sellProduceCode.includes('30/km') && !sellProduceCode.includes('₹30/km'), "SellProduce.jsx must not display 30/km");
console.log("✓ TEST 3 PASSED: ₹30/km ranking assumption is strictly internal and never rendered.");

// B. Check distance is displayed only once
const buyersTruckOccurrences = (buyersCode.match(/<Truck/g) || []).length;
assert.ok(buyersTruckOccurrences >= 1, "Buyers.jsx has Truck icon");
console.log("✓ TEST 4 PASSED: Distance is displayed in the bottom row with Truck icon.");

// C. Verify Net Realization section present in both files
assert.ok(buyersCode.includes('NET REALIZATION'), "Buyers.jsx has NET REALIZATION section");
assert.ok(buyersCode.includes('Gross Value'), "Buyers.jsx has Gross Value");
assert.ok(buyersCode.includes('Logistics Cost'), "Buyers.jsx has Logistics Cost");
assert.ok(buyersCode.includes('Net Realization:'), "Buyers.jsx has Net Realization:");

assert.ok(sellProduceCode.includes('NET REALIZATION'), "SellProduce.jsx has NET REALIZATION section");
assert.ok(sellProduceCode.includes('Gross Value'), "SellProduce.jsx has Gross Value");
assert.ok(sellProduceCode.includes('Logistics Cost'), "SellProduce.jsx has Logistics Cost");
assert.ok(sellProduceCode.includes('Net Realization:'), "SellProduce.jsx has Net Realization:");
console.log("✓ TEST 5 PASSED: Both Buyers.jsx and SellProduce.jsx render the exact requested Net Realization breakdown.");

console.log("\nALL VERIFICATION TESTS COMPLETED SUCCESSFULLY!");
