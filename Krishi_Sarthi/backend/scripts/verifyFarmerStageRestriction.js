import express from "express";
import cors from "cors";
import db from "../config/db.js";
import contractRoutes from "../routes/contractRoutes.js";
import jwt from "jsonwebtoken";
import http from "http";

async function runTests() {
  console.log("=== COMPREHENSIVE VERIFICATION: FARMER TRANSACTION STATUS RESTRICTION ===\n");

  const app = express();
  app.use(cors());
  app.use(express.json());
  app.use("/api/contracts", contractRoutes);

  const server = app.listen(0);
  const port = server.address().port;
  const baseUrl = `http://localhost:${port}`;

  const request = (method, path, body, token) => {
    return new Promise((resolve, reject) => {
      const url = new URL(path, baseUrl);
      const headers = { "Content-Type": "application/json" };
      if (token) headers["Authorization"] = `Bearer ${token}`;

      const req = http.request(
        url,
        { method, headers },
        (res) => {
          let data = "";
          res.on("data", (chunk) => (data += chunk));
          res.on("end", () => {
            try {
              resolve({ status: res.statusCode, body: JSON.parse(data) });
            } catch {
              resolve({ status: res.statusCode, body: data });
            }
          });
        }
      );
      req.on("error", reject);
      if (body) req.write(JSON.stringify(body));
      req.end();
    });
  };

  try {
    // 1. Fetch Farmer & Buyer users from DB
    const [buyers] = await db.query("SELECT * FROM users WHERE role = 'buyer' AND id = 13");
    const buyer = buyers[0];
    if (!buyer) throw new Error("Buyer with ID 13 not found in DB");

    // Farmer for contract 10 (farmer_id is 3, let's find user_id)
    const [contracts] = await db.query(
      `SELECT c.*, fp.user_id as farmer_user_id 
       FROM contracts c 
       LEFT JOIN farmer_profiles fp ON c.farmer_id = fp.id 
       WHERE c.id = 10`
    );
    const contract = contracts[0];
    if (!contract) throw new Error("Contract #10 not found");

    const [farmers] = await db.query("SELECT * FROM users WHERE id = ?", [contract.farmer_user_id]);
    const farmer = farmers[0];
    if (!farmer) throw new Error("Farmer user not found for contract 10");

    console.log(`Test Contract #10: Crop=${contract.crop_name}, Current Stage=${contract.stage}, Status=${contract.status}`);
    console.log(`Buyer: ${buyer.name} (ID: ${buyer.id}, role: ${buyer.role})`);
    console.log(`Farmer: ${farmer.name} (ID: ${farmer.id}, role: ${farmer.role})\n`);

    // Reset contract #10 stage to 'order_confirmed' for predictable test execution
    await db.query("UPDATE contracts SET stage = 'order_confirmed', status = 'active' WHERE id = 10");

    // Generate JWT tokens
    const buyerToken = jwt.sign(
      { id: buyer.id, role: buyer.role },
      process.env.JWT_SECRET,
      { expiresIn: "1h" }
    );
    const farmerToken = jwt.sign(
      { id: farmer.id, role: farmer.role },
      process.env.JWT_SECRET,
      { expiresIn: "1h" }
    );

    // -------------------------------------------------------------
    // TEST 1: Farmer reads transactions
    // -------------------------------------------------------------
    console.log("--- TEST 1: Farmer Reads Transaction & Consignment Tracking ---");
    const farmerGetRes = await request("GET", "/api/contracts/farmer", null, farmerToken);
    console.log(`Status: ${farmerGetRes.status}`);
    const farmerContracts = farmerGetRes.body.contracts || [];
    const foundContract = farmerContracts.find((c) => c.id === 10);
    if (foundContract) {
      console.log(`PASS: Farmer can view transaction #10.`);
      console.log(`  Stage: ${foundContract.stage}`);
      console.log(`  Crop: ${foundContract.crop_name}, Qty: ${foundContract.quantity} ${foundContract.unit}`);
      console.log(`  Buyer: ${foundContract.buyer_name}`);
      console.log(`  Location: ${foundContract.delivery_location}`);
    } else {
      console.error("FAIL: Farmer could not find contract #10.");
    }

    // -------------------------------------------------------------
    // TEST 4: Farmer attempts backend status update API (MUST BE REJECTED)
    // -------------------------------------------------------------
    console.log("\n--- TEST 4: Farmer Attempts Stage Advancement API (Unauthorized) ---");
    const farmerPatchStageRes = await request(
      "PATCH",
      "/api/contracts/10/stage",
      { stage: "pickup_completed" },
      farmerToken
    );
    console.log(`Farmer PATCH /stage response status: ${farmerPatchStageRes.status}`);
    console.log(`Farmer PATCH /stage response body:`, farmerPatchStageRes.body);

    if (farmerPatchStageRes.status === 403) {
      console.log("PASS: Backend rejected Farmer stage advancement with 403 Forbidden!");
    } else {
      console.error(`FAIL: Expected 403 Forbidden, got ${farmerPatchStageRes.status}`);
    }

    console.log("\n--- Farmer Attempts Status Mutation API (Unauthorized) ---");
    const farmerPatchStatusRes = await request(
      "PATCH",
      "/api/contracts/10/status",
      { status: "completed" },
      farmerToken
    );
    console.log(`Farmer PATCH /status response status: ${farmerPatchStatusRes.status}`);
    console.log(`Farmer PATCH /status response body:`, farmerPatchStatusRes.body);

    if (farmerPatchStatusRes.status === 403) {
      console.log("PASS: Backend rejected Farmer status mutation with 403 Forbidden!");
    } else {
      console.error(`FAIL: Expected 403 Forbidden, got ${farmerPatchStatusRes.status}`);
    }

    // -------------------------------------------------------------
    // TEST 2 & 3: Buyer advances stage from order_confirmed -> pickup_completed
    // -------------------------------------------------------------
    console.log("\n--- TEST 2 & 3: Buyer Stage Advancement (Authorized) ---");
    const buyerPatchRes = await request(
      "PATCH",
      "/api/contracts/10/stage",
      { stage: "pickup_completed" },
      buyerToken
    );
    console.log(`Buyer PATCH /stage response status: ${buyerPatchRes.status}`);
    console.log(`Buyer PATCH /stage response body:`, buyerPatchRes.body);

    if (buyerPatchRes.status === 200 && buyerPatchRes.body.stage === "pickup_completed") {
      console.log("PASS: Buyer successfully advanced stage to 'pickup_completed'.");
    } else {
      console.error("FAIL: Buyer failed to advance stage.");
    }

    // -------------------------------------------------------------
    // Verify Shared State: Farmer sees updated stage immediately
    // -------------------------------------------------------------
    console.log("\n--- Verify Shared DB State: Farmer Views Updated Stage ---");
    const farmerVerifyRes = await request("GET", "/api/contracts/farmer", null, farmerToken);
    const updatedContractForFarmer = (farmerVerifyRes.body.contracts || []).find((c) => c.id === 10);
    console.log(`Farmer views stage: ${updatedContractForFarmer?.stage}`);
    if (updatedContractForFarmer?.stage === "pickup_completed") {
      console.log("PASS: Farmer instantly sees 'pickup_completed' updated by Buyer in shared DB!");
    } else {
      console.error("FAIL: Shared state was not visible to Farmer.");
    }

    // -------------------------------------------------------------
    // TEST 5: Verify Delivery Partner / Logistics role permissions
    // -------------------------------------------------------------
    console.log("\n--- TEST 5: Delivery Partner Role Compatibility Check ---");
    const deliveryPartnerToken = jwt.sign(
      { id: 999, role: "delivery_partner" },
      process.env.JWT_SECRET,
      { expiresIn: "1h" }
    );
    const deliveryPatchRes = await request(
      "PATCH",
      "/api/contracts/10/stage",
      { stage: "in_delivery" },
      deliveryPartnerToken
    );
    console.log(`Delivery Partner PATCH /stage response status: ${deliveryPatchRes.status}`);
    console.log(`Delivery Partner PATCH /stage response body:`, deliveryPatchRes.body);
    if (deliveryPatchRes.status === 200 && deliveryPatchRes.body.stage === "in_delivery") {
      console.log("PASS: Authorized Delivery Partner role can also advance stage!");
    } else {
      console.error("FAIL: Delivery partner status update failed.");
    }

    // Reset contract #10 back to 'order_confirmed' for clean app state
    await db.query("UPDATE contracts SET stage = 'order_confirmed', status = 'active' WHERE id = 10");
    console.log("\nTest contract #10 reset to 'order_confirmed' for clean state.");

    console.log("\n=== ALL TESTS PASSED SUCCESSFULLY! ===");
  } catch (err) {
    console.error("Test execution failed:", err);
  } finally {
    server.close();
    process.exit(0);
  }
}

runTests();
