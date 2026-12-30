import db from "../config/db.js";

const BASE_URL =
  process.env.PRICE_SOURCE_URL ||
  "https://api.data.gov.in/resource/9ef84268-d588-465a-a308-a864a43d0070";

// ============================================================
// CONFIGURATION & LIMITS
// ============================================================
const BATCH_SIZE = 1000;
const INTER_REQUEST_DELAY = 1500; // 1.5 seconds between batches
const FRESHNESS_WINDOW_MS = 45 * 60 * 1000; // 45 minutes
const MAX_RECORDS_PER_CYCLE = parseInt(
  process.env.PRICE_JOB_MAX_RECORDS_PER_CYCLE || "5000",
  10
);

// ============================================================
// STATE & LOCKS
// ============================================================
let isCollecting = false;
let apiCooldownUntil = 0;
let lastRunStartTime = null;
let lastRunEndTime = null;
let lastRunStatus = "idle"; // "idle" | "running" | "success" | "no_new_data" | "source_unavailable" | "skipped_already_running"
let lastRunSummary = null;

export const isApiCooldownActive = () => {
  return Date.now() < apiCooldownUntil;
};

export const getRemainingCooldownSeconds = () => {
  return Math.max(0, Math.ceil((apiCooldownUntil - Date.now()) / 1000));
};

export const clearApiCooldown = () => {
  apiCooldownUntil = 0;
};

export const getCollectorStatus = () => {
  return {
    isCollecting,
    isApiCooldownActive: isApiCooldownActive(),
    cooldownRemainingSeconds: getRemainingCooldownSeconds(),
    lastRunStartTime,
    lastRunEndTime,
    lastRunStatus,
    lastRunSummary,
    maxRecordsPerCycle: MAX_RECORDS_PER_CYCLE,
  };
};

const startApiCooldown = (seconds, reason = "rate_limit_or_server_error") => {
  apiCooldownUntil = Date.now() + seconds * 1000;
  console.warn(
    `[PriceJob] [${new Date().toISOString()}] API cooldown activated for ${seconds}s (reason=${reason}).`
  );
};

const wait = (ms) => {
  return new Promise((resolve) => setTimeout(resolve, ms));
};

/**
 * Redacts any api-key query parameter from a URL before logging.
 */
export const redactUrl = (rawUrl) => {
  if (!rawUrl || typeof rawUrl !== "string") return String(rawUrl || "");
  return rawUrl.replace(/([?&]api-key=)[^&]+/gi, "$1[REDACTED]");
};

// ============================================================
// DATE UTILITIES (Strict IST Asia/Kolkata)
// ============================================================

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
 * Converts YYYY-MM-DD to DD/MM/YYYY for data.gov.in filter
 */
export const formatISTDateForApi = (isoDate = getTodayIST()) => {
  if (!isoDate || typeof isoDate !== "string") isoDate = getTodayIST();
  const [year, month, day] = isoDate.split("-");
  return `${day}/${month}/${year}`;
};

const isValidIsoDate = (isoString) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(isoString)) return false;
  const [y, m, d] = isoString.split("-").map(Number);
  if (m < 1 || m > 12 || d < 1 || d > 31) return false;
  const dt = new Date(`${isoString}T00:00:00Z`);
  return (
    !Number.isNaN(dt.getTime()) &&
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() + 1 === m &&
    dt.getUTCDate() === d
  );
};

/**
 * Parses arrival_date from source record (supports DD/MM/YYYY, YYYY-MM-DD, DD-MM-YYYY)
 * into canonical YYYY-MM-DD. Never fabricates or substitutes today's date.
 */
export const parseArrivalDate = (dateString) => {
  if (!dateString) return null;
  const trimmed = String(dateString).trim();

  if (/^\d{1,2}\/\d{1,2}\/\d{4}$/.test(trimmed)) {
    const [day, month, year] = trimmed.split("/");
    const iso = `${year}-${month.padStart(2, "0")}-${day.padStart(2, "0")}`;
    return isValidIsoDate(iso) ? iso : null;
  }

  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    return isValidIsoDate(trimmed) ? trimmed : null;
  }

  if (/^\d{1,2}-\d{1,2}-\d{4}$/.test(trimmed)) {
    const [day, month, year] = trimmed.split("-");
    const iso = `${year}-${month.padStart(2, "0")}-${day.padStart(2, "0")}`;
    return isValidIsoDate(iso) ? iso : null;
  }

  return null;
};

// ============================================================
// FETCH WITH RETRY, ERROR CLASSIFICATION & 429 PROTECTION
// ============================================================
const classifyFetchError = (err) => {
  const rawCode =
    err?.cause?.code ||
    err?.code ||
    (err?.name === "AbortError" ? "ETIMEDOUT" : null);
  const code =
    err?.name === "AbortError" || rawCode === 20 ? "ETIMEDOUT" : rawCode;
  const detail =
    err?.cause?.message || err?.message || String(err || "Unknown error");

  if (
    err?.name === "AbortError" ||
    code === "ETIMEDOUT" ||
    code === "UND_ERR_CONNECT_TIMEOUT"
  ) {
    return { category: "timeout", code: "ETIMEDOUT", detail };
  }
  if (code === "ENOTFOUND" || code === "EAI_AGAIN") {
    return { category: "dns", code, detail };
  }
  if (
    code === "ECONNREFUSED" ||
    code === "ECONNRESET" ||
    code === "EHOSTUNREACH" ||
    code === "ENETUNREACH" ||
    code === "EPIPE"
  ) {
    return { category: "connection", code, detail };
  }
  return {
    category: "connection",
    code: code || err?.name || "FETCH_FAILED",
    detail,
  };
};

