# KRISHI SARTHI (KIRAN) — Complete Project Feature Audit Report

**Audit Date:** 2026-12-29  
**Project Root:** `C:\SIH2026\KIRAN`  
**Active Application:** `C:\SIH2026\KIRAN\Krishi_Sarthi` (React/Vite frontend on `:5173`, Express 5 backend on `:5000`, MySQL 8.0.46 `kiran` on `:3306`)  
**Audit Mode:** STRICTLY READ-ONLY — zero source code, config, environment, schema, or database mutations were made. No credentials, API keys, JWT secrets, or passwords are included in this report.

> **Verification Levels Used**
> - **L1 — Static Code Audit:** Direct inspection of source files, routes, controllers, middleware, services, jobs, locales, and SQL definitions.
> - **L2 — Runtime Testing:** Non-destructive live HTTP API tests, external service connectivity checks, `vite build`, `eslint`, and public UI browser checks at `http://localhost:5173`.
> - **L3 — Data Verification:** Live MySQL `kiran` schema/row/index/FK inspection and cross-checking MySQL → API → Browser UI consistency.

---

## 1. Project Overview

Krishi Sarthi (KIRAN) is a full-stack agricultural marketplace and mandi price intelligence platform serving three active database roles (`farmer`, `buyer`, `fpo`).

- **Frontend:** React 19, Vite 8, Tailwind CSS v4, React Router v7, Recharts, MapTiler SDK, i18next (`en`, `hi`, `mr`), Lucide icons, GSAP.
- **Backend:** Node.js (ESM), Express 5, `mysql2/promise`, `bcryptjs`, `jsonwebtoken`, `node-cron`, `cors`, `dotenv`.
- **Database:** MySQL 8.0.46 (`kiran`) with 15 base tables and 24 foreign keys.
- **Background Jobs:** `backend/jobs/priceJob.js` (15-minute wall-clock collector + startup run) and `backend/jobs/retentionJob.js` (00:05 IST daily cron + startup check).
- **Separate/Legacy Folder:** `C:\SIH2026\KIRAN\Frontend` exists at the root alongside `Krishi_Sarthi/` and is **not** the active running application.

### Runtime Environment Snapshot (2026-12-29)
- MySQL `8.0.46` (`kiran`): **Running** on port `3306`.
- Backend (`node server.js`): **Running** on port `5000`.
- Frontend (`vite.js`): **Running** on port `5173`.
- Production build (`npm run build`): **SUCCEEDS** (36.28s; emits single **4,375.48 kB** JS bundle / 1,026.34 kB gzipped warning).
- External `api.data.gov.in`: **REACHABLE** (HTTP `200`, `total: 13016`, `29/12/2026`).
- External `api.maptiler.com`: **REACHABLE** (HTTP `200`, Nashik geocoded cleanly).

---

## 2. Overall Feature Audit Summary

### Status Legend
- **PASS** — Verified working with no critical/functional defects found in tested scope.
- **PARTIAL** — Core functionality works or is correctly wired, but important bugs, security gaps, missing states, or incomplete parts exist.
- **FAIL** — Tested/verified broken, mock-only where real data is required, or produces wrong runtime behavior.
- **BLOCKED** — Cannot be verified due to an external dependency or missing prerequisite.
- **NOT IMPLEMENTED** — Feature does not exist in code or DB.
- **NOT TESTED** — Code/wiring exists, but authenticated/mutating runtime execution was intentionally skipped to obey the read-only audit rule (no credentials used, no DB mutations performed).

### Module-Wise Summary Table

| Module | Total Features | PASS | PARTIAL | FAIL | BLOCKED | NOT TESTED | NOT IMPLEMENTED |
|---|---:|---:|---:|---:|---:|---:|---:|
| A. Authentication & Authorization | 9 | 1 | 7 | 0 | 0 | 0 | 1 |
| B. Farmer Module | 11 | 1 | 7 | 2 | 0 | 1 | 0 |
| C. Buyer Module | 9 | 0 | 7 | 1 | 0 | 1 | 0 |
| D. FPO Module | 8 | 0 | 5 | 2 | 0 | 1 | 0 |
| E. Market Intelligence | 12 | 6 | 3 | 3 | 0 | 0 | 0 |
| F. Price Collector & Retention | 13 | 9 | 4 | 0 | 0 | 0 | 0 |
| G. Best Opportunities & Recommendations | 5 | 1 | 1 | 3 | 0 | 0 | 0 |
| H. Multilingual System (EN / HI / MR) | 6 | 1 | 3 | 2 | 0 | 0 | 0 |
| I. UI, Navigation & Assets | 7 | 2 | 4 | 1 | 0 | 0 | 0 |
| J. Backend & Database | 7 | 1 | 5 | 1 | 0 | 0 | 0 |
| K. External Integrations | 4 | 1 | 3 | 0 | 0 | 0 | 0 |
| **TOTAL** | **91** | **23** | **49** | **15** | **0** | **3** | **1** |

### Tested-Feature Success Rate
Only `PASS`, `PARTIAL`, and `FAIL` are included in the denominator (`BLOCKED`, `NOT TESTED`, and `NOT IMPLEMENTED` are excluded):

- **Evaluated Features:** `PASS + PARTIAL + FAIL = 23 + 49 + 15 = 87`
- **Strict Fully Working Rate (`PASS` only):**  
  `23 / (23 + 49 + 15) = 23 / 87 = 26.4%`
- **Operational With Caveats Rate (`PASS + PARTIAL`):**  
  `(23 + 49) / 87 = 72 / 87 = 82.8%`
- **Confirmed Broken / Mock-Only Rate (`FAIL`):**  
  `15 / 87 = 17.2%`

---

## 3. Module-Wise Feature Status (Overview)

- **Strongest Modules:** **Price Collector & Retention** (`9 PASS / 4 PARTIAL / 0 FAIL` — actively ingesting real `2026-12-29` prices from `data.gov.in` on its 15-minute schedule) and **Market Intelligence Core DB Filtering** (`GET /price`, `/price/markets`, `/price/history`, date picker, and `PriceTrend.jsx` all verified live against MySQL).
- **Weakest Modules:** **Best Opportunities & Recommendations** (legacy 4-row `market_prices` table + hardcoded `"MSP Unavailable"` + hardcoded Nashik card), **FPO Module** (Critical cross-tenant cancellation IDOR + unrendered negotiation history in `FPOOffers.jsx`), **Farmer `SellProduce` / `TrustSupport`**, **Buyer `BuyerTransactions`**, and **Multilingual key hygiene** (65 broken/missing `t()` calls + hardcoded English hotspots).

---

## 4. Detailed Feature-by-Feature Test Results

### A. Authentication & Authorization

