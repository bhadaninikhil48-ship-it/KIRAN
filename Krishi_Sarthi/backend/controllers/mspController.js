import { lookupMsp, getAllMspRecords, convertMspToUnit } from "../services/mspService.js";

/**
 * Read-only MSP lookup endpoint.
 * GET /api/msp/lookup?crop=Wheat&marketingYear=2026-27&grade=FAQ&unit=quintal
 *
 * NOTE: Security Policy - MSP is authoritative master reference data.
 * No creation, modification, or deletion endpoints exist for farmers or buyers.
 */
export const getMspLookup = async (req, res) => {
  try {
    const { crop, crop_name, season, marketing_year, marketingYear, grade, grade_variant, gradeVariant, unit } = req.query;

    const result = await lookupMsp({
      crop: crop || crop_name,
      season,
      marketingYear: marketing_year || marketingYear,
      gradeVariant: grade || grade_variant || gradeVariant
    });

    if (!result.found) {
      return res.status(200).json({
        found: false,
        mspPerQuintal: null,
        officialCropName: result.officialCropName || null,
        gradeVariant: result.gradeVariant || null,
        season: result.season || null,
        marketingYear: result.marketingYear || null,
        source: result.source || null,
        status: result.status,
        requiresGrade: result.requiresGrade || false,
        gradeMismatch: result.gradeMismatch || false,
        availableGrades: result.availableGrades || [],
        message: result.message
      });
    }

    // Unit conversion if requested (e.g. per kg or per quintal)
    const convertedRate = unit ? convertMspToUnit(result.mspPerQuintal, unit) : result.mspPerQuintal;

    return res.status(200).json({
      found: true,
      mspPerQuintal: result.mspPerQuintal,
      unitPrice: convertedRate,
      unit: unit || "quintal",
      officialCropName: result.officialCropName,
      gradeVariant: result.gradeVariant,
      season: result.season,
      marketingYear: result.marketingYear,
      source: result.source,
      sourceUrl: result.sourceUrl,
      effectiveFrom: result.effectiveFrom,
      effectiveTo: result.effectiveTo
    });
  } catch (error) {
    console.error("MSP lookup controller error:", error);
    return res.status(500).json({
      message: "Internal server error during MSP lookup"
    });
  }
};

/**
 * Returns list of all active official MSP rates for a given marketing year.
 * GET /api/msp/all?marketingYear=2026-27
 */
export const getAllRates = async (req, res) => {
  try {
    const marketingYear = req.query.marketingYear || req.query.marketing_year || "2026-27";
    const records = await getAllMspRecords(marketingYear);
    return res.status(200).json({
      marketingYear,
      count: records.length,
      records
    });
  } catch (error) {
    console.error("Get all MSP error:", error);
    return res.status(500).json({
      message: "Internal server error fetching MSP schedule"
    });
  }
};
