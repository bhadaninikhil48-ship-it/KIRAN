import db from "../config/db.js";
import { runRetentionCleanup, getTodayIST } from "../jobs/retentionJob.js";
import { saveBatch } from "../jobs/priceJob.js";

async function runTests() {
  console.log("============================================================");
  console.log("   COMPREHENSIVE PRICE DATA PIPELINE VERIFICATION SUITE    ");
  console.log("============================================================\n");

  let passed = 0;
  let failed = 0;

  function assert(condition, message) {
    if (condition) {
      console.log(`[PASS] ${message}`);
      passed++;
    } else {
      console.error(`[FAIL] ${message}`);
      failed++;
    }
  }

  try {
    const todayIST = getTodayIST();
    console.log(`Current IST Reference Date: ${todayIST}\n`);

    // ============================================================
    // SUITE 1: ADVISORY LOCKS & MULTI-INSTANCE CONCURRENCY
    // ============================================================
    console.log("--- 1. Testing MySQL Advisory Locks (Multi-Instance Protection) ---");
    const conn1 = await db.getConnection();
    const conn2 = await db.getConnection();

    try {
      // Test price job lock logic (using isolated test lock name so live background server doesn't collide)
      const [l1] = await conn1.query("SELECT GET_LOCK('kiran_price_test_lock', 0) AS acq");
      assert(l1[0]?.acq === 1, "Conn 1 acquired 'kiran_price_test_lock'");

      const [l2] = await conn2.query("SELECT GET_LOCK('kiran_price_test_lock', 0) AS acq");
      assert(l2[0]?.acq === 0, "Conn 2 denied 'kiran_price_test_lock' while held by Conn 1");

      await conn1.query("SELECT RELEASE_LOCK('kiran_price_test_lock')");
      const [l3] = await conn2.query("SELECT GET_LOCK('kiran_price_test_lock', 0) AS acq");
      assert(l3[0]?.acq === 1, "Conn 2 acquired 'kiran_price_test_lock' after Conn 1 released");
      await conn2.query("SELECT RELEASE_LOCK('kiran_price_test_lock')");

      // Test retention job lock logic
      const [r1] = await conn1.query("SELECT GET_LOCK('kiran_retention_test_lock', 0) AS acq");
      assert(r1[0]?.acq === 1, "Conn 1 acquired 'kiran_retention_test_lock'");
      const [r2] = await conn2.query("SELECT GET_LOCK('kiran_retention_test_lock', 0) AS acq");
      assert(r2[0]?.acq === 0, "Conn 2 denied 'kiran_retention_test_lock' while held by Conn 1");
      await conn1.query("SELECT RELEASE_LOCK('kiran_retention_test_lock')");
    } finally {
      conn1.release();
      conn2.release();
    }

    // ============================================================
    // SUITE 2: DEDUPLICATION LOGIC & PRICE CHANGE PRESERVATION
    // ============================================================
    console.log("\n--- 2. Testing Deduplication Logic & Trend Preservation ---");

    // Clean any leftover test records
    await db.query("DELETE FROM market_price_history WHERE state = 'VerificationState'");

    const baseRecord = {
      state: "VerificationState",
      district: "TestDistrict",
      market: "TestMarketAlpha",
      commodity: "VerificationWheat",
      variety: "Sharbati",
      grade: "FAQ",
      min_price: "4800",
      max_price: "5200",
      modal_price: "5000",
      arrival_date: todayIST.split("-").reverse().join("/"), // DD/MM/YYYY
    };

    // Step A: Insert initial observation
    const resA = await saveBatch([baseRecord]);
    assert(resA.inserted === 1 && resA.skipped === 0, "Initial observation inserted (1 inserted, 0 skipped)");

    // Step B: Unchanged snapshot (exact same prices)
    const resB = await saveBatch([baseRecord]);
    assert(resB.inserted === 0 && resB.skipped === 1, "Identical snapshot skipped (0 inserted, 1 skipped)");

    const [rowsAfterB] = await db.query(
      "SELECT COUNT(*) AS c FROM market_price_history WHERE state = 'VerificationState' AND market = 'TestMarketAlpha'"
    );
    assert(rowsAfterB[0].c === 1, "Database row count remains 1 after identical snapshot");

    // Step C: Price change (modal_price 5000 -> 5150)
    const changedRecord = { ...baseRecord, modal_price: "5150", max_price: "5300" };
    const resC = await saveBatch([changedRecord]);
    assert(resC.inserted === 1 && resC.skipped === 0, "Price change inserted (1 inserted, 0 skipped)");

    const [rowsAfterC] = await db.query(
      "SELECT COUNT(*) AS c FROM market_price_history WHERE state = 'VerificationState' AND market = 'TestMarketAlpha'"
    );
    assert(rowsAfterC[0].c === 2, "Database row count is now 2 after genuine price update");

    // Step D: Historical trend oscillation (5000 -> 5150 -> 5000)
    const returnToOrigRecord = { ...baseRecord }; // back to 5000
    const resD = await saveBatch([returnToOrigRecord]);
    assert(resD.inserted === 1 && resD.skipped === 0, "Oscillating price return (5000) inserted because previous was 5150");

    const [rowsAfterD] = await db.query(
      "SELECT id, modal_price FROM market_price_history WHERE state = 'VerificationState' AND market = 'TestMarketAlpha' ORDER BY id ASC"
    );
    assert(
      rowsAfterD.length === 3 &&
      Number(rowsAfterD[0].modal_price) === 5000 &&
      Number(rowsAfterD[1].modal_price) === 5150 &&
      Number(rowsAfterD[2].modal_price) === 5000,
      "Historical price sequence verified: 5000 -> 5150 -> 5000 fully preserved"
    );

    // Step E: Different market with identical prices
    const marketBetaRecord = { ...baseRecord, market: "TestMarketBeta" };
    const resE = await saveBatch([marketBetaRecord]);
    assert(resE.inserted === 1 && resE.skipped === 0, "Separate market 'TestMarketBeta' inserted independently");

    const [rowsBeta] = await db.query(
      "SELECT COUNT(*) AS c FROM market_price_history WHERE state = 'VerificationState' AND market = 'TestMarketBeta'"
    );
    assert(rowsBeta[0].c === 1, "Different market row count is 1 (no cross-market deduplication pollution)");

    // Clean up test records
    await db.query("DELETE FROM market_price_history WHERE state = 'VerificationState'");

    // ============================================================
    // SUITE 3: 7-DAY ROLLING RETENTION CLEANUP
    // ============================================================
    console.log("\n--- 3. Testing 7-Day Rolling Retention Cleanup ---");

    // Clean any prior retention test rows
    await db.query("DELETE FROM market_price_history WHERE state = 'RetentionTestState'");

    // Insert 4 test rows at different date offsets:
    // Day -8 (stale: 8 days old)
    // Day -7 (stale: 7 days ago, strictly older than 6-day interval)
    // Day -6 (boundary: day 7 of window, must be retained)
    // Day 0  (today: day 1 of window, must be retained)
    await db.query(`
      INSERT INTO market_price_history
      (state, district, market, commodity, variety, grade, min_price, max_price, modal_price, arrival_date, fetched_at)
      VALUES
      ('RetentionTestState', 'D1', 'M1', 'C1', 'V1', 'G1', 100, 200, 150, DATE_SUB(?, INTERVAL 8 DAY), NOW()),
      ('RetentionTestState', 'D1', 'M1', 'C1', 'V1', 'G1', 100, 200, 150, DATE_SUB(?, INTERVAL 7 DAY), NOW()),
      ('RetentionTestState', 'D1', 'M1', 'C1', 'V1', 'G1', 100, 200, 150, DATE_SUB(?, INTERVAL 6 DAY), NOW()),
      ('RetentionTestState', 'D1', 'M1', 'C1', 'V1', 'G1', 100, 200, 150, ?, NOW())
    `, [todayIST, todayIST, todayIST, todayIST]);

    const retentionRes = await runRetentionCleanup("VERIFICATION_TEST");
    assert(retentionRes.status === "success", "runRetentionCleanup executed successfully");

    const [remainingRows] = await db.query(
      "SELECT arrival_date FROM market_price_history WHERE state = 'RetentionTestState' ORDER BY arrival_date ASC"
    );
    assert(remainingRows.length === 2, `Exactly 2 records retained out of 4 (found ${remainingRows.length})`);

    // Clean up test rows
    await db.query("DELETE FROM market_price_history WHERE state = 'RetentionTestState'");

    // ============================================================
    // SUITE 4: DISTRICT ENDPOINT & DATABASE BACKING
    // ============================================================
    console.log("\n--- 4. Testing Database-Backed Districts Endpoint ---");
    const [assamDistricts] = await db.query(
      "SELECT DISTINCT district FROM market_price_history WHERE LOWER(state) = LOWER(?) ORDER BY district ASC",
      ["Assam"]
    );
    assert(assamDistricts.length > 0, `Database returned ${assamDistricts.length} districts for Assam`);

    const [mhDistricts] = await db.query(
      "SELECT DISTINCT district FROM market_price_history WHERE LOWER(state) = LOWER(?) ORDER BY district ASC",
      ["Maharashtra"]
    );
    assert(mhDistricts.length > 0, `Database returned ${mhDistricts.length} districts for Maharashtra`);

    // ============================================================
    // SUITE 5: LIVE DATABASE HEALTH CHECK
    // ============================================================
    console.log("\n--- 5. Checking Live Database Integrity ---");
    const [totalRows] = await db.query("SELECT COUNT(*) AS total FROM market_price_history");
    const [dateRange] = await db.query("SELECT MIN(arrival_date) AS min_date, MAX(arrival_date) AS max_date FROM market_price_history");
    console.log(`Current Total Rows: ${totalRows[0].total}`);
    console.log(`Date Range in DB: ${dateRange[0].min_date} to ${dateRange[0].max_date}`);

    // Check if any stale records exist
    const [staleCheck] = await db.query(
      "SELECT COUNT(*) AS stale_count FROM market_price_history WHERE arrival_date < DATE_SUB(?, INTERVAL 6 DAY)",
      [todayIST]
    );
    assert(staleCheck[0].stale_count === 0, `Zero stale records older than 7 days exist (count = ${staleCheck[0].stale_count})`);

    // Check if any consecutive duplicates exist in production DB
    const [duplicateCheck] = await db.query(`
      WITH ranked AS (
        SELECT id,
          LAG(modal_price) OVER w AS prev_modal,
          LAG(min_price) OVER w AS prev_min,
          LAG(max_price) OVER w AS prev_max,
          modal_price, min_price, max_price
        FROM market_price_history
        WINDOW w AS (
          PARTITION BY state, district, market, commodity, variety, grade
          ORDER BY arrival_date ASC, id ASC
        )
      )
      SELECT COUNT(*) AS dup_count
      FROM ranked
      WHERE prev_modal IS NOT NULL
        AND modal_price = prev_modal
        AND min_price = prev_min
        AND max_price = prev_max
    `);
    assert(duplicateCheck[0].dup_count === 0, `Zero consecutive duplicate prices in database (count = ${duplicateCheck[0].dup_count})`);

    console.log("\n============================================================");
    console.log(`TOTAL TESTS: ${passed + failed} | PASSED: ${passed} | FAILED: ${failed}`);
    console.log("============================================================\n");

    if (failed > 0) {
      process.exit(1);
    } else {
      process.exit(0);
    }
  } catch (err) {
    console.error("Test execution threw error:", err);
    process.exit(1);
  }
}

runTests();