export const fetchJsonWithRetry = async (url, label, options = {}) => {
  const maxAttempts = options.maxAttempts ?? 2;
  const timeoutMs = options.timeoutMs ?? 12000;
  const retryDelayMs = options.retryDelayMs ?? 2500;
  const fetchImpl = options.fetchImpl || globalThis.fetch;
  const safeEndpoint = redactUrl(url);

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    if (isApiCooldownActive() && !options.ignoreCooldown) {
      const remaining = getRemainingCooldownSeconds();
      console.warn(
        `[PriceJob] [${new Date().toISOString()}] Source fetch skipped (${label}) | category=rate_limit | code=COOLDOWN_ACTIVE | remaining=${remaining}s | endpoint=${safeEndpoint} | decision=skip_preserve_db`
      );
      return {
        ok: false,
        errorCategory: "rate_limit",
        statusOrCode: "COOLDOWN_ACTIVE",
        detail: `API cooldown active (${remaining}s remaining)`,
      };
    }

    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), timeoutMs);

      let response;
      try {
        response = await fetchImpl(url, { signal: controller.signal });
      } finally {
        clearTimeout(timeout);
      }

      // Handle HTTP 429 Rate Limit
      if (response.status === 429) {
        const retryAfter = response.headers?.get?.("retry-after");
        let cooldownSeconds = 120;
        if (retryAfter) {
          const parsed = parseInt(retryAfter, 10);
          if (Number.isFinite(parsed) && parsed > 0) {
            cooldownSeconds = parsed;
          }
        }
        startApiCooldown(cooldownSeconds, "HTTP_429");
        console.warn(
          `[PriceJob] [${new Date().toISOString()}] Source rate-limited during ${label} | category=rate_limit | status=429 | endpoint=${safeEndpoint} | decision=cooldown_${cooldownSeconds}s_preserve_db | Existing DB data preserved.`
        );
        return {
          ok: false,
          errorCategory: "rate_limit",
          statusOrCode: 429,
          detail: `HTTP 429 rate limit (cooldown ${cooldownSeconds}s)`,
        };
      }

      // Handle HTTP 5xx server errors
      if (response.status >= 500) {
        const decision =
          attempt < maxAttempts
            ? `retry_in_${retryDelayMs}ms`
            : "cooldown_60s_preserve_db";
        console.warn(
          `[PriceJob] [${new Date().toISOString()}] Source server error during ${label} (attempt ${attempt}/${maxAttempts}) | category=http_status | status=${
            response.status
          } | endpoint=${safeEndpoint} | decision=${decision} | Existing DB data preserved.`
        );
        if (attempt < maxAttempts) {
          await wait(retryDelayMs);
          continue;
        }
        startApiCooldown(60, `HTTP_${response.status}`);
        return {
          ok: false,
          errorCategory: "http_status",
          statusOrCode: response.status,
          detail: `HTTP ${response.status} server error`,
        };
      }

      // Handle non-OK HTTP 4xx statuses
      if (!response.ok) {
        console.warn(
          `[PriceJob] [${new Date().toISOString()}] Source HTTP error during ${label} | category=http_status | status=${
            response.status
          } | endpoint=${safeEndpoint} | decision=abort_no_retry_preserve_db | Existing DB data preserved.`
        );
        return {
          ok: false,
          errorCategory: "http_status",
          statusOrCode: response.status,
          detail: `HTTP ${response.status}`,
        };
      }

      // Parse JSON response safely
      let data;
      try {
        data = await response.json();
      } catch (jsonErr) {
        const decision =
          attempt < maxAttempts
            ? `retry_in_${retryDelayMs}ms`
            : "abort_preserve_db";
        console.warn(
          `[PriceJob] [${new Date().toISOString()}] Source returned invalid JSON during ${label} (attempt ${attempt}/${maxAttempts}) | category=invalid_json | status=${
            response.status
          } | detail="${
            jsonErr.message
          }" | endpoint=${safeEndpoint} | decision=${decision} | Existing DB data preserved.`
        );
        if (attempt < maxAttempts) {
          await wait(retryDelayMs);
          continue;
        }
        return {
          ok: false,
          errorCategory: "invalid_json",
          statusOrCode: "INVALID_JSON",
          detail: jsonErr.message,
        };
      }

      if (data && String(data.status || "").toLowerCase() === "error") {
        const errMsg = data.message || "Source payload reported status=error";
        console.warn(
          `[PriceJob] [${new Date().toISOString()}] Source API payload error during ${label} | category=http_status | code=API_PAYLOAD_ERROR | detail="${errMsg}" | endpoint=${safeEndpoint} | decision=abort_preserve_db | Existing DB data preserved.`
        );
        return {
          ok: false,
          errorCategory: "http_status",
          statusOrCode: "API_PAYLOAD_ERROR",
          detail: errMsg,
        };
      }

      return { ok: true, status: response.status, data };
    } catch (err) {
      const { category, code, detail } = classifyFetchError(err);
      const decision =
        attempt < maxAttempts
          ? `retry_in_${retryDelayMs}ms`
          : "abort_preserve_db";
      console.warn(
        `[PriceJob] [${new Date().toISOString()}] Source request failed during ${label} (attempt ${attempt}/${maxAttempts}) | category=${category} | code=${code} | detail="${detail}" | endpoint=${safeEndpoint} | decision=${decision} | Existing DB data preserved.`
      );
      if (attempt < maxAttempts) {
        await wait(retryDelayMs);
      } else {
        return {
          ok: false,
          errorCategory: category,
          statusOrCode: code,
          detail,
        };
      }
    }
  }

  return {
    ok: false,
    errorCategory: "connection",
    statusOrCode: "MAX_RETRIES_EXCEEDED",
    detail: "Max retry attempts exhausted",
  };
};

