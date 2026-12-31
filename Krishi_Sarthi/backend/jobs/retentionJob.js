import cron from "node-cron";
import db from "../config/db.js";

// ============================================================
// CONFIGURATION
// Rolling 7-day retention window in Asia/Kolkata (IST)
// Default: 7 calendar days (today + prior 6 days = 7 days)
// ============================================================
const RETENTION_DAYS = parseInt(process.env.PRICE_RETENTION_DAYS || "7", 10);
const LOCK_NAME = "kiran_retention_job_lock";

/**
 * Returns today's date in IST formatted as YYYY-MM-DD
 */
export const getTodayIST = () => {
  const now = new Date();
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
};

/**
 * Executes automatic rolling 7-day price retention cleanup.
 * Thread-safe and cluster-safe using MySQL advisory locks.
 */
export const runRetentionCleanup = async (triggerType = "MANUAL") => {
  let connection = null;
  let lockAcquired = false;

  try {
    connection = await db.getConnection();

    // 1. Cluster-safe MySQL advisory lock
    const [lockRows] = await connection.query(
      `SELECT GET_LOCK(?, 0) AS acquired`,
      [LOCK_NAME]
    );
    lockAcquired = lockRows[0]?.acquired === 1;

    if (!lockAcquired) {
      console.log(
        `[RetentionJob] (${triggerType}) Another instance is currently executing retention cleanup. Skipping.`
      );
      return { status: "skipped", reason: "lock_not_acquired" };
    }

    const todayIST = getTodayIST();
    // Retention window: latest available arrival_date + prior (RETENTION_DAYS - 1) days = RETENTION_DAYS (7) calendar days
    const intervalDays = Math.max(0, RETENTION_DAYS - 1);

    // 2. Inspect actual database state first — anchor cutoff to MAX(arrival_date), NEVER blind wall-clock todayIST
    const [stateRows] = await connection.query(
      `SELECT
         COUNT(*) AS total_rows,
         DATE_FORMAT(MAX(arrival_date), '%Y-%m-%d') AS latest_arrival_date,
         DATE_FORMAT(MIN(arrival_date), '%Y-%m-%d') AS earliest_arrival_date,
         DATE_FORMAT(DATE_SUB(MAX(arrival_date), INTERVAL ? DAY), '%Y-%m-%d') AS cutoff_date
       FROM market_price_history`,
      [intervalDays]
    );

    const totalRows = Number(stateRows[0]?.total_rows || 0);
    const latestArrivalDate = stateRows[0]?.latest_arrival_date || null;
    const earliestArrivalDate = stateRows[0]?.earliest_arrival_date || null;
    const cutoffDate = stateRows[0]?.cutoff_date || null;

    if (totalRows === 0 || !latestArrivalDate || !cutoffDate) {
      console.log(
        `[RetentionJob] (${triggerType}) Table market_price_history is empty. Skipping retention cleanup.`
      );
      return {
        status: "skipped",
        reason: "empty_table",
        deletedCount: 0,
        retainedCount: 0,
        cutoffDate: null,
        latestArrivalDate: null,
        todayIST,
      };
    }

    // 3. Pre-delete survival check: count rows that will survive (>= cutoffDate) vs rows to prune (< cutoffDate)
    const [countRows] = await connection.query(
      `SELECT
         SUM(CASE WHEN arrival_date >= ? THEN 1 ELSE 0 END) AS surviving_rows,
         SUM(CASE WHEN arrival_date < ? THEN 1 ELSE 0 END) AS expired_rows
       FROM market_price_history`,
      [cutoffDate, cutoffDate]
    );

    const survivingRows = Number(countRows[0]?.surviving_rows || 0);
    const expiredRows = Number(countRows[0]?.expired_rows || 0);

    // Safety guard: NEVER delete if it would leave 0 surviving rows or if there are no expired rows
    if (survivingRows <= 0) {
      console.warn(
        `[RetentionJob] (${triggerType}) Safety guard triggered: cleanup with cutoff ${cutoffDate} would leave 0 surviving rows (total: ${totalRows}, latest: ${latestArrivalDate}). Aborting delete.`
      );
      return {
        status: "skipped",
        reason: "safety_guard_prevented_wipe",
        deletedCount: 0,
        retainedCount: totalRows,
        cutoffDate,
        latestArrivalDate,
        todayIST,
      };
    }

    if (expiredRows <= 0) {
      console.log(
        `[RetentionJob] (${triggerType}) No records older than cutoff ${cutoffDate} (range: ${earliestArrivalDate} to ${latestArrivalDate}, total: ${totalRows} rows, todayIST: ${todayIST}). All historical data preserved.`
      );
      return {
        status: "skipped",
        reason: "no_expired_records",
        deletedCount: 0,
        retainedCount: survivingRows,
        cutoffDate,
        latestArrivalDate,
        todayIST,
      };
    }

    console.log(
      `[RetentionJob] (${triggerType}) Executing safe 7-day retention cleanup anchored to latest arrival_date ${latestArrivalDate} (cutoff: < ${cutoffDate}, todayIST: ${todayIST}). Preserving ${survivingRows} rows, pruning ${expiredRows} expired rows...`
    );

    // 4. Delete only records strictly older than the latest arrival_date's 7-day window
    const [result] = await connection.query(
      `DELETE FROM market_price_history WHERE arrival_date < ?`,
      [cutoffDate]
    );

    const deletedCount = result.affectedRows || 0;
    console.log(
      `[RetentionJob] (${triggerType}) Retention cleanup complete. Cutoff: < ${cutoffDate} (latest data: ${latestArrivalDate}). Deleted ${deletedCount} stale records; preserved ${survivingRows} active records.`
    );

    return {
      status: "success",
      deletedCount,
      retainedCount: survivingRows,
      cutoffDate,
      latestArrivalDate,
      todayIST,
    };
  } catch (err) {
    console.error(`[RetentionJob] (${triggerType}) Error during cleanup:`, err.message);
    return { status: "error", error: err.message };
  } finally {
    if (connection) {
      if (lockAcquired) {
        try {
          await connection.query(`SELECT RELEASE_LOCK(?)`, [LOCK_NAME]);
        } catch {
          // ignore release error
        }
      }
      connection.release();
    }
  }
};

// ============================================================
// AUTOMATIC SCHEDULING (PRODUCTION)
// 1. Daily Cron: Runs every day at 00:05 IST (5 minutes after midnight)
// 2. Startup Hook: Runs 10s after server boots to prune offline stale records
// ============================================================

// Daily at 00:05 IST
cron.schedule(
  "5 0 * * *",
  async () => {
    await runRetentionCleanup("DAILY_CRON");
  },
  {
    timezone: "Asia/Kolkata",
  }
);

// Automatic startup cleanup (runs 10 seconds after server starts)
setTimeout(() => {
  runRetentionCleanup("STARTUP").catch((err) => {
    console.warn("[RetentionJob] Startup cleanup error:", err.message);
  });
}, 10000);

export default {
  runRetentionCleanup,
  getTodayIST,
  RETENTION_DAYS,
};
