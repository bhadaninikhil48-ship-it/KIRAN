import db from "../config/db.js";

// ============================================================
// GET PRICES (100% Database-Driven)
// Reads directly from market_price_history.
// Zero external API calls.
// ============================================================
export const getPrices = async (req, res) => {
  try {
    let {
      state,
      district,
      market,
      commodity,
      variety,
      grade,
      limit,
      date,
      arrival_date,
    } = req.query;

    if (!state || !state.trim()) {
      return res.status(400).json({
        error: "State is required",
      });
    }

    const STATE_ALIASES = {
      chhattisgarh: "Chattisgarh",
      kerala: "Keralam",
      delhi: "NCT of Delhi",
      puducherry: "Pondicherry",
      orissa: "Odisha",
    };
    let stateVal = state.trim();
    if (STATE_ALIASES[stateVal.toLowerCase()]) {
      stateVal = STATE_ALIASES[stateVal.toLowerCase()];
    }
    const districtVal = district && district.trim() ? district.trim() : null;
    const marketVal = market && market.trim() ? market.trim() : null;
    const commodityVal = commodity && commodity.trim() && commodity.trim().toLowerCase() !== "all"
      ? commodity.trim()
      : null;
    const varietyVal = variety && variety.trim() ? variety.trim() : null;
    const gradeVal = grade && grade.trim() ? grade.trim() : null;

    // Determine today in IST (Asia/Kolkata)
    const todayIST = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Kolkata",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date());

    const rawDate = (date || arrival_date || "").trim();
    const isExplicitDate = Boolean(rawDate);
    let effectiveDate = null;

    if (isExplicitDate) {
      // User explicitly selected a date: query exactly this date, no fallback!
      effectiveDate = rawDate;
    } else {
      // Initial / default date selection:
      // Try today's date first; if unavailable, find MAX(arrival_date) <= todayIST for current filters
      let dateFindSql = `
        SELECT DATE_FORMAT(MAX(arrival_date), '%Y-%m-%d') AS latest_date
        FROM market_price_history
        WHERE LOWER(state) = LOWER(?)
          AND arrival_date <= ?
      `;
      const dateFindParams = [stateVal, todayIST];

      if (districtVal) {
        dateFindSql += ` AND LOWER(district) = LOWER(?)`;
        dateFindParams.push(districtVal);
      }
      if (marketVal) {
        dateFindSql += ` AND LOWER(market) = LOWER(?)`;
        dateFindParams.push(marketVal);
      }
      if (commodityVal) {
        dateFindSql += ` AND LOWER(commodity) = LOWER(?)`;
        dateFindParams.push(commodityVal);
      }

      const [dateRows] = await db.query(dateFindSql, dateFindParams);
      effectiveDate = dateRows?.[0]?.latest_date || null;

      if (!effectiveDate) {
        // No data exists at all for this filter context <= todayIST
        return res.status(200).json({
          records: [],
          source: "database",
          selectedDate: null,
          requestedDate: null,
          lastUpdated: null,
        });
      }
    }

    // Now query the records for the resolved effectiveDate
    let query = `
      SELECT
        state,
        district,
        market,
        commodity,
        variety,
        grade,
        min_price,
        max_price,
        modal_price,
        DATE_FORMAT(arrival_date, '%Y-%m-%d') AS arrival_date,
        fetched_at
      FROM market_price_history
      WHERE LOWER(state) = LOWER(?)
        AND arrival_date = ?
    `;
    const params = [stateVal, effectiveDate];

    if (districtVal) {
      query += ` AND LOWER(district) = LOWER(?)`;
      params.push(districtVal);
    }
    if (marketVal) {
      query += ` AND LOWER(market) = LOWER(?)`;
      params.push(marketVal);
    }
    if (commodityVal) {
      query += ` AND LOWER(commodity) = LOWER(?)`;
      params.push(commodityVal);
    }
    if (varietyVal) {
      query += ` AND LOWER(variety) = LOWER(?)`;
      params.push(varietyVal);
    }
    if (gradeVal) {
      query += ` AND LOWER(grade) = LOWER(?)`;
      params.push(gradeVal);
    }

    // Limit default 100, max 500
    const parsedLimit = parseInt(limit, 10);
    const safeLimit = Number.isFinite(parsedLimit) && parsedLimit > 0
      ? Math.min(parsedLimit, 500)
      : 100;

    query += `
      ORDER BY modal_price DESC, id DESC
      LIMIT ?
    `;
    params.push(safeLimit);

    const [rows] = await db.query(query, params);

    // Derive latest update timestamp from retrieved rows
    let latestFetchedTimestamp = null;
    if (rows && rows.length > 0) {
      for (const row of rows) {
        if (row.fetched_at) {
          if (!latestFetchedTimestamp || new Date(row.fetched_at) > new Date(latestFetchedTimestamp)) {
            latestFetchedTimestamp = row.fetched_at;
          }
        }
      }
    }

    return res.status(200).json({
      records: rows || [],
      source: "database",
      selectedDate: effectiveDate,
      requestedDate: isExplicitDate ? rawDate : null,
      lastUpdated: latestFetchedTimestamp,
    });
  } catch (error) {
    console.error("Database price fetch error:", error.message);
    return res.status(500).json({
      error: "Unable to retrieve market prices from database",
      records: [],
      source: "database",
      selectedDate: null,
      requestedDate: null,
      lastUpdated: null,
    });
  }
};