// ============================================================
// DEDUPLICATING & PRICE-CHANGE-AWARE BATCH PROCESSOR
// Record Identity (matches idx_price_identity):
//   (state, district, market, commodity, variety, grade, arrival_date)
// Price Payload:
//   (min_price, max_price, modal_price)
//
// Rules:
// - Case A (New market/commodity/date record) or Case C (New arrival_date for existing market/commodity):
//   -> INSERT new row with the source's actual arrival_date and fetched_at = NOW().
// - Case B (Same 7-column identity including arrival_date, but min_price/max_price/modal_price changed):
//   -> UPDATE the existing row's prices and fetched_at = NOW() without creating a duplicate row.
// - Case D (Same 7-column identity including arrival_date and identical prices):
//   -> SKIP insert and update fetched_at = NOW() on the existing row.
// ============================================================
const normalizePrice = (val) => {
  if (val === null || val === undefined || val === "" || isNaN(Number(val))) {
    return null;
  }
  const num = Number(val);
  if (!Number.isFinite(num) || num < 0) return null;
  return Math.round(num * 100) / 100;
};

export const saveBatch = async (records) => {
  if (!records || !Array.isArray(records) || records.length === 0) {
    return {
      received: 0,
      valid: 0,
      inserted: 0,
      updated: 0,
      skipped: 0,
      failed: 0,
    };
  }

  const validRecords = [];
  for (const r of records) {
    if (!r || typeof r !== "object") continue;
    const arrivalDate = parseArrivalDate(r.arrival_date);
    const state = String(r.state || "").trim();
    const market = String(r.market || "").trim();
    const commodity = String(r.commodity || "").trim();

    if (!arrivalDate || !state || !market || !commodity) {
      continue;
    }

    const minPrice = normalizePrice(r.min_price);
    const maxPrice = normalizePrice(r.max_price);
    const modalPrice = normalizePrice(r.modal_price);

    if (minPrice === null && maxPrice === null && modalPrice === null) {
      continue;
    }

    validRecords.push({
      state,
      district: String(r.district || "").trim(),
      market,
      commodity,
      variety: String(r.variety || "").trim(),
      grade: String(r.grade || "FAQ").trim(),
      min_price: minPrice,
      max_price: maxPrice,
      modal_price: modalPrice,
      arrival_date: arrivalDate,
    });
  }

  if (validRecords.length === 0) {
    return {
      received: records.length,
      valid: 0,
      inserted: 0,
      updated: 0,
      skipped: 0,
      failed: records.length,
    };
  }

  let insertedCount = 0;
  let updatedCount = 0;
  let skippedCount = 0;
  const toInsert = [];
  const toUpdate = [];
  const toTouchFetchedAtIds = [];

  // Map key -> { id, min_price, max_price, modal_price, pendingInsertRef, pendingUpdateRef }
  const batchIdentityMap = new Map();

  for (const item of validRecords) {
    const key = [
      item.state.toLowerCase(),
      item.district.toLowerCase(),
      item.market.toLowerCase(),
      item.commodity.toLowerCase(),
      item.variety.toLowerCase(),
      item.grade.toLowerCase(),
      item.arrival_date,
    ].join("|");

    let existing = batchIdentityMap.get(key);

    if (existing === undefined) {
      try {
        const [rows] = await db.query(
          `SELECT id, min_price, max_price, modal_price
           FROM market_price_history
           WHERE state = ? AND district = ? AND market = ? AND commodity = ? AND variety = ? AND grade = ? AND arrival_date = ?
           ORDER BY id DESC
           LIMIT 1`,
          [
            item.state,
            item.district,
            item.market,
            item.commodity,
            item.variety,
            item.grade,
            item.arrival_date,
          ]
        );
        if (rows.length > 0) {
          existing = {
            id: rows[0].id,
            min_price: normalizePrice(rows[0].min_price),
            max_price: normalizePrice(rows[0].max_price),
            modal_price: normalizePrice(rows[0].modal_price),
            pendingInsertRef: null,
            pendingUpdateRef: null,
          };
        } else {
          existing = null;
        }
      } catch (err) {
        console.warn(
          "[PriceJob] Identity lookup error:",
          key,
          err.message
        );
        existing = null;
      }
    }

    if (!existing) {
      // Case A or Case C: Brand new record or new arrival_date for existing market/commodity
      const insertObj = { ...item };
      toInsert.push(insertObj);
      batchIdentityMap.set(key, {
        id: null,
        min_price: item.min_price,
        max_price: item.max_price,
        modal_price: item.modal_price,
        pendingInsertRef: insertObj,
        pendingUpdateRef: null,
      });
      continue;
    }

    const isUnchanged =
      existing.min_price === item.min_price &&
      existing.max_price === item.max_price &&
      existing.modal_price === item.modal_price;

    if (isUnchanged) {
      // Case D: Exact same record and prices already exist for this arrival_date
      skippedCount++;
      if (existing.id) {
        toTouchFetchedAtIds.push(existing.id);
      }
    } else {
      // Case B: Same identity + arrival_date, but price fields changed
      if (existing.pendingInsertRef) {
        // Already queued for insert in this same batch; update the queued row in-place
        existing.pendingInsertRef.min_price = item.min_price;
        existing.pendingInsertRef.max_price = item.max_price;
        existing.pendingInsertRef.modal_price = item.modal_price;
        existing.min_price = item.min_price;
        existing.max_price = item.max_price;
        existing.modal_price = item.modal_price;
        skippedCount++;
      } else if (existing.pendingUpdateRef) {
        // Already queued for update in this same batch; update in-place
        existing.pendingUpdateRef.min_price = item.min_price;
        existing.pendingUpdateRef.max_price = item.max_price;
        existing.pendingUpdateRef.modal_price = item.modal_price;
        existing.min_price = item.min_price;
        existing.max_price = item.max_price;
        existing.modal_price = item.modal_price;
        skippedCount++;
      } else if (existing.id) {
        const updateObj = {
          id: existing.id,
          min_price: item.min_price,
          max_price: item.max_price,
          modal_price: item.modal_price,
        };
        toUpdate.push(updateObj);
        existing.min_price = item.min_price;
        existing.max_price = item.max_price;
        existing.modal_price = item.modal_price;
        existing.pendingUpdateRef = updateObj;
      }
    }
  }

  // Bulk insert new records in chunks of 100
  const CHUNK_SIZE = 100;
  for (let i = 0; i < toInsert.length; i += CHUNK_SIZE) {
    const chunk = toInsert.slice(i, i + CHUNK_SIZE);
    const placeholders = chunk
      .map(() => "(?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW())")
      .join(", ");

    const sql = `
      INSERT INTO market_price_history
        (state, district, market, commodity, variety, grade, min_price, max_price, modal_price, arrival_date, fetched_at)
      VALUES ${placeholders}
    `;

    const params = [];
    for (const item of chunk) {
      params.push(
        item.state,
        item.district,
        item.market,
        item.commodity,
        item.variety,
        item.grade,
        item.min_price,
        item.max_price,
        item.modal_price,
        item.arrival_date
      );
    }

    try {
      await db.query(sql, params);
      insertedCount += chunk.length;
    } catch (err) {
      console.warn(
        "[PriceJob] Chunk insert error, falling back to row-by-row:",
        err.message
      );
      for (const item of chunk) {
        try {
          await db.query(
            `INSERT INTO market_price_history
               (state, district, market, commodity, variety, grade, min_price, max_price, modal_price, arrival_date, fetched_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW())`,
            [
              item.state,
              item.district,
              item.market,
              item.commodity,
              item.variety,
              item.grade,
              item.min_price,
              item.max_price,
              item.modal_price,
              item.arrival_date,
            ]
          );
          insertedCount++;
        } catch {
          // ignore individual row failure
        }
      }
    }
  }

  // Apply price updates for existing (identity + arrival_date) rows
  for (const upd of toUpdate) {
    try {
      await db.query(
        `UPDATE market_price_history
         SET min_price = ?, max_price = ?, modal_price = ?, fetched_at = NOW()
         WHERE id = ?`,
        [upd.min_price, upd.max_price, upd.modal_price, upd.id]
      );
      updatedCount++;
    } catch (err) {
      console.warn(
        `[PriceJob] Failed to update row id=${upd.id}:`,
        err.message
      );
    }
  }

  // Touch fetched_at on re-verified unchanged rows in chunks
  if (toTouchFetchedAtIds.length > 0) {
    const uniqueIds = [...new Set(toTouchFetchedAtIds)];
    for (let i = 0; i < uniqueIds.length; i += CHUNK_SIZE) {
      const idChunk = uniqueIds.slice(i, i + CHUNK_SIZE);
      try {
        await db.query(
          `UPDATE market_price_history SET fetched_at = NOW() WHERE id IN (${idChunk
            .map(() => "?")
            .join(",")})`,
          idChunk
        );
      } catch {
        // non-critical
      }
    }
  }

  return {
    received: records.length,
    valid: validRecords.length,
    inserted: insertedCount,
    updated: updatedCount,
    skipped: skippedCount,
    failed: validRecords.length - (insertedCount + updatedCount + skippedCount),
  };
};

