# Krishi Sarthi — Application-Wide Flickering, Remounting & Stability Audit Report

**Date:** 2026-12-30  
**Project Path:** `C:\SIH2026\KIRAN\Krishi_Sarthi`  
**Scope:** Full React frontend audit & targeted stability fixes (no UI redesign, no database schema changes, no mock data, EN/HI/MR multilingual behavior preserved)

---

## 1. Total Routes and Components Inspected

- **Declared `<Route>` entries in `src/App.jsx`:** `31` (`27` distinct page/component destinations + `4` redirects: `/home`, `/farmer/dashboard`, `/best-opportunities`, `*`).
- **Source files audited in `src/`:** `72` JS/JSX files:
  - `src/pages/`: **27** page `.jsx` files (Landing, Auth, Farmer, Buyer, FPO, Shared)
  - Outside `src/pages/`: **45** JS/JSX files (UI primitives, modals, navigation/layout shell, location components, contexts, services, utilities, entry files, and 4 static `src/data/mock*.js` files)
- **Live runtime verification:** Public routes tested in real browser against `http://localhost:5173` (backend on `http://localhost:5000`, MySQL running). Authenticated role routes could not be live-exercised because no authorized test account credentials were provided (see Section 9).

---

## 2. Confirmed Flickering, Remounting & Re-render Issues

