# KRISHI SARTHI (KIRAN) — P0 Security & Transaction Integrity Fix Report

**Date:** 2026-12-29  
**Project Root:** `C:\SIH2026\KIRAN`  
**Active Backend:** `C:\SIH2026\KIRAN\Krishi_Sarthi\backend` (restarted on `http://localhost:5000`)  
**Scope:** Five approved P0 fixes (A–E) only. No P1/P2 work, no database schema migrations, no fake/demo data left in production tables, and no secrets printed or committed.

---

## Final Summary

| Issue | Status | Evidence |
|---|---|---|
| A. Contract cancellation IDOR | **PASS** | 10/10 isolated HTTP & concurrency tests passed (401/400/403/200/400+409); atomic `FOR UPDATE` transaction verified stock restored exactly once (`60 → 100`, `40 → 100`). |
| B. Unilateral deal confirmation | **PASS** | 12/12 isolated HTTP, concurrency & rollback tests passed; direct `produce_id`-only ₹1 booking rejected (`403 SELLER_CONSENT_REQUIRED`), accepted farmer/FPO offers confirmed atomically, concurrent stock race prevented overselling (`[201, 400]`, stock `100 → 40`), mid-tx failure rolled back. |
| C. Registration validation | **PASS** | 11/11 isolated HTTP, concurrency & rollback tests passed; invalid inputs/roles return `400`, duplicate & concurrent duplicate registrations return `409 Conflict`, profile insert failure rolls back user insert. |
| D. Buyer profile IDOR | **PASS** | 8/8 isolated HTTP tests passed; `role = 'buyer'` enforced, farmer/FPO/nonexistent IDs return `404`, invalid ID returns `400`, non-owners omit `email` & private contract fields, owning buyer receives `email` + `isSelf: true`. |
| E. MapTiler key removal | **PASS** | Repo-wide scan confirmed **0** remaining copies of hardcoded key across `C:\SIH2026\KIRAN`; missing key returns `null` safely with Haversine intact (`140.7 km`); valid env key geocodes Nashik (`20.0112475, 73.7902361`). **Manual key rotation still required.** |

**Overall Automated Test Result:** **43 / 43 assertions PASSED** (`verify_p0_fixes.mjs`).  
**Database Integrity:** Baseline and final row counts match exactly across all 9 touched tables (`users: 19`, `farmer_profiles: 12`, `fpo_profiles: 1`, `produce: 15`, `buyer_requirements: 28`, `offers: 17`, `offer_negotiations: 13`, `fpo_lots: 0`, `contracts: 7`).  
**Static Checks:** `node --check` passed on all 5 modified JS files; ESLint introduced **0** new issues (only 2 pre-existing `reqCoords` `no-useless-assignment` warnings remain in untouched functions).

---

## A. Contract Cancellation IDOR

