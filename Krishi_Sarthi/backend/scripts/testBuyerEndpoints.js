import db from "../config/db.js";
import jwt from "jsonwebtoken";

async function testBackend() {
  console.log("=== TESTING BACKEND CONTROLLERS DIRECTLY ===");

  // Find a buyer user
  const [buyers] = await db.query("SELECT * FROM users WHERE role = 'buyer' LIMIT 1");
  const buyer = buyers[0];
  console.log("Using buyer:", buyer.id, buyer.name, buyer.email);

  // 1. Test getNearbySellers controller function logic
  console.log("\n1. Testing nearby sellers query directly...");
  const [rows] = await db.query(`
    SELECT 
        p.id,
        p.farmer_id,
        p.crop_name,
        p.quantity,
        p.unit,
        p.expected_price,
        p.quality_grade,
        p.status,
        u.name AS farmer_name,
        f.village,
        f.district,
        f.state
    FROM produce p
    JOIN farmer_profiles f ON p.farmer_id = f.id
    JOIN users u ON f.user_id = u.id
    WHERE p.status = 'available'
  `);
  console.log(`Found ${rows.length} available produce listings from real farmers.`);
  if (rows.length === 0) {
    throw new Error("No available produce found!");
  }
  console.log("Sample available seller/produce:", rows[0]);

  // 2. Test contracts query for buyer
  console.log("\n2. Testing getBuyerContracts query...");
  const [buyerContracts] = await db.query(`
    SELECT
        c.*,
        COALESCE(u.name, fp.fpo_name) AS seller_name,
        f.district AS seller_district,
        f.state AS seller_state
    FROM contracts c
    LEFT JOIN farmer_profiles f ON c.farmer_id = f.id
    LEFT JOIN users u ON f.user_id = u.id
    LEFT JOIN fpo_profiles fp ON c.fpo_id = fp.id
    WHERE c.buyer_id = ?
    ORDER BY c.created_at DESC
  `, [buyer.id]);
  console.log(`Buyer ${buyer.id} has ${buyerContracts.length} existing contracts.`);
  if (buyerContracts.length > 0) {
    console.log("Sample contract:", {
      id: buyerContracts[0].id,
      crop: buyerContracts[0].crop_name,
      status: buyerContracts[0].status,
      stage: buyerContracts[0].stage,
      seller: buyerContracts[0].seller_name
    });
  }

  console.log("\nBackend tests passed!");
  process.exit(0);
}

testBackend().catch(err => {
  console.error("Test error:", err);
  process.exit(1);
});