| # | Area / Route | Symptom | Severity | Status |
|---|---|---|---|---|
| 1 | **Global `Modal` (`src/components/ui/Modal.jsx`)** — directly impacted **Reported Issue A (`/buyer/requirements`)** & **Reported Issue B (`/offers`, `/fpo/offers`, `/buyer/my-offers`)** | Every keystroke inside any modal form replayed the full modal fade/scale entrance animation (`opacity: 0, scale: 0.96, y: 12` → `1`) and toggled `document.body.style.overflow`, causing visible blinking across the entire dialog and backdrop. | Critical | **Fixed** |
| 2 | **GSAP Animation Utilities (`src/utils/animations.js`)** | Repeated calls to `animateFadeIn`, `animateStagger`, and `animateReveal` could stack overlapping tweens on the same DOM nodes. | Medium | **Fixed** |
| 3 | **`MapTilerMapModal` (`src/components/location/MapTilerMapModal.jsx`)** | Dragging or clicking the map destroyed and recreated the entire WebGL map instance on every coordinate update; close button lacked `type="button"`. | High | **Fixed** |
| 4 | **Filter/Search Stagger Re-runs (`Offers.jsx`, `Buyers.jsx`, `Opportunities.jsx`, `Dashboard.jsx`)** | `animateStagger` ran repeatedly when typing into search inputs or changing filters, fading/flickering card grids on every keystroke. | High | **Fixed** |
| 5 | **Full-Page Loading Flash on Refetch/Submit/Cancel/Refresh (`BuyerRequirements.jsx`, `Offers.jsx`, `FPOOffers.jsx`, `BuyerMyOffers.jsx`, `SellProduce.jsx`, `Transactions.jsx`, `BuyerContracts.jsx`, `BuyerOffers.jsx`, `BuyerTransactions.jsx`, `FPOContracts.jsx`, `FPOLots.jsx`, `FPOMarketplace.jsx`, `FPOMembers.jsx`, `FPOProfile.jsx`, `BuyerDashboard.jsx`)** | Background refreshes, refreshes after modal submit/cancel, and manual Refresh button clicks set `loading = true`, unmounting entire pages/grids behind open modals and flashing `<LoadingState />`. | High | **Fixed** |
| 6 | **`BuyerRequirements.jsx` post/cancel ordering & Refresh text spin** | Refresh ran before closing the post modal, and `animate-spin` was applied directly to the text `<span>` inside the Refresh button. | Medium | **Fixed** |
| 7 | **`BuyerContracts.jsx`, `BuyerOffers.jsx`, `BuyerTransactions.jsx` Refresh button spin** | `animate-spin` was applied to button label text `<span>` (`BuyerContracts`, `BuyerOffers`) or the entire `<Button>` (`BuyerTransactions`). | Low | **Fixed** |
| 8 | **`MarketIntelligence.jsx` (`/markets`) double-fetch loop & fake refresh** | `setSelectedDate(effectiveDate)` ran inside a `useEffect` depending on `selectedDate`, causing a double fetch on initial load and state changes; `handleRefresh` used a fake `setTimeout(600)` instead of re-fetching; async pincode lookup delayed state/district resets; row `key={row.id}` risked collisions; `t` was missing from `filteredData` memo deps. | High | **Fixed** |
| 9 | **`farmer/Profile.jsx` (`/profile`, `/farmer/profile`)** | `useEffect` depended on full `[user]` object reference, re-fetching and flashing `<LoadingState />` whenever `updateUser()` returned a new object. | High | **Fixed** |
| 10 | **`BuyerDashboard.jsx` (`/buyer/dashboard`)** | `useEffect` depended on `t`, re-fetching all 3 dashboard endpoints whenever the user switched languages (`EN`/`HI`/`MR`); error handler displayed `t("common.loading")` instead of an error message. | Medium | **Fixed** |
| 11 | **`AuthContext.jsx` & `AddressContext.jsx`** | Unmemoized Provider `value` objects caused unnecessary consumer re-renders across the entire tree; `AddressContext` mutated `a.is_default = 0` in place and used delayed `setTimeout(..., 0)` resets on logout; `AuthContext` initialized `loading` optimistically even with no token. | Medium | **Fixed** |
| 12 | **`BuyerProfileModal.jsx`, `ConsignmentTrackingModal.jsx`, `ProduceDetailModal.jsx`** | `useEffect` depended on whole object props (`requirement`, `contract`, `item`) instead of stable primitive IDs/fields, causing unnecessary resets/refetches on parent re-renders. *(Also resolved duplicate `const contractId` parse error introduced during the initial `ConsignmentTrackingModal.jsx` edit — verified cleanly via rebuild & browser.)* | Medium | **Fixed** |
| 13 | **`CropImage.jsx` & `Avatar.jsx`** | Sticky `hasError` boolean never reset when switching to a valid image URL, leaving fallback icons stuck after one failed load. | Low | **Fixed** |
| 14 | **`PriceTrend.jsx` (`/price-trend-test`)** | Flashed `Loading...` even when existing `data` was already loaded; lacked `isCancelled` cleanup guard and `API_BASE_URL` fallback. | Low | **Fixed** |
| 15 | **`Navbar.jsx`** | Notifications dropdown GSAP animation lacked `killTweensOf` and `clearProps: "transform,opacity"`. | Low | **Fixed** |
| 16 | **`AddressManagerModal.jsx`** | Close button lacked `type="button"`; inner Select button lacked `e.stopPropagation()`. | Low | **Fixed** |
| 17 | **`Opportunities.jsx`** | Used `window.location.assign("/sell?action=new")` causing a full hard browser reload instead of client-side SPA navigation. | Medium | **Fixed** |
| 18 | **Landing, Login & Register pages (`/`, `/login`, `/register`)** | Audited statically and verified live in browser (language switching, slideshow transitions, typing, role tab switching). | — | **No issue found** |
| 19 | **Floating Language Switcher overlap on `/register` (`1280×800`)** | Fixed bottom-right floating language selector slightly overlaps the right edge of the subtle footer text (`"Empowering Farmers • FPO Collectives • Institutional Buyers"`). Not a flicker issue; left unchanged to stay strictly within stability scope. | Cosmetic | **Requires further investigation** |
| 20 | **Minor non-blocking static observations** | Commented-out `StrictMode` in `main.jsx`; duplicate `LanguageSwitcher` placement on authenticated views; unused Tailwind class names (`animate-in`/`animate-fadeIn`); `api.js` 401 handling outside React context sync. No visual regression observed; intentionally left untouched to avoid speculative refactoring. | Informational | **Requires further investigation** |

---

## 3. Root Causes of Confirmed Issues

1. **Primary Global Root Cause (Reported Issues A & B):**  
   In `src/components/ui/Modal.jsx`, the entrance animation `useEffect` had `[isOpen, onClose]` as dependencies. Because **12+ parent pages** pass inline `onClose={() => ...}` arrow functions, every single state update (such as typing a single character in **Buyer – Post New Procurement Requirement** or **Seller – Counter Offer**) created a new `onClose` function reference, triggering cleanup (`document.body.style.overflow = ""`) and immediately replaying `gsap.fromTo` from `opacity: 0, scale: 0.96, y: 12` to `1` — producing visible full-modal blinking on every keystroke. The backdrop also had a competing Tailwind `transition-opacity` class.