- **Original Vulnerability:** `cancelContract` in `backend/controllers/contractController.js` authorized any authenticated FPO user via `const isFpo = userRole === "fpo";` and updated contract status and produce stock in separate non-transactional queries.
- **Root Cause:** Missing `fpo_profiles` join/ownership check, missing `seller_type` check, and missing MySQL transaction/`FOR UPDATE` lock.
- **Files Modified:** [contractController.js](file:///C:/SIH2026/KIRAN/Krishi_Sarthi/backend/controllers/contractController.js) (`cancelContract`).
- **Exact Implementation:**
  - Validates numeric positive `contractId` (`400` otherwise) and mandatory non-empty string cancellation reason (`400`).
  - Opens a dedicated connection transaction (`beginTransaction()`), locks the contract row with `SELECT ... LEFT JOIN farmer_profiles ... LEFT JOIN fpo_profiles ... WHERE c.id = ? FOR UPDATE`.
  - Enforces strict role + ownership checks inside the transaction:
    - Buyer: `userRole === "buyer" && Number(contract.buyer_id) === Number(userId)`
    - Farmer: `userRole === "farmer" && contract.seller_type === "farmer" && contract.farmer_id != null && Number(contract.farmer_user_id) === Number(userId)`
    - FPO: `userRole === "fpo" && contract.seller_type === "fpo" && contract.fpo_id != null && Number(contract.fpo_user_id) === Number(userId)`
  - Preserves existing restrictions (`cancelled` → `400`, `completed`/`delivered`/`payment_initiated`/`payment_successful` → `400`).
  - Performs atomic conditional `UPDATE contracts SET status='cancelled', stage='cancelled', ... WHERE id = ? AND status = 'active'` and verifies `affectedRows === 1` (`409` on concurrent change).
  - If `contract.produce_id` is present, locks the `produce` row (`FOR UPDATE`) and restores quantity atomically inside the same transaction; rolls back on any error and releases connection in `finally`.
- **Database Changes:** None.
- **Tests Performed (Expected → Actual):**
  - Unauthenticated cancel → `401` → `401` (PASS)
  - Missing reason → `400` → `400` (PASS)
  - Buyer2 cancels Buyer1 contract → `403` → `403` (PASS)
  - Farmer2 cancels Farmer1 contract → `403` → `403` (PASS)
  - FPO1 cancels Farmer1 contract → `403` → `403` (PASS)
  - FPO2 cancels FPO1 contract → `403` → `403` (PASS)
  - Concurrent double cancel by Buyer1 → one `200`, one `400`/`409`, stock restored once (`60 → 100`) → `[200, 400]`, stock=`100` (PASS)
  - Farmer1 cancels own contract → `200`, stock restored (`40 → 100`) → `200`, stock=`100` (PASS)
  - FPO1 cancels own FPO contract → `200` → `200` (PASS)
  - Cancel delivered contract → `400` → `400` (PASS)
- **Remaining Risks / Follow-ups:** Cancelling an FPO contract does not yet revert `fpo_lots.status` from `contracted` back to `aggregated` (tracked as P1 in the main audit). `updateContractStatus` bypass is also tracked separately outside this P0 item.

---

## B. Unilateral Deal Confirmation & Race Condition

- **Original Vulnerability:** `POST /api/contracts/confirm-deal` accepted arbitrary `produce_id`, `quantity`, and `agreed_price` (even `₹1`) directly from a buyer without seller consent, and ran insert + stock deduction outside a transaction.
- **Root Cause:** Direct booking bypassed `offers`/`offer_negotiations` completely; `offers` table has no `produce_id` column and `produce` has no seller-consent mechanism.
- **Files Modified:** [contractController.js](file:///C:/SIH2026/KIRAN/Krishi_Sarthi/backend/controllers/contractController.js) (`confirmDeal`).
- **Exact Implementation:**
  - If `offer_id` is absent, immediately rejects the unsafe direct unilateral booking path with HTTP `403` and `{ code: "SELLER_CONSENT_REQUIRED" }`.
  - When `offer_id` is provided, runs inside a MySQL transaction with `SELECT ... FOR UPDATE`:
    - Locks `offers` joined with `buyer_requirements`, `farmer_profiles`, `fpo_profiles`.
    - Verifies authenticated buyer owns `buyer_requirements.buyer_id`.
    - Verifies optional `requirement_id`, `farmer_id`, and `fpo_id` match the offer.
    - Requires `offer.status === "accepted"` (`403` if `pending`, `400` if `rejected`/`cancelled`) and non-cancelled requirement.
    - Checks existing `contracts` row for `offer_id` (`FOR UPDATE`) and handles `ER_DUP_ENTRY` on `UNIQUE KEY (offer_id)` → `409 Conflict`.
    - Derives authoritative `acceptedPrice` and `acceptedQty` from latest `offer_negotiations` row (if any) or `offers`. Rejects any `agreed_price` override (`400`) or `quantity > acceptedQty` (`400`).
    - For **FPO offers**: locks `fpo_lots` (`FOR UPDATE`), verifies ownership, status in `('offered', 'aggregated')`, quantity `<= total_quantity`, inserts contract, and atomically updates lot to `'contracted'` with `affectedRows === 1`.
    - For **Farmer offers** with optional `produce_id`: locks `produce` (`FOR UPDATE`), verifies farmer ownership, `status === 'available'`, matching crop name, subtracts existing `fpo_lot_items` allocations, checks `dealQty <= availableStock`, inserts contract, and updates `produce` atomically with `affectedRows === 1`.
    - Rolls back on any error; releases connection in `finally`.
- **Database Changes:** None (reuses existing `UNIQUE KEY offer_id` on `contracts`).
- **Tests Performed (Expected → Actual):**
  - Direct `produce_id`-only `₹1` attack → `403 SELLER_CONSENT_REQUIRED` → `403 SELLER_CONSENT_REQUIRED` (PASS)
  - Pending offer → `403` → `403` (PASS)
  - Rejected offer → `400` → `400` (PASS)
  - Cross-buyer offer confirmation → `403` → `403` (PASS)
  - Price override (`₹2500 → ₹1`) → `400` → `400` (PASS)
  - Seller ID mismatch → `403` → `403` (PASS)
  - Quantity exceeding accepted offer → `400` → `400` (PASS)
  - Accepted farmer offer confirmed → `201`, stock `100 → 60` → `201`, stock=`60` (PASS)
  - Duplicate offer submitted twice → `409` → `409` (PASS)
  - Two concurrent accepted offers competing for 60 each on 100 stock → `[201, 400]`, stock `40` → `[201, 400]`, stock=`40` (PASS)
  - Accepted FPO offer confirmed → `201`, lot `contracted` → `201`, status=`contracted` (PASS)
  - Simulated DB error during `UPDATE produce` → rollback called, `500` → `rollbackCalled=true`, `500` (PASS)
- **Remaining Risks / Frontend Changes Needed for Direct Produce Booking:**
  - The existing caller `src/pages/buyer/BuyerOffers.jsx` (`handleConfirmDeal`) still sends `{ produce_id, quantity, agreed_price }` without `offer_id`, so it will now safely receive `403 SELLER_CONSENT_REQUIRED` until a buyer-to-farmer purchase-request / seller-acceptance flow is designed (e.g., either reusing `buyer_requirements` + `offers` or introducing an explicit buyer-request/seller-accept schema via an approved migration). The existing accepted-offer flow (`PATCH /api/offers/:id/status`) continues working unchanged.

---

## C. Registration Validation

- **Original Vulnerability:** `register` in `backend/controllers/authController.js` accepted raw `req.body` fields with no validation on `name`, `email`, `password`, or `role` allowlist, ran `users` + `farmer_profiles` inserts without a transaction, and returned `500` on duplicate-key races or missing password.
- **Root Cause:** Missing input validation layer, missing transaction, and missing `ER_DUP_ENTRY` handling.
- **Files Modified:** [authController.js](file:///C:/SIH2026/KIRAN/Krishi_Sarthi/backend/controllers/authController.js) (`register`).
- **Exact Implementation:**
  - Validates `name` (string, trimmed length 2–100).
  - Validates & normalizes `email` (string, trimmed lowercase, valid regex, max 150 chars).
  - Validates `password` (string, min 8, max 72 chars; bcrypt cost 10; never logged or returned).
  - Enforces strict role allowlist `Set(["farmer", "buyer", "fpo"])` (`400` otherwise).
  - Checks duplicate email (`LOWER(email) = ?`) → `409 Conflict`.
  - Runs `INSERT INTO users` + (if `farmer`) `INSERT INTO farmer_profiles` inside one MySQL transaction; rolls back on failure; maps `ER_DUP_ENTRY` → `409 Conflict`.
  - Preserves response format (`201 { message: "User registered successfully", userId }`).
- **Database Changes:** None.
- **Tests Performed (Expected → Actual):**
  - Missing name → `400` → `400` (PASS)
  - Invalid email → `400` → `400` (PASS)
  - Missing password → `400` → `400` (PASS)
  - Short password (`"abc"`) → `400` → `400` (PASS)
  - Invalid role (`"admin"`) → `400` → `400` (PASS)
  - Valid farmer (+ trimmed name, lowercased email, profile row) → `201` → `201` (PASS)
  - Valid buyer → `201` → `201` (PASS)
  - Valid FPO → `201` → `201` (PASS)
  - Duplicate email (case-insensitive) → `409` → `409` (PASS)
  - Concurrent duplicate registration → `[201, 409]` → `[201, 409]` (PASS)
  - Simulated `farmer_profiles` failure → rollback called, `500` → `rollbackCalled=true`, `500` (PASS)
- **Manual / Follow-up Note:** `src/pages/auth/Register.jsx` placeholder text still says `"Minimum 6 characters"` — update UI hint to 8 characters during P1/P2 frontend cleanup.

---

## D. Buyer Profile IDOR

- **Original Vulnerability:** `GET /api/buyer/profile/:id` (`getBuyerProfileById`) queried `users WHERE id = ?` with no `role = 'buyer'` check, returning `email`, `role`, `avatar`, and contract history for any user ID.
- **Root Cause:** Missing ID validation, missing `role = 'buyer'` filter, and no separation between public and owner-only fields.
- **Files Modified:** [buyerController.js](file:///C:/SIH2026/KIRAN/Krishi_Sarthi/backend/controllers/buyerController.js) (`getBuyerProfileById`).
- **Exact Implementation:**
  - Validates `:id` is a positive integer (`400` otherwise).
  - Keeps `protect` auth middleware (`401` unauthenticated).
  - Queries `users WHERE id = ? AND role = 'buyer'`; returns `404` for farmer IDs, FPO IDs, or nonexistent IDs (does not leak account role/existence).
  - Public fields returned to authenticated callers: `id`, `name`, `role`, `avatar`, `since`, `completedPurchases` (completed only), and `recentPurchases` (`crop`, `qty`, `date` only — no prices, totals, or locations).
  - Private `email` and `isSelf: true` included only when `req.user.id === buyer.id && req.user.role === "buyer"`.
  - Verified 100% compatible with `src/components/BuyerProfileModal.jsx` (which never reads `email`).
- **Database Changes:** None.
- **Tests Performed (Expected → Actual):**
  - Unauthenticated request → `401` → `401` (PASS)
  - Farmer requests valid buyer → `200`, no `email` → `200`, `email === undefined` (PASS)
  - Other buyer requests valid buyer → `200`, no `email` → `200`, `email === undefined` (PASS)
  - Owning buyer requests self → `200`, includes `email` & `isSelf: true` → `200` (PASS)
  - Farmer ID → `404` → `404` (PASS)
  - FPO ID → `404` → `404` (PASS)
  - Nonexistent ID → `404` → `404` (PASS)
  - Non-numeric ID → `400` → `400` (PASS)
- **Remaining Risks:** None for this endpoint.

---

## E. Remove Hardcoded MapTiler API Key

- **Original Vulnerability:** Hardcoded MapTiler API key fallback existed in both `backend/services/locationService.js:6` and `backend/scripts/testMapTilerGeocode.js:4`.
- **Root Cause:** Fallback literal left in source during development.
- **Files Modified:**
  - [locationService.js](file:///C:/SIH2026/KIRAN/Krishi_Sarthi/backend/services/locationService.js) — reads `process.env.MY_MAP_API_KEY` only; if missing, logs a single safe warning and returns `null` without caching `null` or crashing Express; URL-encodes the key query param; preserves cache and Haversine calculations.
  - [testMapTilerGeocode.js](file:///C:/SIH2026/KIRAN/Krishi_Sarthi/backend/scripts/testMapTilerGeocode.js) — removed hardcoded literal; exits cleanly with code `1` if `MY_MAP_API_KEY` is unset.
  - [.env.example](file:///C:/SIH2026/KIRAN/Krishi_Sarthi/backend/.env.example) — added safe placeholder documentation only (no real secrets).
- **Database Changes:** None.
- **Tests Performed (Expected → Actual):**
  - Repo-wide scan across `C:\SIH2026\KIRAN` (excluding `.env`, `node_modules`, `.git`, `dist`, `build`) → `0` files contain the hardcoded key literal → `[]` (PASS)
  - Subprocess with `MY_MAP_API_KEY=""`: `geocodeAddress('Nashik, Maharashtra')` returns `null`, Haversine returns `140.7 km`, no crash (PASS)
  - Subprocess with `MY_MAP_API_KEY=""`: `scripts/testMapTilerGeocode.js` exits cleanly with code `1` (PASS)
  - Subprocess with configured env `MY_MAP_API_KEY`: `geocodeAddress('Nashik, Maharashtra')` returns `{ lat: 20.0112475, lng: 73.7902361 }` (PASS)
- **Manual Action Required (NOT Performed by Agent):**
  - **The previously hardcoded MapTiler API key must be treated as exposed.** The authorized account owner must **rotate/revoke** it in the MapTiler dashboard, restrict the new key by HTTP referrer/IP and geocoding scope, and update `MY_MAP_API_KEY` in both `backend/.env` and frontend `.env` (and deployment secrets). The key has **not** been rotated by this task.

---

## Remaining Manual / Follow-Up Actions
1. Rotate the exposed MapTiler API key in the MapTiler dashboard and update local/deployment `.env` files.
2. Decide on the direct buyer-to-farmer purchase-request UX in `src/pages/buyer/BuyerOffers.jsx` (now safely blocked with `403 SELLER_CONSENT_REQUIRED`).
3. Update `Register.jsx` password hint from 6 → 8 characters when resuming P1/P2 frontend fixes.

*Stopped after completing P0 fixes A–E and regression verification. No P1 or P2 changes were started.*