| Feature | Status | Level | Test Performed & Expected vs Actual Result | Evidence / Root Cause |
|---|---|---|---|---|
| Registration (`POST /api/auth/register`, `/register`) | PARTIAL | L1, L2 | Inspected UI + backend code. Expected strict validation & role allowlist. UI renders cleanly for Farmer/FPO/Buyer; **backend performs zero validation** on `name`, `email`, `password`, or `role` allowlist, lacks transaction around `users` + `farmer_profiles`, and doesn't catch `ER_DUP_ENTRY` (returns 500). Live DB `users.role` is `enum('farmer','fpo','buyer')`, which blocks invalid roles with SQL 500 rather than 400. | `backend/controllers/authController.js:9-57`; live `DESCRIBE users`. |
| Login (`POST /api/auth/login`, `/login`) | PARTIAL | L1, L2 | Inspected UI + backend. Expected working form, bcrypt check, JWT issue, rate limiting. UI loads cleanly (`0` console errors); backend uses `bcryptjs` + JWT `1d`. Live credential submit NOT run (no test passwords used); **no rate limiting** on brute-force login attempts. | `backend/controllers/authController.js:60-121`; `/login` HTTP `200`. |
| Logout (`AuthContext.logout`) | PARTIAL | L1 | Expected all user-scoped session keys cleared. Clears `localStorage` `token`/`user`, but **leaves `sessionStorage` keys** `kiran_selected_address_id` and `kiran_preserved_sell_form` unscoped and uncleared (cross-account leakage on shared browsers). | `src/context/AuthContext.jsx:227-232`; `src/context/AddressContext.jsx:27-52`. |
| JWT Generation & Validation | PARTIAL | L1, L2 | Verified missing/bad tokens rejected (`401`). `jwt.verify` does **not** pin `algorithms: ["HS256"]`, startup does not check `JWT_SECRET`, and middleware does not re-check user existence/role in DB (except `/api/auth/me`). | `backend/middleware/authMiddleware.js:15-19`; runtime tests returned `401`. |
| Password Handling | PARTIAL | L1, L3 | Expected salted bcrypt hashes + min length validation. All **18/18** live DB users have 60-char bcrypt hashes (cost `10`). Backend `register` lacks presence/min-length check (`bcrypt.hash(undefined, 10)` throws 500). | Live query: `LENGTH(password) = 60` for all 18 users; `authController.js:24`. |
| Protected Routes | PASS | L1, L2 | Tested unauthenticated `/markets` in browser → redirected cleanly to `/login`. Tested unauthenticated private endpoints (`/api/farmer/profile`, `/api/produce/my`, `/api/contracts`, `/api/contracts/1/backup-buyers`, `/api/negotiations/1`, `/api/addresses`, `/api/fpo/profile`, `/api/fpo/members`, `/api/fpo/lots`, `/api/fpo/contracts`) → all returned HTTP `401`. | `src/components/ProtectedRoute.jsx`; `audit_api.mjs` output. *(Note: `/price-trend-test` is unprotected; tracked in Section I.)* |
| Role-Based Access Control (RBAC) | PARTIAL | L1 | Most routes use `allowRoles(...)`. **Critical gaps:** (1) `cancelContract` sets `isFpo = userRole === "fpo"` with no ownership check; (2) `getBuyerProfileById` lacks `allowRoles` & `role='buyer'` filter; (3) `advanceContractStage`/`updateContractStatus` lack logistics assignment check. | `backend/controllers/contractController.js:458, 374, 556`; `buyerController.js:458-512`. |
| Invalid & Expired Token Handling | PARTIAL | L1, L2 | Tested `Authorization: Bearer invalid.jwt.token` against `/api/farmer/profile`, `/api/contracts`, `/api/addresses` → all returned HTTP `401 {"message":"Invalid or expired token"}`. Frontend `api.js:51-57` clears `localStorage` on 401 **but does not call `AuthContext.logout()`**, leaving React state logged in until page reload. | `audit_api.mjs`; `src/services/api.js:51-57`. |
| Forgot / Reset Password | NOT IMPLEMENTED | L1, L2 | No backend route/controller and no `Forgot password?` link on `/login`. | `/login` DOM audit; `backend/routes/authRoutes.js`. |

### B. Farmer Module

| Feature | Status | Level | Test Performed & Expected vs Actual Result | Evidence / Root Cause |
|---|---|---|---|---|
| Farmer Dashboard (`Dashboard.jsx`) | PARTIAL | L1 | Calls real endpoints, but pulls benchmarks from **legacy 4-row `market_prices`** (`/api/market/prices`), hardcodes fallback `"₹2,750"` (L548), hardcodes scores `92`/`88` (L185, L198), and voice match only checks English `crop_name`. | `src/pages/Dashboard.jsx:185, 198, 231-312, 548`. |
| Farmer Profile (`Profile.jsx`) | PARTIAL | L1 | Real `GET/PUT /api/farmer/profile`. **Bug:** On `PUT` failure, `catch` block still shows `"Profile updated successfully!"` and updates local state (L289–317). Buyer profile & avatars persist only in `localStorage`. | `src/pages/farmer/Profile.jsx:289-317`. |
| Sell Produce (`SellProduce.jsx`) | FAIL | L1 | **Critical mock injection:** When `/api/buyer/requirements/open` returns empty for a crop, injects **fake requirements `id: 301, 302, 303`** (*ABC Foods*, *ITC Choupal*) that farmers can `POST /api/offers` against! Also `estimatedTotalValue` treats `"tonne"` as `"kg"` (1000x error, L905), defaults origin to `"Nashik, Maharashtra"`, and queries legacy `/api/market/prices`. | `src/pages/SellProduce.jsx:191, 545-595, 905`. |
| Produce Listing & Status (`ProduceDetailModal.jsx` + `/api/produce`) | PARTIAL | L1, L3 | Real CRUD with `15` available rows in DB (`0` orphans vs `farmer_profiles`). **Bugs:** Partial `PUT` crashes with `undefined` SQL bind param or silently wipes optional fields to `NULL`; `ProduceDetailModal` runs a **simulated `localStorage` lifecycle** with hardcoded `"FreshMart"`, `"Contract #KS-4091"`, `"Ramesh Singh"`, and `"UTR #KIRAN-2026-SETTLE-0926"`. | `backend/controllers/produceController.js:170-307`; `src/components/ProduceDetailModal.jsx`. |
| Find Buyers (`Buyers.jsx`) | PARTIAL | L1 | Real DB query with MapTiler/coords distance. Uses flat `distanceKm * 30` logistics (no unit normalization in `grossValue`, L426–430), persists translated crop name in DB offer `message` (L471), exposes `buyer_email` from backend. | `src/pages/Buyers.jsx:50, 426-430, 471`; `buyerController.js:353-456`. |
| Offers (`Offers.jsx`) | PARTIAL | L1 | Real API + MSP check. **9 broken `t()` keys** (including raw `statuses.pending`, `dashboard.total_value`), uses browser `alert()` for errors (L456, 503, 522). | `src/pages/Offers.jsx:456, 503, 522, 624-627, 963, 1203`. |
| Negotiation (`/api/negotiations`) | PARTIAL | L1, L3 | Real backend & `13` rows in `offer_negotiations`. Missing transaction/`FOR UPDATE` race, unit mismatch for FPO lot quantities, `isPerKg` heuristic (`numPrice < 100`) misfires on kg crops ≥ ₹100/kg. | `backend/controllers/negotiationController.js:10-190`. |
| Contracts & Backup Buyers (`Transactions.jsx`) | PARTIAL | L1, L3 | Real API & same-crop backup buyer filtering (`7` contracts in DB: 4 active, 3 completed). **Bugs:** Farmer complete button calls `PATCH /api/contracts/:id/status` (L294) → **always HTTP 403** (farmers explicitly denied); Backup Buyer "Send Proposal" links to `/sell` without pre-filling crop/req; `cancelContract` lacks transaction & FPO IDOR check. | `src/pages/Transactions.jsx:294, 1434`; `backend/routes/contractRoutes.js:75`; `contractController.js:458, 548`. |
| Transactions (Farmer History UI) | NOT TESTED | L1 | Wired to `GET /api/contracts/farmer`; authenticated UI session not executed (read-only rule, no account password used). | `src/pages/Transactions.jsx`. |
| Trust & Support (`TrustSupport.jsx`) | FAIL | L1 | **100% client-side mock state.** Zero API calls. Hardcoded buyer/transporter rating cards and 3 fake tickets (`KS-2026-001`, `KS-2025-089`, `KS-2025-042`). Submitted complaints vanish on reload. | `src/pages/TrustSupport.jsx`. |
| MSP Advisory Alert (`MspAlertModal.jsx`, `/api/msp/lookup`) | PASS | L1, L2, L3 | Read-only routes enforced (no POST/PUT/DELETE). **62** live `msp_records` across Commercial/Kharif/Rabi/Sugar. `GET /api/msp/lookup?crop=Wheat` → `HTTP 200`, `found: true`, `₹2,585/q` (`2026-27`). `Tomato` → `UNMAPPED`. | `backend/routes/mspRoutes.js`; `audit_db.mjs`; runtime probe. |

