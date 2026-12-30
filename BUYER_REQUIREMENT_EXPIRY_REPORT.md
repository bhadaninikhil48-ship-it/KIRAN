# KRISHI SARTHI (KIRAN) — Find Buyers Cleanup & Requirement Expiry Report

**Date:** 2026-12-29  
**Project Root:** `C:\SIH2026\KIRAN`  
**Active Application:** `C:\SIH2026\KIRAN\Krishi_Sarthi` (backend restarted on `http://localhost:5000`)  
**Schema Migrations Applied:** **None** — cleanly reused existing `buyer_requirements.required_by` (`DATE`) and `status` (`enum('open','fulfilled','cancelled')`).

---

## 1. Mock / Hardcoded Buyer Requirement Sources Identified & Removed

- **`src/pages/Buyers.jsx`:** Verified zero hardcoded/mock requirement arrays — fetches exclusively from `GET /api/buyer/requirements/open`.
- **`src/pages/SellProduce.jsx` (Lines 545–596 — REMOVED):** Contained a fallback block that injected **3 fake institutional requirements** (`id: 301` ABC Foods Wheat, `id: 302` ITC Choupal Wheat, `id: 303` ABC Foods generic crop) with stale September 2026 dates (`2026-09-24`, `2026-09-26`, `2026-09-28`) whenever `/api/buyer/requirements/open` returned empty. This entire fake fallback block has been removed.
- *Note:* `src/data/mockRequirements.js` is dead/unimported anywhere in `src/` (confirmed during the project audit).

---

## 2. Existing Database Cleanup Summary (Atomic Transaction)

Before modifying any rows in `buyer_requirements`, foreign key dependencies (`offers.requirement_id`, `contracts.requirement_id`) were inspected.

| Metric | Before | After | Change |
|---|---:|---:|---:|
| Total `buyer_requirements` rows | 28 | 9 | **-19 safely deleted** |
| Active/open listings (`status = 'open'`) | 14 | **0** | **-14 removed from marketplace** |
| Linked historical requirements preserved | 9 | **9** | **0 lost** |
| Linked requirements deactivated (`open → cancelled`) | 6 | 0 open | **6 deactivated** |
| Buyer accounts (`users.role = 'buyer'`) | 6 | **6** | Unchanged |
| Historical offers (`offers`) | 17 | **17** | Unchanged |
| Historical contracts (`contracts`) | 7 (4 active, 3 completed) | **7 (4 active, 3 completed)** | Unchanged |

- **Physically deleted (19 unreferenced rows — 0 offers, 0 contracts):** IDs `[13, 21, 22, 25, 26, 28, 29, 30, 31, 32, 33, 34, 35, 36, 37, 38, 40, 41, 43]`.
- **Preserved & marked inactive/cancelled (9 referenced rows):** IDs `[14, 17, 19, 20, 23, 24, 27, 39, 42]` (of which `[14, 17, 24, 27, 39, 42]` were previously `'open'`, including old Sept/Nov 2026 deadlines). All linked offers and contracts remain intact.

---

## 3. Database Changes & Column Reuse Justification

- **No schema migration was required.**
- **`buyer_requirements.required_by` (`DATE`)** was verified across backend and frontend (`en.json`: *"Required By Date"*, `hi.json`: *"अंतिम आवश्यक तिथि"*, `mr.json`: *"अंतिम आवश्यक तारीख"*, `Buyers.jsx`: *"Need by:"*, `SellProduce.jsx`: *"Need by:"*) and correctly represents the buyer's last acceptable crop delivery/receipt date.
- **Timezone Fix:** All SQL queries reading `required_by` now use `DATE_FORMAT(required_by, '%Y-%m-%d')` (and JS helpers use `Asia/Kolkata`) to eliminate the UTC off-by-one shift caused by `Date.prototype.toISOString()` on IST midnight dates.

---

## 4. New Requirement Form & Translation Changes

