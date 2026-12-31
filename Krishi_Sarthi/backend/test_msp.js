import { lookupMsp, convertMspToUnit, getAllMspRecords } from "./services/mspService.js";

async function runTests() {
  console.log("==================================================");
  console.log("RUNNING KIRAN MSP BACKEND FOUNDATION TESTS");
  console.log("==================================================\n");

  let passedCount = 0;
  let failedCount = 0;

  function assert(condition, testName, details = "") {
    if (condition) {
      console.log(`✓ PASS: ${testName} ${details ? "- " + details : ""}`);
      passedCount++;
    } else {
      console.error(`✗ FAIL: ${testName} ${details ? "- " + details : ""}`);
      failedCount++;
    }
  }

  // Test 1: Wheat -> ₹2585
  const res1 = await lookupMsp({ crop: "Wheat", marketingYear: "2026-27" });
  assert(
    res1.found === true && res1.mspPerQuintal === 2585 && res1.officialCropName === "Wheat",
    "Test 1: Wheat -> ₹2585",
    `Found: ${res1.found}, MSP: ₹${res1.mspPerQuintal}`
  );

  // Test 2: Paddy Common -> ₹2441 (tested both via composite name and separate gradeVariant)
  const res2a = await lookupMsp({ crop: "Paddy Common", marketingYear: "2026-27" });
  const res2b = await lookupMsp({ crop: "Paddy", gradeVariant: "Common", marketingYear: "2026-27" });
  assert(
    res2a.found === true && res2a.mspPerQuintal === 2441 &&
    res2b.found === true && res2b.mspPerQuintal === 2441,
    "Test 2: Paddy Common -> ₹2441",
    `Composite MSP: ₹${res2a.mspPerQuintal}, Param MSP: ₹${res2b.mspPerQuintal}`
  );

  // Test 3: Paddy Grade A -> ₹2461
  const res3a = await lookupMsp({ crop: "Paddy Grade A", marketingYear: "2026-27" });
  const res3b = await lookupMsp({ crop: "Paddy", gradeVariant: "Grade A", marketingYear: "2026-27" });
  assert(
    res3a.found === true && res3a.mspPerQuintal === 2461 &&
    res3b.found === true && res3b.mspPerQuintal === 2461,
    "Test 3: Paddy Grade A -> ₹2461",
    `Composite MSP: ₹${res3a.mspPerQuintal}, Param MSP: ₹${res3b.mspPerQuintal}`
  );

  // Test 4: Rapeseed & Mustard -> ₹6200
  const res4a = await lookupMsp({ crop: "Rapeseed & Mustard", marketingYear: "2026-27" });
  const res4b = await lookupMsp({ crop: "Mustard", marketingYear: "2026-27" });
  assert(
    res4a.found === true && res4a.mspPerQuintal === 6200 &&
    res4b.found === true && res4b.mspPerQuintal === 6200,
    "Test 4: Rapeseed & Mustard -> ₹6200",
    `Official name MSP: ₹${res4a.mspPerQuintal}, KIRAN crop MSP: ₹${res4b.mspPerQuintal}`
  );

  // Test 5: Cotton Medium Staple -> ₹8267
  const res5a = await lookupMsp({ crop: "Cotton Medium Staple", marketingYear: "2026-27" });
  const res5b = await lookupMsp({ crop: "Cotton", gradeVariant: "Medium Staple", marketingYear: "2026-27" });
  assert(
    res5a.found === true && res5a.mspPerQuintal === 8267 &&
    res5b.found === true && res5b.mspPerQuintal === 8267,
    "Test 5: Cotton Medium Staple -> ₹8267",
    `Composite MSP: ₹${res5a.mspPerQuintal}, Param MSP: ₹${res5b.mspPerQuintal}`
  );

  // Test 6: Cotton Long Staple -> ₹8667
  const res6a = await lookupMsp({ crop: "Cotton Long Staple", marketingYear: "2026-27" });
  const res6b = await lookupMsp({ crop: "Cotton", gradeVariant: "Long Staple", marketingYear: "2026-27" });
  assert(
    res6a.found === true && res6a.mspPerQuintal === 8667 &&
    res6b.found === true && res6b.mspPerQuintal === 8667,
    "Test 6: Cotton Long Staple -> ₹8667",
    `Composite MSP: ₹${res6a.mspPerQuintal}, Param MSP: ₹${res6b.mspPerQuintal}`
  );

  // Test 7: A verified unmapped crop -> found=false
  const res7_tomato = await lookupMsp({ crop: "Tomato", marketingYear: "2026-27" });
  const res7_rice = await lookupMsp({ crop: "Rice", marketingYear: "2026-27" });
  const res7_kabuli = await lookupMsp({ crop: "Kabuli Chana", marketingYear: "2026-27" });
  assert(
    res7_tomato.found === false && res7_tomato.mspPerQuintal === null &&
    res7_rice.found === false && res7_rice.mspPerQuintal === null &&
    res7_kabuli.found === false && res7_kabuli.mspPerQuintal === null,
    "Test 7: Verified unmapped crops -> found=false",
    `Tomato: found=${res7_tomato.found}, Rice: found=${res7_rice.found}, Kabuli Chana: found=${res7_kabuli.found}`
  );

  // Test 8: Invalid crop -> found=false
  const res8 = await lookupMsp({ crop: "InvalidNonExistentCrop999", marketingYear: "2026-27" });
  assert(
    res8.found === false && res8.mspPerQuintal === null,
    "Test 8: Invalid crop -> found=false",
    `Found: ${res8.found}, Status: ${res8.status}`
  );

  // Test 9: Wrong/unknown grade -> must not silently select another grade
  const res9a = await lookupMsp({ crop: "Paddy", gradeVariant: "UnknownExtraFine", marketingYear: "2026-27" });
  const res9b = await lookupMsp({ crop: "Paddy", marketingYear: "2026-27" }); // no grade passed for multi-grade crop
  assert(
    res9a.found === false && res9a.mspPerQuintal === null && res9a.gradeMismatch === true &&
    res9b.found === false && res9b.mspPerQuintal === null && res9b.requiresGrade === true,
    "Test 9: Wrong/unknown grade -> must not silently select another grade",
    `Wrong grade found=${res9a.found}, Missing grade found=${res9b.found}, RequiresGrade=${res9b.requiresGrade}`
  );

  // Test 10: Marketing year 2026-27 lookup -> correct record
  const res10 = await lookupMsp({ crop: "Barley", marketingYear: "2026-27" });
  assert(
    res10.found === true && res10.marketingYear === "2026-27" && res10.mspPerQuintal === 2150 &&
    res10.season === "Rabi" && res10.source.includes("CCEA"),
    "Test 10: Marketing year 2026-27 lookup -> correct record",
    `Year: ${res10.marketingYear}, Season: ${res10.season}, Rate: ₹${res10.mspPerQuintal}, Source: ${res10.source}`
  );

  // Additional sanity tests:
  // Resolved Ambiguous Crops
  const resChana = await lookupMsp({ crop: "Chana", marketingYear: "2026-27" });
  assert(resChana.found === true && resChana.mspPerQuintal === 5875, "Sanity: Chana resolves to Gram FAQ ₹5875");

  const resCorn = await lookupMsp({ crop: "Corn", marketingYear: "2026-27" });
  assert(resCorn.found === true && resCorn.mspPerQuintal === 2410, "Sanity: Corn resolves to Maize FAQ ₹2410");

  const resPeanut = await lookupMsp({ crop: "Peanut", marketingYear: "2026-27" });
  assert(resPeanut.found === true && resPeanut.mspPerQuintal === 7517, "Sanity: Peanut resolves to Groundnut FAQ ₹7517");

  const resSugarcane = await lookupMsp({ crop: "Sugarcane", marketingYear: "2026-27" });
  assert(resSugarcane.found === true && resSugarcane.mspPerQuintal === 365, "Sanity: Sugarcane FRP ₹365");

  // Unit conversion test
  const kgPrice = convertMspToUnit(2585, "kg");
  const tonPrice = convertMspToUnit(2585, "ton");
  assert(kgPrice === 25.85 && tonPrice === 25850, "Sanity: Unit conversion", `kg: ₹${kgPrice}, ton: ₹${tonPrice}`);

  console.log("\n==================================================");
  console.log(`TEST RESULTS: ${passedCount} PASSED, ${failedCount} FAILED`);
  console.log("==================================================");

  process.exit(failedCount > 0 ? 1 : 0);
}

runTests().catch(err => {
  console.error("Test runner exception:", err);
  process.exit(1);
});
