# Krishi Sarthi — GPS Coordinate Accuracy & Windows/Chrome Follow-Up Fix Report

**Date:** 2026-12-30  
**Project Path:** `C:\SIH2026\KIRAN\Krishi_Sarthi`  
**Environment:** Windows Laptop/Desktop + Google Chrome  
**Affected Feature:** Add New Address → Use My Current Location → Select Exact Pin on Map

---

## 1. Exact Root Causes Found (Follow-Up Audit)

1. **Windows Hardware Limitation (Confirmed Directly on This Machine):**
   - Inspected Windows services and PnP Sensor hardware:
     - `lfsvc` (Windows Geolocation Service): `Running` (`Manual`)
     - `Get-PnpDevice -Class "Sensor"`: **empty — no physical GPS/GNSS sensor installed**
   - On Windows laptops/desktops without GPS hardware, Google Chrome calls into OS/network Wi-Fi BSSID / ISP location providers even when `enableHighAccuracy: true` is passed. Reported accuracy is routinely hundreds of metres to several kilometres (for example placing a user at an ISP/Wi-Fi hub in a nearby locality such as Koilwar). No web application can force desktop hardware without a GPS receiver to produce satellite-grade coordinates.

2. **Application Code Gaps Still Remaining After Previous Fix:**
   - **Single `getCurrentPosition()` accepted the first coarse fix immediately:** On mobile devices (and desktop Wi-Fi triangulation), the initial fix is often coarse (e.g., `±850 m` cell tower / Wi-Fi) while a more accurate fix arrives seconds later.
   - **Missing poor-accuracy threshold warning (`> 100 m`):** The UI previously did not flag coarse fixes with the warning *"Your current location may be inaccurate. Please adjust the map pin manually."* and displayed `"GPS Coordinates Linked"` even when accuracy was poor.
   - **No visual uncertainty circle or accuracy-aware zoom:** Opening the map at fixed `zoom: 15/16` when `accuracy = ±2,000 m` zoomed tightly into a wrong street as though it were exact.
   - **Unnecessary intermediate coordinate rounding:** `normalizeCoordinate()` previously rounded coordinates to 7 decimals on every GPS read, click, drag, and state update instead of keeping full floating-point precision until MySQL `DECIMAL(10,7)` persistence.
   - **Map-reset hazard & canvas resize gap in `MapTilerMapModal.jsx`:**
     - Map initialization `useEffect` included `t` in its dependency array (a reference change could recreate the map and reset a manually dragged pin back to `mapStartCoords`).
     - Missing `map.on("load", () => map.resize())` and `ResizeObserver` could leave canvas dimensions slightly stale after modal entrance animation.
   - **Missing DEV-mode raw geolocation diagnostics:** Developers had no clean DevTools log of raw `{ latitude, longitude, accuracyMeters, timestamp, ageMs, isCoarse }`.
   - **Minor falsy `0` check in `AddressManagerModal.jsx`:** `addr.latitude && addr.longitude` changed to `addr.latitude != null && addr.longitude != null`.

3. **Coordinate Format & Swapping Audit (Verified Across Entire Stack):**
   - **Browser Geolocation:** `pos.coords.latitude`, `pos.coords.longitude` ✅
   - **MapTiler SDK (`maptilersdk.Map`, `Marker.setLngLat`, `flyTo`):** `[longitude, latitude]` ✅
   - **Map click & drag (`e.lngLat`, `marker.getLngLat()`):** `{ lng, lat }` → stored as `{ longitude: lng, latitude: lat }` ✅
   - **MapTiler reverse geocoding URL:** `/geocoding/${lng},${lat}.json` ✅
   - **Backend `addressController.js` & MySQL `addresses`:** `latitude DECIMAL(10,7)`, `longitude DECIMAL(10,7)` — live DB rows verified (no swapping):
     - `id: 17` (`Sasaram, Rohtas, Bihar, 821115`): `"24.9489623"`, `"84.0128921"`
     - `id: 15` (`Dehri, Rohtas, Bihar, 821310`): `"24.9077603"`, `"84.1901411"`
     - `id: 10` (`Nashik, Maharashtra, 422001`): `"19.9992020"`, `"73.8003751"`
     - Older rows (`id: 1`, `5`, `9`) show the *pre-fix* `maptiler.js` parsing artifact (`"Bilaspur Tahsil"`, `"495 009"`), left untouched as instructed.
   - **Backend runtime process:** `node server.js` (PID `37632`, started `20:18:00`) already reloaded after the `addressController.js` `parseValidCoordinate` edit via nodemon.

---

## 2. Before / After Coordinate Handling

