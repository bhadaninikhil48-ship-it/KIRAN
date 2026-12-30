# Krishi Sarthi — Complete Application Feature Audit Report

**Date:** 2026-12-30  
**Project Path:** `C:\SIH2026\KIRAN\Krishi_Sarthi`  
**Audit Mode:** **STRICT READ-ONLY** — Zero application source files, database schemas, or database records were modified.  
**Live Environment Observed:** MySQL `8.0.46` (`15` tables, `24` foreign keys), Express 5 backend on `:5000` (`node server.js`, PID `37632`), Vite dev server on `:5173`, `data.gov.in` reachable (`HTTP 200`), MapTiler reachable (`HTTP 200`).

---

## Section A – Executive Summary

| Status | Count | Share of Total (`61`) |
|---|---:|---:|
| **PASS** | **3** | **4.9%** |
| **PARTIAL** | **47** | **77.0%** |
| **FAIL** | **4** | **6.6%** |
| **NOT IMPLEMENTED** | **6** | **9.8%** |
| **NOT TESTED** | **1** | **1.6%** |
| **Total Features Audited** | **61** | **100.0%** |

> **Why PASS is conservative (3/61):** Every feature was evaluated against **all five layers** (Frontend, Backend/API, Database, Security/Validation, and E2E runtime verification). Because **no feature with known security/validation gaps, missing persistence, hardcoded fallback UI, or unexecuted critical paths** is inflated to PASS, this report gives an honest production-readiness baseline rather than a cosmetic score.

**Overall Project Readiness Assessment:** **Beta / Pre-Production (Not Yet Production-Ready)**
- **Strengths:** Real MySQL schema with 24 foreign keys; live `data.gov.in` ingestion working with **24,761 fresh price rows** through `2026-12-30`; MapTiler env-only security & India reverse-geocoding working (`HTTP 200`, `245 ms`); P0 fixes for cancellation IDOR, seller-consent `confirm-deal`, registration validation, and buyer-profile IDOR are **verified in place**; parameterized SQL throughout (no SQL injection found); balanced `9,356`-key EN/HI/MR locale files; flickering/modal fixes & production build (`2558` modules) pass cleanly.
- **Key Blockers Before Production:**
  1. **4 confirmed FAIL features:** `BuyerOffers.jsx` `.value.data` bug breaks Find Sellers; `farmer/Profile.jsx` swallows save errors and reports false success; `FPOOffers.jsx` fetches but never renders negotiation history (plus un-released FPO lots); farmer offer acceptance skips produce stock link/deduction.
  2. **API & transaction integrity gaps (P1):** Legacy `PATCH /api/contracts/:id/status` bypasses stage sequence/cancel rules; `delivery_partner`/`logistics` lack assignment checks; `PUT /api/fpo/lots/:id` bypasses offer/contract lifecycle; cancelling FPO contracts or rejecting FPO offers strands `fpo_lots.status`; no `rate-limit`, wildcard `cors()`, no `JWT_SECRET` startup check.
  3. **Incomplete / mock modules:** Payments/settlement UTR tracking, Notifications, Trust & Support, Pagination, Buyer profile/avatar backend persistence, and `MarketIntelligence.jsx` legacy Nashik/7-day/recommendation cards.
  4. **Empty FPO operational data:** `fpo_profiles = 1`, `fpo_members = 0`, `fpo_lots = 0`, `fpo_lot_items = 0` in live DB.

---

## Section B – Role-Wise Feature Matrix

### B1. Farmer Module (`17` features)

