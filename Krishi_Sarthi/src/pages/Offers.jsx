import { useState, useMemo, useRef, useEffect } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import {
  FileText,
  MessageSquare,
  Clock,
  ArrowRight,
  ArrowDownLeft,
  ArrowUpRight,
  CheckCircle2,
  XCircle,
  Ban,
  AlertCircle,
  MapPin,
  Send,
  Search,
  RotateCcw,
  Calendar,
  Package,
  Sparkles,
  ExternalLink,
  ShieldCheck,
} from "lucide-react";
import { Card } from "../components/ui/Card";
import { StatusBadge } from "../components/ui/StatusBadge";
import { Button } from "../components/ui/Button";
import { Modal } from "../components/ui/Modal";
import { Input } from "../components/ui/Input";
import { Select } from "../components/ui/Select";
import { Badge } from "../components/ui/Badge";
import { Avatar } from "../components/ui/Avatar";
import { CropImage } from "../components/ui/CropImage";
import { EmptyState } from "../components/ui/EmptyState";
import { LoadingState } from "../components/ui/LoadingState";
import { BuyerProfileModal, resolveBuyerProfile } from "../components/BuyerProfileModal";
import { MspAlertModal } from "../components/MspAlertModal";
import { checkMspThreshold } from "../utils/mspClient";
import { animateStagger } from "../utils/animations";
import { api } from "../services/api";
import {
  translateCrop,
  translateUnit,
  translateGrade,
  translateStatus,
} from "../utils/translationHelpers";

/**
 * Calculates effective status:
 * - "accepted" | "rejected" | "negotiating" | "pending"
 */
export function getOfferEffectiveStatus(offer) {
  const rawStatus = (offer?.status || "pending").toLowerCase();
  if (rawStatus === "accepted") return "accepted";
  if (rawStatus === "rejected" || rawStatus === "cancelled") return "rejected";
  if (Number(offer?.negotiation_count || 0) > 0) return "negotiating";
  return "pending";
}

/**
 * Calculates direction:
 * - "received" (Received from Buyer: buyer counter-offer or buyer-initiated inquiry)
 * - "sent" (Sent by You: farmer's proposal awaiting response)
 */
export function getOfferDirection(offer) {
  if (
    offer?.initiator === "buyer" ||
    offer?.latest_sender_role === "buyer" ||
    offer?.direction === "received"
  ) {
    return "received";
  }
  return "sent";
}

/**
 * Validates date range against offer submission date
 */
function matchesDateFilter(dateStr, filterKey, customStart, customEnd) {
  if (!filterKey || filterKey === "all") return true;
  if (!dateStr) return false;
  const date = new Date(dateStr);
  if (isNaN(date.getTime())) return false;
  const now = new Date();

  if (filterKey === "today") {
    return (
      date.getFullYear() === now.getFullYear() &&
      date.getMonth() === now.getMonth() &&
      date.getDate() === now.getDate()
    );
  }

  if (filterKey === "7days") {
    const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
    return date >= sevenDaysAgo && date <= now;
  }

  if (filterKey === "30days") {
    const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
    return date >= thirtyDaysAgo && date <= now;
  }

  if (filterKey === "thisMonth") {
    return (
      date.getFullYear() === now.getFullYear() &&
      date.getMonth() === now.getMonth()
    );
  }

  if (filterKey === "lastMonth") {
    const lastMonth = now.getMonth() === 0 ? 11 : now.getMonth() - 1;
    const yearOfLastMonth =
      now.getMonth() === 0 ? now.getFullYear() - 1 : now.getFullYear();
    return (
      date.getFullYear() === yearOfLastMonth &&
      date.getMonth() === lastMonth
    );
  }

  if (filterKey === "custom") {
    if (!customStart && !customEnd) return true;
    const start = customStart ? new Date(customStart + "T00:00:00") : new Date(0);
    const end = customEnd
      ? new Date(customEnd + "T23:59:59")
      : new Date(8640000000000000);
    return date >= start && date <= end;
  }

  return true;
}