| Stage | Before | After |
|---|---|---|
| GPS acquisition | Single `getCurrentPosition()` returning first coarse fix immediately | Bounded user-initiated `acquireAccuratePosition()` (`watchPosition`, `enableHighAccuracy: true`, `maximumAge: 0`, `maxWaitMs: 15000`). Stops early at `≤ 50 m`, otherwise keeps best reading and flags `isApproximate: true` when `> 100 m`. Always clears watch on completion/error/cancel/unmount. |
| Raw GPS diagnostics | None | `DEV`-only `console.info("[KIRAN GPS][DEV] Raw browser geolocation reading:", { latitude, longitude, accuracyMeters, timestamp, isoTime, ageMs, isCoarse })`. |
| Frontend precision | Rounded to 7 decimals at every step | Full IEEE-754 float precision preserved through GPS → map → marker → reverse geocoding → API payload; UI displays `toFixed(6)`; MySQL `DECIMAL(10,7)` handles final DB rounding. |
| Initial map zoom | Fixed `15`/`16` even for multi-km desktop uncertainty | `getZoomForAccuracy(accuracyMeters)`: `17` (`≤30 m`), `15` (`≤100 m`), `14` (`≤300 m`), `13` (`≤1000 m`), `12` (`≤3000 m`), `11` (`≤10000 m`), `10` (`>10000 m`). |
| Uncertainty display | Blue dot only; no warning | Centered blue GPS dot (`anchor: "center"`) + translucent GeoJSON accuracy circle (`±accuracy` radius) + amber warning when `> 100 m`: *"Your current location may be inaccurate. Please adjust the map pin manually."* |
| Map stability | `t` in init deps; no `resize()` / `ResizeObserver` | Removed `t` from init deps (`tRef`); added `map.on("load", () => map.resize())` + `ResizeObserver`. |
| Confirmation Step 2 | Always showed `"GPS Coordinates Linked"` | Shows `"Approximate Location Linked (Verify Pin)"` + amber warning + `±m`/`±km` badge when `accuracy > 100 m`; displays exact `Lat`/`Lon` (`toFixed(6)`). |
| Save payload | Latest coordinates rounded early | Saves exact latest selected pin coordinates (full float), never reverts to original GPS after manual move. |
| Reverse geocoding | Fixed in previous turn (`subregion` → district, `county` → subdistrict, `AbortController`, request sequence ID) | Preserved unchanged; zero fabricated addresses or hardcoded locations. |

---

## 3. Exact Files Changed (`4` files)

1. `src/utils/maptiler.js`
2. `src/components/location/MapTilerMapModal.jsx`
3. `src/components/location/AddAddressModal.jsx`
4. `src/components/location/AddressManagerModal.jsx`

*(No database schema changes, no edits to existing saved addresses, buyer accounts, contracts, offers, or pricing logic.)*

---

## 4. Verification & Test Results

### A. Automated Unit & Live API Verification (`18/18 PASS`)
1. `test_gps_accuracy.mjs` (`8/8 PASS`):
   - Full IEEE-754 coordinate precision preserved (`25.574201234567` → `25.574201234567`).
   - Accuracy-aware zoom levels (`15 m → 17` down to `25000 m → 10`).
   - GeoJSON accuracy circle polygon generation.
   - `watchPosition` refines coarse (`850 m`) → accurate (`18 m`), stops immediately, calls `clearWatch()`.
   - Coarse desktop fix (`1200 m > 100 m`) stays flagged `isApproximate: true`.
   - Permission denied (`code: 1`) rejects immediately and calls `clearWatch()`.
   - Manual `cancel()` clears watch with zero background polling.
   - Timeout with zero fixes rejects with `code: 3`.
2. `test_maptiler.mjs` (`10/10 PASS`):
   - Live Koilwar (`25.5742, 84.7791`) → `village_locality: "Koilwar"`, `district: "Bhojpur"`, `state: "Bihar"`, `country: "India"`, `pincode: "802160"`.
   - Live Rohtas, Nashik, Indore reverse-geocoding.
   - Ocean `(0, 0)`, invalid coords, `AbortController` cancellation, missing key degradation, and backend `parseValidCoordinate`.

### B. Production Build
- **Command:** `npm --prefix "C:\SIH2026\KIRAN\Krishi_Sarthi" run build`
- **Result:** **PASS** (`✓ 2558 modules transformed`, `built in 35.74s`, exit code `0`).

### C. Windows Hardware & Desktop Browser Testing
| Check | Result | Evidence |
|---|---|---|
| Windows Location Service & GPS sensor inspection | **Confirmed limitation** | `lfsvc` is `Running` (`Manual`); `Get-PnpDevice -Class "Sensor"` returned **empty** (no GPS/GNSS hardware on this Windows machine). |
| Sandbox browser load of `http://localhost:5173/` | **PASS** | HTTP `200`, `0` Vite error overlays, `0` console/runtime errors. |
| Raw `navigator.geolocation` call in sandbox browser | **Blocked (tooling limitation)** | The built-in sandbox browser worker blocks arbitrary page-context JS execution (`page.evaluate`), so `navigator.permissions` / `getCurrentPosition` could not be invoked there. No coordinates were fabricated. |
| Real Desktop Chrome & Physical Mobile GPS End-to-End Test | **Not executed here — user action needed** | Requires interactive permission prompt inside an authenticated session on actual desktop Chrome and a GPS-enabled mobile device. |

### How to Measure Real Accuracy on Your Windows Chrome / Mobile Device
1. Open Krishi Sarthi in Chrome DevTools (`F12` → **Console** tab).
2. Sign in → **Add New Address** → **Use My Current Location**.
3. Check the `[KIRAN GPS][DEV] Raw browser geolocation reading:` log for exact `latitude`, `longitude`, `accuracyMeters`, `timestamp`, `ageMs`, and `isCoarse`.
4. Confirm that:
   - If `accuracyMeters > 100`, the amber warning *"Your current location may be inaccurate. Please adjust the map pin manually."* and translucent blue uncertainty ring appear.
   - Clicking or dragging the emerald pin updates `Lat`/`Lon` immediately, resolves the matching district/state via MapTiler, and persists those exact coordinates on save & reload.

---

## 5. Remaining Hardware / Browser Limitations

- **Desktop Windows laptops/PCs without GPS hardware** cannot deliver guaranteed street-level geolocation accuracy regardless of `enableHighAccuracy: true`. Manual map pin placement is the reliable fallback and is now clearly surfaced.
- **Indoor mobile devices** may take longer or degrade to cell-tower/Wi-Fi accuracy until moved outdoors with clear sky view.
- **No synthetic GPS measurements were claimed.** Real-world accuracy measurements (`±m`) on your physical desktop Chrome and mobile phone should be read directly from the `[KIRAN GPS][DEV]` console log and the in-modal `GPS ±X m` badge.
