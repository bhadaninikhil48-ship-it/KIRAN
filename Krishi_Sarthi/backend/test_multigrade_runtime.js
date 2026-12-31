import jwt from "jsonwebtoken";
import db from "./config/db.js";

const BASE_URL = "http://localhost:5000";
const JWT_SECRET = process.env.JWT_SECRET || "your_super_secret_key_change_this";

async function runMultiGradeTests() {
  console.log("==================================================");
  console.log("TESTING MULTI-GRADE CROPS OVER RUNTIME HTTP");
  console.log("==================================================\n");

  const [farmers] = await db.query(
    `SELECT fp.user_id FROM farmer_profiles fp LIMIT 1`
  );
  const farmerToken = jwt.sign({ id: farmers[0].user_id, role: "farmer" }, JWT_SECRET, { expiresIn: "1h" });

  // 1. Paddy Common: MSP is ₹2,441
  // Post at ₹2,300 -> 409
  const resPaddy1 = await fetch(`${BASE_URL}/api/produce`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${farmerToken}` },
    body: JSON.stringify({ crop_name: "Paddy", quality_grade: "Common", quantity: 10, unit: "quintal", expected_price: 2300 })
  });
  const dataPaddy1 = await resPaddy1.json();
  console.log("Paddy Common @ ₹2300:", resPaddy1.status, dataPaddy1.mspWarning, "Diff:", dataPaddy1.mspData?.difference);

  // 2. Paddy Grade A: MSP is ₹2,461
  // Post at ₹2,450 -> 409 (since < 2461, even though > 2441)
  const resPaddy2 = await fetch(`${BASE_URL}/api/produce`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${farmerToken}` },
    body: JSON.stringify({ crop_name: "Paddy", quality_grade: "Grade A", quantity: 10, unit: "quintal", expected_price: 2450 })
  });
  const dataPaddy2 = await resPaddy2.json();
  console.log("Paddy Grade A @ ₹2450:", resPaddy2.status, dataPaddy2.mspWarning, "MSP:", dataPaddy2.mspData?.officialMsp);

  // 3. Cotton Medium Staple: MSP is ₹8,267
  // Post at ₹8,000 -> 409
  const resCotton1 = await fetch(`${BASE_URL}/api/produce`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${farmerToken}` },
    body: JSON.stringify({ crop_name: "Cotton", quality_grade: "Medium Staple", quantity: 10, unit: "quintal", expected_price: 8000 })
  });
  const dataCotton1 = await resCotton1.json();
  console.log("Cotton Medium Staple @ ₹8000:", resCotton1.status, dataCotton1.mspWarning, "Diff:", dataCotton1.mspData?.difference);

  // 4. Cotton Long Staple: MSP is ₹8,667
  // Post at ₹8,500 -> 409 (since < 8667, even though > 8267)
  const resCotton2 = await fetch(`${BASE_URL}/api/produce`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${farmerToken}` },
    body: JSON.stringify({ crop_name: "Cotton", quality_grade: "Long Staple", quantity: 10, unit: "quintal", expected_price: 8500 })
  });
  const dataCotton2 = await resCotton2.json();
  console.log("Cotton Long Staple @ ₹8500:", resCotton2.status, dataCotton2.mspWarning, "MSP:", dataCotton2.mspData?.officialMsp);

  const allPassed =
    resPaddy1.status === 409 && dataPaddy1.mspData?.officialMsp === 2441 &&
    resPaddy2.status === 409 && dataPaddy2.mspData?.officialMsp === 2461 &&
    resCotton1.status === 409 && dataCotton1.mspData?.officialMsp === 8267 &&
    resCotton2.status === 409 && dataCotton2.mspData?.officialMsp === 8667;

  console.log("\nMulti-grade check result:", allPassed ? "ALL PASSED" : "FAILED");
  process.exit(allPassed ? 0 : 1);
}

runMultiGradeTests().catch(e => { console.error(e); process.exit(1); });