export function Offers() {
  const { t } = useTranslation();
  const [offers, setOffers] = useState([]);
  const [loading, setLoading] = useState(true);

  // Unified Filter & Search State
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [cropFilter, setCropFilter] = useState("all");
  const [offerTypeFilter, setOfferTypeFilter] = useState("all");
  const [dateFilter, setDateFilter] = useState("all");
  const [customStartDate, setCustomStartDate] = useState("");
  const [customEndDate, setCustomEndDate] = useState("");
  const [sortBy, setSortBy] = useState("newest");

  // Decoupled Modals State
  const [selectedBuyerForProfile, setSelectedBuyerForProfile] = useState(null);
  const [selectedOfferForDetail, setSelectedOfferForDetail] = useState(null);

  // Negotiation Modal State
  const [activeOffer, setActiveOffer] = useState(null);
  const [negotiations, setNegotiations] = useState([]);
  const [loadingNegotiations, setLoadingNegotiations] = useState(false);
  const [counterPrice, setCounterPrice] = useState("");
  const [counterQuantity, setCounterQuantity] = useState("");
  const [counterMessage, setCounterMessage] = useState("");
  const [submittingCounter, setSubmittingCounter] = useState(false);
  const [counterError, setCounterError] = useState("");

  // Bilateral Action Modals State
  const [confirmOfferModal, setConfirmOfferModal] = useState(null);
  const [confirmingOffer, setConfirmingOffer] = useState(false);
  const [dealSuccessResult, setDealSuccessResult] = useState(null);

  const [rejectOfferModal, setRejectOfferModal] = useState(null);
  const [rejectingOffer, setRejectingOffer] = useState(false);

  const [cancelOfferModal, setCancelOfferModal] = useState(null);
  const [cancellingOffer, setCancellingOffer] = useState(false);

  // MSP Advisory Alert Modal State
  const [mspAlertModal, setMspAlertModal] = useState({
    isOpen: false,
    mspData: null,
    actionType: "default",
    onProceed: null,
  });

  const containerRef = useRef(null);
  const hasAnimatedRef = useRef(false);

  const fetchOffers = async ({ silent = false } = {}) => {
    try {
      if (!silent) setLoading(true);
      const data = await api.get("/api/offers/my");
      setOffers(data?.offers || []);
    } catch (err) {
      console.error("Failed to load offers:", err);
    } finally {
      if (!silent) setLoading(false);
    }
  };

  useEffect(() => {
    fetchOffers();
  }, []);

  // Animate cards ONCE after initial load (never re-fade on search typing or filter changes)
  useEffect(() => {
    if (containerRef.current && !loading && !hasAnimatedRef.current) {
      hasAnimatedRef.current = true;
      animateStagger(containerRef.current.querySelectorAll(".offer-card-anim"), {
        delay: 0.04,
      });
    }
  }, [loading]);

  // Dynamic list of unique crops from real offer data
  const dynamicCropOptions = useMemo(() => {
    const set = new Set();
    offers.forEach((o) => {
      if (o.crop_name) set.add(o.crop_name.trim());
    });
    return Array.from(set).sort();
  }, [offers]);

  // Dynamic real counts
  const counts = useMemo(() => {
    const c = {
      all: offers.length,
      pending: 0,
      negotiating: 0,
      accepted: 0,
      rejected: 0,
      received: 0,
      sent: 0,
    };
    offers.forEach((o) => {
      const effStatus = getOfferEffectiveStatus(o);
      if (c[effStatus] !== undefined) c[effStatus] += 1;
      const dir = getOfferDirection(o);
      if (dir === "received") c.received += 1;
      else c.sent += 1;
    });
    return c;
  }, [offers]);

  // Filtering & Sorting
  const filteredAndSortedOffers = useMemo(() => {
    return offers
      .filter((o) => {
        // Search Query (Buyer Name, Crop Name, Offer ID)
        if (searchQuery.trim()) {
          const q = searchQuery.toLowerCase().trim();
          const buyerMatch = (o.buyer_name || "").toLowerCase().includes(q);
          const cropMatch = (o.crop_name || "").toLowerCase().includes(q);
          const idMatch =
            String(o.id).includes(q) || `#ks-offer-${o.id}`.toLowerCase().includes(q);
          if (!buyerMatch && !cropMatch && !idMatch) return false;
        }

        // Status Filter
        if (statusFilter !== "all") {
          const effStatus = getOfferEffectiveStatus(o);
          if (effStatus !== statusFilter) return false;
        }

        // Crop Filter
        if (cropFilter !== "all") {
          if ((o.crop_name || "").toLowerCase() !== cropFilter.toLowerCase()) {
            return false;
          }
        }

        // Offer Type Filter (Received vs Sent)
        if (offerTypeFilter !== "all") {
          const dir = getOfferDirection(o);
          if (dir !== offerTypeFilter) return false;
        }

        // Date Filter
        if (
          !matchesDateFilter(
            o.created_at,
            dateFilter,
            customStartDate,
            customEndDate
          )
        ) {
          return false;
        }

        return true;
      })
      .sort((a, b) => {
        if (sortBy === "newest") {
          return new Date(b.created_at || 0) - new Date(a.created_at || 0);
        }
        if (sortBy === "oldest") {
          return new Date(a.created_at || 0) - new Date(b.created_at || 0);
        }
        if (sortBy === "rate_high") {
          const rateA = Number(a.latest_counter_price || a.offer_price || 0);
          const rateB = Number(b.latest_counter_price || b.offer_price || 0);
          return rateB - rateA;
        }
        if (sortBy === "rate_low") {
          const rateA = Number(a.latest_counter_price || a.offer_price || 0);
          const rateB = Number(b.latest_counter_price || b.offer_price || 0);
          return rateA - rateB;
        }
        if (sortBy === "qty_high") {
          const qtyA = Number(a.latest_counter_quantity || a.quantity || 0);
          const qtyB = Number(b.latest_counter_quantity || b.quantity || 0);
          return qtyB - qtyA;
        }
        return 0;
      });
  }, [
    offers,
    searchQuery,
    statusFilter,
    cropFilter,
    offerTypeFilter,
    dateFilter,
    customStartDate,
    customEndDate,
    sortBy,
  ]);

  const hasActiveFilters =
    searchQuery.trim() !== "" ||
    statusFilter !== "all" ||
    cropFilter !== "all" ||
    offerTypeFilter !== "all" ||
    dateFilter !== "all" ||
    sortBy !== "newest";

  const handleResetFilters = () => {
    setSearchQuery("");
    setStatusFilter("all");
    setCropFilter("all");
    setOfferTypeFilter("all");
    setDateFilter("all");
    setCustomStartDate("");
    setCustomEndDate("");
    setSortBy("newest");
  };

  // Open Negotiation Modal
  const handleOpenNegotiate = async (offer) => {
    setActiveOffer(offer);
    setCounterPrice(
      offer.latest_counter_price != null
        ? String(offer.latest_counter_price)
        : offer.offer_price != null
        ? String(offer.offer_price)
        : ""
    );
    setCounterQuantity(
      offer.latest_counter_quantity != null
        ? String(offer.latest_counter_quantity)
        : offer.quantity != null
        ? String(offer.quantity)
        : ""
    );
    setCounterMessage("");
    setCounterError("");

    try {
      setLoadingNegotiations(true);
      const res = await api.get(`/api/negotiations/${offer.id}`);
      setNegotiations(res?.negotiations || []);
    } catch (err) {
      console.error("Failed to load negotiations:", err);
      setNegotiations([]);
    } finally {
      setLoadingNegotiations(false);
    }
  };

  // --- Action #2: Farmer Counter-Offer Submission with MSP Protection ---
  const executeCounterSubmit = async (confirmBelowMsp = false) => {
    if (!activeOffer) return;

    setSubmittingCounter(true);
    setCounterError("");

    try {
      await api.post("/api/negotiations", {
        offerId: activeOffer.id,
        price: Number(counterPrice),
        quantity: Number(counterQuantity),
        message: counterMessage,
        confirm_below_msp: confirmBelowMsp,
      });

      // Refresh negotiation history & offers
      const res = await api.get(`/api/negotiations/${activeOffer.id}`);
      setNegotiations(res?.negotiations || []);
      setCounterMessage("");
      setMspAlertModal((prev) => ({ ...prev, isOpen: false }));
      fetchOffers();
    } catch (err) {
      const mspWarning = err?.data?.mspWarning || err?.response?.data?.mspWarning;
      const mspData = err?.data?.mspData || err?.response?.data?.mspData;
      if (mspWarning && mspData) {
        setMspAlertModal({
          isOpen: true,
          mspData: mspData,
          actionType: "counter_offer",
          onProceed: () => executeCounterSubmit(true),
        });
      } else {
        setCounterError(err.message || "Failed to submit counter offer");
      }
    } finally {
      setSubmittingCounter(false);
    }
  };

  const handleCounterSubmit = async (e) => {
    if (e) e.preventDefault();
    if (!activeOffer) return;

    const rawPrice = String(counterPrice ?? "").trim();
    const rawQty = String(counterQuantity ?? "").trim();
    const numPrice = Number(rawPrice);
    const numQty = Number(rawQty);
    if (rawPrice === "" || !Number.isFinite(numPrice) || numPrice <= 0) {
      setCounterError("Please enter a valid positive counter rate.");
      return;
    }
    if (rawQty === "" || !Number.isFinite(numQty) || numQty <= 0) {
      setCounterError("Please enter a valid positive quantity.");
      return;
    }

    // Check MSP before submitting counter offer
    const check = await checkMspThreshold({
      crop: activeOffer.crop_name,
      price: numPrice,
      unit: activeOffer.unit || "quintal",
      grade: activeOffer.quality_grade,
    });

    if (check.isBelowMsp) {
      setMspAlertModal({
        isOpen: true,
        mspData: check.mspData,
        actionType: "counter_offer",
        onProceed: () => executeCounterSubmit(true),
      });
      return;
    }

    await executeCounterSubmit(false);
  };

  // --- Actions #1 & #3: Deal Confirmation (Offer Acceptance / Counter Acceptance) with MSP Protection ---
  const executeConfirmDeal = async (confirmBelowMsp = false) => {
    if (!confirmOfferModal) return;
    setConfirmingOffer(true);
    try {
      const res = await api.patch(`/api/offers/${confirmOfferModal.id}/status`, {
        status: "accepted",
        confirm_below_msp: confirmBelowMsp,
      });
      setDealSuccessResult({
        contractId: res?.contractId,
        crop: confirmOfferModal.crop_name,
        buyer: confirmOfferModal.buyer_name,
      });
      setMspAlertModal((prev) => ({ ...prev, isOpen: false }));
      setConfirmOfferModal(null);
      if (activeOffer?.id === confirmOfferModal.id) {
        setActiveOffer(null);
      }
      await fetchOffers({ silent: true });
    } catch (err) {
      const mspWarning = err?.data?.mspWarning || err?.response?.data?.mspWarning;
      const mspData = err?.data?.mspData || err?.response?.data?.mspData;
      if (mspWarning && mspData) {
        const actionType = confirmOfferModal.latest_counter_price ? "accept_counter" : "accept_offer";
        setMspAlertModal({
          isOpen: true,
          mspData: mspData,
          actionType,
          onProceed: () => executeConfirmDeal(true),
        });
      } else {
        alert(err.message || "Failed to confirm deal");
      }
    } finally {
      setConfirmingOffer(false);
    }
  };

  const handleConfirmDealSubmit = async () => {
    if (!confirmOfferModal) return;

    const dealPrice = Number(confirmOfferModal.latest_counter_price || confirmOfferModal.offer_price);
    const actionType = confirmOfferModal.latest_counter_price ? "accept_counter" : "accept_offer";

    // Check MSP before confirming deal
    const check = await checkMspThreshold({
      crop: confirmOfferModal.crop_name,
      price: dealPrice,
      unit: confirmOfferModal.unit || "quintal",
      grade: confirmOfferModal.quality_grade,
    });

    if (check.isBelowMsp) {
      setMspAlertModal({
        isOpen: true,
        mspData: check.mspData,
        actionType,
        onProceed: () => executeConfirmDeal(true),
      });
      return;
    }

    await executeConfirmDeal(false);
  };

  const handleRejectDealSubmit = async () => {
    if (!rejectOfferModal) return;
    setRejectingOffer(true);
    try {
      await api.patch(`/api/offers/${rejectOfferModal.id}/status`, {
        status: "rejected",
      });
      setRejectOfferModal(null);
      if (activeOffer?.id === rejectOfferModal.id) {
        setActiveOffer(null);
      }
      await fetchOffers({ silent: true });
    } catch (err) {
      alert(err.message || "Failed to reject offer");
    } finally {
      setRejectingOffer(false);
    }
  };

  const handleCancelOfferSubmit = async () => {
    if (!cancelOfferModal) return;
    setCancellingOffer(true);
    try {
      await api.patch(`/api/offers/${cancelOfferModal.id}/status`, {
        status: "cancelled",
      });
      setCancelOfferModal(null);
      if (activeOffer?.id === cancelOfferModal.id) {
        setActiveOffer(null);
      }
      await fetchOffers({ silent: true });
    } catch (err) {
      alert(err.message || "Failed to cancel offer");
    } finally {
      setCancellingOffer(false);
    }
  };

  return (
    <div ref={containerRef} className="space-y-6 sm:space-y-8">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <h1 className="text-2xl sm:text-3xl font-bold text-gray-900 tracking-tight">
              {t("offers.title")}
            </h1>
            <Badge variant="emerald" dot>
              {t("offers.commercialHub")}
            </Badge>
          </div>
          <p className="mt-1 text-xs sm:text-sm text-gray-500">
            {t("offers.subtitle")}
          </p>
        </div>

        <Link to="/buyers">
          <Button size="sm" variant="primary" icon={ArrowRight}>
            {t("offers.findMatchBuyers")}
          </Button>
        </Link>
      </div>

      {/* Prominent Quick-Stats Bar */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="bg-white p-3.5 rounded-xl border border-gray-200/90 shadow-2xs space-y-0.5">
          <span className="text-[11px] font-semibold text-gray-500 uppercase tracking-wider block">
            {t("offers.totalOffers")}
          </span>
          <p className="text-2xl font-black text-gray-900">{counts.all}</p>
        </div>

        <div className="bg-white p-3.5 rounded-xl border border-blue-200/80 shadow-2xs space-y-0.5">
          <span className="text-[11px] font-semibold text-blue-700 uppercase tracking-wider block">
            {t("offers.fromBuyers")}
          </span>
          <p className="text-2xl font-black text-blue-700">{counts.received}</p>
        </div>

        <div className="bg-white p-3.5 rounded-xl border border-amber-200/80 shadow-2xs space-y-0.5">
          <span className="text-[11px] font-semibold text-amber-700 uppercase tracking-wider block">
            {t("offers.negotiatingActive")}
          </span>
          <p className="text-2xl font-black text-amber-700">
            {counts.negotiating + counts.pending}
          </p>
        </div>

        <div className="bg-white p-3.5 rounded-xl border border-emerald-200/80 shadow-2xs space-y-0.5">
          <span className="text-[11px] font-semibold text-emerald-700 uppercase tracking-wider block">
            {t("offers.acceptedDeals")}
          </span>
          <p className="text-2xl font-black text-emerald-700">{counts.accepted}</p>
        </div>
      </div>

      {/* Unified Search + Filter System (Replaces old static tabs) */}
      <Card className="p-4 sm:p-5 border-gray-200/90 shadow-2xs space-y-4">
        {/* Search Bar */}
        <div className="relative">
          <Search
            size={18}
            className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none"
          />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={t("offers.searchPlaceholder")}
            className="w-full pl-10 pr-4 py-2.5 bg-gray-50/70 border border-gray-200 rounded-xl text-xs sm:text-sm font-medium text-gray-900 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:bg-white transition-all"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery("")}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 text-xs font-semibold px-1.5 py-0.5 rounded cursor-pointer"
            >
              {t("common.clear")}
            </button>
          )}
        </div>

        {/* 5 Dropdown Filters Row */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5 sm:gap-3">
          {/* Status Filter */}
          <div>
            <label className="block text-[11px] font-semibold text-gray-500 mb-1 uppercase tracking-wider">
              {t("offers.status")}
            </label>
            <Select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              options={[
                { value: "all", label: `${t("offers.allStatuses")} (${counts.all})` },
                { value: "pending", label: `${t("statuses.pending")} (${counts.pending})` },
                { value: "negotiating", label: `${t("statuses.negotiating")} (${counts.negotiating})` },
                { value: "accepted", label: `${t("statuses.accepted")} (${counts.accepted})` },
                { value: "rejected", label: `${t("statuses.rejected")} (${counts.rejected})` },
              ]}
              className="text-xs"
            />
          </div>

          {/* Crop Filter */}
          <div>
            <label className="block text-[11px] font-semibold text-gray-500 mb-1 uppercase tracking-wider">
              {t("offers.filterCrop")}
            </label>
            <Select
              value={cropFilter}
              onChange={(e) => setCropFilter(e.target.value)}
              options={[
                { value: "all", label: t("offers.allCrops") },
                ...dynamicCropOptions.map((c) => ({ value: c, label: translateCrop(c, t) })),
              ]}
              className="text-xs"
            />
          </div>

          {/* Offer Type Filter (Direction) */}
          <div>
            <label className="block text-[11px] font-semibold text-gray-500 mb-1 uppercase tracking-wider">
              {t("offers.offerType")}
            </label>
            <Select
              value={offerTypeFilter}
              onChange={(e) => setOfferTypeFilter(e.target.value)}
              options={[
                { value: "all", label: `${t("offers.allTypes")} (${counts.all})` },
                { value: "received", label: `${t("offers.fromBuyersType")} (${counts.received})` },
                { value: "sent", label: `${t("offers.sentByYouType")} (${counts.sent})` },
              ]}
              className="text-xs"
            />
          </div>

          {/* Date Filter */}
          <div>
            <label className="block text-[11px] font-semibold text-gray-500 mb-1 uppercase tracking-wider">
              {t("offers.dateRange")}
            </label>
            <Select
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value)}
              options={[
                { value: "all", label: t("offers.allDates") },
                { value: "today", label: t("offers.today") },
                { value: "7days", label: t("offers.last7Days") },
                { value: "30days", label: t("offers.last30Days") },
                { value: "thisMonth", label: t("offers.thisMonth") },
                { value: "lastMonth", label: t("offers.lastMonth") },
                { value: "custom", label: t("offers.customRange") },
              ]}
              className="text-xs"
            />
          </div>

          {/* Sort Filter */}
          <div>
            <label className="block text-[11px] font-semibold text-gray-500 mb-1 uppercase tracking-wider">
              {t("offers.sortBy")}
            </label>
            <Select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              options={[
                { value: "newest", label: t("offers.newest") },
                { value: "oldest", label: t("offers.oldest") },
                { value: "rate_high", label: t("offers.priceHigh") },
                { value: "rate_low", label: t("offers.priceLow") },
                { value: "qty_high", label: t("offers.qtyHigh") },
              ]}
              className="text-xs"
            />
          </div>
        </div>

        {/* Custom Date Pickers (Conditional) */}
        {dateFilter === "custom" && (
          <div className="flex items-center gap-3 p-3 bg-gray-50 rounded-xl border border-gray-200 flex-wrap">
            <span className="text-xs font-semibold text-gray-700 flex items-center gap-1">
              <Calendar size={13} className="text-emerald-600" /> {t("offers.dateRange")}:
            </span>
            <div className="flex items-center gap-2">
              <input
                type="date"
                value={customStartDate}
                onChange={(e) => setCustomStartDate(e.target.value)}
                className="text-xs p-1.5 bg-white border border-gray-300 rounded-lg text-gray-800"
              />
              <span className="text-xs text-gray-400">-</span>
              <input
                type="date"
                value={customEndDate}
                onChange={(e) => setCustomEndDate(e.target.value)}
                className="text-xs p-1.5 bg-white border border-gray-300 rounded-lg text-gray-800"
              />
            </div>
          </div>
        )}

        {/* Active Filter State Summary & Reset */}
        <div className="flex items-center justify-between text-xs text-gray-500 pt-1 border-t border-gray-100 flex-wrap gap-2">
          <span>
            {t("common.showing", "Showing")} <strong>{filteredAndSortedOffers.length}</strong> /{" "}
            <strong>{offers.length}</strong>
          </span>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={handleResetFilters}
              className="text-emerald-700 hover:text-emerald-800 font-semibold flex items-center gap-1 cursor-pointer hover:underline"
            >
              <RotateCcw size={13} />
              {t("offers.resetFilters")}
            </button>
          )}
        </div>
      </Card>

      {/* Offers Grid: EXACTLY 2 per row on Desktop (lg:grid-cols-2) and 1 on Mobile */}
      {loading ? (
        <div className="min-h-[35vh] flex items-center justify-center">
          <LoadingState message={t("common.loading")} />
        </div>
      ) : filteredAndSortedOffers.length === 0 ? (
        <EmptyState
          title={t("offers.noOffersFound")}
          description={
            hasActiveFilters
              ? t("offers.noOffersDesc")
              : t("offers.noOffersDesc")
          }
          icon={FileText}
          action={
            hasActiveFilters ? (
              <Button size="sm" variant="outline" onClick={handleResetFilters}>
                {t("offers.resetFilters")}
              </Button>
            ) : (
              <Link to="/buyers">
                <Button size="sm" variant="primary">
                  {t("offers.findMatchBuyers")}
                </Button>
              </Link>
            )
          }
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 sm:gap-6">
          {filteredAndSortedOffers.map((o) => {
            const effStatus = getOfferEffectiveStatus(o);
            const direction = getOfferDirection(o);
            const isReceived = direction === "received";
            const isAccepted = effStatus === "accepted";
            const isNegotiating = effStatus === "negotiating";

            // Resolve buyer profile using real KIRAN buyer metadata & avatar resolver
            const buyerProfile = resolveBuyerProfile({
              buyer_id: o.buyer_id,
              id: o.buyer_id || o.id,
              buyer_name: o.buyer_name,
              location: o.location,
            });

            // Effective rate and volume (factoring latest negotiation counter if active)
            const activeRate = Number(
              o.latest_counter_price || o.offer_price || 0
            );
            const activeQty = Number(
              o.latest_counter_quantity || o.quantity || 0
            );
            const totalValue = Math.round(
              activeRate * (o.unit === "quintal" ? activeQty : activeQty / 100)
            );

            return (
              <Card
                key={o.id}
                className="offer-card-anim border-gray-200/90 hover:border-emerald-300 p-5 space-y-4 transition-all shadow-2xs flex flex-col justify-between"
              >
                <div className="space-y-4">
                  {/* Card Top Header: Direction Badge + Offer ID + Status Badge */}
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="flex items-center gap-2 flex-wrap">
                      {isReceived ? (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-bold bg-blue-50 text-blue-800 border border-blue-200 shadow-2xs">
                          <ArrowDownLeft size={13} className="text-blue-600" />
                          {t("offers.fromBuyersType")}
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-50 text-emerald-800 border border-emerald-200 shadow-2xs">
                          <ArrowUpRight size={13} className="text-emerald-600" />
                          {t("offers.sentByYouType")}
                        </span>
                      )}

                      <span className="text-xs font-mono font-bold text-gray-500 bg-gray-100 px-2 py-0.5 rounded">
                        #KS-OFFER-{o.id}
                      </span>
                    </div>

                    <StatusBadge
                      status={
                        isNegotiating
                          ? "Negotiating"
                          : o.status
                          ? o.status.toUpperCase()
                          : "PENDING"
                      }
                    />
                  </div>

                  {/* BUYER IDENTITY ROW (Decoupled: Clicking Buyer Avatar or Name opens ONLY BuyerProfileModal) */}
                  <div className="flex items-center justify-between p-3 rounded-xl bg-gray-50/90 border border-gray-200/80">
                    <div className="flex items-center gap-3 min-w-0">
                      {/* Buyer Profile Avatar (Clickable) */}
                      <div
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedBuyerForProfile(o);
                        }}
                        className="cursor-pointer shrink-0"
                        title={buyerProfile.name}
                      >
                        <Avatar
                          name={buyerProfile.name}
                          src={buyerProfile.avatar}
                          role="buyer"
                          size="lg"
                          ring
                          className="ring-blue-500/20 shadow-2xs hover:scale-105 transition-transform"
                        />
                      </div>

                      {/* Buyer Name & Location (Clickable) */}
                      <div className="min-w-0">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedBuyerForProfile(o);
                          }}
                          className="text-left font-bold text-gray-900 hover:text-emerald-700 text-base sm:text-lg truncate block hover:underline cursor-pointer leading-snug"
                        >
                          {buyerProfile.name}
                        </button>

                        <p className="text-xs text-gray-500 flex items-center gap-1 mt-0.5 truncate">
                          <MapPin size={12} className="text-emerald-600 shrink-0" />
                          <span className="truncate">
                            {buyerProfile.location || t("common.location")}
                          </span>
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedBuyerForProfile(o);
                      }}
                      className="text-[11px] font-semibold text-emerald-700 hover:text-emerald-800 bg-white px-2.5 py-1 rounded-lg border border-gray-200 shadow-2xs hover:bg-emerald-50 shrink-0 cursor-pointer hidden sm:inline-block"
                    >
                      {t("buyers.viewProfile")} →
                    </button>
                  </div>

                  {/* CROP & COMMERCIAL TERMS BOX (Decoupled: Clicking opens ONLY OfferDetailModal) */}
                  <div
                    onClick={(e) => {
                      e.stopPropagation();
                      setSelectedOfferForDetail(o);
                    }}
                    className="bg-white hover:bg-emerald-50/20 border border-gray-200 hover:border-emerald-300 rounded-xl p-3.5 sm:p-4 transition-all cursor-pointer space-y-3 shadow-2xs"
                  >
                    <div className="flex items-start justify-between gap-3 flex-wrap">
                      {/* Real Natural Crop Photograph + Commodity Info */}
                      <div className="flex items-center gap-3">
                        <CropImage
                          crop={o.crop_name}
                          size="card"
                          className="rounded-xl shadow-xs shrink-0 border border-gray-200"
                        />
                        <div>
                          <span className="text-[10px] uppercase font-bold text-gray-400 tracking-wider block">
                            {t("market.commodity")} & {t("common.grade")}
                          </span>
                          <h4 className="font-extrabold text-gray-900 text-base sm:text-lg leading-snug">
                            {translateCrop(o.crop_name, t)}
                          </h4>
                          <span className="inline-block text-[11px] font-semibold text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded mt-0.5">
                            {translateGrade(o.quality_grade, t)}
                          </span>
                        </div>
                      </div>

                      {/* Offered Rate Banner */}
                      <div className="text-right">
                        <span className="text-[10px] uppercase font-bold text-gray-400 tracking-wider block">
                          {isNegotiating ? t("offers.activeCounter") : t("offers.offered_price")}
                        </span>
                        <div className="flex items-baseline justify-end gap-1 mt-0.5">
                          <span className="text-2xl sm:text-3xl font-black text-emerald-700">
                            ₹{activeRate.toLocaleString()}
                          </span>
                          <span className="text-xs font-semibold text-gray-500">
                            / {translateUnit(o.unit, t)}
                          </span>
                        </div>
                        {o.max_price && (
                          <span className="text-[11px] text-gray-400 block mt-0.5">
                            {t("buyers.ceilingRate")}: ₹{Number(o.max_price).toLocaleString()}
                          </span>
                        )}
                      </div>
                    </div>

                    {/* 3-Box Supply Volume & Total Value Grid */}
                    <div className="grid grid-cols-3 gap-2 pt-2 border-t border-gray-100 text-xs">
                      <div>
                        <span className="text-gray-400 block text-[10px] uppercase font-semibold">
                          {t("offers.counterQuantity")}
                        </span>
                        <span className="font-bold text-gray-900 text-sm mt-0.5 block">
                          {activeQty} {translateUnit(o.unit, t)}
                        </span>
                      </div>

                      <div>
                        <span className="text-gray-400 block text-[10px] uppercase font-semibold">
                          {t("dashboard.total_value")}
                        </span>
                        <span className="font-bold text-emerald-700 text-sm mt-0.5 block">
                          ₹{totalValue.toLocaleString()}
                        </span>
                      </div>

                      <div>
                        <span className="text-gray-400 block text-[10px] uppercase font-semibold">
                          {t("common.date")}
                        </span>
                        <span className="font-semibold text-gray-700 flex items-center gap-1 mt-1">
                          <Clock size={12} className="text-gray-400 shrink-0" />
                          <span className="truncate">
                            {o.created_at
                              ? new Date(o.created_at).toLocaleDateString()
                              : "Recent"}
                          </span>
                        </span>
                      </div>
                    </div>

                    {/* Note / Latest Negotiation Callout */}
                    {o.latest_counter_message ? (
                      <div className="p-2.5 rounded-lg bg-amber-50/70 border border-amber-200 text-xs space-y-0.5">
                        <span className="font-bold text-amber-900 flex items-center gap-1">
                          <MessageSquare size={12} className="text-amber-700" />
                          {t("offers.activeCounter")}:
                        </span>
                        <p className="text-amber-800 italic">
                          "{o.latest_counter_message}"
                        </p>
                      </div>
                    ) : o.message ? (
                      <div className="p-2.5 rounded-lg bg-gray-50 border border-gray-200 text-xs space-y-0.5">
                        <span className="font-semibold text-gray-700">{t("offers.counterMessage")}:</span>
                        <p className="text-gray-600 truncate">{o.message}</p>
                      </div>
                    ) : null}
                  </div>
                </div>

                {/* CARD FOOTER ACTIONS */}
                <div className="pt-3 border-t border-gray-100 flex items-center justify-between flex-wrap gap-2">
                  {/* Left: View Details button (Opens OfferDetailModal) */}
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setSelectedOfferForDetail(o);
                    }}
                    className="text-xs font-semibold text-gray-600 hover:text-emerald-700 flex items-center gap-1 hover:underline cursor-pointer"
                  >
                    {t("common.details")} →
                  </button>

                  {/* Right Action Controls */}
                  <div className="flex items-center gap-2 flex-wrap">
                    {isAccepted ? (
                      <Link to="/transactions">
                        <Button size="sm" variant="primary" icon={ArrowRight}>
                          {t("dashboard.goToTransactions")}
                        </Button>
                      </Link>
                    ) : effStatus === "rejected" ? (
                      <span className="text-xs font-semibold text-gray-400 italic">
                        {t("statuses.rejected", "Rejected")}
                      </span>
                    ) : effStatus === "cancelled" ? (
                      <span className="text-xs font-semibold text-gray-400 italic">
                        Cancelled
                      </span>
                    ) : isReceived ? (
                      // RECEIVED COUNTER FROM BUYER (Farmer can Accept, Counter, or Reject)
                      <>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={(e) => {
                            e.stopPropagation();
                            setRejectOfferModal(o);
                          }}
                          className="text-red-700 border-red-200 hover:bg-red-50 text-xs"
                        >
                          {t("common.reject", "Reject")}
                        </Button>

                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleOpenNegotiate(o);
                          }}
                          icon={MessageSquare}
                          className="text-xs"
                        >
                          {t("offers.counterOffer")}
                        </Button>

                        <Button
                          size="sm"
                          variant="primary"
                          icon={CheckCircle2}
                          onClick={(e) => {
                            e.stopPropagation();
                            setConfirmOfferModal(o);
                          }}
                          className="text-xs bg-emerald-600 hover:bg-emerald-700 text-white"
                        >
                          Confirm Deal
                        </Button>
                      </>
                    ) : (
                      // SENT BY FARMER (Awaiting Buyer response, Farmer can Cancel or Counter/View)
                      <>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={(e) => {
                            e.stopPropagation();
                            setCancelOfferModal(o);
                          }}
                          className="text-gray-600 border-gray-200 hover:bg-gray-100 text-xs"
                        >
                          Cancel Offer
                        </Button>

                        <Button
                          size="sm"
                          variant={isNegotiating ? "primary" : "secondary"}
                          onClick={(e) => {
                            e.stopPropagation();
                            handleOpenNegotiate(o);
                          }}
                          icon={MessageSquare}
                          className="text-xs"
                        >
                          {isNegotiating
                            ? t("offers.viewNegotiation")
                            : t("offers.counterOffer")}
                        </Button>
                      </>
                    )}
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* MODAL 1: BUYER PROFILE MODAL (Opened strictly by clicking buyer avatar/name) */}
      {selectedBuyerForProfile && (
        <BuyerProfileModal
          isOpen={Boolean(selectedBuyerForProfile)}
          onClose={() => setSelectedBuyerForProfile(null)}
          requirement={{
            buyer_id: selectedBuyerForProfile.buyer_id,
            id: selectedBuyerForProfile.buyer_id || selectedBuyerForProfile.id,
            buyer_name: selectedBuyerForProfile.buyer_name,
            location: selectedBuyerForProfile.location,
            crop_name: selectedBuyerForProfile.crop_name,
          }}
        />
      )}

      {/* MODAL 2: OFFER / CROP / TRANSACTION DETAILS MODAL (Opened strictly by clicking crop/offer section) */}
      {selectedOfferForDetail && (
        <Modal
          isOpen={Boolean(selectedOfferForDetail)}
          onClose={() => setSelectedOfferForDetail(null)}
          title={`${translateCrop(selectedOfferForDetail.crop_name, t)} — ${t("common.details")}`}
          subtitle={`#KS-OFFER-${selectedOfferForDetail.id} • ${
            getOfferDirection(selectedOfferForDetail) === "received"
              ? t("offers.fromBuyersType")
              : t("offers.sentByYouType")
          }`}
          maxWidth="max-w-xl"
        >
          <div className="space-y-5">
            {/* Top Crop & Status Banner */}
            <div className="flex items-center justify-between p-4 bg-gradient-to-r from-emerald-50 via-white to-blue-50 rounded-2xl border border-gray-200">
              <div className="flex items-center gap-3.5 min-w-0">
                <CropImage
                  crop={selectedOfferForDetail.crop_name}
                  size="lot"
                  className="rounded-xl shadow-xs shrink-0 border border-emerald-200"
                />
                <div className="min-w-0">
                  <span className="text-[10px] uppercase font-bold text-gray-400 tracking-wider block">
                    {t("market.commodity")}
                  </span>
                  <h3 className="font-extrabold text-gray-900 text-lg sm:text-xl truncate">
                    {translateCrop(selectedOfferForDetail.crop_name, t)}
                  </h3>
                  <span className="inline-block text-xs font-semibold text-emerald-800 bg-emerald-100 px-2 py-0.5 rounded mt-0.5">
                    {translateGrade(selectedOfferForDetail.quality_grade, t)}
                  </span>
                </div>
              </div>

              <div className="text-right shrink-0">
                <StatusBadge
                  status={
                    getOfferEffectiveStatus(selectedOfferForDetail) ===
                    "negotiating"
                      ? "Negotiating"
                      : selectedOfferForDetail.status
                      ? selectedOfferForDetail.status.toUpperCase()
                      : "PENDING"
                  }
                />
              </div>
            </div>

            {/* Commercial Terms Breakdown */}
            <div className="bg-gray-50/90 rounded-xl p-4 border border-gray-200 space-y-3 text-xs sm:text-sm">
              <h4 className="font-bold text-gray-800 uppercase tracking-wider text-xs">
                {t("offers.dealAccepted")}
              </h4>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <span className="text-gray-400 block text-xs">{t("offers.offered_price")}:</span>
                  <span className="font-black text-emerald-700 text-lg block mt-0.5">
                    ₹{Number(selectedOfferForDetail.offer_price).toLocaleString()} /{" "}
                    {translateUnit(selectedOfferForDetail.unit, t)}
                  </span>
                </div>

                <div>
                  <span className="text-gray-400 block text-xs">{t("offers.counterQuantity")}:</span>
                  <span className="font-bold text-gray-900 text-lg block mt-0.5">
                    {Number(selectedOfferForDetail.quantity).toLocaleString()}{" "}
                    {translateUnit(selectedOfferForDetail.unit, t)}
                  </span>
                </div>

                <div>
                  <span className="text-gray-400 block text-xs">{t("dashboard.total_value")}:</span>
                  <span className="font-extrabold text-emerald-700 text-base block mt-0.5">
                    ₹{(
                      Number(selectedOfferForDetail.offer_price) *
                      (selectedOfferForDetail.unit === "quintal"
                        ? Number(selectedOfferForDetail.quantity)
                        : Number(selectedOfferForDetail.quantity) / 100)
                    ).toLocaleString()}
                  </span>
                </div>

                <div>
                  <span className="text-gray-400 block text-xs">{t("buyers.ceilingRate")}:</span>
                  <span className="font-semibold text-gray-800 text-base block mt-0.5">
                    {selectedOfferForDetail.max_price
                      ? `₹${Number(selectedOfferForDetail.max_price).toLocaleString()} / ${translateUnit(selectedOfferForDetail.unit, t)}`
                      : "-"}
                  </span>
                </div>
              </div>

              <div className="pt-2 border-t border-gray-200/80 space-y-1.5 text-xs text-gray-600">
                <div className="flex justify-between">
                  <span className="text-gray-400">{t("buyers.transitCorridor")}:</span>
                  <span className="font-semibold text-gray-800">
                    {selectedOfferForDetail.location || t("common.location")}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-400">{t("common.date")}:</span>
                  <span className="font-semibold text-gray-800">
                    {selectedOfferForDetail.created_at
                      ? new Date(selectedOfferForDetail.created_at).toLocaleString()
                      : "Recent"}
                  </span>
                </div>
              </div>
            </div>

            {/* Proposal Note */}
            {selectedOfferForDetail.message && (
              <div className="p-3 bg-emerald-50/50 rounded-xl border border-emerald-100 text-xs">
                <span className="font-bold text-emerald-900 block mb-0.5">
                  {t("offers.counterMessage")}:
                </span>
                <p className="text-gray-700">{selectedOfferForDetail.message}</p>
              </div>
            )}

            {/* Completed Deal Notice */}
            {selectedOfferForDetail.status === "accepted" && (
              <div className="p-3.5 bg-emerald-50 rounded-xl border border-emerald-200 text-xs space-y-2">
                <div className="flex items-center gap-1.5 font-bold text-emerald-800">
                  <CheckCircle2 size={16} className="text-emerald-600" />
                  <span>{t("offers.dealAccepted")}</span>
                </div>
                <p className="text-emerald-700">
                  {t("transactions.subtitle")}
                </p>
                <Link to="/transactions" className="inline-block pt-1">
                  <Button size="xs" variant="primary" icon={ExternalLink}>
                    {t("dashboard.goToTransactions")}
                  </Button>
                </Link>
              </div>
            )}

            {/* Modal Controls */}
            <div className="flex items-center justify-between pt-2 border-t border-gray-100">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setSelectedOfferForDetail(null)}
              >
                {t("common.close")}
              </Button>

              <Button
                variant="secondary"
                size="sm"
                icon={MessageSquare}
                onClick={() => {
                  const target = selectedOfferForDetail;
                  setSelectedOfferForDetail(null);
                  handleOpenNegotiate(target);
                }}
              >
                {t("offers.viewNegotiation")}
              </Button>
            </div>
          </div>
        </Modal>
      )}

      {/* MODAL 3: NEGOTIATION THREAD & COUNTER-OFFER MODAL */}
      {activeOffer && (
        <Modal
          isOpen={!!activeOffer}
          onClose={() => setActiveOffer(null)}
          title={`${t("offers.negotiationHistory")}: #KS-OFFER-${activeOffer.id}`}
          subtitle={`${activeOffer.buyer_name || t("common.buyer")} • ${translateCrop(activeOffer.crop_name, t)}`}
        >
          <div className="space-y-4">
            {/* Commodity Summary Card */}
            <div className="flex items-center gap-3 p-3 bg-gray-50 rounded-xl border border-gray-200">
              <CropImage
                crop={activeOffer.crop_name}
                size="card"
                className="rounded-xl shadow-xs shrink-0 border border-gray-200"
              />
              <div className="min-w-0">
                <span className="text-[10px] uppercase font-bold text-gray-400 tracking-wider block">
                  {t("market.commodity")}
                </span>
                <p className="font-bold text-gray-900 text-sm truncate">
                  {translateCrop(activeOffer.crop_name, t)}
                </p>
                <span className="text-xs text-emerald-700 font-semibold">
                  {t("offers.offered_price")}: ₹{activeOffer.latest_counter_price || activeOffer.offer_price}/{translateUnit(activeOffer.unit, t)} • {t("common.quantity")}: {activeOffer.latest_counter_quantity || activeOffer.quantity} {translateUnit(activeOffer.unit, t)}
                </span>
              </div>
            </div>

            {/* Negotiation History Stream */}
            <div className="max-h-60 overflow-y-auto space-y-3 p-1">
              {loadingNegotiations ? (
                <div className="py-4">
                  <LoadingState message={t("common.loading")} />
                </div>
              ) : negotiations.length === 0 ? (
                <div className="p-4 bg-gray-50 rounded-xl text-center text-xs text-gray-500">
                  {t("offers.waitingBuyer")}
                </div>
              ) : (
                negotiations.map((n) => (
                  <div
                    key={n.id}
                    className={`p-3 rounded-xl border text-xs sm:text-sm ${
                      n.sender_role === "farmer"
                        ? "bg-emerald-50/70 border-emerald-200 ml-4"
                        : "bg-blue-50/70 border-blue-200 mr-4"
                    }`}
                  >
                    <div className="flex items-center justify-between font-semibold mb-1">
                      <span
                        className={
                          n.sender_role === "farmer"
                            ? "text-emerald-800"
                            : "text-blue-800"
                        }
                      >
                        {n.sender_role === "farmer"
                          ? `🌾 ${t("common.farmer")}`
                          : `🏢 ${activeOffer.buyer_name || t("common.buyer")}`}
                      </span>
                      <span className="text-[11px] text-gray-500">
                        {n.created_at
                          ? new Date(n.created_at).toLocaleTimeString([], {
                              hour: "2-digit",
                              minute: "2-digit",
                            })
                          : ""}
                      </span>
                    </div>

                    <div className="font-bold text-gray-900 mb-1">
                      {t("offers.offered_price")}: ₹{n.price} / {translateUnit(activeOffer.unit, t)} • {t("common.quantity")}: {n.quantity} {translateUnit(activeOffer.unit, t)}
                    </div>

                    {n.message && <p className="text-gray-700">{n.message}</p>}
                  </div>
                ))
              )}
            </div>

            {/* If buyer countered, allow Farmer to immediately accept */}
            {activeOffer.status === "pending" && getOfferDirection(activeOffer) === "received" && (
              <div className="p-3 bg-emerald-50 rounded-xl border border-emerald-200 flex items-center justify-between gap-3 flex-wrap">
                <div className="text-xs">
                  <span className="font-bold text-emerald-900 block">Buyer Counter-Offer</span>
                  <p className="text-emerald-700">
                    Accept ₹{activeOffer.latest_counter_price || activeOffer.offer_price} / {translateUnit(activeOffer.unit, t)} ({activeOffer.latest_counter_quantity || activeOffer.quantity} {translateUnit(activeOffer.unit, t)}) to confirm deal now.
                  </p>
                </div>
                <Button
                  size="xs"
                  variant="primary"
                  icon={CheckCircle2}
                  onClick={() => setConfirmOfferModal(activeOffer)}
                  className="bg-emerald-600 hover:bg-emerald-700 text-white"
                >
                  Confirm Deal
                </Button>
              </div>
            )}

            {/* Counter-Offer Form (Available when pending/negotiating) */}
            {activeOffer.status === "pending" && (
              <form
                onSubmit={handleCounterSubmit}
                className="pt-3 border-t border-gray-200 space-y-3"
              >
                <h4 className="text-xs font-bold text-gray-800 uppercase tracking-wider">
                  {t("offers.submitCounter")}
                </h4>

                {counterError && (
                  <div className="p-2.5 rounded-lg bg-red-50 text-xs text-red-700 flex items-center gap-2">
                    <AlertCircle size={15} />
                    <span>{counterError}</span>
                  </div>
                )}

                <div className="grid grid-cols-2 gap-3">
                  <Input
                    label={`${t("offers.yourCounterRate")} (₹)`}
                    type="number"
                    required
                    value={counterPrice}
                    onChange={(e) => setCounterPrice(e.target.value)}
                  />

                  <Input
                    label={`${t("offers.counterQuantity")} (${translateUnit(activeOffer.unit, t)})`}
                    type="number"
                    required
                    value={counterQuantity}
                    onChange={(e) => setCounterQuantity(e.target.value)}
                  />
                </div>

                <div>
                  <Input
                    label={t("offers.counterMessage")}
                    placeholder={t("offers.counterPlaceholder")}
                    value={counterMessage}
                    onChange={(e) => setCounterMessage(e.target.value)}
                  />
                </div>

                <div className="flex justify-end gap-2 pt-1">
                  <Button
                    variant="outline"
                    type="button"
                    onClick={() => setActiveOffer(null)}
                  >
                    {t("common.close")}
                  </Button>
                  <Button
                    type="submit"
                    variant="primary"
                    loading={submittingCounter}
                    icon={Send}
                  >
                    {t("offers.submitCounter")}
                  </Button>
                </div>
              </form>
            )}
          </div>
        </Modal>
      )}

      {/* MODAL 4: CONFIRM DEAL MODAL (Farmer accepts buyer's counter) */}
      {confirmOfferModal && (
        <Modal
          isOpen={Boolean(confirmOfferModal)}
          onClose={() => setConfirmOfferModal(null)}
          title="Confirm Deal & Accept Buyer Offer"
          subtitle={`#KS-OFFER-${confirmOfferModal.id} • ${translateCrop(
            confirmOfferModal.crop_name,
            t
          )}`}
          maxWidth="max-w-lg"
        >
          <div className="space-y-4">
            <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 space-y-3">
              <div className="flex items-center gap-2 text-emerald-900 font-bold text-sm">
                <CheckCircle2 size={18} className="text-emerald-600" />
                <span>Agreed Commercial Terms</span>
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs">
                <div>
                  <span className="text-emerald-700 block">Buyer Name:</span>
                  <span className="font-bold text-gray-900 text-sm">
                    {confirmOfferModal.buyer_name}
                  </span>
                </div>

                <div>
                  <span className="text-emerald-700 block">Commodity:</span>
                  <span className="font-bold text-gray-900 text-sm">
                    {translateCrop(confirmOfferModal.crop_name, t)} ({translateGrade(confirmOfferModal.quality_grade, t)})
                  </span>
                </div>

                <div>
                  <span className="text-emerald-700 block">Agreed Rate:</span>
                  <span className="font-extrabold text-emerald-800 text-base">
                    ₹{confirmOfferModal.latest_counter_price || confirmOfferModal.offer_price} / {translateUnit(confirmOfferModal.unit, t)}
                  </span>
                </div>

                <div>
                  <span className="text-emerald-700 block">Agreed Quantity:</span>
                  <span className="font-bold text-gray-900 text-base">
                    {confirmOfferModal.latest_counter_quantity || confirmOfferModal.quantity} {translateUnit(confirmOfferModal.unit, t)}
                  </span>
                </div>

                <div className="col-span-2 pt-2 border-t border-emerald-200 flex items-center justify-between">
                  <span className="text-emerald-900 font-bold">Total Contract Value:</span>
                  <span className="font-black text-emerald-800 text-lg">
                    ₹{(
                      Number(confirmOfferModal.latest_counter_price || confirmOfferModal.offer_price) *
                      (confirmOfferModal.unit === "quintal"
                        ? Number(confirmOfferModal.latest_counter_quantity || confirmOfferModal.quantity)
                        : Number(confirmOfferModal.latest_counter_quantity || confirmOfferModal.quantity) / 100)
                    ).toLocaleString()}
                  </span>
                </div>
              </div>
            </div>

            <p className="text-xs text-gray-500 leading-relaxed">
              By confirming, this deal will be formalized and moved to active Transactions with an official contract.
            </p>

            <div className="flex justify-end gap-2 pt-2 border-t border-gray-100">
              <Button
                variant="outline"
                onClick={() => setConfirmOfferModal(null)}
                disabled={confirmingOffer}
              >
                Cancel
              </Button>

              <Button
                variant="primary"
                icon={CheckCircle2}
                loading={confirmingOffer}
                onClick={handleConfirmDealSubmit}
                className="bg-emerald-600 hover:bg-emerald-700 text-white"
              >
                Confirm & Formalize Deal
              </Button>
            </div>
          </div>
        </Modal>
      )}

      {/* MODAL 5: DEAL CONFIRMED SUCCESS DIALOG */}
      {dealSuccessResult && (
        <Modal
          isOpen={Boolean(dealSuccessResult)}
          onClose={() => setDealSuccessResult(null)}
          title="Deal Confirmed Successfully!"
          maxWidth="max-w-md"
        >
          <div className="space-y-4 text-center py-2">
            <div className="w-14 h-14 bg-emerald-100 text-emerald-600 rounded-full flex items-center justify-center mx-auto shadow-inner">
              <CheckCircle2 size={32} />
            </div>

            <div>
              <h3 className="text-lg font-bold text-gray-900">
                Contract Created #{dealSuccessResult.contractId}
              </h3>
              <p className="text-xs text-gray-500 mt-1">
                Your deal for {translateCrop(dealSuccessResult.crop, t)} with {dealSuccessResult.buyer} is now confirmed.
              </p>
            </div>

            <div className="flex items-center justify-center gap-3 pt-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setDealSuccessResult(null)}
              >
                Stay Here
              </Button>

              <Link to="/transactions">
                <Button size="sm" variant="primary" icon={ArrowRight}>
                  {t("dashboard.goToTransactions")}
                </Button>
              </Link>
            </div>
          </div>
        </Modal>
      )}

      {/* MODAL 6: REJECT OFFER CONFIRMATION */}
      {rejectOfferModal && (
        <Modal
          isOpen={Boolean(rejectOfferModal)}
          onClose={() => setRejectOfferModal(null)}
          title="Reject Buyer Counter-Offer"
          subtitle={`#KS-OFFER-${rejectOfferModal.id}`}
          maxWidth="max-w-md"
        >
          <div className="space-y-4">
            <p className="text-sm text-gray-700">
              Are you sure you want to reject this counter-offer from{" "}
              <strong>{rejectOfferModal.buyer_name}</strong> for{" "}
              <strong>{translateCrop(rejectOfferModal.crop_name, t)}</strong>?
            </p>
            <p className="text-xs text-gray-500">
              This will decline the proposal and end the current negotiation.
            </p>

            <div className="flex justify-end gap-2 pt-2 border-t border-gray-100">
              <Button
                variant="outline"
                onClick={() => setRejectOfferModal(null)}
                disabled={rejectingOffer}
              >
                Back
              </Button>
              <Button
                variant="primary"
                loading={rejectingOffer}
                onClick={handleRejectDealSubmit}
                className="bg-red-600 hover:bg-red-700 text-white"
              >
                Confirm Rejection
              </Button>
            </div>
          </div>
        </Modal>
      )}

      {/* MODAL 7: CANCEL OFFER CONFIRMATION */}
      {cancelOfferModal && (
        <Modal
          isOpen={Boolean(cancelOfferModal)}
          onClose={() => setCancelOfferModal(null)}
          title="Cancel Offer"
          subtitle={`#KS-OFFER-${cancelOfferModal.id}`}
          maxWidth="max-w-md"
        >
          <div className="space-y-4">
            <p className="text-sm text-gray-700">
              Are you sure you want to cancel your offer for{" "}
              <strong>{translateCrop(cancelOfferModal.crop_name, t)}</strong>?
            </p>
            <p className="text-xs text-gray-500">
              This will withdraw your proposal from the buyer.
            </p>

            <div className="flex justify-end gap-2 pt-2 border-t border-gray-100">
              <Button
                variant="outline"
                onClick={() => setCancelOfferModal(null)}
                disabled={cancellingOffer}
              >
                Back
              </Button>
              <Button
                variant="primary"
                loading={cancellingOffer}
                onClick={handleCancelOfferSubmit}
                className="bg-gray-800 hover:bg-gray-900 text-white"
              >
                Confirm Cancellation
              </Button>
            </div>
          </div>
        </Modal>
      )}

      {/* MSP Protection Alert Modal */}
      <MspAlertModal
        isOpen={mspAlertModal.isOpen}
        onClose={() => setMspAlertModal((prev) => ({ ...prev, isOpen: false }))}
        onProceed={mspAlertModal.onProceed}
        mspData={mspAlertModal.mspData}
        actionType={mspAlertModal.actionType}
        isSubmitting={submittingCounter || confirmingOffer}
      />
    </div>
  );
}

export default Offers;