### C. Buyer Module

| Feature | Status | Level | Test Performed & Expected vs Actual Result | Evidence / Root Cause |
|---|---|---|---|---|
| Buyer Dashboard (`BuyerDashboard.jsx`) | PARTIAL | L1 | Real APIs; **bugs:** `totalSourcedValue` sums **cancelled** contracts (L94–95); error states display `t("common.loading")` ("Loading...") (L58, L81). | `src/pages/buyer/BuyerDashboard.jsx:58, 81, 94-95`. |
| Buyer Requirements (`BuyerRequirements.jsx`) | PARTIAL | L1, L3 | `28` real rows (`14` open, `14` cancelled; `26` with coords; `3` with no `max_price`). Backend allows negative/NaN quantities, unvalidated `status`, partial `PUT` crashes with `undefined`, `DELETE` leaves pending offers untouched. Uses `alert()`. | `backend/controllers/buyerController.js:28, 143-194`; `audit_db2.mjs`. |
| Find Sellers / Nearby (`BuyerOffers.jsx`) | PARTIAL | L1 | Real API; **privacy & logic bugs:** `/api/buyer/sellers/nearby` exposes `farmer_email` & `farmer_phone` to any buyer, hardcodes `rating: 4.8, verified: true`, ignores `fpo_lot_items` commitments. `confirm-deal` allows **unilateral booking at any price > 0 (even ₹1)** with no farmer consent or transaction/`FOR UPDATE` lock. UI defaults `agreed_price: price \|\| 25` & hardcoded warehouse address. | `backend/controllers/buyerController.js:206-351`; `contractController.js:201-330`; `src/pages/buyer/BuyerOffers.jsx:250-251`. |
| Seller Filters & Search | NOT TESTED | L1 | Filtering implemented in `BuyerOffers.jsx`; authenticated browser verification not run. | `src/pages/buyer/BuyerOffers.jsx`. |
| Received Offers (`BuyerMyOffers.jsx`) | PARTIAL | L1 | Real API (`17` offers in DB). **14 missing `buyer.*` i18n keys** (JSON uses `buyer_*`), hardcoded English blocks, uses `alert()` in 4 handlers. | `src/pages/buyer/BuyerMyOffers.jsx:149, 391, 410, 429, 445-902`. |
| Offer Management (`PATCH /api/offers/:id/status`) | PARTIAL | L1 | Uses DB transaction + `FOR UPDATE` (good). Does not close `buyer_requirements` or handle competing offers on accept; rejecting/cancelling FPO offer leaves `fpo_lots.status` stuck at `offered`. | `backend/controllers/offerController.js:291-347`. |
| Negotiations (Buyer side) | PARTIAL | L1 | Same missing transaction & `isPerKg` heuristic issues noted in B7. | `backend/controllers/negotiationController.js`. |
| Contracts (`BuyerContracts.jsx`) | PARTIAL | L1 | Real API. Backend `updateContractStatus` allows skipping sequential stages and bypassing cancellation reason/audit fields/stock restore. **53** hardcoded English hits; `alert()` in 3 handlers. | `backend/controllers/contractController.js:515-580`; `src/pages/buyer/BuyerContracts.jsx`. |
| Transaction History (`BuyerTransactions.jsx`) | FAIL | L1 | **Runtime defects:** (1) `tx.deliveredDate` never mapped → renders **`Invalid Date`** (L686, 816); (2) `settlementReference` undefined (mapped as `referenceNumber`, L751, 868); (3) **hardcoded date anchor `"2026-09-23"`** (L147–162); (4) sums mixed units (`kg`+`quintal`+`tonne`) as `quintal` (L343); (5) hardcoded mock seller rating/distance/memberSince (L248–258). | `src/pages/buyer/BuyerTransactions.jsx:62-84, 147-162, 248-258, 343, 686, 751, 816, 868`. |

### D. FPO Module

