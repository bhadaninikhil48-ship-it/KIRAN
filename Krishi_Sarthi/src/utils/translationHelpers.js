/**
 * Centralized translation helper utilities for KIRAN frontend.
 * Provides safe translation fallbacks for canonical/database strings:
 * crops, states, districts, markets, statuses, roles, units, and grades.
 */

import i18n from "../i18n";
import { normalizeCropName } from "./cropImageMap";

// Helper to sanitize key for i18n lookup
const sanitizeKey = (str) => {
  if (!str || typeof str !== "string") return "";
  return str.trim();
};

// Converts string to standard Title Case (e.g. "BEGUSARAI" -> "Begusarai")
const toTitleCase = (str) => {
  if (!str || typeof str !== "string") return "";
  return str.toLowerCase().replace(/(?:^|\s|-|\/)\S/g, (c) => c.toUpperCase());
};

// State alias map for DB spelling variations
const STATE_ALIASES = {
  "chattisgarh": "Chhattisgarh",
  "keralam": "Kerala",
  "orissa": "Odisha",
  "nct of delhi": "Delhi",
  "pondicherry": "Puducherry",
  "andaman and nicobar": "Andaman and Nicobar",
  "andaman & nicobar": "Andaman and Nicobar",
  "andaman and nicobar islands": "Andaman and Nicobar Islands",
  "dadra and nagar haveli and daman and diu": "Dadra and Nagar Haveli and Daman and Diu",
  "jammu & kashmir": "Jammu and Kashmir",
};

// District alias map for common DB vs pincode API alternate spellings
const DISTRICT_ALIASES = {
  "ahilyanagar": "Ahmednagar",
  "ahmed nagar": "Ahmednagar",
  "chattrapati sambhajinagar": "Aurangabad",
  "chhatrapati sambhaji nagar": "Aurangabad",
  "dharashiv": "Osmanabad",
  "amarawati": "Amravati",
  "badwani": "Barwani",
  "anupur": "Anuppur",
  "purbi champaran": "East Champaran",
  "pashchim champaran": "West Champaran",
  "east champaran/ motihari": "East Champaran",
  "east champaran / motihari": "East Champaran",
  "west champaran/ bettiah": "West Champaran",
  "bhadohi(sant ravi nagar)": "Bhadohi",
  "kozhikode(calicut)": "Kozhikode",
  "garwal": "Garhwal",
  "nanital": "Nainital",
  "bhatinda": "Bathinda",
  "banaskanth": "Banaskantha",
  "sabarkanth": "Sabarkantha",
  "panchmahal": "Panchmahal",
  "panchmahals": "Panchmahal",
  "dohad": "Dahod",
  "bellary": "Ballari",
  "belagavi": "Belgaum",
  "bijapur": "Vijayapura",
  "gulbarga": "Kalaburagi",
  "shimoga": "Shivamogga",
  "chikmagalur": "Chikkamagaluru",
  "chikkamagaluru": "Chikkamagaluru",
  "mysore": "Mysuru",
  "mangalore": "Dakshina Kannada",
  "tumkur": "Tumakuru",
};

/**
 * Translates a crop name (e.g. "Tomato", "Wheat", "Onion", "Lasun")
 * Falls back safely to normalized alias or original string if untranslated.
 */
export const translateCrop = (cropName, tOrLang) => {
  if (!cropName || typeof cropName !== "string") return cropName || "";
  const key = sanitizeKey(cropName);
  if (!key) return cropName || "";
  const titleKey = toTitleCase(key);
  const normalizedKey = normalizeCropName(key);

  const lookup = (k) => {
    if (!k) return "";
    if (typeof tOrLang === "function") {
      return tOrLang(`crops.${k}`, { defaultValue: "" });
    }
    if (typeof tOrLang === "string" && (tOrLang === "hi" || tOrLang === "mr" || tOrLang === "en")) {
      return i18n.t(`crops.${k}`, { lng: tOrLang, defaultValue: "" });
    }
    return i18n.t(`crops.${k}`, { defaultValue: "" });
  };

  const translated = lookup(key) || lookup(titleKey) || lookup(normalizedKey);
  return translated || cropName;
};

/**
 * Translates a state name (e.g. "Maharashtra", "Madhya Pradesh", "Bihar", "Arunachal Pradesh")
 * Supports standard t function, language code string ("hi", "mr", "en"), or automatic i18n fallback.
 * Falls back safely to original canonical string.
 */
export const translateState = (stateName, tOrLang) => {
  if (!stateName || typeof stateName !== "string") return stateName || "";
  const rawKey = sanitizeKey(stateName);
  if (!rawKey) return "";

  const lookup = (k) => {
    if (typeof tOrLang === "function") {
      return tOrLang(`states.${k}`, { defaultValue: "" });
    }
    if (typeof tOrLang === "string" && (tOrLang === "hi" || tOrLang === "mr" || tOrLang === "en")) {
      return i18n.t(`states.${k}`, { lng: tOrLang, defaultValue: "" });
    }
    return i18n.t(`states.${k}`, { defaultValue: "" });
  };

  // 1. Direct exact match
  let res = lookup(rawKey);
  if (res) return res;

  // 2. Title-case match
  const titleCase = toTitleCase(rawKey);
  res = lookup(titleCase);
  if (res) return res;

  // 3. Alias match (e.g. Chattisgarh -> Chhattisgarh, Keralam -> Kerala)
  const lower = rawKey.toLowerCase();
  if (STATE_ALIASES[lower]) {
    res = lookup(STATE_ALIASES[lower]);
    if (res) return res;
  }

  // 4. Safe fallback to canonical string
  return stateName;
};

