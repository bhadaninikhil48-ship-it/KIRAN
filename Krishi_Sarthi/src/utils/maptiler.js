/**
 * MapTiler helper functions for map initialization and reverse geocoding
 *
 * SECURITY:
 * Never hardcodes or logs the API key.
 * Reads solely from import.meta.env.MY_MAP_API_KEY or import.meta.env.VITE_MY_MAP_API_KEY.
 */

export function getMapTilerKey() {
  if (typeof import.meta !== "undefined" && import.meta.env) {
    return import.meta.env.MY_MAP_API_KEY || import.meta.env.VITE_MY_MAP_API_KEY || "";
  }
  return "";
}

/**
 * Validates that latitude and longitude are finite numbers within valid WGS84 bounds.
 */
export function isValidCoordinates(latitude, longitude) {
  if (latitude === null || latitude === undefined || latitude === "") return false;
  if (longitude === null || longitude === undefined || longitude === "") return false;
  const lat = Number(latitude);
  const lng = Number(longitude);
  return (
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180
  );
}

/**
 * Preserves full IEEE-754 floating-point coordinate precision during UI/API handling.
 * Returns null only if the input is missing or not a finite number.
 */
export function normalizeCoordinate(value) {
  if (value === null || value === undefined || value === "") return null;
  const num = Number(value);
  return Number.isFinite(num) ? num : null;
}

/**
 * Computes an honest initial map zoom level matching the reported GPS accuracy radius.
 * Avoids zooming tightly into a wrong street when desktop Wi-Fi/IP positioning is coarse.
 */
export function getZoomForAccuracy(accuracyMeters) {
  if (!Number.isFinite(accuracyMeters) || accuracyMeters <= 0) return 15;
  if (accuracyMeters <= 30) return 17;
  if (accuracyMeters <= 100) return 15;
  if (accuracyMeters <= 300) return 14;
  if (accuracyMeters <= 1000) return 13;
  if (accuracyMeters <= 3000) return 12;
  if (accuracyMeters <= 10000) return 11;
  return 10;
}

/**
 * Generates a GeoJSON Polygon approximating a circle of radius `radiusMeters`
 * around `[longitude, latitude]` for visualising browser-reported GPS uncertainty.
 */
export function createAccuracyCircleGeoJSON(longitude, latitude, radiusMeters, steps = 64) {
  const lat = Number(latitude);
  const lng = Number(longitude);
  const radius = Number(radiusMeters);
  if (!isValidCoordinates(lat, lng) || !Number.isFinite(radius) || radius <= 0) {
    return { type: "FeatureCollection", features: [] };
  }

  const earthRadius = 6371000; // metres
  const latRad = (lat * Math.PI) / 180;
  const lngRad = (lng * Math.PI) / 180;
  const angDist = Math.min(radius, 500000) / earthRadius; // cap visual ring at 500 km
  const ring = [];

  for (let i = 0; i <= steps; i++) {
    const bearing = (i * 2 * Math.PI) / steps;
    const pLat = Math.asin(
      Math.sin(latRad) * Math.cos(angDist) +
        Math.cos(latRad) * Math.sin(angDist) * Math.cos(bearing)
    );
    const pLng =
      lngRad +
      Math.atan2(
        Math.sin(bearing) * Math.sin(angDist) * Math.cos(latRad),
        Math.cos(angDist) - Math.sin(latRad) * Math.sin(pLat)
      );
    ring.push([(pLng * 180) / Math.PI, (pLat * 180) / Math.PI]);
  }

  return {
    type: "FeatureCollection",
    features: [
      {
        type: "Feature",
        geometry: {
          type: "Polygon",
          coordinates: [ring],
        },
        properties: { radiusMeters: radius },
      },
    ],
  };
}