| Feature | Status | Level | Test Performed & Expected vs Actual Result | Evidence / Root Cause |
|---|---|---|---|---|
| FPO Registration & Profile (`FPOProfile.jsx`) | NOT TESTED | L1, L3 | Real CRUD wired; `1` row in `fpo_profiles`. Authenticated UI session not run. | `src/pages/fpo/FPOProfile.jsx`; live DB. |
| FPO Dashboard (`FPODashboard.jsx`) | PARTIAL | L1 | Real APIs. Fetches `/api/market/prices` (L54) and never renders it; error state displays `t("common.loading")` (L74). | `src/pages/fpo/FPODashboard.jsx:54, 74`. |
| FPO Members (`FPOMembers.jsx`) | PARTIAL | L1, L3 | Real CRUD (`0` rows in DB). Backend `GET /api/fpo/farmers/search?q=%%` passes unescaped LIKE wildcards and exposes up to 20 farmers' PII (`email`, `phone`, address) without FPO profile check. | `backend/controllers/fpoController.js:740-780`. |
| FPO Lots (`FPOLots.jsx`) | PARTIAL | L1, L3 | Real CRUD (`0` rows in DB). `updateLot` permits manually jumping status to `contracted`/`dispatched`/`completed`/`cancelled` without updating linked offers/contracts; accepts negative `expected_price`. | `backend/controllers/fpoController.js:890, 1129-1150`. |
| Lot Items & Quantities | PARTIAL | L1 | Uses `FOR UPDATE` locking + stock checks (good!). Does **not** verify `produce.crop_name` matches `lot.crop_name`; accepts negative `intake_price_per_unit`. | `backend/controllers/fpoController.js:1490`. |
| FPO Offers (`FPOOffers.jsx`) | FAIL | L1 | Fetches `negotiationHistory` from `/api/negotiations/:offerId` (L77–87) **but never renders the thread inside the modal**, and does not call `loadOffers()` after submitting a counter-offer. Backend leaves `fpo_lots.status` stuck at `offered` on reject/cancel. | `src/pages/fpo/FPOOffers.jsx:77-87, 300-379`; `offerController.js:291-319`. |
| FPO Contracts (`FPOContracts.jsx`) | PARTIAL | L1 | Duplicate handlers (`contractController.getFpoContracts` vs `fpoController.getFpoContracts`) return inconsistent projections. Cancelling an FPO contract leaves `fpo_lots.status` stuck at `contracted`. | `backend/controllers/contractController.js:129-193, 480-496`; `fpoController.js:2090-2145`. |
| FPO-Specific Authorization | FAIL | L1 | **CRITICAL IDOR:** `cancelContract` sets `const isFpo = userRole === "fpo";` with **zero ownership check** against `contract.fpo_id`. Any FPO user can cancel any farmer's or competing FPO's contract. | `backend/controllers/contractController.js:458`. |

### E. Market Intelligence

| Feature | Status | Level | Test Performed & Expected vs Actual Result | Evidence / Root Cause |
|---|---|---|---|---|
| State Selection | PASS | L1, L2 | Canonical English values sent in `<option value={stateName}>`; `GET /price?state=Maharashtra` → HTTP `200`, `829` Maharashtra rows in DB. | `MarketIntelligence.jsx:398-415`; `audit_api.mjs`. |
| District Selection | FAIL | L1, L2 | **`GET /price/districts?state=Maharashtra` returns HTTP `404`** (commented out in `priceRoutes.js:13`). Frontend instead fetches districts directly from external `aniket-thapa.github.io/india-pincode-api/states/${stateName}.json`, causing potential spelling mismatches (`Ahilyanagar` vs `Ahmednagar`) vs `market_price_history`. | `backend/routes/priceRoutes.js:13`; `MarketIntelligence.jsx:203-205`; `audit_api.mjs`. |
| Market / APMC Selection | PASS | L2, L3 | `GET /price/markets?state=Maharashtra&district=Nashik` → HTTP `200`, real DB markets (`APMC Devala`, `APMC Malegaon`, `APMC Nasik`, `Lasalgaon(Niphad)`, etc.). | `audit_api.mjs`. |
| Crop Search & Price Filters | PARTIAL | L1 | Search matches both canonical & translated strings cleanly. `cropFilter`, `marketFilter`, and `sortBy` states exist (L100–102) with **no rendered UI controls**. | `src/pages/MarketIntelligence.jsx:100-102, 322-330`. |
| Date Picker (Explicit Date) | PASS | L2 | `GET /price?state=Maharashtra&date=2026-12-01` → HTTP `200`, `records: []`, `selectedDate: "2026-12-01"`, `requestedDate: "2026-12-01"` (no silent fallback). | `audit_api.mjs`. |
| Latest Available Date | PASS | L2, L3 | `GET /price?state=Maharashtra&limit=5` → HTTP `200`, `selectedDate: "2026-12-29"` matching `MAX(arrival_date)` in DB. | `audit_api.mjs`; `audit_db.mjs`. |
| Price Cards & Table | PARTIAL | L1, L3 | Desktop table renders live DB min/max/modal/fetched_at (`source: "database"`). **Bugs:** `transportCost`/`storageCost`/`distance`/`trend` are all `null`, so `net = modalPrice - null` claims zero logistics cost; mobile card renders blank badge, `" km away"`, and blank `Arrival Volume`; falls back to hardcoded `allMandiData` (`Lasalgaon APMC`, `Onion`, `₹1,850`). | `src/pages/MarketIntelligence.jsx:27-43, 313-316, 356, 591-594, 748-814`. |
| Benchmark & Recommendation Cards | FAIL | L1 | **100% hardcoded static values:** Top Benchmark Card (`Nashik APMC • Maharashtra`, `Tomato Modal Rate`, `₹2,700`, `↑ 8%`, `18 km`) and Algorithm Top Recommendation (`Nashik APMC Corridor`, `Mumbai's nominal ₹2,950/q`, `₹2,530/q`, `18 km`). | `src/pages/MarketIntelligence.jsx:835-872, 1081-1145`. |
| Price History Modal (`PriceTrend.jsx`) | PASS | L2, L3 | Verified end-to-end on `/price-trend-test`: MySQL `Rajkot APMC / Ground Nut Seed` = **`9150.00`** → API `GET /price/history` = **`"9150.00"`** (`source: "database"`) → Browser UI = **`₹9,150 / quintal` (`29 Dec`)**. *(Minor: no `AbortController`, no env fallback on `API_BASE_URL`, no distinct error state.)* | `audit_cross_check.mjs`; Browser audit. |
| 7-Day Trend Chart (`MarketIntelligence.jsx`) | FAIL | L1, L3 | Component renders `grid-cols-7` with **1 hardcoded static bar** `{ day: "Today", price: "₹2,750", height: "94%" }`. Additionally, live `market_price_history` currently holds **only 1 day** (`2026-12-29`). | `src/pages/MarketIntelligence.jsx:876-961`; `audit_db.mjs`. |
| Empty, Loading & Error States | PARTIAL | L1 | Network failure silently sets `apiData = []` and displays misleading `"Oops! We don't have price data available..."` instead of an error state. `handleRefresh()` uses a blind `setTimeout(600)` without guaranteed refetch. Double-fetch bug from `selectedDate` in `useEffect` deps. | `src/pages/MarketIntelligence.jsx:153-191, 285-293, 495-525`. |
| API-to-DB Data Consistency | PASS | L2, L3 | `source: "database"` confirmed; `0` null/zero modal prices across `12,487` rows; `0` 7-column duplicate groups; live DB→API→UI values match exactly (`₹9,150`). | `audit_db.mjs`; `audit_db2.mjs`; `audit_cross_check.mjs`. |

### F. Price Collector & Retention (`priceJob.js`, `retentionJob.js`)

> **Explicit 5-Point Distinction Requested**
> 1. **Collector code functioning:** **YES** (minor future-date & probe-ordering hardening needed).
> 2. **External `api.data.gov.in` reachable:** **YES** (HTTP `200`, `status: ok`, `total: 13016` on `2026-12-29`).
> 3. **Fresh real price records received:** **YES** (`arrival_date: 29/12/2026`, e.g., Tripura Banana/Cucumber/Goat, Maharashtra Wheat/Musk Melon/Black Gram).
> 4. **Records inserted into MySQL:** **YES** (`12,461` at 18:18 IST → **`12,487` at 18:45:02 IST**, automatic +26 growth observed during this audit!).
> 5. **Fresh prices displayed to users:** **YES** (`GET /price?state=Maharashtra` returns `2026-12-29` real records; `/price-trend-test` renders `₹9,150` from DB).