/**
 * Translates a district name (e.g. "Nashik", "Gaya", "Begusarai", "BEGUSARAI")
 * Supports standard t function, language code string ("hi", "mr", "en"), or automatic i18n fallback.
 * Automatically normalizes UPPERCASE strings from APIs, handles DB aliases, and safely falls back
 * to the original canonical value when no translation mapping is defined.
 */
export const translateDistrict = (districtName, tOrLang) => {
  if (!districtName || typeof districtName !== "string") return districtName || "";
  const rawKey = sanitizeKey(districtName);
  if (!rawKey) return "";

  const lookup = (k) => {
    if (typeof tOrLang === "function") {
      return tOrLang(`districts.${k}`, { defaultValue: "" });
    }
    if (typeof tOrLang === "string" && (tOrLang === "hi" || tOrLang === "mr" || tOrLang === "en")) {
      return i18n.t(`districts.${k}`, { lng: tOrLang, defaultValue: "" });
    }
    return i18n.t(`districts.${k}`, { defaultValue: "" });
  };

  // 1. Direct exact match
  let res = lookup(rawKey);
  if (res) return res;

  // 2. Title-case match (normalizes UPPERCASE from pincode API e.g. "BEGUSARAI" -> "Begusarai")
  const titleCase = toTitleCase(rawKey);
  res = lookup(titleCase);
  if (res) return res;

  // 3. Alias match
  const lower = rawKey.toLowerCase();
  if (DISTRICT_ALIASES[lower]) {
    res = lookup(DISTRICT_ALIASES[lower]);
    if (res) return res;
  }

  // 4. Handle slashes (e.g. "East Champaran/ Motihari" -> "East Champaran")
  if (rawKey.includes("/")) {
    const mainPart = toTitleCase(rawKey.split("/")[0].trim());
    res = lookup(mainPart);
    if (res) return res;
    if (DISTRICT_ALIASES[mainPart.toLowerCase()]) {
      res = lookup(DISTRICT_ALIASES[mainPart.toLowerCase()]);
      if (res) return res;
    }
  }

  // 5. Handle parentheses (e.g. "KAIMUR (BHABUA)" -> "Kaimur")
  if (rawKey.includes("(")) {
    const mainPart = toTitleCase(rawKey.split("(")[0].trim());
    res = lookup(mainPart);
    if (res) return res;
    if (DISTRICT_ALIASES[mainPart.toLowerCase()]) {
      res = lookup(DISTRICT_ALIASES[mainPart.toLowerCase()]);
      if (res) return res;
    }
  }

  // 6. Safe fallback to canonical string
  return districtName;
};

/**
 * Translates an APMC market name (e.g. "Amgaon", "Aheri", "Lasalgaon APMC", "Indore Mandi")
 * Supports standard t function, language code string ("hi", "mr", "en"), or automatic i18n fallback.
 * Checks exact dictionary mappings, normalized cases, and institutional prefix/suffix patterns
 * (APMC, Mandi, Market, Uzhavar Sandhai, VFPCK, Rythu Bazar).
 * Falls back safely to original canonical string for unmapped markets.
 */
