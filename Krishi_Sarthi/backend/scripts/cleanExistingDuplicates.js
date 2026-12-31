import db from "../config/db.js";

async function cleanDuplicates() {
  try {
    console.log("=== STARTING EXISTING DUPLICATE DATA CLEANUP ===");

    // Step 1: Count total records before cleanup
    const [beforeCountRows] = await db.query(
      "SELECT COUNT(*) as total FROM market_price_history"
    );
    const totalBefore = beforeCountRows[0].total;
    console.log(`Total market_price_history records before cleanup: ${totalBefore}`);

    // Step 2: Identify duplicate IDs using MySQL 8 LAG() window function
    // Business identity: (state, district, market, commodity, variety, grade)
    // Price payload: (min_price, max_price, modal_price)
    // Order: arrival_date ASC, id ASC
    let totalAllDeleted = 0;
    let pass = 0;

    while (true) {
      pass++;
      console.log(`Pass ${pass}: Identifying consecutive unchanged duplicate snapshots...`);
      const [duplicateRows] = await db.query(`
        WITH RankedObservations AS (
          SELECT
            id,
            state,
            district,
            market,
            commodity,
            variety,
            grade,
            min_price,
            max_price,
            modal_price,
            arrival_date,
            LAG(min_price) OVER (
              PARTITION BY state, district, market, commodity, variety, grade
              ORDER BY arrival_date ASC, id ASC
            ) as prev_min,
            LAG(max_price) OVER (
              PARTITION BY state, district, market, commodity, variety, grade
              ORDER BY arrival_date ASC, id ASC
            ) as prev_max,
            LAG(modal_price) OVER (
              PARTITION BY state, district, market, commodity, variety, grade
              ORDER BY arrival_date ASC, id ASC
            ) as prev_modal
          FROM market_price_history
        )
        SELECT id
        FROM RankedObservations
        WHERE prev_modal IS NOT NULL
          AND min_price = prev_min
          AND max_price = prev_max
          AND modal_price = prev_modal
      `);

      const duplicateIds = duplicateRows.map((r) => r.id);
      if (duplicateIds.length === 0) {
        console.log(`Pass ${pass}: 0 duplicates found. Database is completely clean.`);
        break;
      }

      console.log(`Pass ${pass}: Identified ${duplicateIds.length} duplicate records. Deleting...`);

      const CHUNK_SIZE = 1000;
      for (let i = 0; i < duplicateIds.length; i += CHUNK_SIZE) {
        const chunk = duplicateIds.slice(i, i + CHUNK_SIZE);
        const placeholders = chunk.map(() => "?").join(",");
        await db.query(
          `DELETE FROM market_price_history WHERE id IN (${placeholders})`,
          chunk
        );
      }
      totalAllDeleted += duplicateIds.length;
      console.log(`Pass ${pass}: Deleted ${duplicateIds.length} records.`);
    }

    console.log(`\nDuplicate cleanup complete. Total duplicate rows removed across all passes: ${totalAllDeleted}`);

    // Step 4: Count total records after duplicate cleanup
    const [afterCountRows] = await db.query(
      "SELECT COUNT(*) as total FROM market_price_history"
    );
    const totalAfter = afterCountRows[0].total;
    console.log(`Total market_price_history records after cleanup: ${totalAfter}`);

    // Step 5: Verification of preserved historical price changes
    console.log("\nVerifying preservation of genuine historical price movements...");
    // Let's check Araku Valley Ginger(Dry): was 13500 on 2026-09-18, then dropped to 13000 on 2026-09-19
    const [gingerHistory] = await db.query(`
      SELECT id, arrival_date, min_price, max_price, modal_price, fetched_at
      FROM market_price_history
      WHERE market = 'Araku Valley APMC' AND commodity = 'Ginger(Dry)'
      ORDER BY arrival_date ASC
    `);
    console.log("Araku Valley Ginger history (price changed from 13500 to 13000):", gingerHistory);

    // Let's check Guramkonda Tomato
    const [tomatoHistory] = await db.query(`
      SELECT id, arrival_date, min_price, max_price, modal_price, fetched_at
      FROM market_price_history
      WHERE market = 'Guramkonda Sub-yard of AMC Valmikipuram' AND commodity = 'Tomato'
      ORDER BY arrival_date ASC
    `);
    console.log("Guramkonda Tomato history (price changes preserved):", tomatoHistory);

    // Let's check Gingee Amaranthus (which was identical 4 times at 4500):
    const [gingeeHistory] = await db.query(`
      SELECT id, arrival_date, min_price, max_price, modal_price, fetched_at
      FROM market_price_history
      WHERE market = 'Gingee(Uzhavar Sandhai )' AND commodity = 'Amaranthus'
      ORDER BY arrival_date ASC
    `);
    console.log("Gingee Amaranthus history (should now be exactly 1 initial record):", gingeeHistory);

    process.exit(0);
  } catch (err) {
    console.error("Cleanup error:", err);
    process.exit(1);
  }
}

cleanDuplicates();