| Feature | Status | Level | Evidence / Root Cause |
|---|---|---|---|
| External Source Config & Connectivity | PASS | L1, L2 | `https://api.data.gov.in/resource/9ef84268-d588-465a-a308-a864a43d0070`; DNS `164.100.61.198`, HTTP `200`, `total: 13016`. |
| API Authentication & Key Redaction | PASS | L1, L2 | `MY_KEY` set and accepted live. `redactUrl()` replaces `api-key=...` with `[REDACTED]` in logs. |
| Today Arrival-Date Probe | PASS | L1, L3 | Probes `todayIST` first; fetched `2026-12-29` live. |
| Latest Available Date Fallback Probe | PARTIAL | L1 | Fallback triggers when `todayTotal === 0`, **but** unfiltered `offset=0&limit=10` passes no sort param — may miss latest trading day if upstream returns oldest-first. |
| Record Parsing & `arrival_date` Preservation | PARTIAL | L1, L3 | Validates calendar dates and never overwrites `arrival_date` with `todayIST`. **Bug:** Does not reject future dates (`> todayIST`). |
| `fetched_at` Handling | PASS | L3 | Live buckets: `18:09` (4,800), `18:15` (4,800), `18:18` (2,861), and `18:45:02` (+26 rows). |
| DB Insertion (Fresh Live Data) | PASS | L3 | Live count grew from `12,461` → **`12,487`** across audit window (529 shy of API `13,016`, catching up via bounded 5,000/cycle batches). |
| Same-Date Updates & New-Date Insertion | PASS | L1 | 7-col identity check updates price changes in place (`UPDATE`) and inserts new `arrival_date` rows even when price is unchanged from prior day. |
| Duplicate Prevention | PARTIAL | L1, L3 | Live DB has **0** 7-column duplicate groups. **Risks:** `unique_price_record` was dropped for non-unique `idx_price_identity` (app-level dedup only); lookup error in `saveBatch:496` sets `existing = null` (could insert dup); up to 5,000 sequential SELECTs per cycle. |
| 15-Min Scheduling & Startup Hook | PASS | L3 | Wall-clock `:00/:15/:30/:45` + 5s startup hook confirmed live (`18:09`, `18:15`, `18:18`, **`18:45:02`**). |
| Single-Flight & MySQL Advisory Lock | PASS | L1 | `isCollecting` flag + `GET_LOCK('kiran_price_job_lock', 0)` released in `finally`. Minor misleading log `"lock_held_by_peer"` if `db.getConnection()` throws. |
| Timeout, Retry, 429/5xx & Outage Safety | PASS | L1 | 12s `AbortController`, `maxAttempts=2`, `Retry-After` cooldown, 60s 5xx cooldown, preserves DB on failure. Cooldown is in-memory only. |
| Retention Job Safety (`retentionJob.js`) | PARTIAL | L1 | Anchored to `MAX(arrival_date)` with survival guards. **Risks:** No `<= todayIST` filter on `MAX(arrival_date)` (a single corrupt future-dated row would prune all valid rows), and no `isNaN` guard on `PRICE_RETENTION_DAYS`. |

### G. Best Opportunities & Recommendations

| Feature | Status | Level | Evidence / Root Cause |
|---|---|---|---|
| Opportunity Listing & Ranking (`Opportunities.jsx`) | PASS | L1 | Proper `kg`/`quintal`/`tonne` normalization; sorts priced opportunities above unpriced by normalized rate and estimated lot value. |
| APMC Price Benchmark Comparison | FAIL | L1, L2 | Calls **legacy `/api/market/prices`** (`market_prices` table: only **4 rows** from Sept 2026 — Tomato & Potato in MP!) instead of `market_price_history`. All other crops show no benchmark! |
| MSP Comparison in Opportunities / Modal | FAIL | L1 | `Opportunities.jsx:641` and `BuyerOfferDetailsModal.jsx:141` **hardcode `"MSP Unavailable"`** without querying `/api/msp/lookup`. |
| Filters & Sorting | PARTIAL | L1 | View mode, commodity dropdown, search work in code. No UI sort control beyond default rank; empty state uses `window.location.assign()` (full reload). |
| Market Recommendation Card | FAIL | L1 | `MarketIntelligence.jsx:1081-1145` is **100% hardcoded** (`"Nashik APMC Corridor"`, `"₹2,530/q"`, `"18 km"`). |

### H. Multilingual System (EN / HI / MR)

| Feature | Status | Level | Evidence / Root Cause |
|---|---|---|---|
| Locale Key Parity (`en` / `hi` / `mr`) | PASS | L1 | 36 sections, **9,350 leaf keys** each: `0` missing, `0` extra, `0` duplicates, `0` empty values, `0` interpolation mismatches. |
| Language Switching & Persistence | PARTIAL | L1, L2 | Verified EN → HI → MR → EN live on `/`, `/login`, `/register`. `i18n.js:9` `localStorage.getItem` lacks `try/catch`. **Duplicate `<LanguageSwitcher>`** mounted on authenticated routes (`App.jsx:134` floating + `Navbar.jsx:285`). |
| Broken / Missing `t()` Keys in Code | FAIL | L1 | **65** static `t()` calls reference keys missing in `en.json`: **16 render raw key strings** (e.g., `statuses.pending`, `dashboard.total_value`, `crops.all_crops`, `common.phone`, `common.unit`, `offers.counter_offer`) and **49 fall back to English** in HI/MR (notably 14 `buyer.*` keys in `BuyerMyOffers.jsx`, 9 in `AddAddressModal.jsx`, 8 in `SellProduce.jsx`). |
| Hardcoded English & Semantic Misuse | FAIL | L1 | Major untranslated English blocks in `BuyerContracts` (~53 hits), `BuyerMyOffers` (~33), `BuyerOffers` (~30), `Offers` (~23), `MarketIntelligence` (~23), `Transactions` (~17), `Navbar` notifications (100% English). Semantic misuses: `LoadingState.jsx:16` displays `"Mandi Session: Active (Day Open)"`; `EmptyState.jsx:15-16` displays `"None"` / `"Detailed Description of the Issue"`. |
| Locale Data Quality & Bundle Size | PARTIAL | L1 | **104 corrupted Latin-in-Devanagari** transliterations in `markets` (both `hi.json` & `mr.json`, e.g., `'Ambala Cantt. APMC'` → `'अंबाला cअन्ट्ट. एपीएमसी'`). `markets` has **6,264** keys for only **2,198** unique case-insensitive names; combined JSON = **1.75 MB** statically bundled. |
| Canonical DB Value Preservation | PARTIAL | L1 | Select values, filters, and API entity fields remain canonical across all 7 audited flows — **except 2 offer `message` leaks:** `SellProduce.jsx:824` and `Buyers.jsx:471` save translated crop names inside DB offer `message` text. |