/**
 * Acquires the best available browser GPS position during a single user-initiated session.
 * Uses watchPosition with enableHighAccuracy: true and maximumAge: 0 so mobile devices
 * can refine from a coarse initial cell-tower fix to a true satellite GPS fix.
 * Stops immediately once accuracy <= targetAccuracyMeters, or returns the best reading
 * obtained before maxWaitMs (explicitly flagging poor accuracy rather than hiding it).
 *
 * Returns { promise, cancel } so callers can always abort cleanly on unmount/close.
 */
export function acquireAccuratePosition({
  targetAccuracyMeters = 50,
  poorAccuracyThreshold = 100,
  maxWaitMs = 15000,
  onProgress = null,
} = {}) {
  let watchId = null;
  let timerId = null;
  let settled = false;
  let bestReading = null;

  const cleanup = () => {
    if (watchId !== null && typeof navigator !== "undefined" && navigator.geolocation) {
      navigator.geolocation.clearWatch(watchId);
      watchId = null;
    }
    if (timerId !== null) {
      clearTimeout(timerId);
      timerId = null;
    }
  };

  let rejectFn = null;

  const promise = new Promise((resolve, reject) => {
    rejectFn = reject;

    if (typeof navigator === "undefined" || !navigator.geolocation) {
      reject({ code: 0, message: "Geolocation is not supported by this browser." });
      return;
    }

    const finishWithBest = () => {
      if (settled) return;
      settled = true;
      cleanup();
      if (bestReading) {
        resolve({
          ...bestReading,
          isApproximate:
            !Number.isFinite(bestReading.accuracy) ||
            bestReading.accuracy > poorAccuracyThreshold,
        });
      } else {
        reject({ code: 3, message: "Location request timed out before any GPS reading arrived." });
      }
    };

    timerId = setTimeout(finishWithBest, maxWaitMs);

    watchId = navigator.geolocation.watchPosition(
      (pos) => {
        if (settled) return;
        const lat = Number(pos?.coords?.latitude);
        const lng = Number(pos?.coords?.longitude);
        const acc = Number.isFinite(pos?.coords?.accuracy) ? Number(pos.coords.accuracy) : Infinity;

        if (!isValidCoordinates(lat, lng)) return;

        const reading = {
          latitude: lat,
          longitude: lng,
          accuracy: Number.isFinite(acc) ? acc : null,
          timestamp: pos?.timestamp || Date.now(),
        };

        if (typeof import.meta !== "undefined" && import.meta.env?.DEV) {
          console.info("[KIRAN GPS][DEV] Raw browser geolocation reading:", {
            latitude: reading.latitude,
            longitude: reading.longitude,
            accuracyMeters: reading.accuracy,
            timestamp: reading.timestamp,
            isoTime: new Date(reading.timestamp).toISOString(),
            ageMs: Date.now() - reading.timestamp,
            isCoarse:
              !Number.isFinite(reading.accuracy) ||
              reading.accuracy > poorAccuracyThreshold,
          });
        }

        const bestAcc = bestReading && Number.isFinite(bestReading.accuracy)
          ? bestReading.accuracy
          : Infinity;

        if (!bestReading || acc < bestAcc) {
          bestReading = reading;
          if (typeof onProgress === "function") {
            onProgress(bestReading);
          }
        }

        // Stop immediately once we hit a good GPS lock
        if (acc <= targetAccuracyMeters) {
          settled = true;
          cleanup();
          resolve({
            ...bestReading,
            isApproximate: false,
          });
        }
      },
      (err) => {
        if (settled) return;
        // On permission denied, abort immediately; for transient unavailable/timeout
        // wait only if we don't have a reading yet, else return the best one we got.
        if (err?.code === 1) {
          settled = true;
          cleanup();
          reject(err);
          return;
        }
        if (bestReading) {
          finishWithBest();
        } else {
          settled = true;
          cleanup();
          reject(err);
        }
      },
      {
        enableHighAccuracy: true,
        maximumAge: 0,
        timeout: maxWaitMs,
      }
    );
  });

  const cancel = () => {
    if (settled) return;
    settled = true;
    cleanup();
    if (rejectFn) {
      rejectFn({ code: -1, cancelled: true, message: "GPS request cancelled." });
    }
  };

  return { promise, cancel };
}