// ============================================================
// COLLECTION CYCLE EXECUTION (Intelligent, Resilient & Bounded)
// ============================================================
const logCycleSummary = (summary) => {
  console.log(
    `[PriceJob] [${new Date().toISOString()}] Cycle Summary | trigger=${
      summary.triggerType
    } | status=${summary.status} | endpoint=${
      summary.endpoint
    } | latestSourceArrivalDate=${
      summary.latestSourceArrivalDate || "N/A"
    } | received=${summary.recordsReceived} | inserted=${
      summary.totalInserted
    } | updated=${summary.totalUpdated} | skipped=${
      summary.totalSkipped
    } | durationMs=${summary.durationMs} | dbPreserved=${summary.dbPreserved}`
  );
};

export const runCollectionCycle = async (
  triggerType = "MANUAL",
  options = {}
) => {
  const cycleStartMs = Date.now();
  const cycleStartIso = new Date(cycleStartMs).toISOString();
  const baseUrl = options.baseUrl || BASE_URL;
  const safeBaseUrl = redactUrl(baseUrl);
  const apiKey =
    options.apiKey !== undefined ? options.apiKey : process.env.MY_KEY;
  const fetchImpl = options.fetchImpl || globalThis.fetch;
  const batchSize = options.batchSize || BATCH_SIZE;
  const maxRecords = options.maxRecords || MAX_RECORDS_PER_CYCLE;
  const interRequestDelayMs =
    options.interRequestDelayMs !== undefined
      ? options.interRequestDelayMs
      : INTER_REQUEST_DELAY;

  // Single-flight lock: Prevent overlapping cycles
  if (isCollecting) {
    const summary = {
      status: "skipped_already_running",
      reason: "already_running",
      triggerType,
      endpoint: safeBaseUrl,
      recordsReceived: 0,
      totalInserted: 0,
      totalUpdated: 0,
      totalSkipped: 0,
      latestSourceArrivalDate: null,
      durationMs: Date.now() - cycleStartMs,
      dbPreserved: true,
    };
    console.log(
      `[PriceJob] [${cycleStartIso}] (${triggerType}) Collection cycle already active. Skipping overlapping run.`
    );
    logCycleSummary(summary);
    return summary;
  }

  // Rate limit cooldown check
  if (isApiCooldownActive() && !options.ignoreCooldown) {
    const remaining = getRemainingCooldownSeconds();
    const summary = {
      status: "source_unavailable",
      reason: "cooldown_active",
      cooldownRemainingSeconds: remaining,
      triggerType,
      endpoint: safeBaseUrl,
      recordsReceived: 0,
      totalInserted: 0,
      totalUpdated: 0,
      totalSkipped: 0,
      latestSourceArrivalDate: null,
      durationMs: Date.now() - cycleStartMs,
      dbPreserved: true,
    };
    console.warn(
      `[PriceJob] [${cycleStartIso}] (${triggerType}) API cooldown active (${remaining}s remaining). Skipping cycle; existing DB data preserved.`
    );
    logCycleSummary(summary);
    return summary;
  }

  if (!apiKey) {
    const summary = {
      status: "source_unavailable",
      reason: "missing_api_key",
      triggerType,
      endpoint: safeBaseUrl,
      recordsReceived: 0,
      totalInserted: 0,
      totalUpdated: 0,
      totalSkipped: 0,
      latestSourceArrivalDate: null,
      durationMs: Date.now() - cycleStartMs,
      dbPreserved: true,
    };
    console.error(
      `[PriceJob] [${cycleStartIso}] (${triggerType}) Missing MY_KEY configuration. Aborting cycle safely; existing DB data preserved.`
    );
    lastRunStatus = "source_unavailable";
    lastRunSummary = summary;
    logCycleSummary(summary);
    return summary;
  }

  isCollecting = true;
  lastRunStartTime = new Date(cycleStartMs);
  lastRunStatus = "running";

  let lockConn = null;
  let lockAcquired = false;

  try {
    // Cluster-safe MySQL advisory lock (timeout 0 = non-blocking)
    try {
      lockConn = await db.getConnection();
      const [lockRows] = await lockConn.query(
        "SELECT GET_LOCK('kiran_price_job_lock', 0) AS acquired"
      );
      lockAcquired = lockRows[0]?.acquired === 1;
    } catch (lockErr) {
      console.warn(
        `[PriceJob] [${cycleStartIso}] Could not obtain DB connection for advisory lock:`,
        lockErr.message
      );
    }

    if (!lockAcquired) {
      const summary = {
        status: "skipped_already_running",
        reason: "lock_held_by_peer",
        triggerType,
        endpoint: safeBaseUrl,
        recordsReceived: 0,
        totalInserted: 0,
        totalUpdated: 0,
        totalSkipped: 0,
        latestSourceArrivalDate: null,
        durationMs: Date.now() - cycleStartMs,
        dbPreserved: true,
      };
      console.log(
        `[PriceJob] [${cycleStartIso}] (${triggerType}) Advisory lock 'kiran_price_job_lock' held by another instance. Skipping cycle.`
      );
      lastRunStatus = "skipped_already_running";
      lastRunSummary = summary;
      logCycleSummary(summary);
      return summary;
    }

    const todayIST = options.todayIST || getTodayIST();
    const todayApiDate = formatISTDateForApi(todayIST);

    console.log(
      `[PriceJob] [${cycleStartIso}] Starting collection cycle | trigger=${triggerType} | endpoint=${safeBaseUrl} | systemDateIST=${todayIST} (${todayApiDate})`
    );

    const fetchOpts = {
      fetchImpl,
      maxAttempts: options.maxAttempts ?? 2,
      timeoutMs: options.timeoutMs ?? 12000,
      retryDelayMs: options.retryDelayMs ?? 2500,
      ignoreCooldown: options.ignoreCooldown,
    };

    // ============================================================
    // STEP 1: DISCOVER LATEST AVAILABLE ARRIVAL_DATE ON SOURCE
    // First check todayIST; if source has 0 records for todayIST,
    // probe unfiltered latest records so yesterday/latest trading
    // day is discovered and stored with its real arrival_date.
    // ============================================================
    const todayProbeUrl = `${baseUrl}?api-key=${encodeURIComponent(
      apiKey
    )}&format=json&offset=0&limit=1&filters%5Barrival_date%5D=${encodeURIComponent(
      todayApiDate
    )}`;
    const todayProbe = await fetchJsonWithRetry(
      todayProbeUrl,
      "Today Arrival Date Probe",
      fetchOpts
    );

    if (!todayProbe.ok) {
      const summary = {
        status: "source_unavailable",
        reason: todayProbe.errorCategory,
        errorCategory: todayProbe.errorCategory,
        statusOrCode: todayProbe.statusOrCode,
        detail: todayProbe.detail,
        triggerType,
        endpoint: safeBaseUrl,
        recordsReceived: 0,
        totalInserted: 0,
        totalUpdated: 0,
        totalSkipped: 0,
        latestSourceArrivalDate: null,
        durationMs: Date.now() - cycleStartMs,
        dbPreserved: true,
      };
      lastRunStatus = "source_unavailable";
      lastRunSummary = summary;
      logCycleSummary(summary);
      return summary;
    }

    const rawTodayTotal = todayProbe.data?.total;
    const todayTotal =
      typeof rawTodayTotal === "number" ||
      (typeof rawTodayTotal === "string" &&
        rawTodayTotal.trim() !== "" &&
        !isNaN(Number(rawTodayTotal)))
        ? Number(rawTodayTotal)
        : Array.isArray(todayProbe.data?.records)
        ? todayProbe.data.records.length
        : 0;

    let targetIsoDate = todayIST;
    let targetApiDate = todayApiDate;
    let apiTotal = todayTotal;
    let useDateFilter = true;

    if (todayTotal > 0) {
      const sampleDate = parseArrivalDate(
        todayProbe.data?.records?.[0]?.arrival_date
      );
      if (sampleDate) {
        targetIsoDate = sampleDate;
        targetApiDate = String(
          todayProbe.data.records[0].arrival_date
        ).trim();
      }
    } else {
      console.log(
        `[PriceJob] [${new Date().toISOString()}] Source reports 0 records for system date ${todayIST} (${todayApiDate}). Probing source for latest available trading day...`
      );

      const latestProbeUrl = `${baseUrl}?api-key=${encodeURIComponent(
        apiKey
      )}&format=json&offset=0&limit=10`;
      const latestProbe = await fetchJsonWithRetry(
        latestProbeUrl,
        "Latest Available Arrival Date Probe",
        fetchOpts
      );

      if (!latestProbe.ok) {
        const summary = {
          status: "source_unavailable",
          reason: latestProbe.errorCategory,
          errorCategory: latestProbe.errorCategory,
          statusOrCode: latestProbe.statusOrCode,
          detail: latestProbe.detail,
          triggerType,
          endpoint: safeBaseUrl,
          recordsReceived: 0,
          totalInserted: 0,
          totalUpdated: 0,
          totalSkipped: 0,
          latestSourceArrivalDate: null,
          durationMs: Date.now() - cycleStartMs,
          dbPreserved: true,
        };
        lastRunStatus = "source_unavailable";
        lastRunSummary = summary;
        logCycleSummary(summary);
        return summary;
      }

      const sampleRecords = Array.isArray(latestProbe.data?.records)
        ? latestProbe.data.records
        : [];

      let discoveredIso = null;
      let discoveredRaw = null;
      for (const rec of sampleRecords) {
        const parsed = parseArrivalDate(rec?.arrival_date);
        if (parsed && (!discoveredIso || parsed > discoveredIso)) {
          discoveredIso = parsed;
          discoveredRaw = String(rec.arrival_date).trim();
        }
      }

      if (!discoveredIso) {
        const summary = {
          status: "no_new_data",
          reason: "no_records_in_source",
          triggerType,
          endpoint: safeBaseUrl,
          recordsReceived: 0,
          totalInserted: 0,
          totalUpdated: 0,
          totalSkipped: 0,
          latestSourceArrivalDate: null,
          durationMs: Date.now() - cycleStartMs,
          dbPreserved: true,
        };
        console.log(
          `[PriceJob] [${new Date().toISOString()}] Source returned 0 published records. Existing DB data preserved.`
        );
        lastRunStatus = "no_new_data";
        lastRunSummary = summary;
        logCycleSummary(summary);
        return summary;
      }

      targetIsoDate = discoveredIso;
      targetApiDate = discoveredRaw || formatISTDateForApi(discoveredIso);

      // Probe filtered count for the discovered latest arrival_date
      const dateCountUrl = `${baseUrl}?api-key=${encodeURIComponent(
        apiKey
      )}&format=json&offset=0&limit=1&filters%5Barrival_date%5D=${encodeURIComponent(
        targetApiDate
      )}`;
      const dateCountProbe = await fetchJsonWithRetry(
        dateCountUrl,
        `Filtered Total Check (${targetApiDate})`,
        fetchOpts
      );

      if (dateCountProbe.ok) {
        const rawDateTotal = dateCountProbe.data?.total;
        const parsedDateTotal =
          typeof rawDateTotal === "number" ||
          (typeof rawDateTotal === "string" &&
            rawDateTotal.trim() !== "" &&
            !isNaN(Number(rawDateTotal)))
            ? Number(rawDateTotal)
            : Array.isArray(dateCountProbe.data?.records)
            ? dateCountProbe.data.records.length
            : 0;

        if (parsedDateTotal > 0) {
          apiTotal = parsedDateTotal;
          useDateFilter = true;
        } else {
          const rawUnfilteredTotal = latestProbe.data?.total;
          apiTotal =
            typeof rawUnfilteredTotal === "number" ||
            (typeof rawUnfilteredTotal === "string" &&
              !isNaN(Number(rawUnfilteredTotal)))
              ? Number(rawUnfilteredTotal)
              : sampleRecords.length;
          useDateFilter = false;
        }
      } else {
        const rawUnfilteredTotal = latestProbe.data?.total;
        apiTotal =
          typeof rawUnfilteredTotal === "number" ||
          (typeof rawUnfilteredTotal === "string" &&
            !isNaN(Number(rawUnfilteredTotal)))
            ? Number(rawUnfilteredTotal)
            : sampleRecords.length;
        useDateFilter = false;
      }
    }

    // ============================================================
    // STEP 2: CHECK DATABASE STATE FOR TARGET ARRIVAL_DATE
    // ============================================================
    const [dbCountRows] = await db.query(
      `SELECT COUNT(*) AS total, MAX(fetched_at) AS last_fetch
       FROM market_price_history
       WHERE arrival_date = ?`,
      [targetIsoDate]
    );
    const dbCount = Number(dbCountRows[0]?.total || 0);
    const lastFetch = dbCountRows[0]?.last_fetch;

    console.log(
      `[PriceJob] [${new Date().toISOString()}] Assessment | targetArrivalDate=${targetIsoDate} (${targetApiDate}) | apiTotal=${apiTotal} | dbCountForDate=${dbCount} | lastFetched=${
        lastFetch ? new Date(lastFetch).toISOString() : "NEVER"
      }`
    );

    let syncNeeded = false;
    let startOffset = 0;

    if (options.forceReconcile) {
      syncNeeded = true;
      startOffset = options.startOffset || 0;
    } else if (dbCount < apiTotal) {
      syncNeeded = true;
      startOffset =
        options.startOffset !== undefined
          ? options.startOffset
          : Math.max(0, dbCount - 200);
    } else {
      const msSinceLastFetch = lastFetch
        ? Date.now() - new Date(lastFetch).getTime()
        : Infinity;

      if (msSinceLastFetch < FRESHNESS_WINDOW_MS) {
        const summary = {
          status: "no_new_data",
          reason: "already_fresh",
          triggerType,
          endpoint: safeBaseUrl,
          recordsReceived: 0,
          totalInserted: 0,
          totalUpdated: 0,
          totalSkipped: 0,
          latestSourceArrivalDate: targetIsoDate,
          dbCount,
          apiTotal,
          durationMs: Date.now() - cycleStartMs,
          dbPreserved: true,
        };
        console.log(
          `[PriceJob] [${new Date().toISOString()}] DB already synchronized for arrival_date=${targetIsoDate} (dbCount=${dbCount}, apiTotal=${apiTotal}, fetched ${Math.round(
            msSinceLastFetch / 60000
          )}m ago). Skipping redundant fetch.`
        );
        lastRunStatus = "no_new_data";
        lastRunSummary = summary;
        logCycleSummary(summary);
        return summary;
      }

      syncNeeded = true;
      startOffset = 0;
    }

    if (!syncNeeded) {
      const summary = {
        status: "no_new_data",
        reason: "already_fresh",
        triggerType,
        endpoint: safeBaseUrl,
        recordsReceived: 0,
        totalInserted: 0,
        totalUpdated: 0,
        totalSkipped: 0,
        latestSourceArrivalDate: targetIsoDate,
        durationMs: Date.now() - cycleStartMs,
        dbPreserved: true,
      };
      lastRunStatus = "no_new_data";
      lastRunSummary = summary;
      logCycleSummary(summary);
      return summary;
    }

    // ============================================================
    // STEP 3: INCREMENTAL BATCH FETCH & DEDUPLICATED SAVE
    // ============================================================
    console.log(
      `[PriceJob] [${new Date().toISOString()}] Fetching batches from offset=${startOffset} for arrival_date=${targetIsoDate} (${targetApiDate}) | batchSize=${batchSize} | maxRecords=${maxRecords}`
    );

    let offset = startOffset;
    let recordsReceived = 0;
    let totalInserted = 0;
    let totalUpdated = 0;
    let totalSkipped = 0;
    let latestArrivalDateSeen = targetIsoDate;
    let batchFailure = null;

    while (recordsReceived < maxRecords) {
      if (isApiCooldownActive() && !options.ignoreCooldown) {
        console.warn(
          `[PriceJob] [${new Date().toISOString()}] Aborting remaining batches due to active API cooldown.`
        );
        break;
      }

      const currentLimit = Math.min(batchSize, maxRecords - recordsReceived);
      const filterParam = useDateFilter
        ? `&filters%5Barrival_date%5D=${encodeURIComponent(targetApiDate)}`
        : "";
      const batchUrl = `${baseUrl}?api-key=${encodeURIComponent(
        apiKey
      )}&format=json&offset=${offset}&limit=${currentLimit}${filterParam}`;

      const batchRes = await fetchJsonWithRetry(
        batchUrl,
        `Batch offset ${offset}`,
        fetchOpts
      );

      if (!batchRes.ok) {
        batchFailure = batchRes;
        console.warn(
          `[PriceJob] [${new Date().toISOString()}] Batch fetch failed at offset=${offset}. Halting cycle safely; existing DB data preserved.`
        );
        break;
      }

      const records = Array.isArray(batchRes.data?.records)
        ? batchRes.data.records
        : [];

      if (records.length === 0) {
        console.log(
          `[PriceJob] [${new Date().toISOString()}] Reached end of source records at offset=${offset}.`
        );
        break;
      }

      for (const r of records) {
        const parsed = parseArrivalDate(r?.arrival_date);
        if (
          parsed &&
          (!latestArrivalDateSeen || parsed > latestArrivalDateSeen)
        ) {
          latestArrivalDateSeen = parsed;
        }
      }

      const saveResult = await saveBatch(records);
      totalInserted += saveResult.inserted || 0;
      totalUpdated += saveResult.updated || 0;
      totalSkipped += saveResult.skipped || 0;
      recordsReceived += records.length;
      offset += records.length;

      console.log(
        `[PriceJob] [${new Date().toISOString()}] Batch processed | received=${
          records.length
        } | inserted=${saveResult.inserted} | updated=${
          saveResult.updated
        } | skipped=${
          saveResult.skipped
        } | cycleTotal=${recordsReceived}`
      );

      if (records.length < currentLimit) {
        break;
      }

      if (recordsReceived < maxRecords && interRequestDelayMs > 0) {
        await wait(interRequestDelayMs);
      }
    }

    if (batchFailure && recordsReceived === 0) {
      const summary = {
        status: "source_unavailable",
        reason: batchFailure.errorCategory,
        errorCategory: batchFailure.errorCategory,
        statusOrCode: batchFailure.statusOrCode,
        detail: batchFailure.detail,
        triggerType,
        endpoint: safeBaseUrl,
        recordsReceived: 0,
        totalInserted: 0,
        totalUpdated: 0,
        totalSkipped: 0,
        latestSourceArrivalDate: latestArrivalDateSeen,
        durationMs: Date.now() - cycleStartMs,
        dbPreserved: true,
      };
      lastRunStatus = "source_unavailable";
      lastRunSummary = summary;
      logCycleSummary(summary);
      return summary;
    }

    const finalStatus =
      totalInserted > 0 || totalUpdated > 0 ? "success" : "no_new_data";
    const summary = {
      status: finalStatus,
      triggerType,
      endpoint: safeBaseUrl,
      recordsReceived,
      totalInserted,
      totalUpdated,
      totalSkipped,
      latestSourceArrivalDate: latestArrivalDateSeen,
      durationMs: Date.now() - cycleStartMs,
      dbPreserved: true,
    };

    lastRunStatus = finalStatus;
    lastRunSummary = summary;
    logCycleSummary(summary);
    return summary;
  } catch (err) {
    const summary = {
      status: "source_unavailable",
      reason: "unexpected_exception",
      error: err.message,
      triggerType,
      endpoint: safeBaseUrl,
      recordsReceived: 0,
      totalInserted: 0,
      totalUpdated: 0,
      totalSkipped: 0,
      latestSourceArrivalDate: null,
      durationMs: Date.now() - cycleStartMs,
      dbPreserved: true,
    };
    lastRunStatus = "source_unavailable";
    lastRunSummary = summary;
    console.error(
      `[PriceJob] [${new Date().toISOString()}] Unexpected error during collection cycle (${triggerType}): ${
        err.message
      }. Existing DB data preserved.`
    );
    logCycleSummary(summary);
    return summary;
  } finally {
    if (lockConn) {
      if (lockAcquired) {
        try {
          await lockConn.query("SELECT RELEASE_LOCK('kiran_price_job_lock')");
        } catch {
          // ignore release error
        }
      }
      lockConn.release();
    }
    isCollecting = false;
    lastRunEndTime = new Date();
  }
};

