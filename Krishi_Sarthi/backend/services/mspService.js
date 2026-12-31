import db from "../config/db.js";

/**
 * Default active marketing year for KIRAN marketplace.
 */
export const DEFAULT_MARKETING_YEAR = "2026-27";

/**
 * Normalizes grade string for consistent comparison.
 */
function normalizeGrade(grade) {
  if (!grade || typeof grade !== "string") return "";
  return grade
    .replace(/['"“”]/g, "")
    .replace(/[-_]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

/**
 * Checks whether a given candidate grade matches a stored grade_variant.
 * Semantics:
 * 1. Exact match (case/punctuation normalized).
 * 2. FAQ statutory baseline: For single-grade crops notified as FAQ (e.g. Wheat, Gram, Mustard, Barley),
 *    commercial market grades ("Grade A", "Grade B", "Grade C", "Standard") fall under the statutory FAQ floor.
 * 3. Multi-grade crops:
 *    - Paddy: "Grade A" matches official Grade A (+₹20 premium). Standard/commercial grades
 *      ("Common", "Grade B", "Grade C", "Standard") match statutory Common baseline.
 *    - Cotton: "Medium Staple" and "Long Staple" match directly. If a generic commercial grade
 *      ("Grade A", "Standard") is provided, it safely maps to the statutory Medium Staple baseline (24.5-25.5mm).
 * 4. Explicitly conflicting/unknown grades (e.g. "UnknownExtraFine") return false to prevent false positives.
 */
function gradesMatch(candidate, stored) {
  const normCand = normalizeGrade(candidate);
  const normStored = normalizeGrade(stored);
  if (!normCand || !normStored) return false;
  if (normCand === normStored) return true;

  // Generic commercial tiers conforming to FAQ statutory baseline
  const isGenericCommercialGrade = [
    "grade a",
    "grade b",
    "grade c",
    "grade a+",
    "standard",
    "standard grade",
    "premium",
    "premium grade",
    "faq",
    "fair average quality",
    "good"
  ].includes(normCand);

  if (normStored === "faq" && isGenericCommercialGrade) {
    return true;
  }

  // Paddy: Superfine tiers match Grade A; standard/commercial tiers match statutory Common baseline
  if (normStored === "grade a") {
    if (normCand === "grade a" || normCand === "grade a+" || normCand === "superfine") {
      return true;
    }
  }
  if (normStored === "common") {
    if (normCand === "common" || normCand === "grade b" || normCand === "grade c" || normCand === "standard" || normCand === "standard grade" || normCand === "faq") {
      return true;
    }
  }

  // Cotton: Medium Staple is the statutory baseline staple benchmark.
  if (normStored === "medium staple") {
    if (normCand === "medium" || normCand === "medium staple" || normCand === "medium-staple" || normCand === "grade a" || normCand === "grade b" || normCand === "grade c" || normCand === "standard") {
      return true;
    }
  }
  if (normStored === "long staple") {
    if (normCand === "long" || normCand === "long staple" || normCand === "long-staple" || normCand === "extra long staple") {
      return true;
    }
  }

  if (normCand === "in shell" && normStored.includes("in shell")) return true;
  return false;
}

/**
 * Central MSP Lookup Function.
 *
 * Answers the fundamental question:
 * "For this KIRAN crop, season, marketing year and applicable grade/variant, what is the official MSP?"
 *
 * @param {Object} params
 * @param {string} params.crop - KIRAN crop name or official commodity name
 * @param {string} [params.season] - Optional season ('Kharif', 'Rabi', 'Commercial', 'Sugar')
 * @param {string} [params.marketing_year] - Marketing year (defaults to DEFAULT_MARKETING_YEAR '2026-27')
 * @param {string} [params.marketingYear] - Alias for marketing_year
 * @param {string} [params.grade_variant] - Applicable variety/grade (e.g. 'Common', 'Grade A')
 * @param {string} [params.gradeVariant] - Alias for grade_variant
 *
 * @returns {Promise<Object>} Logical output:
 * {
 *   found: boolean,
 *   mspPerQuintal: number|null,
 *   officialCropName: string|null,
 *   gradeVariant: string|null,
 *   season: string|null,
 *   marketingYear: string|null,
 *   source: string|null,
 *   status: string,
 *   message?: string,
 *   availableGrades?: string[],
 *   requiresGrade?: boolean,
 *   gradeMismatch?: boolean
 * }
 */
export async function lookupMsp(params = {}) {
  const cropRaw = params.crop || params.crop_name || params.cropName;
  const targetYear = (params.marketing_year || params.marketingYear || DEFAULT_MARKETING_YEAR).trim();
  const seasonParam = params.season ? params.season.trim() : null;
  const gradeParam = (params.grade_variant || params.gradeVariant || params.quality_grade || params.qualityGrade || "").trim();

  // 1. Validate crop input
  if (!cropRaw || typeof cropRaw !== "string" || !cropRaw.trim()) {
    return {
      found: false,
      mspPerQuintal: null,
      officialCropName: null,
      gradeVariant: null,
      season: null,
      marketingYear: targetYear,
      source: null,
      status: "INVALID_INPUT",
      message: "Crop name is required for MSP lookup"
    };
  }

  const cleanCrop = cropRaw.trim();

  // 2. Query potential matches for this crop and marketing year (or Calendar Year e.g. Copra 2026)
  // Calendar year commodities (e.g. Copra) use '2026' for '2026-27'
  const yearVariants = [targetYear];
  if (targetYear.includes("-")) {
    const baseYear = targetYear.split("-")[0];
    yearVariants.push(baseYear);
  }

  const queryParams = [cleanCrop, cleanCrop, yearVariants];
  let seasonClause = "";
  if (seasonParam) {
    seasonClause = " AND LOWER(season) = LOWER(?)";
    queryParams.push(seasonParam);
  }

  const [records] = await db.query(
    `SELECT id, kiran_crop, official_crop_name, season, marketing_year,
            grade_variant, msp_per_quintal, source_name, source_url,
            effective_from, effective_to
     FROM msp_records
     WHERE (LOWER(kiran_crop) = LOWER(?) OR LOWER(official_crop_name) = LOWER(?))
       AND marketing_year IN (?)
       ${seasonClause}
     ORDER BY id ASC`,
    queryParams
  );

  // If no direct matches, attempt composite phrase lookup (e.g. "Paddy Common", "Cotton Long Staple")
  if (records.length === 0) {
    // Check if cleanCrop ends with known grade suffixes
    const commonSuffixes = [
      { suffix: " Common", grade: "Common" },
      { suffix: " Grade A", grade: "Grade A" },
      { suffix: " Medium Staple", grade: "Medium Staple" },
      { suffix: " Long Staple", grade: "Long Staple" },
      { suffix: " Hybrid", grade: "Hybrid" },
      { suffix: " Maldandi", grade: "Maldandi" },
      { suffix: " Milling", grade: "Milling" },
      { suffix: " Ball", grade: "Ball" }
    ];

    for (const item of commonSuffixes) {
      if (cleanCrop.toLowerCase().endsWith(item.suffix.toLowerCase())) {
        const baseName = cleanCrop.slice(0, -item.suffix.length).trim();
        return lookupMsp({
          ...params,
          crop: baseName,
          gradeVariant: gradeParam || item.grade
        });
      }
    }

    // Truly unmapped crop or non-existent in MSP schedules
    return {
      found: false,
      mspPerQuintal: null,
      officialCropName: null,
      gradeVariant: null,
      season: seasonParam || null,
      marketingYear: targetYear,
      source: null,
      status: "UNMAPPED",
      message: `No official Government of India MSP announced for '${cleanCrop}' in Marketing Year ${targetYear}`
    };
  }

  // 3. We have records. Evaluate grade/variant requirements.
  const distinctGrades = Array.from(new Set(records.map(r => r.grade_variant)));

  // Case A: The commodity has only ONE standard grade (e.g. 'FAQ', 'Yellow', 'TD-3', 'Basic 10.25% recovery')
  if (distinctGrades.length === 1) {
    const singleRecord = records[0];

    // If caller specified an explicitly conflicting/different grade (and not FAQ/generic)
    if (gradeParam && !gradesMatch(gradeParam, singleRecord.grade_variant) && normalizeGrade(gradeParam) !== "faq") {
      return {
        found: false,
        mspPerQuintal: null,
        officialCropName: singleRecord.official_crop_name,
        gradeVariant: gradeParam,
        season: singleRecord.season,
        marketingYear: singleRecord.marketing_year,
        source: singleRecord.source_name,
        status: "GRADE_MISMATCH",
        gradeMismatch: true,
        availableGrades: distinctGrades,
        message: `'${singleRecord.official_crop_name}' is officially notified under standard '${singleRecord.grade_variant}' grade. Specified '${gradeParam}' is not an official variant.`
      };
    }

    // Match confirmed
    return {
      found: true,
      mspPerQuintal: parseFloat(singleRecord.msp_per_quintal),
      officialCropName: singleRecord.official_crop_name,
      gradeVariant: singleRecord.grade_variant,
      season: singleRecord.season,
      marketingYear: singleRecord.marketing_year,
      source: singleRecord.source_name,
      sourceUrl: singleRecord.source_url,
      effectiveFrom: singleRecord.effective_from,
      effectiveTo: singleRecord.effective_to,
      status: "RESOLVED"
    };
  }

  // Case B: The commodity has MULTIPLE distinct official grades (e.g. Paddy Common vs Grade A, Cotton Medium vs Long Staple)
  // Check if caller provided a grade_variant
  if (!gradeParam) {
    // Missing grade: DO NOT silently select a value. Return unresolved grade-required result.
    return {
      found: false,
      mspPerQuintal: null,
      officialCropName: records[0].official_crop_name,
      gradeVariant: null,
      season: records[0].season,
      marketingYear: records[0].marketing_year,
      source: records[0].source_name,
      status: "UNRESOLVED_GRADE_REQUIRED",
      requiresGrade: true,
      availableGrades: distinctGrades,
      message: `Grade/variant is required to determine official MSP for '${cleanCrop}'. Available official grades: ${distinctGrades.join(", ")}`
    };
  }

  // Find the exact matching grade
  const matchedRecord = records.find(r => gradesMatch(gradeParam, r.grade_variant));

  if (!matchedRecord) {
    // Wrong / unknown grade provided: DO NOT silently select another grade.
    return {
      found: false,
      mspPerQuintal: null,
      officialCropName: records[0].official_crop_name,
      gradeVariant: gradeParam,
      season: records[0].season,
      marketingYear: records[0].marketing_year,
      source: records[0].source_name,
      status: "UNKNOWN_GRADE_VARIANT",
      gradeMismatch: true,
      availableGrades: distinctGrades,
      message: `Unknown grade '${gradeParam}' for '${cleanCrop}'. Must be one of: ${distinctGrades.join(", ")}`
    };
  }

  // Exact grade match found
  return {
    found: true,
    mspPerQuintal: parseFloat(matchedRecord.msp_per_quintal),
    officialCropName: matchedRecord.official_crop_name,
    gradeVariant: matchedRecord.grade_variant,
    season: matchedRecord.season,
    marketingYear: matchedRecord.marketing_year,
    source: matchedRecord.source_name,
    sourceUrl: matchedRecord.source_url,
    effectiveFrom: matchedRecord.effective_from,
    effectiveTo: matchedRecord.effective_to,
    status: "RESOLVED"
  };
}

/**
 * Unit conversion helper for MSP.
 * Official MSP is strictly ₹ / quintal (1 quintal = 100 kg = 0.1 tonne).
 *
 * @param {number} mspPerQuintal
 * @param {'quintal'|'kg'|'tonne'|'ton'} targetUnit
 * @returns {number}
 */
export function convertMspToUnit(mspPerQuintal, targetUnit = "quintal") {
  if (mspPerQuintal == null || isNaN(Number(mspPerQuintal))) return null;
  const normUnit = (targetUnit || "quintal").toLowerCase();
  if (normUnit === "kg") {
    return parseFloat((mspPerQuintal / 100).toFixed(2));
  } else if (normUnit === "tonne" || normUnit === "ton") {
    return parseFloat((mspPerQuintal * 10).toFixed(2));
  }
  return parseFloat(Number(mspPerQuintal).toFixed(2));
}

/**
 * Checks if a canonical KIRAN crop has any verified MSP records for a given marketing year.
 */
export async function isMspMandatedCrop(cropName, marketingYear = DEFAULT_MARKETING_YEAR) {
  if (!cropName) return false;
  const res = await lookupMsp({ crop: cropName, marketingYear });
  // If found, or if requiresGrade is true, it IS an MSP mandated commodity!
  return res.found || res.requiresGrade === true;
}

/**
 * Returns all active MSP records for a given marketing year.
 */
export async function getAllMspRecords(marketingYear = DEFAULT_MARKETING_YEAR) {
  const [rows] = await db.query(
    `SELECT id, kiran_crop, official_crop_name, season, marketing_year,
            grade_variant, msp_per_quintal, source_name, source_url
     FROM msp_records
     WHERE marketing_year = ? OR marketing_year = ?
     ORDER BY season ASC, official_crop_name ASC, grade_variant ASC`,
    [marketingYear, marketingYear.split("-")[0]]
  );
  return rows;
}