/**
 * Extracts a normalized Indian postal code (removes internal spaces, e.g. "802 160" -> "802160").
 */
function normalizePostalCode(raw) {
  if (!raw || typeof raw !== "string") return "";
  const cleaned = raw.trim();
  const compact = cleaned.replace(/\s+/g, "");
  return /^\d{6}$/.test(compact) ? compact : cleaned;
}

/**
 * Strips a redundant trailing " District" suffix returned by MapTiler India subregions.
 */
function normalizeDistrictName(raw) {
  if (!raw || typeof raw !== "string") return "";
  return raw.replace(/\s+District$/i, "").trim();
}

/**
 * Reverse geocode coordinates [longitude, latitude] into address parts.
 * Supports AbortSignal so callers can cancel stale in-flight requests cleanly.
 * Never invents district, state, locality, or country names.
 *
 * @param {number} longitude
 * @param {number} latitude
 * @param {{ signal?: AbortSignal }} [options]
 * @returns {Promise<Object>}
 */
export async function reverseGeocode(longitude, latitude, options = {}) {
  const { signal } = options;

  if (!isValidCoordinates(latitude, longitude)) {
    return {
      success: false,
      error: "Invalid coordinates selected.",
      latitude: null,
      longitude: null,
      village_locality: "",
      subdistrict: "",
      district: "",
      state: "",
      country: "",
      pincode: "",
      landmark: "",
      full_address: "",
    };
  }

  const lat = normalizeCoordinate(latitude);
  const lng = normalizeCoordinate(longitude);
  const apiKey = getMapTilerKey();

  if (!apiKey) {
    return {
      success: false,
      error: "MapTiler API key is not configured. You can confirm the exact coordinates and enter address details manually.",
      latitude: lat,
      longitude: lng,
      village_locality: "",
      subdistrict: "",
      district: "",
      state: "",
      country: "",
      pincode: "",
      landmark: "",
      full_address: `Coordinates: ${lat.toFixed(5)}, ${lng.toFixed(5)}`,
    };
  }

  try {
    const url = `https://api.maptiler.com/geocoding/${lng},${lat}.json?key=${encodeURIComponent(apiKey)}&language=en`;
    const response = await fetch(url, { signal });

    if (!response.ok) {
      throw new Error(`Geocoding failed with status: ${response.status}`);
    }

    const data = await response.json();
    const features = Array.isArray(data?.features) ? data.features : [];

    if (features.length === 0) {
      return {
        success: false,
        error: "No address details were found for these coordinates. Please fill in the address manually.",
        latitude: lat,
        longitude: lng,
        village_locality: "",
        subdistrict: "",
        district: "",
        state: "",
        country: "",
        pincode: "",
        landmark: "",
        full_address: `Coordinates: ${lat.toFixed(5)}, ${lng.toFixed(5)}`,
      };
    }

    // Extract administrative hierarchy across returned features (most specific first)
    // In MapTiler India responses:
    //   postal_code -> PIN code (e.g. "802 160")
    //   place / locality / neighborhood -> village or neighbourhood (e.g. "Bhadrakali", "Martand Chowk")
    //   municipality -> city / town (e.g. "Indore City")
    //   county -> tehsil / block / subdistrict (e.g. "Koilwar", "Nashik Subdistrict")
    //   subregion -> actual DISTRICT (e.g. "Bhojpur", "Rohtas", "Nashik District", "Indore")
    //   region -> actual STATE (e.g. "Bihar", "Maharashtra", "Madhya Pradesh")
    //   country -> country (e.g. "India")
    let postalCode = "";
    let locality = "";
    let municipality = "";
    let county = "";
    let district = "";
    let state = "";
    let country = "";
    let streetOrPoi = "";

    const applySegment = (rawType, text) => {
      const value = (text || "").trim();
      if (!value || value === "-") return;
      const type = (rawType || "").toLowerCase();

      if ((type.startsWith("postal_code") || type.startsWith("postcode")) && !postalCode) {
        postalCode = normalizePostalCode(value);
      } else if (
        (type.startsWith("neighborhood") || type.startsWith("neighbourhood") || type.startsWith("locality") || type.startsWith("place")) &&
        !locality
      ) {
        locality = value;
      } else if (type.startsWith("municipality") && !municipality) {
        municipality = value;
      } else if ((type.startsWith("subregion") || type.startsWith("district")) && !district) {
        district = normalizeDistrictName(value);
      } else if ((type.startsWith("county") || type.startsWith("subdistrict")) && !county) {
        county = value;
      } else if ((type.startsWith("region") || type.startsWith("state") || type.startsWith("province")) && !state) {
        state = value;
      } else if (type.startsWith("country") && !country) {
        country = value;
      }
    };

    const primaryFeature = features[0];
    const primaryType = ((primaryFeature?.place_type || [])[0] || "").toLowerCase();
    const primaryText = (primaryFeature?.text || "").trim();

    if (["poi", "address", "road", "street"].includes(primaryType) && primaryText && primaryText !== "-") {
      streetOrPoi = primaryText;
    }

    for (const feature of features) {
      const fTypes = Array.isArray(feature?.place_type) ? feature.place_type : [];
      if (fTypes.length > 0) {
        applySegment(fTypes[0], feature.text);
      }
      if (Array.isArray(feature?.context)) {
        for (const item of feature.context) {
          applySegment(item?.id, item?.text_en || item?.text);
        }
      }
    }

    // Build honest village/locality without inventing fake text
    const localityParts = [];
    if (locality) localityParts.push(locality);
    if (municipality && municipality.toLowerCase() !== locality.toLowerCase()) {
      localityParts.push(municipality);
    }
    if (localityParts.length === 0 && county) {
      localityParts.push(county);
    }
    if (localityParts.length === 0 && streetOrPoi) {
      localityParts.push(streetOrPoi);
    }

    const villageLocality = localityParts.join(", ");

    // Use street/road/POI as landmark only when distinct from villageLocality
    const landmark =
      streetOrPoi && !villageLocality.toLowerCase().includes(streetOrPoi.toLowerCase())
        ? streetOrPoi
        : "";

    // Build complete human-readable address from actual returned fields (never omitting district/PIN)
    const fullAddressParts = [];
    const pushUnique = (part) => {
      const clean = (part || "").trim();
      if (!clean) return;
      if (!fullAddressParts.some((existing) => existing.toLowerCase() === clean.toLowerCase())) {
        fullAddressParts.push(clean);
      }
    };

    pushUnique(streetOrPoi);
    pushUnique(locality);
    pushUnique(municipality);
    if (county && county.toLowerCase() !== district.toLowerCase()) {
      pushUnique(county);
    }
    pushUnique(district);
    pushUnique(state);
    pushUnique(postalCode);
    pushUnique(country);

    const fullAddress =
      fullAddressParts.length > 0
        ? fullAddressParts.join(", ")
        : primaryFeature?.place_name || `Coordinates: ${lat.toFixed(5)}, ${lng.toFixed(5)}`;

    return {
      success: true,
      latitude: lat,
      longitude: lng,
      village_locality: villageLocality,
      subdistrict: county,
      district,
      state,
      country,
      pincode: postalCode,
      landmark,
      full_address: fullAddress,
    };
  } catch (err) {
    if (err?.name === "AbortError") {
      throw err;
    }
    console.warn("Reverse geocoding notice:", err.message);
    return {
      success: false,
      error: err.message || "Reverse geocoding failed.",
      latitude: lat,
      longitude: lng,
      village_locality: "",
      subdistrict: "",
      district: "",
      state: "",
      country: "",
      pincode: "",
      landmark: "",
      full_address: `Coordinates: ${lat.toFixed(5)}, ${lng.toFixed(5)}`,
    };
  }
}
