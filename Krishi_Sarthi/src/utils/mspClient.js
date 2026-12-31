import api from "../services/api";

/**
 * Checks whether an intended farmer action price is below the official MSP.
 * Calls the central backend MSP lookup API.
 *
 * @param {Object} params
 * @param {string} params.crop - Crop name
 * @param {number|string} params.price - Farmer's price
 * @param {string} [params.unit='quintal'] - Unit ('kg', 'quintal', 'tonne')
 * @param {string} [params.grade] - Quality grade or variant if available
 * @param {string} [params.marketingYear='2026-27'] - Marketing year
 * @returns {Promise<{ isBelowMsp: boolean, mspData: Object|null }>}
 */
export async function checkMspThreshold({
  crop,
  price,
  unit = "quintal",
  grade = "",
  marketingYear = "2026-27",
}) {
  if (!crop || price == null || isNaN(Number(price))) {
    return { isBelowMsp: false, mspData: null };
  }

  const numPrice = Number(price);
  if (numPrice <= 0) {
    return { isBelowMsp: false, mspData: null };
  }

  try {
    const searchParams = new URLSearchParams();
    if (crop) searchParams.append("crop", typeof crop === "string" ? crop.trim() : crop);
    if (grade && typeof grade === "string" && grade.trim()) searchParams.append("grade", grade.trim());
    if (unit) searchParams.append("unit", unit);
    if (marketingYear) searchParams.append("marketingYear", marketingYear);

    const queryString = searchParams.toString();
    const endpoint = `/api/msp/lookup${queryString ? `?${queryString}` : ""}`;
    const res = await api.get(endpoint);

    if (!res || !res.found || res.mspPerQuintal == null) {
      return { isBelowMsp: false, mspData: null };
    }

    const mspQtl = Number(res.mspPerQuintal);
    // In KIRAN, quoted prices in marketplace are per quintal (>= 100) or per kg (< 100)
    const isPerKg = (unit === "kg" && numPrice < 100);
    const threshold = isPerKg ? parseFloat((mspQtl / 100).toFixed(2)) : mspQtl;
    const effectiveUnit = isPerKg ? "kg" : "quintal";

    if (numPrice < threshold) {
      const difference = parseFloat((threshold - numPrice).toFixed(2));
      return {
        isBelowMsp: true,
        mspData: {
          crop,
          farmerPrice: numPrice,
          officialMsp: threshold,
          officialMspPerQuintal: mspQtl,
          unit: effectiveUnit,
          difference,
          officialCropName: res.officialCropName,
          gradeVariant: res.gradeVariant,
          season: res.season,
          marketingYear: res.marketingYear,
          source: res.source,
        },
      };
    }

    return { isBelowMsp: false, mspData: null };
  } catch (err) {
    console.warn("MSP threshold lookup check failed or unavailable:", err);
    // On network/service error, do not hard-block farmer action
    return { isBelowMsp: false, mspData: null };
  }
}
