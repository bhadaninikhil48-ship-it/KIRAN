const BASE_URL = "http://localhost:5000";

async function testClientCheck() {
  console.log("==================================================");
  console.log("TESTING checkMspThreshold CLIENT LOGIC");
  console.log("==================================================");

  async function checkMspThreshold({ crop, price, unit = "quintal", grade = "", marketingYear = "2026-27" }) {
    if (!crop || price == null || isNaN(Number(price))) return { isBelowMsp: false, mspData: null };
    const numPrice = Number(price);
    if (numPrice <= 0) return { isBelowMsp: false, mspData: null };

    const searchParams = new URLSearchParams();
    if (crop) searchParams.append("crop", typeof crop === "string" ? crop.trim() : crop);
    if (grade && typeof grade === "string" && grade.trim()) searchParams.append("grade", grade.trim());
    if (unit) searchParams.append("unit", unit);
    if (marketingYear) searchParams.append("marketingYear", marketingYear);

    const queryString = searchParams.toString();
    const endpoint = `${BASE_URL}/api/msp/lookup${queryString ? `?${queryString}` : ""}`;
    const res = await fetch(endpoint).then(r => r.json());

    if (!res || !res.found || res.mspPerQuintal == null) return { isBelowMsp: false, mspData: null };

    const mspQtl = Number(res.mspPerQuintal);
    const isPerKg = (unit === "kg" && numPrice < 100);
    const threshold = isPerKg ? parseFloat((mspQtl / 100).toFixed(2)) : mspQtl;
    const effectiveUnit = isPerKg ? "kg" : "quintal";

    if (numPrice < threshold) {
      const difference = parseFloat((threshold - numPrice).toFixed(2));
      return {
        isBelowMsp: true,
        mspData: {
          crop,
          farmerPrice: numPrice,
          officialMsp: threshold,
          officialMspPerQuintal: mspQtl,
          unit: effectiveUnit,
          difference,
          officialCropName: res.officialCropName,
          gradeVariant: res.gradeVariant,
          season: res.season,
          marketingYear: res.marketingYear,
          source: res.source
        }
      };
    }
    return { isBelowMsp: false, mspData: null };
  }

  // 1. Wheat @ ₹2400 (below MSP ₹2585)
  const t1 = await checkMspThreshold({ crop: "Wheat", price: 2400 });
  console.log("Wheat @ 2400 isBelowMsp:", t1.isBelowMsp, "diff:", t1.mspData?.difference);

  // 2. Wheat @ ₹2600 (above MSP ₹2585)
  const t2 = await checkMspThreshold({ crop: "Wheat", price: 2600 });
  console.log("Wheat @ 2600 isBelowMsp:", t2.isBelowMsp);

  // 3. Wheat @ ₹2585 (equal to MSP)
  const t3 = await checkMspThreshold({ crop: "Wheat", price: 2585 });
  console.log("Wheat @ 2585 isBelowMsp:", t3.isBelowMsp);

  // 4. Crop with spaces & special characters: "Rapeseed & Mustard" @ ₹6000 (MSP ₹6200)
  const t4 = await checkMspThreshold({ crop: "Rapeseed & Mustard", price: 6000 });
  console.log("Rapeseed & Mustard @ 6000 isBelowMsp:", t4.isBelowMsp, "diff:", t4.mspData?.difference);

  // 5. Unmapped crop: Tomato @ ₹500
  const t5 = await checkMspThreshold({ crop: "Tomato", price: 500 });
  console.log("Tomato @ 500 isBelowMsp:", t5.isBelowMsp);

  const ok = t1.isBelowMsp === true && t2.isBelowMsp === false && t3.isBelowMsp === false && t4.isBelowMsp === true && t5.isBelowMsp === false;
  console.log("Client threshold tests:", ok ? "ALL PASSED" : "FAILED");
  process.exit(ok ? 0 : 1);
}

testClientCheck();