### I. UI, Navigation & Assets

| Feature | Status | Level | Evidence / Root Cause |
|---|---|---|---|
| Landing Page & Public Routes | PARTIAL | L2 | HTTP `200`, `0` console errors, `0` failed network requests, `14/14` images loaded. Minor visual overlap: floating `"PRICE TRANSPARENCY"` badge overlaps hero caption on `1280×800`. |
| Navigation Links & Sidebar | PASS | L1 | Every `to="/..."` and `navigate()` matches a valid `<Route>` in `App.jsx`. *(Unprotected `/price-trend-test` debug route should be removed/gated.)* |
| Forms, Modals & Error UX | PARTIAL | L1, L2 | `alert()` used in **11** files; `MapTilerMapModal.jsx:131` destroys & recreates map on every click/drag; `/login` & `/register` have 7 hidden `<img>` tags with `src=""`. |
| Responsive Mobile Layout (`390×844`) | PASS | L2 | `0` horizontal overflow elements on `/`; hamburger menu drawer works cleanly (minor copy mismatch vs desktop links). |
| Notifications (`Navbar.jsx`) | FAIL | L1 | 100% static mock `initialNotifications` array (FreshMart, ₹20,160 SBI #KS-4091, Nashik Tomato +8%); zero backend API calls. |
| Floating Voice Assistant | PARTIAL | L1 | Real Web Speech API + localized TTS; **HI/MR voice chips never match English `crop_name`**; queries legacy `/api/market/prices`. |
| Build, Bundle, Assets & Lint | PARTIAL | L2 | `vite build` succeeds, **4.38 MB single JS chunk**. **`src/assets/landing/NIKHIL KIRAN COMPLETE DB.sql` (3.07 MB)** committed inside `src/assets/`; `Kiran.png` is 1.11 MB; `cropImageMap.js` has mojibake `fallbackEmoji: "ðŸŒ¾"` and 100% hotlinked URLs; `src/` ESLint = **218 errors, 16 warnings** (`165 no-unused-vars`, `27 react-hooks/set-state-in-effect`); repo-root `eslint .` scans `backend/` & Chrome `scratch/` profiles (**11,693 errors**). |

### J. Backend & Database

| Feature | Status | Level | Evidence / Root Cause |
|---|---|---|---|
| MySQL Connectivity & Schema Integrity | PASS | L2, L3 | MySQL `8.0.46`, `15` tables, `24` FKs, `0` orphan `produce`, `0` orphan `contracts`. Minor: `1` farmer user (`id=10`, `name="fpo"`) missing `farmer_profiles` row. |
| Endpoint Coverage & Routing | PARTIAL | L1, L2 | `67` mounted routes. Inconsistent prefixes (`/price/*` vs `/api/*`); `/price/districts` disabled (`404`); public `/db-test`; `12` unused endpoints (`PUT /api/auth/profile`, `/api/market/compare`, `/api/market/best-opportunity`, etc.). |
| Global Error Handling & Security Headers | PARTIAL | L1 | Wildcard `cors()`, hardcoded `PORT = 5000`, no global Express error handler, no rate limiting, no helmet/security headers. `addressController.js:172` leaks raw DB error text. |
| Input Validation & Partial Updates | FAIL | L1 | Negative/NaN quantities & prices accepted across `produce`, `buyer_requirements`, `offers`, `fpo_lots`; `""` coords coerced to `0`; `mysql2` throws HTTP 500 on `undefined` partial update params; unchecked `req.query` arrays crash `.trim()`. |
| Legacy Tables & Cross-Flow Consistency | PARTIAL | L1, L3 | Legacy 4-row `market_prices` (`2026-09-18`) still queried by 5 frontend files; `market_price_history` holds only 1 date (`2026-12-29`); `confirmDeal`/`getNearbySellers` ignore `fpo_lot_items` commitments. |
| Transactions & Concurrency | PARTIAL | L1 | Proper `FOR UPDATE` transactions in `fpoController` lot items/offers & `offerController.updateOfferStatus`, but missing in `confirmDeal`, `cancelContract`, `advanceContractStage`, `createNegotiation`, `register`, and `addressController` default toggle. |
| Repository Hygiene | PARTIAL | L1 | Duplicate legacy `C:\SIH2026\KIRAN\Frontend`; `scratch_*.js` scripts in `backend/`; Chrome test profiles in `Krishi_Sarthi/scratch/`; **3.07 MB SQL dump** in `src/assets/landing/`. |

### K. External Integrations

| Service | Status | Level | Evidence / Root Cause |
|---|---|---|---|
| data.gov.in Mandi Price API | PASS | L2, L3 | Configured (`MY_KEY` set), reachable (`164.100.61.198`, HTTP `200`), returns live `2026-12-29` records (`total: 13016`), timeouts/retries/redaction implemented. |
| MapTiler Geocoding API | PARTIAL | L1, L2 | Reachable (HTTP `200`, Nashik geocoded). **High:** Hardcoded fallback API key in `backend/services/locationService.js:6` (`[REDACTED]`). Also no fetch timeout, unbounded `geocodeCache` permanently caches `null` on errors, `lower.includes("uk")` falsely rejects `"Taluka"`, and `MapTilerMapModal` recreates map on drag. |
| India Pincode Districts API (`aniket-thapa.github.io`) | PARTIAL | L1 | Direct browser dependency in `MarketIntelligence.jsx:204` because `/price/districts` is disabled; risks spelling mismatches vs `data.gov.in`. |
| External Hotlinked Crop Images | PARTIAL | L1 | 100% external third-party URLs in `cropImageMap.js` (incl. `encrypted-tbn0.gstatic.com`), heavy duplicate reuse (32/27 crops share one URL), offline/broken-link risk. |

---

## 5. Frontend Issues (Consolidated)
- Fake buyer requirements (`id: 301, 302, 303`) injected in `SellProduce.jsx:545-595`.
- Hardcoded mock blocks in `MarketIntelligence.jsx` (`allMandiData`, Nashik benchmark card, 1-bar 7-day chart, recommendation card).
- `TrustSupport.jsx` and `Navbar.jsx` notifications are 100% static client-side mock data.
- `ProduceDetailModal.jsx` simulates lifecycle in `localStorage` with fake UTR/driver/route.
- `BuyerTransactions.jsx` renders `Invalid Date`, `undefined` settlement ref, hardcoded `"2026-09-23"` date anchor, mixed-unit quantity sum, and fake seller metrics.
- `FPOOffers.jsx` fetches but never renders `negotiationHistory` and fails to refresh after counter-offer.
- `Transactions.jsx:294` calls buyer/logistics-only `PATCH /api/contracts/:id/status` as a farmer (403).
- `MapTilerMapModal.jsx:131` destroys & recreates the map on every coordinate change.
- `Dashboard.jsx`, `Opportunities.jsx`, `SellProduce.jsx`, `FPODashboard.jsx`, `FloatingVoiceAssistant.jsx` still call legacy `/api/market/prices`.
- `MarketIntelligence.jsx:45` and `PriceTrend.jsx:22` omit `|| "http://localhost:5000"` fallback for `VITE_API_BASE_URL`.
- `Profile.jsx:289-317` silently reports success on `PUT` failure.
- `FloatingVoiceAssistant.jsx` & `Dashboard.jsx` cannot match Hindi/Marathi voice commands against English `crop_name`.
- 65 missing `t()` key calls (16 raw keys), 4 semantic key misuses, 2 DB offer `message` translation leaks, 104 corrupted `markets` transliterations, 1.75 MB bundled locale JSON, duplicate `LanguageSwitcher`.
- `alert()` used in 11 components; 4.38 MB single JS chunk; 3.07 MB SQL dump inside `src/assets/landing/`.
- `src/` ESLint: 218 errors, 16 warnings (`no-unused-vars`: 165, `react-hooks/set-state-in-effect`: 27).

## 6. Backend Issues (Consolidated)
- Unvalidated `POST /api/auth/register` (`name`, `email`, `password`, `role` allowlist missing; non-transactional; `ER_DUP_ENTRY` → 500).
- `contractController.cancelContract:458` IDOR (`isFpo = userRole === "fpo"`).
- `contractController.confirmDeal:201-330` allows unilateral ₹1 booking without farmer consent, `FOR UPDATE`, or `fpo_lot_items` check.
- `contractController.updateContractStatus:515-580` bypasses stage order, cancellation reason, audit fields, and stock restoration.
- `buyerController.getBuyerProfileById:458-512` missing `allowRoles` & `AND role='buyer'` filter (leaks any user's PII & contracts).
- `fpoController.searchFarmers:740-780` unescaped LIKE wildcard PII enumeration.
- `buyerController.js:143-178`, `produceController.js:170-307`, `farmerController.js:44-110` crash with HTTP 500 on partial updates (`undefined` bind param).
- `priceJob.js` missing future-date rejection & sort param on unfiltered latest probe; `retentionJob.js` missing `<= todayIST` guard & `isNaN` check on `PRICE_RETENTION_DAYS`.
- `locationService.js` hardcoded API key fallback, no timeout, unbounded null-caching `Map`, `"uk"` substring bug rejecting `"Taluka"`.
- `GET /price/districts` commented out (`404`); `marketController.js` queries legacy 4-row `market_prices` table.
- FPO lot status gets stuck at `offered`/`contracted` on reject/cancel; `addLotItem` doesn't check crop name match.
- `isPerKg` heuristic (`numPrice < 100`) misfires on kg crops ≥ ₹100/kg.
- Unit conversion mismatches in FPO offer/negotiation quantity checks.
- No rate limiting, wildcard CORS, no global error handler, `GET /db-test` public, `addressController.js:172` leaks raw SQL error text.

## 7. Database Issues (Consolidated)
- `market_price_history` currently contains **12,487 rows**, ALL for a single date (`2026-12-29`) — insufficient history yet for 7-day trend charts.
- `unique_price_record` was dropped in favor of non-unique `idx_price_identity` (dedup depends solely on app logic).
- Legacy `market_prices` table (4 stale rows from `2026-09-18`) is still active and queried by 5 frontend views.
- `1` farmer account (`users.id = 10`, `name = "fpo"`) has no corresponding `farmer_profiles` row.
- `fpo_members`, `fpo_lots`, `fpo_lot_items` all have `0` rows (unpopulated in live DB).
- `buyer_requirements` has `2` rows missing coordinates and `3` rows missing `max_price`.
- `farmer_profiles` has `7/12` rows missing coordinates (`5` have coords).
- `addresses` table creation DDL runs on request path inside `addressController.js`.

## 8. External API / Integration Issues
- **`api.data.gov.in`:** Healthy and reachable right now (`HTTP 200`, `13,016` records for `2026-12-29`). Bounded 5,000/cycle batches are actively syncing rows (`12,461 → 12,487` during audit).
- **`api.maptiler.com`:** Healthy and reachable (`HTTP 200`). Security/reliability defects in `backend/services/locationService.js` (hardcoded fallback key, missing timeout, permanent null cache, `"uk"` bug) and `MapTilerMapModal.jsx` (recreates map on drag).
- **`aniket-thapa.github.io/india-pincode-api`:** Browser-side third-party dependency used to bypass disabled `/price/districts`.
- **Crop Image Hosts:** Fragile third-party hotlinks in `cropImageMap.js`.

## 9. Security & Authorization Findings (Ranked)
1. **[CRITICAL] Cross-tenant Contract Cancellation IDOR** — `contractController.js:458` (`isFpo = userRole === "fpo"`).
2. **[CRITICAL] Unilateral Deal Confirmation & Overselling Race** — `contractController.js:201-330` (`confirmDeal`).
3. **[CRITICAL] Arbitrary Role/Unvalidated Registration** — `authController.js:9-57` (mitigated *partially* today by DB enum, but breaks if enum expands).
4. **[HIGH] Hardcoded MapTiler API Key Fallback** — `backend/services/locationService.js:6` (`[REDACTED]`).
5. **[HIGH] User Profile Enumeration IDOR** — `buyerController.js:458-512` (`GET /api/buyer/profile/:id`).
6. **[HIGH] Lifecycle/Cancellation Bypass & Unassigned Logistics Access** — `contractController.js:374, 515-580`.
7. **[HIGH] Unbounded PII Exposure** — `buyerController.getNearbySellers` (farmer email/phone), `fpoController.searchFarmers` (LIKE wildcard enumeration), `getOpenRequirements`/`getMarketplaceRequirements`/`getContractBackupBuyers` (buyer emails).
8. **[HIGH] 3.07 MB SQL Dump Committed in Frontend Assets** — `src/assets/landing/NIKHIL KIRAN COMPLETE DB.sql`.
9. **[MEDIUM] Wildcard CORS, Missing Rate Limiting, Unpinned JWT Algorithm, Public `/db-test`, Raw DB Error Leakage (`addressController.js:172`)**.
10. **[MEDIUM] Unscoped `sessionStorage` Keys & Missing React Logout on 401**.
11. **[LOW] Unprotected Debug Route `/price-trend-test`** in `src/App.jsx:334`.

## 10. Broken or Incomplete User Flows
1. **Farmer marks contract completed** → `Transactions.jsx:294` hits `PATCH /api/contracts/:id/status` → always fails with **403**.
2. **Farmer sells crop with no real buyers** → `SellProduce.jsx` shows fake buyers (`301–303`) → submitting offer targets non-existent requirement IDs.
3. **Buyer views settled transactions** → `BuyerTransactions.jsx` shows `Invalid Date`, missing settlement ref, and filters against `"2026-09-23"`.
4. **FPO reviews offer negotiation thread** → `FPOOffers.jsx` fetches history but never renders it or refreshes after counter-offer.
5. **FPO rejects/cancels offer or contract** → `fpo_lots.status` remains stuck at `offered` / `contracted`.
6. **Market Intelligence district filter** → depends on external pincode API while `/price/districts` returns `404`.
7. **Market Intelligence 7-day chart / benchmark / recommendation** → shows hardcoded static values instead of real DB analytics.
8. **Opportunities / Dashboard / Voice Assistant benchmarks** → read 4-row Sept 2026 legacy `market_prices` table instead of live `market_price_history`.
9. **Trust & Support & Navbar Notifications** → mock-only; no persistence.
10. **MapTiler pin selection** → map destroys & recreates on every click/drag.
11. **Forgot / Reset Password** → does not exist.

## 11. Features That Could Not Be Tested (Read-Only Rule)
- **Authenticated UI flows for Farmer, Buyer, and FPO** (including `Transactions.jsx` history UI, `BuyerOffers.jsx` filters/search UI, `FPOProfile.jsx`, and all mutating actions: register, login, create produce, submit offer, counter-negotiate, confirm deal, advance stage, cancel contract, add/edit/delete FPO members/lots/items) were **not executed** because no test credentials were used and the audit strictly prohibited creating accounts or modifying database records.
- **Note on Live Collector:** Although we did not trigger manual mutations, the *already-running* backend scheduler naturally ran at `18:45:02 IST` and added 26 real rows from `data.gov.in` (`12,461 → 12,487`).

## 12. Exact Root Causes Summary
- **Split Market Data Layer:** New `market_price_history` + `/price/*` pipeline coexists with legacy 4-row `market_prices` + `/api/market/*`, so half the app displays live data and half displays stale Sept 2026 MP Tomato/Potato rows.
- **Leftover Prototype Mock Fallbacks:** `SellProduce.jsx` (`301–303`), `MarketIntelligence.jsx` (Nashik/7-day/recommendation), `TrustSupport.jsx`, `Navbar.jsx`, and `ProduceDetailModal.jsx` still contain hardcoded prototype fallbacks.
- **Missing Ownership/Validation Helpers:** Several controllers lack centralized request validation (Zod/Joi or explicit validators), consistent ownership checks (`cancelContract`, `getBuyerProfileById`), and DB transactions (`confirmDeal`, `cancelContract`, `register`).
- **i18n Namespace Drift:** `BuyerMyOffers.jsx` references `buyer.*` instead of `buyer_*`, `Offers.jsx` uses lowercase `statuses.pending` instead of `statuses.Pending`, and 16 raw keys lack entries in `en.json`.

## 13. Recommended Fixes (Priority Order)

### P0 — Critical Security & Data Integrity
1. Fix **`contractController.cancelContract:458`** IDOR (verify `fpo_profiles.user_id === req.user.id`).
2. Fix **`contractController.confirmDeal`** (require farmer consent or strict `>= expected_price`, wrap in transaction with `FOR UPDATE`, check `fpo_lot_items`).
3. Add allowlist & input validation to **`authController.register`** (role limited to `farmer`/`buyer`/`fpo`, validate email/password/name, wrap profile creation in transaction, handle `ER_DUP_ENTRY`).
4. **Remove hardcoded API key fallback** from `backend/services/locationService.js:6` and **rotate the exposed MapTiler key**.
5. **Remove `src/assets/landing/NIKHIL KIRAN COMPLETE DB.sql`** (3.07 MB) from frontend assets (and clean `Krishi_Sarthi/scratch/` + legacy `Frontend/` folder if unused).
6. Fix **`buyerController.getBuyerProfileById`** (`AND role='buyer'`, restrict exposed PII) and escape LIKE wildcards in **`fpoController.searchFarmers`**.
7. Restrict **`contractController.updateContractStatus`** (enforce sequential stage transitions, cancellation reason/audit, stock restore, logistics assignment).

### P1 — Broken Core Functionality & Fake Data Removal
8. Remove fake buyer requirements (`id: 301, 302, 303`) from **`SellProduce.jsx`** and fix the `"tonne"` unit calculation bug.
9. Migrate **`Dashboard.jsx`, `Opportunities.jsx`, `SellProduce.jsx`, `FPODashboard.jsx`, `FloatingVoiceAssistant.jsx`** from legacy `/api/market/prices` to `/price` (`market_price_history`).
10. Wire **`Opportunities.jsx`** & **`BuyerOfferDetailsModal.jsx`** to `/api/msp/lookup` instead of hardcoded `"MSP Unavailable"`.
11. Remove hardcoded Nashik benchmark, 1-bar 7-day chart, and recommendation cards from **`MarketIntelligence.jsx`**, re-enable **`GET /price/districts`**, add real error state + `VITE_API_BASE_URL` fallback, and fix `handleRefresh()`.
12. Fix **`BuyerTransactions.jsx`** (`deliveredDate`, `settlementReference`, dynamic date anchor instead of `"2026-09-23"`, unit-normalized quantity sum, remove mock seller details).
13. Fix **`FPOOffers.jsx`** (render `negotiationHistory` and refresh list after counter-offer) and revert `fpo_lots.status` when FPO offers/contracts are rejected/cancelled.
14. Fix **`Transactions.jsx:294`** farmer 403 call, **`MapTilerMapModal.jsx:131`** map recreation bug, and **`Profile.jsx:289-317`** silent error swallowing.
15. Add **`<= todayIST`** guard to `priceJob.parseArrivalDate` & `retentionJob` + `isNaN` guard on `PRICE_RETENTION_DAYS`, and add DB unique constraint/error-safe handling in `saveBatch`.

### P2 — Backend Hardening, i18n & Quality
16. Fix `locationService.js` (timeout, bounded LRU cache excluding transient errors, remove `"uk"` substring bug) and fix partial-update `undefined` bind params + negative/NaN validations across controllers.
17. Fix **65 missing/broken `t()` keys** (16 raw keys first), the **4 semantic key misuses** (`LoadingState`, `EmptyState`, `MarketIntelligence:437`), the **2 DB `message` translation leaks**, **104 corrupted `markets` transliterations**, and deduplicate `markets`/`districts` case variants + lazy-load locales to slash the 1.75 MB JSON bundle.
18. Replace mock-only **`TrustSupport.jsx`** and **`Navbar.jsx`** notifications with real backend tables/endpoints (or clearly label as unavailable/planned).
19. Fix `AuthContext` 401 logout + scoped `sessionStorage`, remove duplicate `LanguageSwitcher`, remove/protect `/price-trend-test` and `/db-test`, configure CORS/rate-limiting/helmet/global error handler, pin `JWT_SECRET` `HS256`, and implement Forgot/Reset Password.
20. Replace `alert()` calls with toast/inline UI, optimize `Kiran.png` & code-split the 4.38 MB Vite bundle, fix `eslint.config.js` ignores (`backend/`, `scratch/`), and fix the 218 `src/` ESLint errors.

---

*End of Audit Report — No code, configuration, or database records were modified.*