2. **Stagger Animations Tied to Filter/Search State:**  
   `Offers.jsx`, `Buyers.jsx`, and `Opportunities.jsx` triggered `animateStagger` inside `useEffect` hooks observing search query and filter state, resetting opacity/transforms repeatedly as users typed.
3. **Destructive Refetch Loading States:**  
   ~15 pages called `setLoading(true)` unconditionally for every refresh/submit/cancel action, unmounting active UI lists and modals and causing full-page flashes.
4. **Unstable Object & Callback Effect Dependencies:**  
   - `MapTilerMapModal.jsx` depended on mutable `currentCoords` / `initialCoordinates` inside the WebGL map initialization effect.
   - `farmer/Profile.jsx` depended on the whole `user` object.
   - `BuyerDashboard.jsx` depended on `t` from `useTranslation()`.
   - `MarketIntelligence.jsx` mutated `selectedDate` from within an effect depending on `selectedDate`.
   - `BuyerProfileModal.jsx`, `ConsignmentTrackingModal.jsx`, and `ProduceDetailModal.jsx` depended on entire entity objects instead of primitive IDs.
5. **Context Churn & In-Place Mutations:**  
   `AuthContext` and `AddressContext` exposed newly allocated objects on every render without `useMemo`/`useCallback`.

---

## 4. Exact Files Changed (`33` files)

### Components, Context & Utilities (`13` files)
1. `src/components/ui/Modal.jsx`
2. `src/utils/animations.js`
3. `src/components/ui/CropImage.jsx`
4. `src/components/ui/Avatar.jsx`
5. `src/components/location/MapTilerMapModal.jsx`
6. `src/components/location/AddressManagerModal.jsx`
7. `src/components/BuyerProfileModal.jsx`
8. `src/components/ConsignmentTrackingModal.jsx`
9. `src/components/ProduceDetailModal.jsx`
10. `src/components/PriceTrend.jsx`
11. `src/context/AuthContext.jsx`
12. `src/context/AddressContext.jsx`
13. `src/components/Navbar.jsx`

### Pages (`20` files)
14. `src/pages/buyer/BuyerRequirements.jsx`
15. `src/pages/buyer/BuyerMyOffers.jsx`
16. `src/pages/buyer/BuyerDashboard.jsx`
17. `src/pages/buyer/BuyerContracts.jsx`
18. `src/pages/buyer/BuyerOffers.jsx`
19. `src/pages/buyer/BuyerTransactions.jsx`
20. `src/pages/Offers.jsx`
21. `src/pages/Buyers.jsx`
22. `src/pages/Opportunities.jsx`
23. `src/pages/MarketIntelligence.jsx`
24. `src/pages/farmer/Profile.jsx`
25. `src/pages/SellProduce.jsx`
26. `src/pages/Dashboard.jsx`
27. `src/pages/Transactions.jsx`
28. `src/pages/fpo/FPOOffers.jsx`
29. `src/pages/fpo/FPOContracts.jsx`
30. `src/pages/fpo/FPOLots.jsx`
31. `src/pages/fpo/FPOMarketplace.jsx`
32. `src/pages/fpo/FPOMembers.jsx`
33. `src/pages/fpo/FPOProfile.jsx`

---

## 5. Fixes Implemented