### Files Modified
- [BuyerRequirements.jsx](file:///C:/SIH2026/KIRAN/Krishi_Sarthi/src/pages/buyer/BuyerRequirements.jsx):
  - Made the date picker **mandatory** (`required`, `min={getTodayIST()}` in IST) with label **Required Until (Last Date to Receive Crops)**.
  - Added helper text explaining that the requirement remains active through the end of the selected date (IST) and expires automatically the next day.
  - Added client-side validation rejecting missing or past dates prior to calling `POST /api/buyer/requirements`.
  - Added safe `formatIsoDateDisplay()` rendering (no timezone shift) on requirement cards and detail modal.
  - Added **Expired** status badge (amber) and **Expired** status filter option using backend `is_expired` / `effective_status`.
- [en.json](file:///C:/SIH2026/KIRAN/Krishi_Sarthi/src/locales/en.json), [hi.json](file:///C:/SIH2026/KIRAN/Krishi_Sarthi/src/locales/hi.json), [mr.json](file:///C:/SIH2026/KIRAN/Krishi_Sarthi/src/locales/mr.json):
  - Added 6 matching keys under `buyer_requirements` (`requiredUntilLabel`, `requiredUntilHelper`, `statusExpired`, `expiredOn`, `requiredUntilErrorMissing`, `requiredUntilErrorPast`).
  - Verified exact key parity across EN/HI/MR (`46` keys each, `en==hi==mr`).

---

## 5. Automatic Expiry Scheduler Implementation

- **New File:** [requirementExpiryJob.js](file:///C:/SIH2026/KIRAN/Krishi_Sarthi/backend/jobs/requirementExpiryJob.js), imported in [server.js](file:///C:/SIH2026/KIRAN/Krishi_Sarthi/backend/server.js).
- **Schedule:**
  - Daily `node-cron` at **`00:01 IST`** (`"1 0 * * *"`, `timezone: "Asia/Kolkata"`).
  - Automatic **startup hook** (`setTimeout(..., 3000)`) so server restarts immediately catch up any pending expiries.
- **Safety & Idempotency:**
  - Protected by MySQL advisory lock `GET_LOCK('kiran_requirement_expiry_lock', 0)` (released in `finally`) to prevent overlapping execution.
  - Expires only rows where `status = 'open' AND required_by IS NOT NULL AND required_by < todayIST AND NOT EXISTS (SELECT 1 FROM contracts c WHERE c.requirement_id = br.id AND c.status = 'active')`.
  - Never deletes contracts, offers, or historical records; never expires `fulfilled` rows or requirements with active contracts.
  - Uses IST (`Asia/Kolkata`) strictly: a `required_by` of `2027-01-15` stays active all day `2027-01-15` IST and expires starting `2027-01-16` IST.

---

## 6. API-Level Enforcement (Direct Bypass Protection)

| File | Endpoint(s) | Enforcement Added |
|---|---|---|
| [buyerController.js](file:///C:/SIH2026/KIRAN/Krishi_Sarthi/backend/controllers/buyerController.js) | `POST /api/buyer/requirements` | Rejects missing, invalid calendar (`2027-02-30`), or past (`< todayIST`) `required_by` with HTTP `400`. |
| [buyerController.js](file:///C:/SIH2026/KIRAN/Krishi_Sarthi/backend/controllers/buyerController.js) | `PUT /api/buyer/requirements/:id` | Validates `required_by` if supplied (rejects invalid/past dates with `400`); fixes `undefined` bind params with `?? null`. |
| [buyerController.js](file:///C:/SIH2026/KIRAN/Krishi_Sarthi/backend/controllers/buyerController.js) | `GET /api/buyer/requirements/my` | Formats `required_by` as `YYYY-MM-DD`, computes `is_expired` and `effective_status` (`expired` when open & past deadline). |
| [buyerController.js](file:///C:/SIH2026/KIRAN/Krishi_Sarthi/backend/controllers/buyerController.js) | `GET /api/buyer/requirements/open` | Filters `AND (br.required_by IS NULL OR br.required_by >= todayIST)`. |
| [offerController.js](file:///C:/SIH2026/KIRAN/Krishi_Sarthi/backend/controllers/offerController.js) | `POST /api/offers` | Rejects new offers on expired requirements (`400`). |
| [offerController.js](file:///C:/SIH2026/KIRAN/Krishi_Sarthi/backend/controllers/offerController.js) | `PATCH /api/offers/:id/status` | Rejects accepting offers whose requirement is cancelled or expired (`400`). |
| [contractController.js](file:///C:/SIH2026/KIRAN/Krishi_Sarthi/backend/controllers/contractController.js) | `POST /api/contracts/confirm-deal` | Rejects contract confirmation against expired requirements (`400`). |
| [contractController.js](file:///C:/SIH2026/KIRAN/Krishi_Sarthi/backend/controllers/contractController.js) | `GET /api/contracts/:id/backup-buyers` | Excludes expired requirements (`required_by >= todayIST`). |
| [fpoController.js](file:///C:/SIH2026/KIRAN/Krishi_Sarthi/backend/controllers/fpoController.js) | `GET /api/fpo/marketplace/requirements` | Excludes expired requirements (`required_by >= todayIST`). |
| [fpoController.js](file:///C:/SIH2026/KIRAN/Krishi_Sarthi/backend/controllers/fpoController.js) | `POST /api/fpo/marketplace/offers` | Rejects new FPO offers on expired requirements (`400`). |

---

## 7. Test Results (14 / 14 Executed & Passed)

Executed via isolated self-cleaning script (`verify_requirement_expiry.mjs`) against the live restarted backend (`http://localhost:5000`). Final DB snapshot matched baseline exactly (`buyers: 6, total_reqs: 9, open_reqs: 0, offers: 17, contracts: 7`).

| # | Test Scenario | Result |
|---|---|---|
| 1 | Old Find Buyers listings disappear after cleanup | **PASS** — `GET /api/buyer/requirements/open` returned `0` items |
| 2 | Buyer accounts remain intact | **PASS** — `6` buyer accounts preserved |
| 3 | Existing contracts & completed transactions remain intact | **PASS** — `7` contracts (`4` active, `3` completed) & `17` offers preserved |
| 4 | Buyer creates requirement with valid future date (`2027-01-13`) | **PASS** — HTTP `201`, stored exact `required_by = "2027-01-13"` |
| 5 | Missing expiry date rejected | **PASS** — HTTP `400` |
| 6 | Past (`2026-12-28`) & invalid (`2027-02-30`) dates rejected | **PASS** — HTTP `400` |
| 7 | Requirement due today (`2026-12-29`) remains active throughout day | **PASS** — `expired=0`; visible in Find Buyers |
| 8 | Requirement expires following day (`2026-12-30`) | **PASS** — `expired=1`; status updated to `'cancelled'` |
| 9 | Expired requirement disappears from Find Buyers (even pre-sweep) | **PASS** — excluded by `required_by >= todayIST` filter |
| 10 | Sending an offer to an expired requirement rejected | **PASS** — HTTP `400` |
| 11 | Confirming deal / accepting offer against expired requirement rejected | **PASS** — HTTP `400` (both `confirm-deal` and `PATCH /api/offers/:id/status`) |
| 12 | Active contract protection during expiry sweep | **PASS** — `preserved_with_active_contract=1`; contract stayed `'active'` & requirement stayed `'open'` |
| 13 | Server restart triggers expiry check | **PASS** — live backend log confirmed `[RequirementExpiryJob] (STARTUP) Completed for IST date 2026-12-29: expired=0, preserved_with_active_contract=0.` |
| 14 | Repeated expiry sweep is idempotent | **PASS** — second run on same date returned `expired=0` |

- **Syntax checks (`node --check`):** Passed on all 6 backend files.
- **Frontend production build (`npm run build`):** Passed in `32.58s`.
- **Locale parity check (`en` / `hi` / `mr`):** `46` keys each, exact match.

---

## 8. Remaining Limitations / Notes
- Because `buyer_requirements.status` enum is currently `('open','fulfilled','cancelled')` and no schema migration was applied, expired unfulfilled requirements are persisted with `status = 'cancelled'` by the expiry job while API responses (`getMyRequirements`) distinguish un-swept/past-deadline rows using `is_expired: true` and `effective_status: 'expired'`. If you later want a dedicated `'expired'` DB status enum value (or separate `expires_at` timestamp column), a small approved `ALTER TABLE` migration can add it cleanly.
- `Buyers.jsx` / `SellProduce.jsx` display `required_by` via their existing `formatNeedBy` helpers; because the backend now returns exact `YYYY-MM-DD` strings (`DATE_FORMAT`), date rendering is consistent.
- Authenticated live browser screenshot of the Find Buyers empty state / Buyer Post Requirement modal was not executed under the no-account-login rule.

*Stopped after completing these requirements. No unrelated P1/P2 work was started.*