| Feature | Frontend | Backend/API | Database | E2E Test | Final Status | Severity |
|---|---|---|---|---|---|---|
| Registration & Login | `Register.jsx`, `Login.jsx` (no forgot-password) | `authController` (register validated; login lacks rate limit/trim/lowercase/empty-body guard) | `users` (14 farmers), `farmer_profiles` (13 — **1 farmer missing profile row**) | Register 400 checks live; auth 401 checked; full login not run | **PARTIAL** | P2 |
| Farmer Profile | `farmer/Profile.jsx` (**swallows save error at L284, shows false success!**) | `GET/PUT /api/farmer/profile` (overwrites omitted fields, no phone/coord bounds) | `farmer_profiles` (13 rows) | Not run (auth) | **FAIL** | P1 |
| Address & Warehouse Mgmt | `AddressManagerModal`, `AddAddressModal` | `/api/addresses` (ownership scoped; no tx on `is_default` switch; leaks `error.message`) | `addresses` (12 rows) | Not run (auth) | **PARTIAL** | P2 |
| GPS & Manual Map Selection | `MapTilerMapModal`, `AddAddressModal` (`watchPosition`, `100m` warning, accuracy ring) | `maptiler.js` + `addressController.parseValidCoordinate` | `addresses.latitude/longitude` `DECIMAL(10,7)` | Live MapTiler API 10/10 & logic 8/8; real device GPS not run | **PARTIAL** | P2 |
| Produce Listing & Editing | `SellProduce.jsx` (hardcoded `"Nashik, Maharashtra"` fallback L191) | `/api/produce` (`PUT` nulls omitted fields; allows editing `sold`/allocated rows; `DELETE` skips active contract/lot check) | `produce` (16 rows) | Not run (auth) | **PARTIAL** | P1 |
| Crop Images & Selection | `CropImage.jsx` (L91 uses `crop` vs `effectiveCrop`), `cropImageMap.js` (straw aliases shadow entries) | N/A | N/A | Paddy URL verified previously; straw alias bug found | **PARTIAL** | P3 |
| Stock & Quantity Mgmt | `SellProduce.jsx`, `ProduceDetailModal.jsx` (localStorage stage prototype) | `offerController.updateOfferStatus` (**farmer accept creates contract with `produce_id = NULL`, never deducts stock**); `confirmDeal` only deducts if buyer supplies `produce_id` | `produce`, `contracts` | Code-verified bug | **FAIL** | P1 |
| Market Prices & Price Trends | `MarketIntelligence.jsx` (**hardcoded Nashik ₹2,700 card, single-bar chart, Indore/Nashik rec, `console.log`, no `VITE_API_BASE_URL` fallback**), `PriceTrend.jsx` | `/price`, `/price/markets`, `/price/history` (DB-backed, live HTTP 200) | `market_price_history` (**24,761 rows**, `2026-12-29`–`30`, **no UNIQUE index**) | Public APIs & `/price-trend-test` verified live | **PARTIAL** | P2 |
| Best Opportunities | `Opportunities.jsx` (real origin/buyer location; **MSP hardcoded `"MSP Unavailable"` L649**) | `/api/buyer/requirements/open`, `/api/msp/lookup` | `buyer_requirements`, `msp_records` (62) | Location fix verified earlier; MSP bug found | **PARTIAL** | P2 |
| Buyer Matching | `Buyers.jsx` (hardcoded `"Indore, Madhya Pradesh"` fallback L52) | `/api/buyer/requirements/open` (strict `required_by IS NOT NULL`; exposes `buyer_email`; GET writes backfill) | `buyer_requirements` (1 open) | Auth 401 live | **PARTIAL** | P2 |
| Offers & Counter-Offers | `Offers.jsx` (silent refresh; `alert()` calls; Confirm Deal modal untranslated) | `/api/offers`, `/api/negotiations` (no price/qty `>0` check, no dup pending guard, no tx/`FOR UPDATE`, flawed `isPerKg` heuristic) | `offers` (18), `offer_negotiations` (13) | Not run (auth) | **PARTIAL** | P2 |
| Contract Management | `Transactions.jsx` (silent refresh; raw button missing `type` L520) | `/api/contracts/farmer`, `/cancel` (tx+IDOR fixed), `/backup-buyers` (allows `required_by IS NULL`, exposes `buyer_email`) | `contracts` (7 rows) | Auth 401 live | **PARTIAL** | P2 |
| Transactions & Payments | `ProduceDetailModal.jsx` shows fake `UTR #KIRAN-2026-SETTLE-0926` | No payment gateway / escrow / UTR API | No payments table | N/A | **NOT IMPLEMENTED** | P2 |
| Notifications | `Navbar.jsx` (4 hardcoded English demo items) | None | None | N/A | **NOT IMPLEMENTED** | P3 |
| Trust & Support | `TrustSupport.jsx` (100% static/local-state demo) | None | None | N/A | **NOT IMPLEMENTED** | P3 |
| Dashboard Analytics | `Dashboard.jsx` (waterfall fetches; hardcoded `score: 92`/`88` & `demand: "High"`) | `/api/produce/stats` + market/offers/contracts | MySQL live | Not run (auth) | **PARTIAL** | P2 |
| Language Switching | EN/HI/MR (`9,356` keys each; `65` missing-key call sites & hardcoded modal strings) | N/A (canonical DB preserved) | N/A | Landing EN→HI→MR→EN verified live | **PARTIAL** | P3 |

### B2. Buyer Module (`14` features)

| Feature | Frontend | Backend/API | Database | E2E Test | Final Status | Severity |
|---|---|---|---|---|---|---|
| Registration & Login | `Register.jsx`, `Login.jsx` | `authController` (same gaps as Farmer) | `users` (6 buyers) | Register 400 live | **PARTIAL** | P2 |
| Buyer Profile | `Profile.jsx` (**edits & avatars are `localStorage`-only**) | `GET /api/buyer/profile/:id` (IDOR fixed); no `PUT /api/buyer/profile` | No `buyer_profiles` table | Auth 401 live | **PARTIAL** | P2 |
| Saved Addresses & Warehouses | `AddressManagerModal`, `AddAddressModal` | `/api/addresses` (no tx on `is_default` switch) | `addresses` | Not run (auth) | **PARTIAL** | P2 |
| Post Procurement Requirement | `BuyerRequirements.jsx` (hardcoded default warehouse/region L89–90) | `POST/PUT/DELETE /api/buyer/requirements` (no qty/price `>0`, unvalidated `status` on PUT, delete skips active contracts) | `buyer_requirements` (11 total: 1 open, 10 cancelled) | Not run (auth) | **PARTIAL** | P2 |
| Required Until & Auto Expiry | Mandatory date picker in `BuyerRequirements.jsx` | `requirementExpiryJob.js` (`00:01 IST`, advisory lock); `isRequirementExpired(null)` returns `false` | `buyer_requirements.required_by` (`0` NULLs in live DB) | Live DB `0` NULLs verified | **PARTIAL** | P2 |
| Find Sellers / Find Produce | `BuyerOffers.jsx` (**reads `.value.data.sellers` / `.value.data.requirements` at L93–100, but `api.js:71` unwraps JSON → silent `TypeError`!**) | `GET /api/buyer/sellers/nearby` (exposes farmer email/phone; hardcoded `rating: 4.8, verified: true`) | `produce`, `farmer_profiles`, `addresses` | Code-verified bug | **FAIL** | P1 |
| Farmer & FPO Matching | Same `BuyerOffers.jsx` unwrapping bug | `locationService.js` + `buyerController.getNearbySellers` | Live DB | Code-verified | **PARTIAL** | P2 |
| Location & Distance Calc | `distanceCalculator.js` (hardcoded city-pair fallback table) | `locationService.calculateHaversineDistance` (real coords) | `addresses`, `farmer_profiles`, `buyer_requirements` | Code-verified | **PARTIAL** | P2 |
| Offers & Counter-Offers | `BuyerMyOffers.jsx` (silent refresh; untranslated Confirm Deal modal; `alert()`) | `/api/offers/buyer`, `/api/negotiations` (exposes `farmer_phone`; no negotiation expiry/turn check) | `offers`, `offer_negotiations` | Not run (auth) | **PARTIAL** | P2 |
| Contract Creation & Confirm | `BuyerMyOffers.jsx` | `POST /api/contracts/confirm-deal` (seller consent `403`, price lock & tx verified); **unit/status gaps on `fpo_lot_items` check**; legacy `PATCH /:id/status` bypass | `contracts` | Auth 401 live | **PARTIAL** | P1 |
| Transaction Management | `BuyerContracts.jsx` (fallback phone `"+91 98765 43210"`), `BuyerTransactions.jsx` (hardcoded `"Bank Transfer (NEFT)"`, synthetic `REF-2026-${c.id}`) | `/api/contracts/buyer`, `PATCH /:id/stage`, `POST /:id/cancel` | `contracts` (7 rows) | Not run (auth) | **PARTIAL** | P2 |
| Notifications | `Navbar.jsx` hardcoded demo items | None | None | N/A | **NOT IMPLEMENTED** | P3 |
| Dashboard Analytics | `BuyerDashboard.jsx` (manual refresh passes `MouseEvent` instead of `{ silent: true }`) | `Promise.allSettled` across 3 endpoints | MySQL live | Not run (auth) | **PARTIAL** | P2 |
| Language Switching | EN/HI/MR (missing `buyer.*`, `statuses.*`, hardcoded modal/filter labels) | N/A | N/A | Not run (auth) | **PARTIAL** | P3 |