- **`Modal.jsx`:** Stored `onClose` in `onCloseRef`; narrowed entrance GSAP + body scroll-lock `useEffect` dependencies to `[isOpen]`; added `gsap.killTweensOf` and `clearProps: "transform,opacity"`; removed competing `transition-opacity` from the backdrop.
- **`animations.js` & `Navbar.jsx`:** Added `gsap.killTweensOf` guards (plus empty-target guard in `animateStagger`) and `clearProps: "transform,opacity"` on dropdown tweening.
- **`MapTilerMapModal.jsx`:** Stored `initialCoordinates` in `initialCoordsRef`; removed `currentCoords.longitude`, `currentCoords.latitude`, and `initialCoordinates` from map initialization `useEffect` deps so dragging/clicking no longer destroys/recreates the map; added `type="button"` on close button.
- **`AddressManagerModal.jsx`:** Added `type="button"` on close button and `e.stopPropagation()` on the inner Select button.
- **`BuyerProfileModal.jsx`, `ConsignmentTrackingModal.jsx`, `ProduceDetailModal.jsx`:** Replaced whole-object `useEffect` dependencies with primitive IDs/stages (`buyerId`, `contractId`, `contractStage`, `itemId`) with cancellation safety where fetching. Resolved duplicate `contractId` declaration in `ConsignmentTrackingModal.jsx` by keeping one canonical `const contractId = contract?.contract_id || contract?.rawId || contract?.id;`.
- **`CropImage.jsx` & `Avatar.jsx`:** Replaced sticky `hasError` boolean with `failedUrl` / `failedSrc` compared against the active source URL.
- **`PriceTrend.jsx`:** Added `API_BASE_URL` fallback, `isCancelled` guard, and avoided flashing loading state when `data.length > 0`.
- **`AuthContext.jsx` & `AddressContext.jsx`:** Wrapped callbacks with `useCallback`, memoized derived values and Provider `value` objects with `useMemo`, initialized `AuthContext` `loading` from token presence, replaced in-place `is_default = 0` mutation with immutable `.map()`, and removed delayed `setTimeout(..., 0)` logout reset.
- **Silent Background Refresh Pattern (`{ silent = false } = {}`):** Added across `BuyerRequirements`, `BuyerMyOffers`, `BuyerContracts`, `BuyerOffers`, `BuyerTransactions`, `Offers`, `SellProduce`, `Transactions`, `BuyerDashboard`, `FPOOffers`, `FPOContracts`, `FPOLots`, `FPOMarketplace`, `FPOMembers`, and `FPOProfile`. Verified via search that **no mount `useEffect`** passes `{ silent: true }` (all initial loads still show initial loading state and clear it in `finally`).
- **Refresh Button Spinner Fixes:** Replaced `animate-spin` on text/entire button with `Button`'s native `loading={refreshSpin}` prop in `BuyerRequirements.jsx`, `BuyerContracts.jsx`, `BuyerOffers.jsx`, and `BuyerTransactions.jsx`.
- **One-Time Stagger Animation (`hasAnimatedRef` / `hasAnimatedCardsRef`):** Updated `Offers.jsx`, `Buyers.jsx`, `Opportunities.jsx`, and `Dashboard.jsx` so card stagger animation runs once on initial load rather than on every search/filter keystroke.
- **`Opportunities.jsx`:** Replaced `window.location.assign("/sell?action=new")` with React Router `navigate("/sell?action=new")`.
- **`MarketIntelligence.jsx`:** Split `userSelectedDate` from displayed `selectedDate` to eliminate the double-fetch loop; added `refreshTick` for real refreshes; synchronized district/market/date resets inside `handleStateChange`; replaced unstable row keys with composite keys; added `t` to `filteredData` memo deps; removed debug `console.log` calls.
- **`farmer/Profile.jsx` & `BuyerDashboard.jsx`:** Narrowed `Profile` effect deps to `[userId, userRole]` with `isCancelled` guard; removed `t` from `BuyerDashboard` mount effect deps and fixed error string fallback.

---

## 6. Tests Executed and Individual Results

### A. Static Verification & Safety Checks
| Test | Result | Evidence |
|---|---|---|
| Verify `silent` flag across all `src/pages/` so no mount `useEffect` passes `{ silent: true }` | **PASS** | Verified via `Select-String`; all mount calls invoke default `silent = false`, only post-action/refresh handlers pass `{ silent: true }`. |
| Verify `Button.jsx` supports `loading` prop cleanly | **PASS** | Confirmed native `loading` renders SVG spinner icon while preserving label text and disabling double-clicks. |

### B. Production Build
| Test | Result | Evidence |
|---|---|---|
| Initial `npm run build` | **FAIL** (Caught & Fixed) | Reported 1 parse error: duplicate `const contractId` in `src/components/ConsignmentTrackingModal.jsx` (also detected by Vite dev overlay in live browser test). Fixed immediately. |
| Rebuild `npm run build` after fix | **PASS** | `✓ 2558 modules transformed`, `✓ built in 40.25s`, exit code `0`. |