export const translateMarket = (marketName, tOrLang) => {
  if (!marketName || typeof marketName !== "string") return marketName || "";
  const rawKey = sanitizeKey(marketName);
  if (!rawKey) return "";

  const lookup = (k) => {
    if (typeof tOrLang === "function") {
      return tOrLang(`markets.${k}`, { defaultValue: "" });
    }
    if (typeof tOrLang === "string" && (tOrLang === "hi" || tOrLang === "mr" || tOrLang === "en")) {
      return i18n.t(`markets.${k}`, { lng: tOrLang, defaultValue: "" });
    }
    return i18n.t(`markets.${k}`, { defaultValue: "" });
  };

  // 1. Direct exact match
  let res = lookup(rawKey);
  if (res) return res;

  // 2. Title-case match
  const titleCase = toTitleCase(rawKey);
  res = lookup(titleCase);
  if (res) return res;

  // 3. Uppercase match
  res = lookup(rawKey.toUpperCase());
  if (res) return res;

  // 4. Component / prefix / suffix resolution for Indic languages
  const currentLng = typeof tOrLang === "string" ? tOrLang : (i18n.language || "en");
  const isIndic = currentLng.startsWith("hi") || currentLng.startsWith("mr");

  if (isIndic) {
    // Suffix " APMC"
    if (/\s+APMC$/i.test(rawKey)) {
      const town = rawKey.replace(/\s+APMC$/i, "").trim();
      const townTr = translateMarket(town, tOrLang) || translateDistrict(town, tOrLang);
      if (townTr && townTr !== town) {
        return `${townTr} एपीएमसी`;
      }
    }

    // Prefix "APMC " or "Apmc "
    if (/^(?:APMC|Apmc)\s+/i.test(rawKey)) {
      const town = rawKey.replace(/^(?:APMC|Apmc)\s+/i, "").trim();
      const townTr = translateMarket(town, tOrLang) || translateDistrict(town, tOrLang);
      if (townTr && townTr !== town) {
        return `एपीएमसी ${townTr}`;
      }
    }

    // Suffix " Mandi"
    if (/\s+Mandi$/i.test(rawKey)) {
      const town = rawKey.replace(/\s+Mandi$/i, "").trim();
      const townTr = translateMarket(town, tOrLang) || translateDistrict(town, tOrLang);
      if (townTr && townTr !== town) {
        return `${townTr} मंडी`;
      }
    }

    // Suffix " Market"
    if (/\s+Market$/i.test(rawKey)) {
      const town = rawKey.replace(/\s+Market$/i, "").trim();
      const townTr = translateMarket(town, tOrLang) || translateDistrict(town, tOrLang);
      if (townTr && townTr !== town) {
        return `${townTr} मार्केट`;
      }
    }

    // Parentheses handling e.g. "Karjat(Rashin)"
    if (rawKey.includes("(") && rawKey.endsWith(")")) {
      const parts = rawKey.slice(0, -1).split("(");
      const mainPart = parts[0].trim();
      const subPart = parts[1].trim();
      const mainTr = translateMarket(mainPart, tOrLang) || translateDistrict(mainPart, tOrLang);
      const subTr = translateMarket(subPart, tOrLang) || translateDistrict(subPart, tOrLang);
      if (mainTr && mainTr !== mainPart) {
        return `${mainTr} (${subTr})`;
      }
    }
  }

  // 5. Safe fallback to canonical string
  return marketName;
};

/**
 * Translates a status code or label (e.g. "Confirmed", "In Delivery", "Completed", "available")
 * Falls back safely to original string.
 */
export const translateStatus = (status, t) => {
  if (!status || typeof status !== "string") return status || "";
  if (!t || typeof t !== "function") return status;
  const key = sanitizeKey(status);
  const capitalized = key.charAt(0).toUpperCase() + key.slice(1);
  const lower = key.toLowerCase();
  const translated =
    t(`statuses.${key}`, { defaultValue: "" }) ||
    t(`statuses.${capitalized}`, { defaultValue: "" }) ||
    t(`statuses.${lower}`, { defaultValue: "" });
  return translated || status;
};

/**
 * Translates a composite location string (e.g. "Akola, Maharashtra", "Gaya, Gaya, Bihar", "Mumbai")
 * by translating recognizable district and state tokens through centralized dictionaries,
 * while strictly preserving arbitrary street addresses, village names, and numeric data.
 */
export const translateLocation = (locStr, tOrLang) => {
  if (!locStr || typeof locStr !== "string") return locStr || "";
  const parts = locStr.split(",").map((p) => p.trim());
  const translatedParts = parts.map((part) => {
    if (!part) return part;
    const stateTr = translateState(part, tOrLang);
    if (stateTr && stateTr !== part) return stateTr;
    const distTr = translateDistrict(part, tOrLang);
    if (distTr && distTr !== part) return distTr;
    return part;
  });
  return translatedParts.join(", ");
};

/**
 * Translates a user role (e.g. "farmer", "buyer", "fpo")
 * Falls back safely to original string.
 */
export const translateRole = (role, t) => {
  if (!role || typeof role !== "string") return role || "";
  if (!t || typeof t !== "function") return role;
  const key = sanitizeKey(role).toLowerCase();
  const translated = t(`roles.${key}`, { defaultValue: "" });
  return translated || role;
};

/**
 * Translates measurement units (e.g. "Quintal", "quintals", "kg", "Ton")
 * Falls back safely to original string.
 */
export const translateUnit = (unit, t) => {
  if (!unit || typeof unit !== "string") return unit || "";
  if (!t || typeof t !== "function") return unit;
  const key = sanitizeKey(unit);
  const capitalized = key.charAt(0).toUpperCase() + key.slice(1);
  const lower = key.toLowerCase();
  const translated =
    t(`units.${key}`, { defaultValue: "" }) ||
    t(`units.${capitalized}`, { defaultValue: "" }) ||
    t(`units.${lower}`, { defaultValue: "" });
  return translated || unit;
};

/**
 * Translates quality grades (e.g. "Grade A", "Grade B", "Export Quality")
 * Falls back safely to original string.
 */
export const translateGrade = (grade, t) => {
  if (!grade || typeof grade !== "string") return grade || "";
  if (!t || typeof t !== "function") return grade;
  const key = sanitizeKey(grade);
  const translated = t(`grades.${key}`, { defaultValue: "" });
  return translated || grade;
};
