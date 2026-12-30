# Krishi Sarthi — GPS Detection, Manual Map Pin & Reverse-Geocoding Fix Report

**Date:** 2026-12-30  
**Project Path:** `C:\SIH2026\KIRAN\Krishi_Sarthi`  
**Affected Feature:** Add New Address → Use My Current Location → Select Exact Pin on Map

---

## 1. Actual Root Causes Identified

1. **MapTiler India Context Parsing Bug (`src/utils/maptiler.js`)** — *Primary cause of wrong address/district*  
   - Live MapTiler API responses for India put the **actual district** in `subregion` (e.g. `Bhojpur`, `Rohtas`, `Nashik District`, `Indore`), the **tehsil/subdistrict** in `county` (e.g. `Koilwar`, `Rajpur`, `Nashik Subdistrict`, `Juni Indore Tahsil`), and neighbourhood/village in `place`/`locality`/`neighborhood`.  
   - The previous parser never checked `subregion` or `place`, treated `county`/`municipality` as `district`, and fell back to `primaryText` (such as highway name `NH922`).  
   - For Koilwar (`25.57420, 84.77910`), MapTiler's actual response contains `county = Koilwar`, `subregion = Bhojpur`, `region = Bihar`, `postal_code = "802 160"`, `country = India`, and `place_name = "NH922, Bihar, India"` (which omits Koilwar, Bhojpur, and the PIN). The old parser returned wrong/incomplete district and locality values, left spaces in PIN codes, invented `"Farmgate Area"` / `"Farm / Locality"` / `state = "India"` when data was missing, and did not return `country`.
2. **Stale Reverse-Geocoding Race Condition (`src/components/location/MapTilerMapModal.jsx`)**  
   - Rapid map clicks or drags fired overlapping `fetch` calls with no `AbortController` or request-sequence check, so a slower earlier response could overwrite the address of a newer pin selection.
   - Failed geocoding did not clear the previous `geocodedData`, leaving the old location's address visible beneath new coordinates.
3. **Hardcoded Fallback Location (`src/components/location/MapTilerMapModal.jsx`)**  
   - Opening the map modal without valid coordinates silently defaulted to hardcoded Indore, MP (`75.8577, 22.7196`).
4. **Stale Cached GPS Fixes (`src/components/location/AddAddressModal.jsx` & `MapTilerMapModal.jsx`)**  
   - `AddAddressModal` requested `maximumAge: 60000` (allowing up to 60-second-old cached coordinates), did not clear stale coordinates before retrying GPS detection, and `MapTilerMapModal`'s `handleLocateMe` omitted `maximumAge: 0` and used blocking `alert()` dialogs instead of clear inline error states.
5. **No Distinction Between Detected GPS & Selected Pin (`AddAddressModal.jsx` & `MapTilerMapModal.jsx`)**  
   - The modal did not show a separate reference marker for the original device GPS fix vs. the draggable emerald selected pin, did not surface browser-reported GPS accuracy (`±m`), and did not display exact `Lat`/`Lon` on the confirmation step.
6. **Backend Empty-String Coordinate Coercion (`backend/controllers/addressController.js`)**  
   - `createAddress` and `updateAddress` checked `latitude != null && !isNaN(Number(latitude))`. Because `Number("") === 0` in JavaScript, an empty string could be stored as `0, 0` instead of `null`.
7. **Other minor guards**  
   - `coordinates.latitude && coordinates.longitude` treated valid `0` coordinates as falsy.  
   - `AddAddressModal` close `X` button lacked `type="button"`.

---

## 2. Exact Files Changed (`4` files)

1. `src/utils/maptiler.js`
2. `src/components/location/MapTilerMapModal.jsx`
3. `src/components/location/AddAddressModal.jsx`
4. `backend/controllers/addressController.js`

*(No UI redesign, no database schema changes, no hardcoded API keys, no changes to unrelated buyer/farmer/contract/pricing workflows.)*

---

## 3. Corrections Implemented