// ============================================================
// GET DISTRICTS (100% Database-Driven)
// Reads distinct district values directly from market_price_history.
// Zero external API calls.
// ============================================================
export const getDistricts = async (req, res) => {
  try {
    const { state } = req.query;

    if (!state || !state.trim()) {
      return res.status(400).json({
        error: "State is required",
      });
    }

    const query = `
      SELECT DISTINCT district
      FROM market_price_history
      WHERE LOWER(state) = LOWER(?)
        AND district IS NOT NULL
        AND district <> ''
      ORDER BY district ASC
    `;
    const [rows] = await db.query(query, [state.trim()]);
    const districts = rows.map((r) => r.district);

    return res.status(200).json({
      districts,
      source: "database",
    });
  } catch (err) {
    console.error("Database district lookup error:", err.message);
    return res.status(500).json({
      error: "Unable to fetch districts from database",
      districts: [],
      source: "database",
    });
  }
};

// ============================================================
// GET MARKETS, VARIETIES, GRADES (100% Database-Driven)
// Reads distinct values directly from market_price_history.
// Zero external API calls.
// ============================================================
export const getMarkets = async (req, res) => {
  try {
    const { state, district, commodity } = req.query;

    if (!state || !district || !state.trim() || !district.trim()) {
      return res.status(400).json({
        error: "State and district are required",
      });
    }

    let query = `
      SELECT DISTINCT
        market,
        variety,
        grade
      FROM market_price_history
      WHERE LOWER(state) = LOWER(?)
        AND LOWER(district) = LOWER(?)
        AND market IS NOT NULL
        AND market <> ''
    `;
    const params = [state.trim(), district.trim()];

    if (commodity && commodity.trim() && commodity.trim().toLowerCase() !== "all") {
      query += ` AND LOWER(commodity) = LOWER(?)`;
      params.push(commodity.trim());
    }

    query += ` ORDER BY market ASC`;

    const [rows] = await db.query(query, params);

    const markets = [
      ...new Set(rows.map((r) => r.market).filter(Boolean)),
    ].sort();

    const varieties = [
      ...new Set(rows.map((r) => r.variety).filter(Boolean)),
    ].sort();

    const grades = [
      ...new Set(rows.map((r) => r.grade).filter(Boolean)),
    ].sort();

    return res.status(200).json({
      markets,
      varieties,
      grades,
      source: "database",
    });
  } catch (err) {
    console.error("Database market lookup error:", err.message);
    return res.status(500).json({
      error: "Unable to fetch markets from database",
      markets: [],
      varieties: [],
      grades: [],
      source: "database",
    });
  }
};

// ============================================================
// GET PRICE HISTORY (100% Database-Driven)
// Groups by arrival_date and orders chronologically (ASC).
// Zero external API calls.
// ============================================================
export const getPriceHistory = async (req, res) => {
  try {
    const {
      state,
      district,
      market,
      commodity,
      variety,
      grade,
    } = req.query;

    if (!state || !district || !market || !commodity) {
      return res.status(400).json({
        error: "State, district, market, and commodity are required",
      });
    }

    let query = `
      SELECT
        DATE_FORMAT(arrival_date, '%Y-%m-%d') AS arrival_date,
        ROUND(AVG(modal_price), 2) AS modal_price
      FROM market_price_history
      WHERE LOWER(state) = LOWER(?)
        AND LOWER(district) = LOWER(?)
        AND LOWER(market) = LOWER(?)
        AND LOWER(commodity) = LOWER(?)
    `;
    const params = [
      state.trim(),
      district.trim(),
      market.trim(),
      commodity.trim(),
    ];

    if (variety && variety.trim()) {
      query += ` AND LOWER(variety) = LOWER(?)`;
      params.push(variety.trim());
    }

    if (grade && grade.trim()) {
      query += ` AND LOWER(grade) = LOWER(?)`;
      params.push(grade.trim());
    }

    query += `
      GROUP BY arrival_date
      ORDER BY arrival_date ASC
      LIMIT 30
    `;

    const [rows] = await db.query(query, params);

    return res.status(200).json({
      records: rows || [],
      source: "database",
    });
  } catch (error) {
    console.error("Database price history error:", error.message);
    return res.status(500).json({
      error: "Unable to fetch price history from database",
      records: [],
      source: "database",
    });
  }
};