### C. Live Browser Regression Tests (`http://localhost:5173`)
| Route / Workflow | Result | Observed Evidence |
|---|---|---|
| `/` — Landing Page load & `EN → HI → MR → EN` language switching | **PASS** | HTTP `200`, clean render, zero console errors, zero flicker. Language switcher updated hero `<h1>` and nav labels immediately in-place across EN, HI, MR, and back to EN with `0` reloads and `0` extra network requests. |
| `/login` — Email & password typing, focus retention, slideshow transition (no submit) | **PASS** | HTTP `200`, zero console errors, zero flickering. Typed email `"test.user@example.com"` and password (`13` chars); `:focus` remained active and values stayed intact even while the left-hand slideshow transitioned from slide 1 to slide 3; `0` unexpected requests. |
| `/register` — Role switching (`Farmer`/`Buyer`/`FPO`) & typing (no submit) | **PASS** | HTTP `200`, zero console errors, zero flickering. Typed Name, Email, and Password; focus stayed active and entered values persisted across all role switches with `0` resets/requests. *(Minor layout overlap noted in Section 8.)* |
| `/price-trend-test` — Chart render & `/price/history` request count | **PASS** | HTTP `200`, rendered Groundnut / Rajkot APMC (`₹9,100 / quintal`) Recharts trend line cleanly. Issued **exact 1×** `GET /price/history` (HTTP `200`) with zero duplicates or polling loops. |
| `/markets` (unauthenticated) — Protected route redirect | **PASS** | Cleanly redirected to `/login` with zero redirect loop, zero flashing, and zero failed requests. |

---

## 7. Frontend Build Result

- **Command:** `npm --prefix "C:\SIH2026\KIRAN\Krishi_Sarthi" run build`
- **Status:** **PASS** (exit code `0`)
- **Output:** `2558 modules transformed`, `built in 40.25s`
  - `dist/index.html` (`0.86 kB`)
  - `dist/assets/index-Cot0oawK.css` (`219.16 kB`)
  - `dist/assets/index-DWzMO38d.js` (`4,380.88 kB` — existing bundle-size chunking warning only, unrelated to flickering)

---

## 8. Unresolved / Follow-Up Items

1. **Floating Language Switcher overlap on `/register` (`1280×800`)** — *Requires further investigation*: fixed bottom-right language switcher slightly overlaps the right end of footer text (`"Empowering Farmers • FPO Collectives • Institutional Buyers"`).
2. **Existing non-critical architectural observations** — *Requires further investigation*: `StrictMode` commented out in `src/main.jsx`; duplicate `LanguageSwitcher` on authenticated screens; unused `animate-in`/`animate-fadeIn` classes; `api.js` 401 redirect outside `AuthContext` state sync; large single JS bundle chunking warning. None cause the reported blinking and were intentionally not refactored.

---

## 9. Routes / Workflows Not Live-Tested (and Reasons)

Authenticated live browser interaction tests were **not executed** (`Not tested`) because no authorized test account passwords were available in this session and credentials must not be guessed, bypassed, or fabricated into production tables:

- **Reported Issue A (Live Typing):** `/buyer/requirements` — *Post New Procurement Requirement* modal (**Root cause fixed in code** via `Modal.jsx` + `BuyerRequirements.jsx`; live authenticated typing **Not tested**).
- **Reported Issue B (Live Typing):** `/offers`, `/fpo/offers`, `/buyer/my-offers` — *Counter Offer* modal (**Root cause fixed in code** via `Modal.jsx` + `Offers.jsx` + `FPOOffers.jsx` + `BuyerMyOffers.jsx`; live authenticated typing **Not tested**).
- **Other Authenticated Farmer Routes:** `/`, `/sell`, `/opportunities`, `/buyers`, `/transactions`, `/profile`, `/farmer/profile`, `/markets` (authenticated), `/support` — **Not tested** in live authenticated browser (all audited statically and fixed where issues were found).
- **Other Authenticated Buyer Routes:** `/buyer/dashboard`, `/buyer/offers`, `/buyer/contracts`, `/buyer/transactions` — **Not tested** in live authenticated browser.
- **Other Authenticated FPO Routes:** `/fpo/dashboard`, `/fpo/members`, `/fpo/lots`, `/fpo/marketplace`, `/fpo/contracts`, `/fpo/profile` — **Not tested** in live authenticated browser.
- **Authenticated Modals:** `MapTilerMapModal` drag/click, `AddressManagerModal`, `AddAddressModal`, `BuyerProfileModal`, `BuyerOfferDetailsModal`, `ConsignmentTrackingModal`, `ProduceDetailModal`, `MspAlertModal` — **Not tested** in live authenticated browser.

Once you verify the live **Buyer – Post Requirement** and **Seller – Counter Offer** modals while signed in (or provide dedicated test account credentials), any remaining interaction edge case can be checked directly in the browser.