### A. Live GPS Detection (`AddAddressModal.jsx` & `MapTilerMapModal.jsx`)
- Clears stale `gpsError`, `coordinates`, `gpsCoordinates`, and `gpsAccuracy` before each fresh GPS lookup.
- Calls `navigator.geolocation.getCurrentPosition()` with `{ enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }`.
- Validates returned coordinates with `isValidCoordinates()` and normalizes to 7 decimal places (matching MySQL `DECIMAL(10,7)`).
- Never opens the map or substitutes default/hardcoded coordinates when GPS fails.
- Displays clear inline messages for unsupported browser, permission denied (`code === 1`), unavailable position (`code === 2`), and timeout (`code === 3`) — replaced `alert()` in `MapTilerMapModal`.
- Stores and displays browser-reported GPS accuracy (`GPS ±X m`) honestly when provided.

### B. Manual Map Pin Selection (`MapTilerMapModal.jsx`)
- Removed hardcoded Indore (`75.8577, 22.7196`) fallback completely; if opened without valid coordinates, displays a clear inline prompt to click **Recenter to Device GPS** and disables **Select This Address** until valid coordinates exist.
- Renders a subtle, non-draggable **blue dot reference marker** for the detected device GPS fix and a separate **draggable emerald marker** for the exact selected pin.
- Map `click` moves the emerald marker strictly to `e.lngLat`; marker `dragend` reads `marker.getLngLat()`. Never reads `map.getCenter()` and never resets the selected pin back to the original GPS position after manual movement.
- Keeps map instance mounted cleanly without recreating it on click/drag.
- Disables **Select This Address** while `geocodingLoading` is `true` so the confirmed address always corresponds to the exact latest pin.

### C. Reverse Geocoding (`src/utils/maptiler.js` & `MapTilerMapModal.jsx`)
- Added `AbortSignal` support to `reverseGeocode(longitude, latitude, { signal })` and `encodeURIComponent(apiKey)` on the request URL (still reading exclusively from `import.meta.env.MY_MAP_API_KEY` / `VITE_MY_MAP_API_KEY`).
- In `MapTilerMapModal.handlePositionChange`, aborts any previous in-flight request, tracks a monotonically increasing `requestIdRef`, immediately clears previous `geocodedData` while loading, discards stale responses, ignores `AbortError`, and clears stale address fields on failure.
- Fixed MapTiler India context parsing across returned `features`:
  - `postal_code` / `postcode` → normalized 6-digit Indian PIN (e.g. `"802 160"` → `"802160"`).
  - `subregion` / `district` → `district` (strips redundant trailing `" District"`, e.g. `"Nashik District"` → `"Nashik"`).
  - `county` / `subdistrict` → `subdistrict` (tehsil/block, used for `village_locality` only when more specific locality is absent).
  - `neighborhood` / `locality` / `place` / `municipality` → `village_locality`.
  - `region` / `state` / `province` → `state` (no fallback to `"India"`).
  - `country` → `country`.
  - Distinct road/POI primary feature → `landmark` (instead of polluting `district`).
  - Constructs `full_address` from actual parsed unique components so district and PIN are not omitted.
- Removed all invented fallback strings (`"Farmgate Area"`, `"Farm / Locality"`, `state = "India"`). Missing or failed lookups return empty strings with an honest error message.

### D. Address Confirmation & Persistence (`AddAddressModal.jsx` & `backend/controllers/addressController.js`)
- `AddAddressModal` Step 2 shows exact `Lat / Lon` coordinates (and `±m` GPS accuracy if available) alongside the resolved address fields, and displays a clear warning if reverse geocoding failed or omitted district/state.
- Clicking **Adjust on Map** reopens `MapTilerMapModal` initialized with the **latest selected `coordinates`** (not the old GPS fix).
- Saving sends the exact latest selected `latitude`/`longitude` (rounded to 7 decimals, or `null` when absent).
- Added `parseValidCoordinate(value, min, max)` in `backend/controllers/addressController.js` so `""` is never coerced to `0`, out-of-range coordinates become `null`, and valid explicit coordinates are **never overwritten** by forward geocoding. Existing ownership (`WHERE id = ? AND user_id = ?`) and default-address logic remain preserved.

---

## 4. Test Results

### A. Automated Live MapTiler API & Logic Tests (`scratch/test_maptiler.mjs`)
Executed directly against the updated `src/utils/maptiler.js` logic using live MapTiler API credentials from `backend/.env` (key never printed) and `backend/controllers/addressController.js`:

| # | Test | Result | Evidence |
|---|---|---|---|
| 1 | Coordinate validation & 7-decimal normalization | **PASS** | `25.5742, 84.7791` & `0, 0` valid; `""`, `null`, `95`, `190` rejected; `25.574201234` → `25.5742012`. |
| 2 | Koilwar, Bihar (`25.57420, 84.77910`) reverse geocode | **PASS** | `village_locality: "Koilwar"`, `subdistrict: "Koilwar"`, **`district: "Bhojpur"`**, **`state: "Bihar"`**, `country: "India"`, **`pincode: "802160"`**, `landmark: "NH922"`, `full_address: "NH922, Koilwar, Bhojpur, Bihar, 802160, India"`. |
| 3 | Rohtas, Bihar (`25.05, 84.25`) reverse geocode | **PASS** | `village_locality: "Rajpur"`, `district: "Rohtas"`, `state: "Bihar"`, `country: "India"`, `pincode: ""` (no invented PIN). |
| 4 | Nashik, Maharashtra (`19.9975, 73.7898`) reverse geocode | **PASS** | `village_locality: "Bhadrakali"`, `subdistrict: "Nashik Subdistrict"`, `district: "Nashik"`, `state: "Maharashtra"`, `pincode: "422001"`, `landmark: "Damodar Road"`. |
| 5 | Indore, Madhya Pradesh (`22.7196, 75.8577`) reverse geocode | **PASS** | `village_locality: "Martand Chowk, Indore City"`, `subdistrict: "Juni Indore Tahsil"`, `district: "Indore"`, `state: "Madhya Pradesh"`, `pincode: "452007"`. |
| 6 | Invalid coordinates (`""`, `null`) | **PASS** | Returned `{ success: false }` with empty `district`/`state`. |
| 7 | Ocean / incomplete coordinates (`0, 0`) | **PASS** | Returned `full_address: "South Atlantic Ocean"` with empty `village_locality`/`district`/`state`/`country` (no fake `"Farmgate Area"` or `"India"`). |
| 8 | Stale request cancellation (`AbortController`) | **PASS** | Aborted request threw `AbortError` cleanly. |
| 9 | Missing MapTiler API key | **PASS** | Returned `{ success: false }` safely with no crash and no invented values. |
| 10 | Backend `parseValidCoordinate` & syntax (`node --check`) | **PASS** | `""`/`null`/`undefined`/`91`/`181` → `null`; `0` → `0`; `"25.57420"` → `25.5742`; `BACKEND_SYNTAX_OK`. |

### B. Production Build
- **Command:** `npm --prefix "C:\SIH2026\KIRAN\Krishi_Sarthi" run build`
- **Result:** **PASS** (`✓ 2558 modules transformed`, `built in 34.04s`, exit code `0`).

### C. Scenarios Not Live-Tested in Authenticated Browser
The following interactive scenarios require an authenticated session inside `AppLayout` (where `AddressModalsHost` renders) and/or real device GPS permission prompts; no authorized login credentials were provided in this session, so they are honestly marked **Not live-tested**:

1. Browser GPS permission allow/deny/unavailable/timeout prompt inside authenticated `Add New Address`.
2. Interactive map click & marker drag in authenticated `MapTilerMapModal`.
3. Rapid multi-click visual race-condition check in live browser UI *(cancellation & sequence-ID guards implemented and `AbortController` verified at API layer)*.
4. End-to-end save & page reload against live MySQL `addresses` table *(note: restart the running backend process `node server.js` to load the updated `backend/controllers/addressController.js`)*.
5. Existing saved addresses / default-address UI regression check inside authenticated session.

---

## 5. Remaining Limitations & Operational Note

- **Restart backend server:** If `node server.js` was already running before this edit, restart it so the `parseValidCoordinate` guard in `backend/controllers/addressController.js` takes effect.
- **Browser GPS accuracy depends on device hardware/OS:** Desktop/Wi-Fi browsers often report coarser accuracy (`±50 m` to several km) than mobile GPS receivers. The modal now displays the browser-reported `±m` accuracy directly and never claims greater accuracy than the browser provides.
- **MapTiler data coverage in rural areas:** When MapTiler has no street/PIN/village entry for a remote field coordinate, the form leaves missing fields blank and shows an inline warning rather than inventing values.