// ============================================================
// WALL-CLOCK 15-MINUTE SCHEDULER (:00, :15, :30, :45)
// ============================================================
function scheduleNext15MinTick() {
  const now = new Date();
  const minutes = now.getMinutes();
  const seconds = now.getSeconds();
  const ms = now.getMilliseconds();

  // Calculate milliseconds until next exact :00, :15, :30, :45 mark
  const remainderMinutes = minutes % 15;
  const minutesToWait = 15 - remainderMinutes;
  const msToWait = (minutesToWait * 60 - seconds) * 1000 - ms;

  setTimeout(async () => {
    try {
      await runCollectionCycle("SCHEDULED");
    } catch (e) {
      console.error("[PriceJob] Error in scheduled run execution:", e.message);
    }
    // Schedule next 15-minute boundary
    scheduleNext15MinTick();
  }, Math.max(msToWait, 1000));
}

// ============================================================
// STARTUP INITIALIZATION
// Server startup NEVER waits for collection.
// Express starts immediately; collector begins asynchronously after 5s.
// ============================================================
scheduleNext15MinTick();

setTimeout(() => {
  runCollectionCycle("STARTUP").catch((err) => {
    console.warn("[PriceJob] Startup cycle error:", err.message);
  });
}, 5000);

export default {
  runCollectionCycle,
  saveBatch,
  fetchJsonWithRetry,
  parseArrivalDate,
  redactUrl,
  isApiCooldownActive,
  clearApiCooldown,
  getCollectorStatus,
  getTodayIST,
  formatISTDateForApi,
};