import db from "../config/db.js";
import dotenv from "dotenv";

dotenv.config();

const MAPTILER_API_KEY = process.env.MY_MAP_API_KEY ? process.env.MY_MAP_API_KEY.trim() : "";
let warnedMissingMapTilerKey = false;

// In-memory geocode cache to prevent redundant API calls
const geocodeCache = new Map();

/**
 * Standard Haversine distance formula between two geographic coordinates
 * @param {number} lat1 
 * @param {number} lon1 
 * @param {number} lat2 
 * @param {number} lon2 
 * @returns {number|null} Distance in kilometers rounded to 1 decimal place, or null if coordinates invalid
 */
export function calculateHaversineDistance(lat1, lon1, lat2, lon2) {
  if (
    lat1 == null || lon1 == null || lat2 == null || lon2 == null ||
    isNaN(lat1) || isNaN(lon1) || isNaN(lat2) || isNaN(lon2)
  ) {
    return null;
  }

  const p1 = Number(lat1);
  const l1 = Number(lon1);
  const p2 = Number(lat2);
  const l2 = Number(lon2);

  if (p1 === p2 && l1 === l2) {
    return 0.0;
  }

  const R = 6371; // Earth's mean radius in km
  const dLat = ((p2 - p1) * Math.PI) / 180;
  const dLon = ((l2 - l1) * Math.PI) / 180;

  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((p1 * Math.PI) / 180) *
      Math.cos((p2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);

  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  const distance = R * c;

  if (isNaN(distance) || distance < 0) {
    return null;
  }

  return Math.round(distance * 10) / 10;
}

/**
 * Formats distance in km to user-facing display string
 * @param {number|null} distanceKm 
 * @returns {string} e.g. "📍 ~18.4 km away" or "📍 Distance unavailable"
 */
export function formatDistanceText(distanceKm) {
  if (distanceKm != null && !isNaN(distanceKm) && distanceKm >= 0) {
    if (distanceKm < 1) {
      return "📍 ~<1 km away";
    }
    return `📍 ~${distanceKm.toFixed(1)} km away`;
  }
  return "📍 Distance unavailable";
}

/**
 * Forward-geocodes an address string using MapTiler Geocoding API with memory caching.
 * @param {string} addressString 
 * @returns {Promise<{ lat: number, lng: number } | null>}
 */
export async function geocodeAddress(addressString) {
  if (!addressString || typeof addressString !== "string") {
    return null;
  }

  const query = addressString.trim();
  if (query.length < 2) return null;

  const lower = query.toLowerCase();
  // Filter out obvious overseas destinations or unmappable test strings
  if (
    lower.includes("london") ||
    lower.includes("japan") ||
    lower.includes("uk") ||
    lower.includes("usa") ||
    lower.includes("overseas") ||
    lower.includes("international") ||
    lower === "null" ||
    lower === "undefined"
  ) {
    return null;
  }

  const cacheKey = lower.replace(/\s+/g, " ");
  if (geocodeCache.has(cacheKey)) {
    return geocodeCache.get(cacheKey);
  }

  if (!MAPTILER_API_KEY) {
    if (!warnedMissingMapTilerKey) {
      warnedMissingMapTilerKey = true;
      console.warn("[LocationService] MY_MAP_API_KEY is not configured. Geocoding is disabled; returning null safely.");
    }
    return null;
  }

  try {
    const url = `https://api.maptiler.com/geocoding/${encodeURIComponent(query)}.json?key=${encodeURIComponent(MAPTILER_API_KEY)}&country=in&limit=1`;
    const res = await fetch(url);
    if (!res.ok) {
      console.warn(`[LocationService] MapTiler geocode responded with status ${res.status} for "${query}"`);
      geocodeCache.set(cacheKey, null);
      return null;
    }

    const data = await res.json();
    const feature = data.features?.[0];

    if (feature && Array.isArray(feature.center) && feature.center.length >= 2) {
      const lng = Number(feature.center[0]);
      const lat = Number(feature.center[1]);

      if (!isNaN(lat) && !isNaN(lng)) {
        const coords = {
          lat: Math.round(lat * 10000000) / 10000000,
          lng: Math.round(lng * 10000000) / 10000000,
        };
        geocodeCache.set(cacheKey, coords);
        return coords;
      }
    }

    geocodeCache.set(cacheKey, null);
    return null;
  } catch (error) {
    console.error(`[LocationService] Geocode error for "${query}":`, error.message);
    return null;
  }
}

/**
 * Resolves coordinates for a user (farmer, buyer, or FPO) from addresses or profile.
 * Automatically backfills and persists coordinates if found.
 * @param {number} userId 
 * @param {string} role 
 * @returns {Promise<{ lat: number, lng: number } | null>}
 */
export async function resolveUserCoordinates(userId, role = "farmer") {
  if (!userId) return null;

  try {
    // 1. Check default address in addresses table
    const [defaultAddrs] = await db.query(
      "SELECT id, latitude, longitude, full_address, village_locality, district, state FROM addresses WHERE user_id = ? AND is_default = 1 LIMIT 1",
      [userId]
    );

    if (defaultAddrs.length > 0) {
      const addr = defaultAddrs[0];
      if (addr.latitude != null && addr.longitude != null) {
        return { lat: Number(addr.latitude), lng: Number(addr.longitude) };
      }

      // Address exists but missing coordinates -> Geocode and update
      const addressText = addr.full_address || [addr.village_locality, addr.district, addr.state].filter(Boolean).join(", ");
      const coords = await geocodeAddress(addressText);
      if (coords) {
        await db.query(
          "UPDATE addresses SET latitude = ?, longitude = ? WHERE id = ?",
          [coords.lat, coords.lng, addr.id]
        );
        return coords;
      }
    }

    // 2. Check any other address for this user in addresses table
    const [anyAddrs] = await db.query(
      "SELECT id, latitude, longitude, full_address, village_locality, district, state FROM addresses WHERE user_id = ? ORDER BY id DESC LIMIT 1",
      [userId]
    );

    if (anyAddrs.length > 0) {
      const addr = anyAddrs[0];
      if (addr.latitude != null && addr.longitude != null) {
        return { lat: Number(addr.latitude), lng: Number(addr.longitude) };
      }

      const addressText = addr.full_address || [addr.village_locality, addr.district, addr.state].filter(Boolean).join(", ");
      const coords = await geocodeAddress(addressText);
      if (coords) {
        await db.query(
          "UPDATE addresses SET latitude = ?, longitude = ? WHERE id = ?",
          [coords.lat, coords.lng, addr.id]
        );
        return coords;
      }
    }

    // 3. Fallback to farmer_profiles if role is farmer
    if (role === "farmer") {
      const [profiles] = await db.query(
        "SELECT id, village, district, state, latitude, longitude FROM farmer_profiles WHERE user_id = ? LIMIT 1",
        [userId]
      );

      if (profiles.length > 0) {
        const fp = profiles[0];
        if (fp.latitude != null && fp.longitude != null) {
          return { lat: Number(fp.latitude), lng: Number(fp.longitude) };
        }

        const addressText = [fp.village, fp.district, fp.state].filter(Boolean).join(", ");
        if (addressText) {
          const coords = await geocodeAddress(addressText);
          if (coords) {
            await db.query(
              "UPDATE farmer_profiles SET latitude = ?, longitude = ? WHERE id = ?",
              [coords.lat, coords.lng, fp.id]
            );
            return coords;
          }
        }
      }
    }

    return null;
  } catch (err) {
    console.error(`[LocationService] Error resolving user coordinates for user ${userId}:`, err.message);
    return null;
  }
}

/**
 * Resolves coordinates for a buyer requirement.
 * If missing, geocodes and persists to buyer_requirements table.
 * @param {object} requirement 
 * @returns {Promise<{ lat: number, lng: number } | null>}
 */
export async function resolveRequirementCoordinates(requirement) {
  if (!requirement) return null;

  // 1. Coordinates already present on requirement
  if (
    requirement.latitude != null &&
    requirement.longitude != null &&
    !isNaN(requirement.latitude) &&
    !isNaN(requirement.longitude)
  ) {
    return {
      lat: Number(requirement.latitude),
      lng: Number(requirement.longitude),
    };
  }

  // 2. Requirement has location string -> Geocode and persist
  if (requirement.location && typeof requirement.location === "string" && requirement.location.trim()) {
    const coords = await geocodeAddress(requirement.location);
    if (coords) {
      if (requirement.id) {
        await db.query(
          "UPDATE buyer_requirements SET latitude = ?, longitude = ? WHERE id = ?",
          [coords.lat, coords.lng, requirement.id]
        );
      }
      return coords;
    }
  }

  // 3. Fallback to buyer's default address in addresses table
  if (requirement.buyer_id) {
    const buyerCoords = await resolveUserCoordinates(requirement.buyer_id, "buyer");
    if (buyerCoords) {
      if (requirement.id) {
        await db.query(
          "UPDATE buyer_requirements SET latitude = ?, longitude = ? WHERE id = ?",
          [buyerCoords.lat, buyerCoords.lng, requirement.id]
        );
      }
      return buyerCoords;
    }
  }

  return null;
}

/**
 * Resolves coordinates for a produce lot.
 * If missing, geocodes and persists to produce table.
 * @param {object} produceItem 
 * @returns {Promise<{ lat: number, lng: number } | null>}
 */
export async function resolveProduceCoordinates(produceItem) {
  if (!produceItem) return null;

  if (
    produceItem.latitude != null &&
    produceItem.longitude != null &&
    !isNaN(produceItem.latitude) &&
    !isNaN(produceItem.longitude)
  ) {
    return {
      lat: Number(produceItem.latitude),
      lng: Number(produceItem.longitude),
    };
  }

  if (produceItem.location && typeof produceItem.location === "string" && produceItem.location.trim()) {
    const coords = await geocodeAddress(produceItem.location);
    if (coords) {
      if (produceItem.id) {
        await db.query(
          "UPDATE produce SET latitude = ?, longitude = ? WHERE id = ?",
          [coords.lat, coords.lng, produceItem.id]
        );
      }
      return coords;
    }
  }

  // Fallback to farmer profile coordinates
  if (produceItem.farmer_id) {
    const [fps] = await db.query(
      "SELECT user_id FROM farmer_profiles WHERE id = ?",
      [produceItem.farmer_id]
    );
    if (fps.length > 0) {
      const farmerCoords = await resolveUserCoordinates(fps[0].user_id, "farmer");
      if (farmerCoords) {
        if (produceItem.id) {
          await db.query(
            "UPDATE produce SET latitude = ?, longitude = ? WHERE id = ?",
            [farmerCoords.lat, farmerCoords.lng, produceItem.id]
          );
        }
        return farmerCoords;
      }
    }
  }

  return null;
}

/**
 * One-time backfill helper that populates coordinates for all existing
 * farmer profiles, buyer requirements, and produce records.
 */
export async function backfillAllExistingCoordinates() {
  console.log("[LocationService] Starting coordinate backfill for existing records...");
  let count = 0;

  try {
    // 1. Backfill farmer_profiles
    const [fps] = await db.query(
      "SELECT id, village, district, state FROM farmer_profiles WHERE latitude IS NULL"
    );
    for (const fp of fps) {
      const addr = [fp.village, fp.district, fp.state].filter(Boolean).join(", ");
      if (addr && addr.trim()) {
        const coords = await geocodeAddress(addr);
        if (coords) {
          await db.query(
            "UPDATE farmer_profiles SET latitude = ?, longitude = ? WHERE id = ?",
            [coords.lat, coords.lng, fp.id]
          );
          count++;
        }
      }
    }

    // 2. Backfill buyer_requirements
    const [reqs] = await db.query(
      "SELECT id, buyer_id, location FROM buyer_requirements WHERE latitude IS NULL"
    );
    for (const req of reqs) {
      await resolveRequirementCoordinates(req);
      count++;
    }

    // 3. Backfill produce
    const [prods] = await db.query(
      "SELECT id, farmer_id, location FROM produce WHERE latitude IS NULL"
    );
    for (const p of prods) {
      await resolveProduceCoordinates(p);
      count++;
    }

    console.log(`[LocationService] Backfill complete. Checked/updated ${count} records.`);
  } catch (err) {
    console.error("[LocationService] Backfill error:", err.message);
  }
}
