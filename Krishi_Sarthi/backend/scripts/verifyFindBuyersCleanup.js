import db from "../config/db.js";
import jwt from "jsonwebtoken";

async function verify() {
  console.log("=== COMPREHENSIVE VERIFICATION: FIND BUYERS CLEANUP & REFACTOR ===");

  // 1. Verify no demo buyers exist in DB
  const [demoUsers] = await db.query(
    "SELECT id, name, email FROM users WHERE id IN (3, 7, 8) OR LOWER(name) LIKE '%abc foods%' OR LOWER(name) LIKE '%ramu%' OR LOWER(email) LIKE '%demo%'"
  );
  console.log("\n1. Demo Users Check:");
  if (demoUsers.length === 0) {
    console.log("  PASS: 0 demo/fake users found in database.");
  } else {
    console.error("  FAIL: Found unexpected demo users:", demoUsers);
  }

  // 2. Verify remaining genuine buyers
  const [genuineBuyers] = await db.query(
    "SELECT id, name, email, role, avatar, created_at FROM users WHERE role = 'buyer' ORDER BY id ASC"
  );
  console.log("\n2. Genuine Buyers in DB:");
  console.table(genuineBuyers);

  // 3. Verify open requirements
  const [openReqs] = await db.query(`
    SELECT 
      br.id, 
      br.buyer_id, 
      br.crop_name, 
      br.quantity, 
      br.unit, 
      br.max_price, 
      br.location, 
      br.status,
      u.name AS buyer_name,
      u.email AS buyer_email,
      u.avatar AS buyer_avatar
    FROM buyer_requirements br
    LEFT JOIN users u ON br.buyer_id = u.id
    WHERE br.status = 'open'
    ORDER BY br.id ASC
  `);
  console.log("\n3. Open Buyer Requirements in DB:");
  console.table(openReqs);

  // 4. Verify genuine contracts intact
  const [contracts] = await db.query(
    "SELECT id, offer_id, requirement_id, buyer_id, farmer_id, crop_name, status, stage FROM contracts"
  );
  console.log("\n4. Active Contracts in DB:");
  console.table(contracts);

  // 5. Test direct controller/endpoint query simulation
  console.log("\n5. Testing Open Requirements Data Contract for Farmer Frontend:");
  for (const req of openReqs) {
    console.log(`  Requirement #${req.id} (${req.crop_name}):`);
    console.log(`    Buyer: "${req.buyer_name}" (ID: ${req.buyer_id})`);
    console.log(`    Email: "${req.buyer_email}"`);
    console.log(`    Avatar: ${req.buyer_avatar ? 'Stored DP' : 'null (Fallbacks cleanly to initials badge)'}`);
    console.log(`    Location: "${req.location}"`);
    console.log(`    Volume: ${req.quantity} ${req.unit} | Max Price: ₹${req.max_price || 'Open'}`);
    
    // Assert no fake strings
    if (req.buyer_name?.includes("ABC Foods") || req.buyer_name?.toLowerCase() === "ramu") {
      console.error(`    FAIL: Demo buyer name found: ${req.buyer_name}`);
    } else {
      console.log(`    PASS: Genuine buyer identity confirmed.`);
    }
  }

  // 6. Test Buyer Profile resolution for Ramesh Kumar (ID 13)
  const [buyerRows] = await db.query(
    "SELECT id, name, email, role, avatar, created_at FROM users WHERE id = 13"
  );
  const [buyerContracts] = await db.query(
    "SELECT crop_name, quantity, unit, agreed_price, total_amount, delivery_location, status, stage, created_at FROM contracts WHERE buyer_id = 13"
  );

  console.log("\n6. Buyer Profile for Ramesh Kumar (ID 13):");
  console.log(`  Name: ${buyerRows[0]?.name}`);
  console.log(`  Avatar: ${buyerRows[0]?.avatar || 'null (Uses initials badge "RK")'}`);
  console.log(`  Contracts associated: ${buyerContracts.length}`);
  if (buyerContracts.length > 0) {
    console.log(`    Contract #1: Crop ${buyerContracts[0].crop_name}, Qty ${buyerContracts[0].quantity} ${buyerContracts[0].unit}, Stage ${buyerContracts[0].stage}`);
  }

  console.log("\n=== ALL VERIFICATION CHECKS COMPLETED ===");
  process.exit(0);
}

verify().catch((err) => {
  console.error("Verification failed:", err);
  process.exit(1);
});
