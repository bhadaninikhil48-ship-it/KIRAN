import cron from "node-cron";
import db from "../config/db.js";

const LOCK_NAME = "kiran_requirement_expiry_lock";

/**
 * Returns today's date in Asia/Kolkata (IST) formatted as YYYY-MM-DD.
 */
export const getTodayIST = () => {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
};

/**
 * Strictly validates a YYYY-MM-DD calendar date string.
 */
export const isValidIsoDate = (value) => {
  if (typeof value !== "string") return false;
  const trimmed = value.trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return false;
  const [y, m, d] = trimmed.split("-").map(Number);
  if (m < 1 || m > 12 || d < 1 || d > 31) return false;
  const dt = new Date(`${trimmed}T00:00:00Z`);
  return (
    !Number.isNaN(dt.getTime()) &&
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() + 1 === m &&
    dt.getUTCDate() === d
  );
};

/**
 * Safely converts a SQL DATE value (string or JS Date object) into YYYY-MM-DD in IST.
 * Avoids the UTC off-by-one shift caused by Date.prototype.toISOString().
 */
export const toIstDateString = (value) => {
  if (!value) return null;
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
    const parsed = new Date(trimmed);
    if (!Number.isNaN(parsed.getTime())) {
      return new Intl.DateTimeFormat("en-CA", {
        timeZone: "Asia/Kolkata",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
      }).format(parsed);
    }
    return null;
  }
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Kolkata",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(value);
  }
  return null;
};

/**
 * A requirement with required_by = '2027-01-15' stays valid throughout 2027-01-15 IST
 * and becomes expired starting 2027-01-16 IST (strictly required_by < todayIST).
 */
export const isRequirementExpired = (requiredBy, todayIST = getTodayIST()) => {
  const iso = toIstDateString(requiredBy);
  if (!iso) return false;
  return iso < todayIST;
};

/**
 * Executes idempotent IST expiry of unfulfilled buyer requirements whose
 * required_by date is strictly before todayIST.
 *
 * Safety guarantees:
 * - Protected by cluster-safe MySQL advisory lock (kiran_requirement_expiry_lock).
 * - Never touches 'fulfilled' or already 'cancelled' requirements.
 * - Never expires a requirement that has an existing active contract requiring preservation.
 * - Never deletes any contracts, offers, or historical records.
 */
export const runRequirementExpiryCleanup = async (
  triggerType = "MANUAL",
  options = {}
) => {
  let connection = null;
  let lockAcquired = false;
  const effectiveTodayIST =
    options.todayIST && isValidIsoDate(options.todayIST)
      ? options.todayIST
      : getTodayIST();

  try {
    connection = await db.getConnection();

    const [lockRows] = await connection.query(
      `SELECT GET_LOCK(?, 0) AS acquired`,
      [LOCK_NAME]
    );
    lockAcquired = lockRows[0]?.acquired === 1;

    if (!lockAcquired) {
      console.log(
        `[RequirementExpiryJob] (${triggerType}) Lock held by another instance. Skipping.`
      );
      return {
        status: "skipped",
        reason: "lock_not_acquired",
        todayIST: effectiveTodayIST,
        expiredCount: 0,
        preservedActiveContractCount: 0,
      };
    }

    // Count requirements past deadline that are protected due to active contracts
    const [protectedRows] = await connection.query(
      `SELECT COUNT(*) AS cnt
       FROM buyer_requirements br
       WHERE br.status = 'open'
         AND br.required_by IS NOT NULL
         AND br.required_by < ?
         AND EXISTS (
           SELECT 1 FROM contracts c
           WHERE c.requirement_id = br.id
             AND c.status = 'active'
         )`,
      [effectiveTodayIST]
    );
    const preservedActiveContractCount = Number(protectedRows[0]?.cnt || 0);

    // Expire unfulfilled open requirements past required_by with NO active contracts
    const [result] = await connection.query(
      `UPDATE buyer_requirements br
       SET br.status = 'cancelled'
       WHERE br.status = 'open'
         AND br.required_by IS NOT NULL
         AND br.required_by < ?
         AND NOT EXISTS (
           SELECT 1 FROM contracts c
           WHERE c.requirement_id = br.id
             AND c.status = 'active'
         )`,
      [effectiveTodayIST]
    );

    const expiredCount = result.affectedRows || 0;
    console.log(
      `[RequirementExpiryJob] (${triggerType}) Completed for IST date ${effectiveTodayIST}: expired=${expiredCount}, preserved_with_active_contract=${preservedActiveContractCount}.`
    );

    return {
      status: "success",
      todayIST: effectiveTodayIST,
      expiredCount,
      preservedActiveContractCount,
    };
  } catch (err) {
    console.error(
      `[RequirementExpiryJob] (${triggerType}) Error during expiry sweep:`,
      err.message
    );
    return {
      status: "error",
      todayIST: effectiveTodayIST,
      expiredCount: 0,
      error: err.message,
    };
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
// AUTOMATIC SCHEDULING (IST)
// 1. Daily cron at 00:01 IST (immediately after midnight rollover)
// 2. Startup hook (3s after server boot) to process any pending expiries
// ============================================================
if (process.env.DISABLE_EXPIRY_CRON !== "true") {
  cron.schedule(
    "1 0 * * *",
    async () => {
      await runRequirementExpiryCleanup("DAILY_CRON");
    },
    {
      timezone: "Asia/Kolkata",
    }
  );

  setTimeout(() => {
    runRequirementExpiryCleanup("STARTUP").catch((err) => {
      console.warn("[RequirementExpiryJob] Startup error:", err.message);
    });
  }, 3000);
}

export default {
  getTodayIST,
  isValidIsoDate,
  toIstDateString,
  isRequirementExpired,
  runRequirementExpiryCleanup,
};
