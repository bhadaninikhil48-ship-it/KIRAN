import db from "./config/db.js";

async function dryRunCleanup() {
  try {
    const [totalBefore] = await db.query(`SELECT COUNT(*) as c FROM market_price_history`);
    console.log("Total records before cleanup:", totalBefore[0].c);

    // Let's find all duplicate consecutive records where (state, district, market, commodity, variety, grade)
    // has the exact same (min_price, max_price, modal_price) as the previous observation.
    // In MySQL 8, we can use LAG() window function partitioned by (state, district, market, commodity, variety, grade)
    // ordered by arrival_date ASC, id ASC!
    const [dupes] = await db.query(`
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
      SELECT COUNT(*) as duplicate_count
      FROM RankedObservations
      WHERE prev_modal IS NOT NULL
        AND min_price = prev_min
        AND max_price = prev_max
        AND modal_price = prev_modal
    `);

    console.log("Consecutive unchanged duplicate records to clean:", dupes[0].duplicate_count);

    // Let's also check sample duplicates found by this window query
    const [sampleDupes] = await db.query(`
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
      SELECT id, state, market, commodity, variety, grade, min_price, max_price, modal_price, arrival_date
      FROM RankedObservations
      WHERE prev_modal IS NOT NULL
        AND min_price = prev_min
        AND max_price = prev_max
        AND modal_price = prev_modal
      LIMIT 10
    `);

    console.log("\nSample consecutive duplicates to be cleaned:", sampleDupes);

    // Now let's check retention: records older than 7 days from today (2026-09-24)
    const [olderThan7Days] = await db.query(`
      SELECT COUNT(*) as older_count, MIN(arrival_date) as oldest, MAX(arrival_date) as newest_in_old
      FROM market_price_history
      WHERE arrival_date < DATE_SUB('2026-09-24', INTERVAL 7 DAY)
    `);
    console.log("\nRecords older than 7 days (arrival_date < 2026-09-17):", olderThan7Days[0]);

    // Let's see records between 2026-09-17 and 2026-09-24:
    const [within7Days] = await db.query(`
      SELECT arrival_date, COUNT(*) as c
      FROM market_price_history
      WHERE arrival_date >= DATE_SUB('2026-09-24', INTERVAL 7 DAY)
      GROUP BY arrival_date
      ORDER BY arrival_date DESC
    `);
    console.log("\nRecords within 7 days window:", within7Days);

    process.exit(0);
  } catch (err) {
    console.error(err);
    process.exit(1);
  }
}

dryRunCleanup();