### B3. FPO Module (`12` features)

| Feature | Frontend | Backend/API | Database | E2E Test | Final Status | Severity |
|---|---|---|---|---|---|---|
| Registration & Login | `Register.jsx`, `Login.jsx` | `authController` (same gaps) | `users` (1 FPO) | Register 400 live | **PARTIAL** | P2 |
| FPO Profile | `FPOProfile.jsx` (silent refresh + `AuthContext` sync) | `GET/POST/PUT /api/fpo/profile` (no phone/email/pincode validation) | `fpo_profiles` (1 row) | Auth 401 live | **PARTIAL** | P2 |
| Address & Location Mgmt | Shared `AddressContext` modals | `/api/addresses` | `addresses` | Not run (auth) | **PARTIAL** | P2 |
| FPO Members | `FPOMembers.jsx` (silent refresh; no pagination) | `/api/fpo/members`, `/farmers/search` (**PII enumeration: 2-char search leaks 20 farmers' email/phone/village**; unescaped `LIKE`) | `fpo_members` (**0 rows**) | Not run (0 rows) | **PARTIAL** | P2 |
| Produce & Stock Lots | `FPOLots.jsx` (silent refresh; no search/pagination) | `/api/fpo/lots` (**`PUT /:id` allows manual status jumps bypassing offers/contracts**; `deleteLot` no tx) | `fpo_lots` (**0 rows**), `fpo_lot_items` (**0 rows**) | Not run (0 rows) | **PARTIAL** | P1 |
| Buyer Matching & Reqs | `FPOMarketplace.jsx` (silent refresh; no pagination) | `/api/fpo/marketplace/requirements` (**allows `required_by IS NULL`**; exposes `buyer_email`) | `buyer_requirements`, `fpo_lots` | Not run (0 rows) | **PARTIAL** | P2 |
| Offers & Counter-Offers | `FPOOffers.jsx` (**fetches `negotiationHistory` from `/api/negotiations/:id` but NEVER renders it in modal JSX!** Refresh not silent) | `/api/fpo/marketplace/offers` (**reject/cancel FPO offer never reverts `fpo_lots.status` from `offered` to `aggregated`**) | `offers`, `fpo_lots` | Code-verified bugs | **FAIL** | P1 |
| Contract Management | `FPOContracts.jsx` (read-only: no tracking modal, search, filter, or pagination) | `/api/fpo/contracts` (**`cancelContract` never releases `fpo_lots.status` from `contracted`**; exposes `buyer_email`) | `contracts` | Auth 401 live | **PARTIAL** | P1 |
| Stock Allocation & Qty | `FPOLots.jsx`, `FPOMarketplace.jsx` | `addLotItem`/`createMarketplaceOffer` have tx+`FOR UPDATE`+unit conv; **`confirmDeal` omits unit conv & `status != 'cancelled'` filter**; no crop match check on `addLotItem` | `fpo_lot_items`, `fpo_lots` | Code-verified | **PARTIAL** | P1 |
| Transaction Management | None (no FPO settlement/transactions page) | None | None | N/A | **NOT IMPLEMENTED** | P2 |
| Dashboard Analytics | `FPODashboard.jsx` (**unused `/api/market/prices` fetch L53**; refresh not silent) | `Promise.allSettled` across 6 endpoints | Live DB (mostly empty for FPO) | Not run (auth) | **PARTIAL** | P3 |
| Language Switching | EN/HI/MR (missing `offers.counter_offer`, `crops.all_crops`, hardcoded confirm/placeholders) | N/A | N/A | Not run (auth) | **PARTIAL** | P3 |

---

## Section C – Shared Features Audit (`18` features)

| Feature | Details & Findings | Status | Severity |
|---|---|---|---|
| Sidebar & Navbar | Works; `Navbar.jsx` `h-16` fixed height risks wrapping/overflow at `~360px`; 4 hardcoded demo notifications | **PARTIAL** | P3 |
| Routing & Protected Routes | `31` route entries in `App.jsx`; role guards active; unauthenticated debug route `/price-trend-test` still exposed (`App.jsx:337`) | **PARTIAL** | P2 |
| Auth & Session Management | Missing/invalid JWT returns `HTTP 401` live; no rate limit, no `JWT_SECRET` boot check, no forgot-password/reset, `api.js` 401 outside context sync | **PARTIAL** | P1 |
| Role-Based Access Control | Farmer/Buyer/FPO guards enforced; **`delivery_partner`/`logistics` roles lack contract-assignment ownership checks** | **PARTIAL** | P1 |
| Forms & Validation | `Register.jsx` 8–72 chars verified; missing numeric/unit/coord bounds on produce, requirements, offers, FPO; Express 5 `req.body` undefined crash risk on empty body | **PARTIAL** | P2 |
| Modals & Dialogs | `Modal.jsx` GSAP `[isOpen]` ref fix, `Escape` handler, body scroll-lock, clean tween cleanup | **PASS** | — |
| Search & Filtering | Works on major pages; unescaped SQL `LIKE` wildcards in `fpoController.js` | **PARTIAL** | P3 |
| Pagination | Absent on ~12 list/table pages; unbounded `SELECT *` on `/api/market/prices` | **NOT IMPLEMENTED** | P2 |
| Loading & Error States | Silent refresh across most CRUD pages; `Profile.jsx` swallows error; `alert()`/`window.confirm()` used across 8+ pages; 3 dashboards not silent | **PARTIAL** | P2 |
| Image Rendering | `CropImage` & `Avatar` sticky error fix verified; Paddy URL fixed; straw aliases shadow entries; `CropImage.jsx:91` uses `crop` vs `effectiveCrop` | **PARTIAL** | P3 |
| MapTiler Integration | Env-only key (zero hardcoded keys in `src/` & `backend/`); live `HTTP 200` (`245 ms`); India `subregion`/`county` parsing verified `10/10` (`vite.config.js` `envPrefix: ['VITE_','MY_']` caveat noted) | **PASS** | — |
| GPS Accuracy & Reverse Geo (Live Device) | Code/API layer verified (`watchPosition`, `100m` warning, accuracy ring, `AbortController`, full float precision, 8/8 unit tests). Real Windows Chrome/mobile GPS E2E **not executed** (sandbox worker blocks guest JS; this Windows host has no GPS sensor hardware) | **NOT TESTED** | P2 |
| API Error Handling & Security Headers | Wildcard `cors()`, no `helmet`, no `express-rate-limit`, no global error/404 handler, unauthenticated `/db-test`, `addressController.js:176` leaks `error.message` | **PARTIAL** | P1 |
| Responsive Design | Responsive Tailwind layout; `Navbar` `h-16` risk on `~360px`; floating `LanguageSwitcher` overlaps `/register` footer at `1280×800` & sits at `right-20` on auth pages with no voice button | **PARTIAL** | P3 |
| EN/HI/MR Translation Completeness | **Exact 9,356 leaf-key parity** across `en.json`/`hi.json`/`mr.json`, `0` empty/duplicate keys; **65 call sites (48 unique keys) missing from all 3 locales**; hardcoded English strings in Confirm Deal modals, alerts, tooltips; canonical DB values preserved | **PARTIAL** | P3 |
| Flickering / Remounting Stability | Verified via production build (`2558` modules) + live browser regression (`/`, `/login`, `/register`, `/price-trend-test`, `/markets` redirect): zero flicker, focus loss, or duplicate `/price/history` calls | **PASS** | — |
| Performance & Unnecessary API Calls | `PriceTrend` `1×` call; `BuyerDashboard` `t` bug fixed; `Dashboard.jsx` sequential waterfall, `FPODashboard` unused `/api/market/prices`, `priceJob.js` N+1 lookup, `4.39 MB` single JS chunk | **PARTIAL** | P2 |
| Background Jobs & External Sync | `data.gov.in` `HTTP 200` (`954ms`), `24,761` rows (`2026-12-29`–`30`), safe retention & expiry jobs; **`market_price_history` lacks a UNIQUE index (`idx_price_identity` is non-unique)**; `priceJob` swallows row insert errors | **PARTIAL** | P2 |

---

## Section D – Backend / API Audit

**69 mounted endpoints + 1 commented dead route (`GET /price/districts`)** across 12 route files and 12 controllers (`server.js` is the sole entrypoint; no `backend/app.js`).

- **Public endpoints (`12`):** `GET /`, `GET /db-test` *(debug leak)*, `POST /api/auth/register`, `POST /api/auth/login`, `GET /api/market/prices` *(no LIMIT)*, `GET /api/market/compare`, `GET /api/market/best-opportunity`, `GET /api/msp/lookup`, `GET /api/msp/all`, `GET /price`, `GET /price/markets`, `GET /price/history`.
- **Auth-protected (`57` routes):** All probed auth endpoints returned `HTTP 401` (`Authentication required` / `Invalid or expired token`). Note `GET /api/offers/farmer` does not exist (`404` — actual farmer route is `GET /api/offers/my`).
- **SQL Injection check:** **PASS** — every inspected query across controllers, services, and jobs uses parameterized placeholders (`?`).
- **Notable endpoint defects:**
  - `PATCH /api/contracts/:id/status` — legacy bypass (skips stage sequence, cancel reason, tx, stock restore, FPO lot release).
  - `PATCH /api/contracts/:id/stage` — no assignment check for `delivery_partner`/`logistics`, no tx/`FOR UPDATE`.
  - `POST /api/contracts/:id/cancel` — does not release `fpo_lots.status`.
  - `POST /api/contracts/confirm-deal` — missing `status != 'cancelled'` and unit conversion on `fpo_lot_items` sum; unvalidated optional `required_by`.
  - `PATCH /api/offers/:id/status` — farmer accept skips `produce_id`/deduction; FPO reject/cancel skips `fpo_lots.status` revert; `ER_DUP_ENTRY` → `500`.
  - `PUT /api/fpo/lots/:id` — permits manual status transitions bypassing offers/contracts.
  - `GET /api/fpo/farmers/search` — cross-farmer PII enumeration (`email`, `phone`, `village`, 20 rows per 2-char query).
  - `PUT /api/produce/:id` & `DELETE /api/produce/:id` — overwrite omitted fields / allow editing or deleting `sold`/contracted/allocated produce.
  - `PUT /api/buyer/requirements/:id` — accepts arbitrary `status` (can reopen expired requirements).
  - `GET /api/buyer/requirements/open` — performs DB write backfill inside a GET handler (`resolveRequirementCoordinates`).
  - `POST /api/auth/login` & others — destructure `req.body` without `|| {}` (Express 5 returns `undefined` on empty body → `500`).
  - `POST /api/addresses` — leaks `error.message` on `500`; no tx on `is_default` toggles.
  - Missing backend modules: **Notifications**, **Trust & Support**, **Payments/Escrow**, **Buyer Profile CRUD (`PUT`)**, **Password Reset**.

---

## Section E – Security & Data Integrity

1. **P1 — Legacy Contract Status Bypass** (`contractController.js:833–895`): `PATCH /api/contracts/:id/status` skips sequential stage rules, mandatory cancel reason, DB transaction, stock restoration, and FPO lot release.
2. **P1 — Missing Ownership Check for `delivery_partner`/`logistics`** (`contractController.js:643–647, 874–876`): Currently mitigated only because registration restricts roles to `farmer|buyer|fpo`.
3. **P1 — Missing FPO Lot Release** (`contractController.js:792–807`, `offerController.js:295–320`) & **FPO Lot Lifecycle Bypass** (`fpoController.js:828–836, 1117–1208`).
4. **P1 — Missing Rate Limiting, Wildcard CORS, Missing `helmet`, No `JWT_SECRET` Startup Check** (`server.js:24,27`, `authMiddleware.js:18`, `authController.js:150`).
5. **P1 — Farmer Offer Acceptance Drops Produce Link/Stock Deduction** (`offerController.js:503–548`).
6. **P2 — Cross-User PII Exposure & Enumeration:** `fpoController.searchFarmers` (emails/phones of 20 farmers per 2-char query); `buyerController.getNearbySellers`/`getOpenRequirements`; `contractController`; `offerController`; `fpoController`.
7. **P2 — `market_price_history` Missing UNIQUE Index:** Live DB shows `idx_price_identity` has `unique: false` — duplicate prevention relies solely on app-level lookups (race-prone under multi-process runs if advisory lock were ever bypassed).
8. **P2 — Missing DB Transactions / `FOR UPDATE`:** `advanceContractStage`, `createOffer`, `createNegotiation`, `deleteLot`, and `addressController` `is_default` toggles.
9. **P2 — `vite.config.js:8` `envPrefix: ['VITE_', 'MY_']`:** Would bundle backend `MY_KEY` (`data.gov.in`) into client JS if ever added to root `.env`.
10. **P2 — 1 Farmer Account Missing `farmer_profiles` Row:** Live DB shows `users(role='farmer') = 14`, `farmer_profiles = 13`.
11. **P3 — Error Leakage & Unauthenticated Debug Endpoints:** `GET /db-test` (`server.js:47`), `/price-trend-test` (`App.jsx:337`), `addressController.js:176` (`error.message`).
12. **P3 — Unused / Stray Artifacts in Repo:** `src/assets/landing/NIKHIL KIRAN COMPLETE DB.sql` (SQL dump inside `src/assets/`!), 4 unused `src/data/mock*.js` files, 6 `backend/scratch_*.js` + 5 `backend/test_*.js` root scripts, `market_prices` legacy table (4 rows).
13. **Hardcoded API Key Scan:** **PASS** — zero hardcoded API keys in `src/` or `backend/` production code (2 backend test scripts contain fallback JWT test strings only).

---

## Section F – External API & Scheduler Audit

| Service / Job | Live Status | Evidence | Issues / Notes |
|---|---|---|---|
| **data.gov.in Mandi API** | **REACHABLE (`HTTP 200`, `954 ms`)** | `total=16711`, `sample_date=30/12/2026`, `sample_state=Andhra Pradesh` (API key redacted) | Healthy & publishing fresh same-day data. |
| **MapTiler Geocoding API** | **REACHABLE (`HTTP 200`, `245 ms`)** | `features=7` for Koilwar `(84.7791, 25.5742)` (API key redacted) | Env-only key; India `subregion`/`county` parsing fixed & verified. |
| **External GitHub Pincode API** (`MarketIntelligence.jsx`) | Code-identified | `fetch('https://aniket-thapa.github.io/india-pincode-api/states/*.json')` | External runtime dependency outside backend DB-only architecture. |
| **`jobs/priceJob.js`** | **Active & collecting** | `max_fetched = 2026-12-30T14:22:40Z` (`19:52 IST`); `24,761` rows (`2026-12-29`: `12,725`; `2026-12-30`: `12,036`). Aligned `:00/:15/:30/:45` + advisory lock + secret redaction. | N+1 SELECTs in `saveBatch`, swallows row insert errors (`L593–595`), `skippedCount` miscount, `startOffset` can miss earlier-offset updates for 45 min, lacks disable env flag. |
| **`jobs/retentionJob.js`** | Safe & scheduled | `00:05 IST` cron, anchored to `MAX(arrival_date)`, aborts if `survivingRows <= 0`, advisory lock | `parseInt` (`L9`) not guarded against `NaN`/negative values. |
| **`jobs/requirementExpiryJob.js`** | Safe & scheduled | `00:01 IST` cron (`DISABLE_EXPIRY_CRON` supported), advisory lock, preserves active contracts | `isRequirementExpired(null)` returns `false` (`L73`). |

---

## Section G – Previously Fixed Issues (Re-Verification)

| # | Previously Reported Fix | Current Verification | Evidence |
|---|---|---|---|
| 1 | Contract cancellation ownership & tx locking | **Still partially broken** | Ownership, mandatory reason, tx, `FOR UPDATE`, and `produce` restore verified (`contractController.js:707–827`). **Gap:** does not release `fpo_lots.status` on FPO cancellation. |
| 2 | Seller-consent requirement before contract creation | **Verified fixed** *(minor edge bugs)* | `403 SELLER_CONSENT_REQUIRED`, `offer.status === 'accepted'`, price lock, dup-contract `409`, tx verified (`contractController.js:206–594`). Edge bugs: `fpo_lot_items` unit/status check & optional `required_by` validation. |
| 3 | Registration validation & dup email `409` | **Verified fixed** | Live tests: all 5 invalid payloads returned `HTTP 400`; `authController.js:8–115` hashes before tx, atomic `users`+`farmer_profiles`, `409` on dup email. |
| 4 | Buyer profile access protection (IDOR) | **Verified fixed** | `protect` middleware, positive int ID, `role='buyer'` filter, email only for self (`buyerController.js:655–717`); live unauth → `HTTP 401`. |
| 5 | MapTiler environment-based API key | **Verified fixed** *(Vite caveat)* | Zero hardcoded keys in `src/` or `backend/`. Note `vite.config.js:8` `envPrefix: ['VITE_','MY_']` caveat. |
| 6 | Buyer requirement expiry & mandatory `Required Until` | **Still partially broken** | `00:01 IST` job & mandatory `required_by` verified; live DB has `0` NULL deadlines. **Gap:** `isRequirementExpired(null)` returns `false` (`requirementExpiryJob.js:73`). |
| 7 | Strict `required_by IS NOT NULL` marketplace filter | **Verified fixed** *(inconsistent elsewhere)* | `buyerController.getOpenRequirements:465–470` strictly enforces `IS NOT NULL AND >= todayIST`. **Other endpoints** (`fpoController.js:1808`, `contractController.js:974`) still allow `NULL`. |
| 8 | Paddy crop image mapping | **Still partially broken** | Direct `"Paddy"` URL verified (`cropImageMap.js:1789–1795`, `L1958–1963`). **Gaps:** `"paddy straw"`/`"wheat straw"` aliases (`L56–57`) shadow dedicated entries; `CropImage.jsx:91` uses `crop` instead of `effectiveCrop`. |
| 9 | Actual farmer & buyer location display | **Verified fixed** *(in target modal)* | `Opportunities.jsx` & `BuyerOfferDetailsModal.jsx` show real DB locations or `"Address not available"`. Other files (`ProduceDetailModal.jsx`, `Buyers.jsx`, `SellProduce.jsx`, `BuyerRequirements.jsx`, `BuyerOffers.jsx`, `TrustSupport.jsx`, `MarketIntelligence.jsx`) still contain hardcoded city/warehouse fallbacks. |
| 10 | Application-wide blinking fixes | **Verified fixed** | `Modal.jsx` `[isOpen]` ref fix, silent refresh, one-time `animateStagger`, `npm run build` (`2558` modules), and live browser tests on 5 public routes passed cleanly. |
| 11 | GPS & manual map pin accuracy | **Not tested** *(live device E2E)* | `watchPosition` (`100m` warning, DEV log, accuracy ring, full precision, `AbortController`) & `18/18` automated tests passed; live desktop Chrome / mobile GPS E2E not executed here (Windows host lacks GPS sensor; sandbox blocks guest JS). |

---

## Section H – Critical Remaining Issues (P1 & Key P2)

1. **`BuyerOffers.jsx` silent `TypeError` breaks Find Sellers** — `src/pages/buyer/BuyerOffers.jsx:93–100` — reads `.value.data.sellers` / `.value.data.requirements`, while `src/services/api.js:71` returns unwrapped JSON. **Severity: P1.** Fix: unwrap `res?.sellers || res?.data?.sellers` consistently.
2. **`farmer/Profile.jsx` swallows save error & fakes success** — `src/pages/farmer/Profile.jsx:284,314` — `catch` block ignores backend failure and displays `"Profile updated successfully!"`. **Severity: P1.** Fix: surface real error and skip success banner on failure.
3. **`FPOOffers.jsx` unrendered negotiation history** — `src/pages/fpo/FPOOffers.jsx:68–80,302–383` — fetches `/api/negotiations/:id` into state never rendered in JSX. **Severity: P1.** Fix: render the thread inside the modal.
4. **Farmer offer acceptance drops `produce_id` & stock deduction** — `backend/controllers/offerController.js:503–548`. **Severity: P1.** Fix: link/lock/deduct matching `produce` row atomically inside the transaction.
5. **Legacy `PATCH /api/contracts/:id/status` bypass** — `backend/controllers/contractController.js:833–895`. **Severity: P1.** Fix: deprecate/remove or route strictly through sequential stage/cancel handlers with tx & reason.
6. **Missing `delivery_partner`/`logistics` assignment ownership check** — `backend/controllers/contractController.js:643–647,874–876`. **Severity: P1.** Fix: enforce assigned partner ownership (or remove unused role allowlist).
7. **FPO lot lifecycle stranding & bypass** — `contractController.js:792–807`, `offerController.js:295–320`, `fpoController.js:828–836,1117–1208`. **Severity: P1.** Fix: revert `fpo_lots.status` atomically on contract cancel / offer reject/cancel; block manual status jumps in `updateLot`.
8. **Missing API hardening (`cors`, `rate-limit`, `helmet`, `JWT_SECRET` boot check)** — `backend/server.js:24,27`, `authMiddleware.js:18`. **Severity: P1.** Fix: configure explicit CORS origins, add `helmet` & `express-rate-limit`, validate `JWT_SECRET` length at startup.
9. **Cross-user PII exposure & `fpoController.searchFarmers` enumeration** — `fpoController.js:739–778`, `buyerController.js:307–309,460`. **Severity: P2.** Fix: strip/mask emails & phones until offer/contract relationship exists; tighten search projection.
10. **Remaining `required_by IS NULL` bypasses** — `requirementExpiryJob.js:73`, `fpoController.js:1808`, `contractController.js:974`. **Severity: P2.** Fix: align all endpoints and helper to reject `NULL` deadlines.
11. **`confirmDeal` allocation unit/status bugs** — `contractController.js:405–485,389`. **Severity: P2.** Fix: join `fpo_lots` excluding `cancelled`, convert units via `toKg`, validate optional `required_by`.
12. **`market_price_history` non-unique `idx_price_identity`** — live MySQL index audit. **Severity: P2.** Fix: deduplicate if needed and consider `UNIQUE` constraint or strict upsert.
13. **ESLint config scans `backend/` & `scratch/`** — `npm run lint` exits `1` with `11,696` problems (mostly missing Node globals for `backend/` and Chrome extension JS in `scratch/`). **Severity: P3.** Fix: scope `eslint.config.js` ignores & env blocks.
14. **Stray SQL dump in `src/assets/landing/NIKHIL KIRAN COMPLETE DB.sql`** — **Severity: P2 (repo hygiene/data exposure risk).** Remove from `src/` so DB schemas/data can never accidentally be shipped or committed inside frontend assets.

---

## Section I – Prioritized Action Plan

### 1. P1 – Major Workflow & Security Fixes *(Do First)*
1. Fix `BuyerOffers.jsx` `.value.data` response parsing + strip exposed emails/phones in `/api/buyer/sellers/nearby`. *(No dependencies)*
2. Fix `farmer/Profile.jsx` swallowed save error + backfill missing `farmer_profiles` row for the 1 orphan farmer user + add `PUT /api/buyer/profile` if backend buyer profile editing is desired. *(No dependencies)*
3. Fix `FPOOffers.jsx` negotiation history rendering + atomic `fpo_lots.status` release in `cancelContract` / `updateOfferStatus` + lock down `PUT /api/fpo/lots/:id` status transitions. *(Depends on FPO state machine agreement)*
4. Fix farmer offer acceptance produce link/stock deduction + `confirmDeal` `fpo_lot_items` unit/status check. *(Run isolated concurrency test after)*
5. Lock down or retire legacy `PATCH /api/contracts/:id/status` + add `delivery_partner`/`logistics` assignment guard. *(Verify callers first)*
6. Harden Express (`cors` allowlist, `helmet`, `express-rate-limit`, `JWT_SECRET` startup check, global error/404 handlers, guard `req.body || {}`).

### 2. P2 – Functional & Integrity Improvements
7. Align `isRequirementExpired(null)` → `true` and enforce `required_by IS NOT NULL` in `getMarketplaceRequirements` & `getContractBackupBuyers`.
8. Add DB transactions around `addressController` default toggles, `advanceContractStage`, `createOffer`, `createNegotiation`, `deleteLot`.
9. Fix `produceController` `PUT`/`DELETE` guards + numeric/coord bounds validation + MSP `isPerKg` unit conversion (use explicit unit, not `price < 100`).
10. Tighten `fpoController.searchFarmers` PII projection & escape `LIKE` wildcards; move GET backfill out of `getOpenRequirements`.
11. Replace remaining hardcoded `MarketIntelligence.jsx` benchmark/7-day/recommendation cards with real DB-backed data (or remove); remove `VITE_API_BASE_URL` missing fallback & `console.log`.
12. Fix `vite.config.js` `envPrefix` (avoid exposing `MY_KEY`), remove `/price-trend-test` & `/db-test` in prod, remove SQL dump from `src/assets/landing/`.
13. Add pagination across list/table endpoints & pages; add `LIMIT` to `/api/market/prices`.
14. Optimize `priceJob.js` batch lookups (eliminate N+1) and fix silent row insert error swallowing; evaluate `UNIQUE` index on `market_price_history`.
15. Implement real backend persistence for **Payments/UTR**, **Notifications**, **Trust & Support**, and **Forgot Password** (as product scope permits).

### 3. P3 – UI, i18n & Polish
16. Add the **48 missing locale keys** (65 call sites) across `en.json`, `hi.json`, `mr.json`, and translate Confirm Deal modals, alerts, placeholders, and tooltips.
17. Fix `cropImageMap.js` straw alias shadowing (`L56–57`) and `CropImage.jsx:91` (`effectiveCrop`).
18. Deduplicate `LanguageSwitcher` placement, fix `/register` footer overlap at `1280×800`, and review `Navbar` `h-16` wrapping at `~360px`.
19. Fix `FPODashboard` unused `/api/market/prices` fetch, `BuyerDashboard`/`FPOOffers`/`FPODashboard` silent refresh buttons, `Dashboard.jsx` parallel fetching, missing `type="button"` attrs, and `eslint.config.js` scoping.
20. Delete unused `src/data/mock*.js` and root-level `backend/scratch_*.js` once confirmed unneeded.

---

## Section J – Test Evidence

### Commands Executed (All Read-Only)
1. **Live MySQL Schema & Data Audit** (`audit_live_db.mjs`):
   - `15` tables, `24` foreign keys, `24,761` rows in `market_price_history` (`2026-12-29`: `12,725`, `2026-12-30`: `12,036`, `max_fetched`: `2026-12-30T14:22:40.000Z`, `idx_price_identity` `unique: false`).
   - `users`: `14` farmer (`13` `farmer_profiles`), `6` buyer, `1` fpo (`1` `fpo_profiles`, `0` members, `0` lots, `0` lot_items).
   - `buyer_requirements`: `1` open (`id: 57`, Paddy, `2027-01-01 IST`), `10` cancelled, `0` `required_by IS NULL`.
   - `contracts`: `7` (`2` order_confirmed, `1` delivered, `1` payment_initiated, `3` completed/payment_successful).
   - `offers`: `18` (`7` accepted, `6` pending, `4` rejected, `1` cancelled).
   - `produce`: `16`; `addresses`: `12`; `msp_records`: `62`; `market_prices`: `4` (legacy); `offer_negotiations`: `13`.
2. **Live Backend & External API Probes:**
   - `GET /price?state=Maharashtra` → `HTTP 200` (DB-backed)
   - `GET /price/markets?state=Maharashtra` → `HTTP 400` (`"State and district are required"`)
   - `GET /price/markets?state=Maharashtra&district=Nashik` → `HTTP 200` (`markets_count=15`)
   - `GET /price/history?...Rajkot...Ground Nut Seed` → `HTTP 200` (`2026-12-29`: `9150.00`, `2026-12-30`: `9100.00`, `source: "database"`)
   - `GET /api/msp` → `HTTP 404` *(actual endpoints are `/api/msp/lookup`, `/api/msp/all`)*
   - `GET /api/offers/farmer` → `HTTP 404` *(actual endpoint is `/api/offers/my`)*
   - All `12` protected routes probed without token → `HTTP 401` (`"Authentication required"`)
   - Invalid JWT `GET /api/addresses` → `HTTP 401` (`"Invalid or expired token"`)
   - `POST /api/auth/register` (`{}` + 5 invalid payloads) → `HTTP 400` on every case (zero records created)
   - `EXT data.gov.in` → `HTTP 200` (`954 ms`, `total=16711`, `sample_date=30/12/2026`)
   - `EXT maptiler` → `HTTP 200` (`245 ms`, `features=7`)
3. **ESLint (`npm run lint`):** Exited `1` — `11,696` problems (`11,681` errors, `15` warnings), heavily skewed by unscoped `backend/` (missing Node globals) and `scratch/chrome_test_profile_*` Chrome extensions, plus genuine React findings (`no-unused-vars`, `react-hooks/set-state-in-effect`, `no-useless-assignment`).
4. **Prior Build & Public Browser Evidence (Same Session):** `npm run build` passed (`2558` modules, `35.74s`, exit `0`); live browser checks passed on `/`, `/login`, `/register`, `/price-trend-test`, and `/markets` redirect.
5. **Not Executed & Reasons:**
   - Authenticated end-to-end UI workflows (Farmer, Buyer, FPO) — no authorized test passwords provided; no fake accounts/records created.
   - Real desktop Chrome / physical mobile GPS end-to-end test — sandboxed browser worker cannot invoke page-context `navigator.geolocation`; Windows host has no GPS sensor (`sensor_devices=` empty).
   - Destructive/mutating API tests (create/cancel contract, stock deduction race, register real user) — prohibited in this audit-only run.

---

## Files Inspected Inventory

- **Frontend (`src/` — `88` total files):** `App.jsx`, `main.jsx`, `i18n.js`, `index.css`, `App.css`, `services/api.js`, `context/AuthContext.jsx`, `context/AddressContext.jsx`, `locales/{en,hi,mr}.json`, `utils/{animations,cropImageMap,distanceCalculator,maptiler,mspClient,translationHelpers}.js`, `data/mock{Contracts,Requirements,Sellers,Transactions}.js`, `components/{Navbar,Sidebar,FloatingVoiceAssistant,LanguageSwitcher,PriceTrend,ProtectedRoute,BuyerOfferDetailsModal,BuyerProfileModal,ConsignmentTrackingModal,MspAlertModal,ProduceDetailModal}.jsx`, `components/location/{AddAddressModal,AddressManagerModal,AddressModalsHost,DashboardLocationCard,MapTilerMapModal}.jsx`, `components/ui/*`, and all `28` `.jsx` files under `src/pages/` (`27` pages + `AuthVisualPanel.jsx`).
- **Backend (`backend/` — `78` total files):** `server.js`, `package.json`, `.env.example`, `config/db.js`, `middleware/{authMiddleware,roleMiddleware}.js`, all `12` files in `routes/`, all `12` files in `controllers/`, `services/{locationService,mspService}.js`, `jobs/{priceJob,requirementExpiryJob,retentionJob}.js`, `database/fpo_schema.sql`, and grep checks on `scripts/testMapTilerGeocode.js`.
- **Database:** Live MySQL schema, foreign keys, indexes, and aggregate row counts across all `15` tables (read-only).

---

**Confirmation:** Zero application source files, configuration files, database schemas, or database records were modified during this audit. Only the report file (`KRISHI_SARTHI_COMPLETE_FEATURE_AUDIT_REPORT.md`) and read-only scratch audit script in the artifact scratch directory were created.
