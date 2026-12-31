import { useState, useMemo, useEffect } from "react";
import { useTranslation } from "react-i18next";
import { Link, useNavigate, useSearchParams, useLocation } from "react-router-dom";
import {
  FileText,
  MessageSquare,
  CheckCircle2,
  XCircle,
  Ban,
  Clock,
  ArrowDownLeft,
  ArrowUpRight,
  Search,
  RotateCcw,
  Send,
  Calendar,
  MapPin,
  Sparkles,
  ExternalLink,
  ShieldCheck,
  AlertCircle,
  ArrowRight,
  User,
  ShoppingBasket,
  ReceiptText,
  Truck,
  ChevronRight,
} from "lucide-react";
import { api } from "../../services/api";
import { Card } from "../../components/ui/Card";
import { StatusBadge } from "../../components/ui/StatusBadge";
import { Button } from "../../components/ui/Button";
import { Modal } from "../../components/ui/Modal";
import { Input } from "../../components/ui/Input";
import { Select } from "../../components/ui/Select";
import { Badge } from "../../components/ui/Badge";
import { Avatar } from "../../components/ui/Avatar";
import { CropImage } from "../../components/ui/CropImage";
import { EmptyState } from "../../components/ui/EmptyState";
import { LoadingState } from "../../components/ui/LoadingState";
import {
  ConsignmentTrackingModal,
  CONTRACT_STAGE_TO_NUM,
  NEXT_CONTRACT_STAGE,
} from "../../components/ConsignmentTrackingModal";
import {
  translateCrop,
  translateUnit,
  translateGrade,
} from "../../utils/translationHelpers";

/**
 * Classifies offer direction from Buyer's perspective:
 * - "received": Ball is in Buyer's court (Farmer submitted initial offer or latest counter)
 * - "sent": Ball is in Seller's court (Buyer submitted latest counter-offer)
 */
export function getBuyerOfferDirection(offer) {
  if (offer?.latest_sender_role === "buyer") {
    return "sent";
  }
  return "received";
}

/**
 * Calculates effective status:
 * - "accepted" | "rejected" | "cancelled" | "negotiating" | "pending"
 */
export function getBuyerOfferEffectiveStatus(offer) {
  const rawStatus = (offer?.status || "pending").toLowerCase();
  if (rawStatus === "accepted") return "accepted";
  if (rawStatus === "rejected") return "rejected";
  if (rawStatus === "cancelled") return "cancelled";
  if (Number(offer?.negotiation_count || 0) > 0) return "negotiating";
  return "pending";
}

export function BuyerMyOffers() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();

  // Toast banner passed from Send Offer redirect
  const [toastMsg, setToastMsg] = useState(() => location.state?.toast || "");

  // Offers state
  const [offers, setOffers] = useState([]);
  const [loading, setLoading] = useState(true);

  // Tab state: "received" | "sent" | "accepted" | "all"
  const [activeTab, setActiveTab] = useState(() => {
    const tabParam = searchParams.get("tab");
    return ["received", "sent", "accepted", "all"].includes(tabParam) ? tabParam : "received";
  });

  // Filter & Search state
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [cropFilter, setCropFilter] = useState("all");
  const [sortBy, setSortBy] = useState("newest");

  // Modals state
  const [negotiatingOffer, setNegotiatingOffer] = useState(null);
  const [negotiationThread, setNegotiationThread] = useState([]);
  const [loadingThread, setLoadingThread] = useState(false);
  const [counterPrice, setCounterPrice] = useState("");
  const [counterQuantity, setCounterQuantity] = useState("");
  const [counterMessage, setCounterMessage] = useState("");
  const [submittingCounter, setSubmittingCounter] = useState(false);
  const [counterError, setCounterError] = useState("");

  // Action Confirmation Modals state
  const [confirmDealOffer, setConfirmDealOffer] = useState(null);
  const [confirmingDeal, setConfirmingDeal] = useState(false);
  const [confirmedDealResult, setConfirmedDealResult] = useState(null);

  const [rejectDealOffer, setRejectDealOffer] = useState(null);
  const [rejectingDeal, setRejectingDeal] = useState(false);

  const [cancelDealOffer, setCancelDealOffer] = useState(null);
  const [cancellingDeal, setCancellingDeal] = useState(false);

  // Consignment Tracking Modal & Stage Advancement state
  const [trackingContract, setTrackingContract] = useState(null);
  const [advancingStageId, setAdvancingStageId] = useState(null);

  // Handle stage advance sequentially
  const handleAdvanceStage = async (offerOrContract) => {
    const cId = offerOrContract.contract_id || offerOrContract.rawId || offerOrContract.id;
    const currentSt = offerOrContract.contract_stage || offerOrContract.stage || "order_confirmed";
    const nextSt = NEXT_CONTRACT_STAGE[currentSt];
    if (!cId || !nextSt) return;

    try {
      setAdvancingStageId(cId);
      await api.patch(`/api/contracts/${cId}/stage`, {
        stage: nextSt,
      });

      // Optimistically update local offers
      setOffers((prev) =>
        prev.map((o) =>
          o.contract_id === cId || o.id === offerOrContract.id
            ? { ...o, contract_stage: nextSt, stage: nextSt }
            : o
        )
      );

      // If modal is open, update tracking contract too
      if (trackingContract && (trackingContract.contract_id === cId || trackingContract.id === cId)) {
        setTrackingContract((prev) => ({ ...prev, stage: nextSt, contract_stage: nextSt }));
      }

      await fetchOffers({ silent: true });
    } catch (err) {
      console.error("Error advancing contract stage:", err);
      alert(err.message || "Failed to advance stage");
    } finally {
      setAdvancingStageId(null);
    }
  };

  // Fetch real offers from API (silent avoids unmounting grid behind open counter-offer modal)
  const fetchOffers = async ({ silent = false } = {}) => {
    try {
      if (!silent) setLoading(true);
      const data = await api.get("/api/offers/buyer");
      setOffers(data?.offers || []);
    } catch (err) {
      console.error("Failed to load buyer offers:", err);
    } finally {
      if (!silent) setLoading(false);
    }
  };

  useEffect(() => {
    fetchOffers();
  }, []);

  // Dynamic unique crop options
  const uniqueCrops = useMemo(() => {
    const set = new Set();
    offers.forEach((o) => {
      if (o.crop_name) set.add(o.crop_name.trim());
    });
    return Array.from(set).sort();
  }, [offers]);

  // Aggregate counts
  const counts = useMemo(() => {
    const c = {
      all: offers.length,
      received: 0,
      sent: 0,
      accepted: 0,
      rejected: 0,
      cancelled: 0,
      pending: 0,
      negotiating: 0,
    };

    offers.forEach((o) => {
      const isAccepted = o.status === "accepted";
      const isRejected = o.status === "rejected";
      const isCancelled = o.status === "cancelled";

      if (isAccepted) {
        c.accepted += 1;
      } else if (isRejected) {
        c.rejected += 1;
      } else if (isCancelled) {
        c.cancelled += 1;
      } else {
        // Pending negotiation
        if (o.latest_sender_role === "buyer") {
          c.sent += 1;
        } else {
          // Ball in buyer's court: Action Required
          c.received += 1;
        }
      }

      const eff = getBuyerOfferEffectiveStatus(o);
      if (c[eff] !== undefined && eff !== "accepted" && eff !== "rejected" && eff !== "cancelled") {
        c[eff] += 1;
      }
    });

    return c;
  }, [offers]);

  // Filtered & sorted offers
  const filteredOffers = useMemo(() => {
    return offers
      .filter((o) => {
        // Tab filter (received vs sent vs accepted vs all)
        if (activeTab === "received") {
          if (o.status !== "pending" || o.latest_sender_role === "buyer") return false;
        } else if (activeTab === "sent") {
          if (o.status !== "pending" || o.latest_sender_role !== "buyer") return false;
        } else if (activeTab === "accepted") {
          if (o.status !== "accepted") return false;
        }

        // Search query
        if (searchQuery.trim()) {
          const q = searchQuery.toLowerCase().trim();
          const sellerMatch = (o.seller_name || o.farmer_name || "").toLowerCase().includes(q);
          const cropMatch = (o.crop_name || "").toLowerCase().includes(q);
          const idMatch =
            String(o.id).includes(q) || `#ks-offer-${o.id}`.toLowerCase().includes(q);
          if (!sellerMatch && !cropMatch && !idMatch) return false;
        }

        // Status filter
        if (statusFilter !== "all") {
          const effStatus = getBuyerOfferEffectiveStatus(o);
          if (effStatus !== statusFilter) return false;
        }

        // Crop filter
        if (cropFilter !== "all") {
          if ((o.crop_name || "").toLowerCase() !== cropFilter.toLowerCase()) {
            return false;
          }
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
  }, [offers, activeTab, searchQuery, statusFilter, cropFilter, sortBy]);

  const hasActiveFilters =
    searchQuery.trim() !== "" ||
    statusFilter !== "all" ||
    cropFilter !== "all" ||
    sortBy !== "newest";

  const handleResetFilters = () => {
    setSearchQuery("");
    setStatusFilter("all");
    setCropFilter("all");
    setSortBy("newest");
  };

  // Open Negotiation History & Counter Modal
  const handleOpenNegotiate = async (offer) => {
    setNegotiatingOffer(offer);
    const initialPrice = offer.latest_counter_price || offer.offer_price || "";
    const initialQty = offer.latest_counter_quantity || offer.quantity || "";
    setCounterPrice(initialPrice);
    setCounterQuantity(initialQty);
    setCounterMessage("");
    setCounterError("");

    try {
      setLoadingThread(true);
      const res = await api.get(`/api/negotiations/${offer.id}`);
      setNegotiationThread(res?.negotiations || []);
    } catch (err) {
      console.error("Failed to load negotiation thread:", err);
      setNegotiationThread([]);
    } finally {
      setLoadingThread(false);
    }
  };

  // Submit Counter Offer (POST /api/negotiations)
  const handleCounterSubmit = async (e) => {
    e.preventDefault();
    if (!negotiatingOffer) return;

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

    setSubmittingCounter(true);
    setCounterError("");

    try {
      await api.post("/api/negotiations", {
        offerId: negotiatingOffer.id,
        price: numPrice,
        quantity: numQty,
        message: counterMessage,
      });

      // Refresh thread & parent offer list
      const res = await api.get(`/api/negotiations/${negotiatingOffer.id}`);
      setNegotiationThread(res?.negotiations || []);
      setCounterMessage("");
      await fetchOffers({ silent: true });
    } catch (err) {
      setCounterError(err.message || "Failed to submit counter offer");
    } finally {
      setSubmittingCounter(false);
    }
  };

  // Confirm Deal / Accept Offer (PATCH /api/offers/:id/status -> status: "accepted")
  const handleConfirmDealSubmit = async () => {
    if (!confirmDealOffer) return;

    setConfirmingDeal(true);
    try {
      const res = await api.patch(`/api/offers/${confirmDealOffer.id}/status`, {
        status: "accepted",
      });

      const confirmedOfferId = confirmDealOffer.id;
      const contractId = res?.contractId;

      // Optimistically update the offer list so the UI transitions immediately without waiting
      setOffers((prevOffers) =>
        prevOffers.map((o) =>
          o.id === confirmedOfferId
            ? {
                ...o,
                status: "accepted",
                contract_id: contractId,
                contract_stage: "order_confirmed",
                contract_status: "active",
              }
            : o
        )
      );

      // Automatically switch to "accepted" tab so the confirmed deal is immediately shown!
      setActiveTab("accepted");

      setConfirmedDealResult({
        contractId,
        crop: confirmDealOffer.crop_name,
        seller: confirmDealOffer.seller_name || confirmDealOffer.farmer_name,
      });

      setConfirmDealOffer(null);
      await fetchOffers({ silent: true });
    } catch (err) {
      alert(err.message || "Failed to confirm deal");
    } finally {
      setConfirmingDeal(false);
    }
  };

  // Reject Deal (PATCH /api/offers/:id/status -> status: "rejected")
  const handleRejectDealSubmit = async () => {
    if (!rejectDealOffer) return;

    setRejectingDeal(true);
    try {
      await api.patch(`/api/offers/${rejectDealOffer.id}/status`, {
        status: "rejected",
      });

      setRejectDealOffer(null);
      await fetchOffers({ silent: true });
    } catch (err) {
      alert(err.message || "Failed to reject offer");
    } finally {
      setRejectingDeal(false);
    }
  };

  // Cancel Request (PATCH /api/offers/:id/status -> status: "cancelled")
  const handleCancelDealSubmit = async () => {
    if (!cancelDealOffer) return;

    setCancellingDeal(true);
    try {
      await api.patch(`/api/offers/${cancelDealOffer.id}/status`, {
        status: "cancelled",
      });

      setCancelDealOffer(null);
      await fetchOffers({ silent: true });
    } catch (err) {
      alert(err.message || "Failed to cancel request");
    } finally {
      setCancellingDeal(false);
    }
  };

  return (
    <div className="space-y-6 sm:space-y-8">
      {toastMsg && (
        <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs sm:text-sm font-semibold flex items-center justify-between gap-2 shadow-2xs">
          <div className="flex items-center gap-2">
            <CheckCircle2 size={18} className="text-emerald-600 shrink-0" />
            <span>{toastMsg}</span>
          </div>
          <button
            type="button"
            onClick={() => setToastMsg("")}
            className="text-emerald-700 hover:text-emerald-900 font-bold text-xs cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <h1 className="text-2xl sm:text-3xl font-bold text-gray-900 tracking-tight">
              {t("nav.My Offers", "My Offers")}
            </h1>
            <Badge variant="blue" dot>
              {t("buyer.procurementHub", "Procurement & Negotiation Hub")}
            </Badge>
          </div>
          <p className="mt-1 text-xs sm:text-sm text-gray-500">
            {t(
              "buyer.myOffersSubtitle",
              "Review incoming proposals from farmers, negotiate terms in real-time, and confirm legally binding contracts."
            )}
          </p>
        </div>

        <Link to="/buyer/offers">
          <Button size="sm" variant="primary" icon={ShoppingBasket}>
            {t("nav.Find Seller", "Find Sellers")}
          </Button>
        </Link>
      </div>

      {/* KPI Stats Bar */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="bg-white p-3.5 rounded-xl border border-gray-200 shadow-2xs space-y-0.5">
          <span className="text-[11px] font-semibold text-gray-500 uppercase tracking-wider block">
            {t("offers.totalOffers", "Total Offers")}
          </span>
          <p className="text-2xl font-black text-gray-900">{counts.all}</p>
        </div>

        <div
          onClick={() => setActiveTab("received")}
          className={`p-3.5 rounded-xl border shadow-2xs space-y-0.5 cursor-pointer transition-all ${
            activeTab === "received"
              ? "bg-blue-50/70 border-blue-300 ring-2 ring-blue-500/20"
              : "bg-white border-blue-200/80 hover:bg-blue-50/30"
          }`}
        >
          <span className="text-[11px] font-semibold text-blue-700 uppercase tracking-wider block flex items-center justify-between">
            <span>{t("buyer.receivedOffers", "Received (Action Required)")}</span>
            <ArrowDownLeft size={13} />
          </span>
          <p className="text-2xl font-black text-blue-700">{counts.received}</p>
        </div>

        <div
          onClick={() => setActiveTab("sent")}
          className={`p-3.5 rounded-xl border shadow-2xs space-y-0.5 cursor-pointer transition-all ${
            activeTab === "sent"
              ? "bg-amber-50/70 border-amber-300 ring-2 ring-amber-500/20"
              : "bg-white border-amber-200/80 hover:bg-amber-50/30"
          }`}
        >
          <span className="text-[11px] font-semibold text-amber-700 uppercase tracking-wider block flex items-center justify-between">
            <span>{t("buyer.sentOffers", "Sent (Awaiting Farmer)")}</span>
            <ArrowUpRight size={13} />
          </span>
          <p className="text-2xl font-black text-amber-700">{counts.sent}</p>
        </div>

        <div
          onClick={() => setActiveTab("accepted")}
          className={`p-3.5 rounded-xl border shadow-2xs space-y-0.5 cursor-pointer transition-all ${
            activeTab === "accepted"
              ? "bg-emerald-50/70 border-emerald-300 ring-2 ring-emerald-500/20"
              : "bg-white border-emerald-200/80 hover:bg-emerald-50/30"
          }`}
        >
          <span className="text-[11px] font-semibold text-emerald-700 uppercase tracking-wider block flex items-center justify-between">
            <span>{t("offers.acceptedDeals", "Accepted Deals")}</span>
            <CheckCircle2 size={13} />
          </span>
          <p className="text-2xl font-black text-emerald-700">{counts.accepted}</p>
        </div>
      </div>

      {/* Tab Selector & Navigation */}
      <div className="flex items-center gap-2 border-b border-gray-200 pb-1 flex-wrap">
        <button
          type="button"
          onClick={() => setActiveTab("received")}
          className={`px-4 py-2.5 text-xs sm:text-sm font-bold rounded-lg transition-all flex items-center gap-2 cursor-pointer ${
            activeTab === "received"
              ? "bg-blue-600 text-white shadow-xs"
              : "text-gray-600 hover:text-gray-900 hover:bg-gray-100"
          }`}
        >
          <ArrowDownLeft size={15} />
          <span>{t("buyer.receivedOffers", "Received Offers")}</span>
          <span
            className={`px-1.5 py-0.5 text-[11px] rounded-full font-black ${
              activeTab === "received"
                ? "bg-blue-800 text-white"
                : "bg-gray-200 text-gray-700"
            }`}
          >
            {counts.received}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("sent")}
          className={`px-4 py-2.5 text-xs sm:text-sm font-bold rounded-lg transition-all flex items-center gap-2 cursor-pointer ${
            activeTab === "sent"
              ? "bg-amber-600 text-white shadow-xs"
              : "text-gray-600 hover:text-gray-900 hover:bg-gray-100"
          }`}
        >
          <ArrowUpRight size={15} />
          <span>{t("buyer.sentOffers", "Sent Offers")}</span>
          <span
            className={`px-1.5 py-0.5 text-[11px] rounded-full font-black ${
              activeTab === "sent"
                ? "bg-amber-800 text-white"
                : "bg-gray-200 text-gray-700"
            }`}
          >
            {counts.sent}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("accepted")}
          className={`px-4 py-2.5 text-xs sm:text-sm font-bold rounded-lg transition-all flex items-center gap-2 cursor-pointer ${
            activeTab === "accepted"
              ? "bg-emerald-600 text-white shadow-xs"
              : "text-gray-600 hover:text-gray-900 hover:bg-gray-100"
          }`}
        >
          <CheckCircle2 size={15} />
          <span>{t("offers.acceptedDeals", "Accepted Deals")}</span>
          <span
            className={`px-1.5 py-0.5 text-[11px] rounded-full font-black ${
              activeTab === "accepted"
                ? "bg-emerald-800 text-white"
                : "bg-gray-200 text-gray-700"
            }`}
          >
            {counts.accepted}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("all")}
          className={`px-4 py-2.5 text-xs sm:text-sm font-bold rounded-lg transition-all flex items-center gap-2 cursor-pointer ${
            activeTab === "all"
              ? "bg-gray-800 text-white shadow-xs"
              : "text-gray-600 hover:text-gray-900 hover:bg-gray-100"
          }`}
        >
          <span>{t("common.all", "All")}</span>
          <span
            className={`px-1.5 py-0.5 text-[11px] rounded-full font-black ${
              activeTab === "all"
                ? "bg-gray-900 text-white"
                : "bg-gray-200 text-gray-700"
            }`}
          >
            {counts.all}
          </span>
        </button>
      </div>

      {/* Filter & Search Bar */}
      <Card className="p-4 sm:p-5 border-gray-200 shadow-2xs space-y-3.5">
        <div className="relative">
          <Search
            size={18}
            className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none"
          />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={t(
              "buyer.searchOffersPlaceholder",
              "Search by seller name, crop commodity, or Offer ID (#KS-OFFER-1)..."
            )}
            className="w-full pl-10 pr-4 py-2.5 bg-gray-50/80 border border-gray-200 rounded-xl text-xs sm:text-sm font-medium text-gray-900 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:bg-white transition-all"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery("")}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 text-xs font-semibold px-1.5 py-0.5 rounded cursor-pointer"
            >
              {t("common.clear", "Clear")}
            </button>
          )}
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5 sm:gap-3">
          {/* Status Filter */}
          <div>
            <label className="block text-[11px] font-semibold text-gray-500 mb-1 uppercase tracking-wider">
              {t("offers.status", "Status")}
            </label>
            <Select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              options={[
                { value: "all", label: `${t("offers.allStatuses", "All Statuses")} (${counts.all})` },
                { value: "pending", label: `${t("statuses.pending", "Pending")} (${counts.pending})` },
                { value: "negotiating", label: `${t("statuses.negotiating", "Negotiating")} (${counts.negotiating})` },
                { value: "accepted", label: `${t("statuses.accepted", "Accepted")} (${counts.accepted})` },
                { value: "rejected", label: `${t("statuses.rejected", "Rejected")} (${counts.rejected})` },
                { value: "cancelled", label: `Cancelled (${counts.cancelled})` },
              ]}
              className="text-xs"
            />
          </div>

          {/* Crop Filter */}
          <div>
            <label className="block text-[11px] font-semibold text-gray-500 mb-1 uppercase tracking-wider">
              {t("offers.filterCrop", "Crop Commodity")}
            </label>
            <Select
              value={cropFilter}
              onChange={(e) => setCropFilter(e.target.value)}
              options={[
                { value: "all", label: t("offers.allCrops", "All Crops") },
                ...uniqueCrops.map((c) => ({
                  value: c,
                  label: translateCrop(c, t),
                })),
              ]}
              className="text-xs"
            />
          </div>

          {/* Sort By */}
          <div>
            <label className="block text-[11px] font-semibold text-gray-500 mb-1 uppercase tracking-wider">
              {t("offers.sortBy", "Sort By")}
            </label>
            <Select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              options={[
                { value: "newest", label: t("offers.newest", "Newest Submission") },
                { value: "oldest", label: t("offers.oldest", "Oldest Submission") },
                { value: "rate_high", label: t("offers.priceHigh", "Offered Rate: High to Low") },
                { value: "rate_low", label: t("offers.priceLow", "Offered Rate: Low to High") },
                { value: "qty_high", label: t("offers.qtyHigh", "Quantity: High to Low") },
              ]}
              className="text-xs"
            />
          </div>

          {/* Reset Action */}
          <div className="flex items-end">
            {hasActiveFilters && (
              <Button
                variant="outline"
                size="sm"
                onClick={handleResetFilters}
                icon={RotateCcw}
                className="w-full text-xs"
              >
                {t("offers.resetFilters", "Reset Filters")}
              </Button>
            )}
          </div>
        </div>
      </Card>

      {/* Offers Cards Grid */}
      {loading ? (
        <div className="min-h-[35vh] flex items-center justify-center">
          <LoadingState message={t("common.loading", "Loading offers...")} />
        </div>
      ) : filteredOffers.length === 0 ? (
        <EmptyState
          title={
            activeTab === "received"
              ? "No Received Offers"
              : activeTab === "sent"
              ? "No Sent Counter-Offers"
              : activeTab === "accepted"
              ? "No Confirmed Deals Yet"
              : "No Offers Found"
          }
          description={
            activeTab === "received"
              ? "You do not have any incoming proposals from farmers awaiting your decision right now."
              : activeTab === "sent"
              ? "You do not have any counter-offers currently awaiting farmer response."
              : activeTab === "accepted"
              ? "You have not finalized any contracts yet. Review received offers to confirm deals."
              : "No offers match your current filter selections."
          }
          icon={FileText}
          action={
            hasActiveFilters ? (
              <Button size="sm" variant="outline" onClick={handleResetFilters}>
                {t("offers.resetFilters", "Reset Filters")}
              </Button>
            ) : (
              <Link to="/buyer/offers">
                <Button size="sm" variant="primary" icon={ShoppingBasket}>
                  {t("nav.Find Seller", "Discover Sellers & Post Demands")}
                </Button>
              </Link>
            )
          }
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 sm:gap-6">
          {filteredOffers.map((o) => {
            const effStatus = getBuyerOfferEffectiveStatus(o);
            const direction = getBuyerOfferDirection(o);
            const isReceived = direction === "received";
            const isAccepted = effStatus === "accepted";
            const isRejected = effStatus === "rejected";
            const isCancelled = effStatus === "cancelled";
            const isPending = o.status === "pending";

            // Commercial terms (factoring latest negotiation counter if active)
            const activeRate = Number(o.latest_counter_price || o.offer_price || 0);
            const activeQty = Number(o.latest_counter_quantity || o.quantity || 0);
            const totalValue = Math.round(
              activeRate * (o.unit === "quintal" ? activeQty : activeQty / 100)
            );

            const sellerName = o.seller_name || o.farmer_name || "Verified Seller";
            const sellerType = o.seller_type === "fpo" ? "FPO Organization" : "Farmer";

            return (
              <Card
                key={o.id}
                className="border-gray-200/90 hover:border-blue-300 p-5 space-y-4 transition-all shadow-2xs flex flex-col justify-between"
              >
                <div className="space-y-4">
                  {/* Top Bar: Direction Badge + Offer ID + Status Badge */}
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="flex items-center gap-2 flex-wrap">
                      {isReceived ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-blue-50 text-blue-800 border border-blue-200 shadow-2xs">
                          <ArrowDownLeft size={13} className="text-blue-600" />
                          <span>{t("buyer.receivedFromSeller", "Received from Seller")}</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-amber-50 text-amber-800 border border-amber-200 shadow-2xs">
                          <ArrowUpRight size={13} className="text-amber-600" />
                          <span>{t("buyer.sentByYou", "Sent by You (Awaiting Seller)")}</span>
                        </span>
                      )}

                      <span className="text-xs font-mono font-bold text-gray-500 bg-gray-100 px-2 py-0.5 rounded">
                        #KS-OFFER-{o.id}
                      </span>
                    </div>

                    <StatusBadge
                      status={
                        effStatus === "negotiating"
                          ? "Negotiating"
                          : o.status
                          ? o.status.toUpperCase()
                          : "PENDING"
                      }
                    />
                  </div>

                  {/* Seller Identity Box */}
                  <div className="flex items-center justify-between p-3 rounded-xl bg-gray-50/90 border border-gray-200/80">
                    <div className="flex items-center gap-3 min-w-0">
                      <Avatar
                        src={o.seller_avatar || o.farmer_avatar || null}
                        name={sellerName}
                        role={o.seller_type === "fpo" ? "fpo" : "farmer"}
                        size="md"
                        ring
                        className="shadow-2xs shrink-0"
                      />
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <h4 className="font-bold text-gray-900 text-sm truncate">
                            {sellerName}
                          </h4>
                          <span className="text-[10px] font-bold px-1.5 py-0.2 rounded bg-gray-200 text-gray-700 uppercase">
                            {sellerType}
                          </span>
                        </div>
                        <p className="text-xs text-gray-500 flex items-center gap-1 mt-0.5 truncate">
                          <MapPin size={12} className="text-blue-600 shrink-0" />
                          <span className="truncate">
                            {o.location || "Location on profile"}
                          </span>
                        </p>
                      </div>
                    </div>

                    {o.farmer_phone && (
                      <span className="text-[11px] font-mono text-gray-500 bg-white px-2 py-1 rounded border border-gray-200 hidden sm:inline-block">
                        📞 {o.farmer_phone}
                      </span>
                    )}
                  </div>

                  {/* Crop & Commercial Terms Box */}
                  <div className="bg-white border border-gray-200 rounded-xl p-3.5 sm:p-4 space-y-3 shadow-2xs">
                    <div className="flex items-start justify-between gap-3 flex-wrap">
                      <div className="flex items-center gap-3">
                        <CropImage
                          crop={o.crop_name}
                          size="card"
                          className="rounded-xl shadow-xs shrink-0 border border-gray-200"
                        />
                        <div>
                          <span className="text-[10px] uppercase font-bold text-gray-400 tracking-wider block">
                            {t("market.commodity", "Commodity")} & {t("common.grade", "Grade")}
                          </span>
                          <h4 className="font-extrabold text-gray-900 text-base sm:text-lg leading-snug">
                            {translateCrop(o.crop_name, t)}
                          </h4>
                          <span className="inline-block text-[11px] font-semibold text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded mt-0.5">
                            {translateGrade(o.quality_grade, t)}
                          </span>
                        </div>
                      </div>

                      <div className="text-right">
                        <span className="text-[10px] uppercase font-bold text-gray-400 tracking-wider block">
                          {Number(o.negotiation_count || 0) > 0
                            ? t("offers.activeCounter", "Active Counter")
                            : t("offers.offered_price", "Offered Rate")}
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
                            Your Max: ₹{Number(o.max_price).toLocaleString()}
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Volume & Total Grid */}
                    <div className="grid grid-cols-3 gap-2 pt-2 border-t border-gray-100 text-xs">
                      <div>
                        <span className="text-gray-400 block text-[10px] uppercase font-semibold">
                          {t("common.quantity", "Quantity")}
                        </span>
                        <span className="font-bold text-gray-900 text-sm mt-0.5 block">
                          {activeQty} {translateUnit(o.unit, t)}
                        </span>
                      </div>

                      <div>
                        <span className="text-gray-400 block text-[10px] uppercase font-semibold">
                          {t("dashboard.total_value", "Total Value")}
                        </span>
                        <span className="font-bold text-emerald-700 text-sm mt-0.5 block">
                          ₹{totalValue.toLocaleString()}
                        </span>
                      </div>

                      <div>
                        <span className="text-gray-400 block text-[10px] uppercase font-semibold">
                          {t("common.date", "Date")}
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

                    {/* Latest Negotiation Message Banner */}
                    {o.latest_counter_message ? (
                      <div className="p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-xs space-y-0.5">
                        <span className="font-bold text-amber-900 flex items-center gap-1">
                          <MessageSquare size={12} className="text-amber-700" />
                          {o.latest_sender_role === "buyer"
                            ? "Your last counter message:"
                            : "Seller's counter message:"}
                        </span>
                        <p className="text-amber-800 italic">
                          "{o.latest_counter_message}"
                        </p>
                      </div>
                    ) : o.message ? (
                      <div className="p-2.5 rounded-lg bg-gray-50 border border-gray-200 text-xs space-y-0.5">
                        <span className="font-semibold text-gray-700">
                          Initial Proposal Note:
                        </span>
                        <p className="text-gray-600 truncate">{o.message}</p>
                      </div>
                    ) : null}
                  </div>
                </div>

                {/* Card Actions Footer */}
                <div className="pt-3 border-t border-gray-100 flex items-center justify-between flex-wrap gap-2">
                  {/* Left: View Negotiation History Thread */}
                  <Button
                    size="xs"
                    variant="ghost"
                    icon={MessageSquare}
                    onClick={() => handleOpenNegotiate(o)}
                    className="text-xs font-semibold text-gray-600 hover:text-blue-700"
                  >
                    Negotiation Thread ({o.negotiation_count || 0})
                  </Button>

                  {/* Right Actions depending on status & direction */}
                  <div className="flex items-center gap-2 flex-wrap">
                    {isAccepted ? (
                      <div className="flex items-center gap-2 flex-wrap">
                        {/* Current Lifecycle Stage Badge */}
                        <span className="text-xs font-bold text-emerald-800 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-lg">
                          Stage {CONTRACT_STAGE_TO_NUM[o.contract_stage || "order_confirmed"] || 2} of 7:{" "}
                          {(o.contract_stage || "order_confirmed").replace(/_/g, " ").replace(/\b\w/g, (l) => l.toUpperCase())}
                        </span>

                        {/* Sequential Advance Button */}
                        {NEXT_CONTRACT_STAGE[o.contract_stage || "order_confirmed"] && (
                          <Button
                            size="sm"
                            variant="primary"
                            icon={ChevronRight}
                            loading={advancingStageId === (o.contract_id || o.id)}
                            onClick={() => handleAdvanceStage(o)}
                            className="text-xs bg-emerald-600 hover:bg-emerald-700"
                          >
                            Advance: {NEXT_CONTRACT_STAGE[o.contract_stage || "order_confirmed"].replace(/_/g, " ").replace(/\b\w/g, (l) => l.toUpperCase())}
                          </Button>
                        )}

                        {/* Track Consignment Modal Trigger */}
                        <Button
                          size="sm"
                          variant="secondary"
                          icon={Truck}
                          onClick={() => setTrackingContract(o)}
                          className="text-xs"
                        >
                          Track Consignment
                        </Button>

                        <Link to="/buyer/contracts">
                          <Button size="sm" variant="ghost" icon={ReceiptText} className="text-xs">
                            View Contract
                          </Button>
                        </Link>
                      </div>
                    ) : isRejected || isCancelled ? (
                      <span className="text-xs font-semibold text-gray-400 italic">
                        {isRejected ? "Deal Rejected" : "Deal Cancelled"}
                      </span>
                    ) : isReceived ? (
                      // RECEIVED OFFER ACTIONS (Ball in Buyer's Court)
                      <>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => setRejectDealOffer(o)}
                          className="text-red-700 border-red-200 hover:bg-red-50 text-xs"
                        >
                          Reject
                        </Button>

                        <Button
                          size="sm"
                          variant="secondary"
                          icon={MessageSquare}
                          onClick={() => handleOpenNegotiate(o)}
                          className="text-xs"
                        >
                          Counter Offer
                        </Button>

                        <Button
                          size="sm"
                          variant="primary"
                          icon={CheckCircle2}
                          onClick={() => setConfirmDealOffer(o)}
                          className="text-xs bg-emerald-600 hover:bg-emerald-700"
                        >
                          Confirm Deal
                        </Button>
                      </>
                    ) : (
                      // SENT OFFER ACTIONS (Awaiting Farmer response)
                      <>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => setCancelDealOffer(o)}
                          className="text-gray-600 border-gray-200 hover:bg-gray-100 text-xs"
                        >
                          Cancel Request
                        </Button>

                        <Button
                          size="sm"
                          variant="secondary"
                          icon={MessageSquare}
                          onClick={() => handleOpenNegotiate(o)}
                          className="text-xs"
                        >
                          Edit / Counter Offer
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

      {/* MODAL 1: NEGOTIATION THREAD & COUNTER-OFFER MODAL */}
      {negotiatingOffer && (
        <Modal
          isOpen={Boolean(negotiatingOffer)}
          onClose={() => setNegotiatingOffer(null)}
          title={`Negotiation Thread: #KS-OFFER-${negotiatingOffer.id}`}
          subtitle={`${negotiatingOffer.seller_name || negotiatingOffer.farmer_name} • ${translateCrop(
            negotiatingOffer.crop_name,
            t
          )}`}
          maxWidth="max-w-xl"
        >
          <div className="space-y-4">
            {/* Commodity Summary Header */}
            <div className="flex items-center gap-3 p-3 bg-gray-50 rounded-xl border border-gray-200">
              <CropImage
                crop={negotiatingOffer.crop_name}
                size="card"
                className="rounded-xl shadow-xs shrink-0 border border-gray-200"
              />
              <div className="min-w-0">
                <p className="font-bold text-gray-900 text-sm truncate">
                  {translateCrop(negotiatingOffer.crop_name, t)} ({translateGrade(negotiatingOffer.quality_grade, t)})
                </p>
                <p className="text-xs text-gray-600 mt-0.5">
                  Initial Offer: ₹{negotiatingOffer.offer_price} / {translateUnit(negotiatingOffer.unit, t)} • {negotiatingOffer.quantity} {translateUnit(negotiatingOffer.unit, t)}
                </p>
              </div>
            </div>

            {/* Negotiation History Chat Stream */}
            <div className="max-h-64 overflow-y-auto space-y-2.5 p-1">
              {loadingThread ? (
                <div className="py-6">
                  <LoadingState message="Loading negotiation thread..." />
                </div>
              ) : negotiationThread.length === 0 ? (
                <div className="p-4 bg-gray-50 rounded-xl text-center text-xs text-gray-500">
                  No negotiation messages yet. The seller submitted their initial proposal above.
                </div>
              ) : (
                negotiationThread.map((n) => {
                  const isYou = n.sender_role === "buyer";
                  return (
                    <div
                      key={n.id}
                      className={`p-3 rounded-xl border text-xs sm:text-sm ${
                        isYou
                          ? "bg-blue-50/80 border-blue-200 ml-6"
                          : "bg-emerald-50/80 border-emerald-200 mr-6"
                      }`}
                    >
                      <div className="flex items-center justify-between font-semibold mb-1">
                        <span
                          className={
                            isYou ? "text-blue-800" : "text-emerald-800"
                          }
                        >
                          {isYou
                            ? "🏢 You (Buyer)"
                            : `🌾 ${n.sender_name || negotiatingOffer.seller_name || "Seller"}`}
                        </span>
                        <span className="text-[11px] text-gray-400">
                          {n.created_at
                            ? new Date(n.created_at).toLocaleTimeString([], {
                                hour: "2-digit",
                                minute: "2-digit",
                              })
                            : ""}
                        </span>
                      </div>

                      <div className="font-bold text-gray-900 mb-0.5">
                        Proposed: ₹{n.price} / {translateUnit(negotiatingOffer.unit, t)} • {n.quantity} {translateUnit(negotiatingOffer.unit, t)}
                      </div>

                      {n.message && (
                        <p className="text-gray-700 italic mt-1">"{n.message}"</p>
                      )}
                    </div>
                  );
                })
              )}
            </div>

            {/* Counter-Offer Form (Available when pending) */}
            {negotiatingOffer.status === "pending" && (
              <form
                onSubmit={handleCounterSubmit}
                className="pt-3 border-t border-gray-200 space-y-3"
              >
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-bold text-gray-800 uppercase tracking-wider">
                    Submit Counter-Offer
                  </h4>
                  <span className="text-[11px] text-blue-600 font-semibold">
                    Updates terms for seller review
                  </span>
                </div>

                {counterError && (
                  <div className="p-2.5 rounded-lg bg-red-50 text-xs text-red-700 flex items-center gap-2">
                    <AlertCircle size={15} />
                    <span>{counterError}</span>
                  </div>
                )}

                <div className="grid grid-cols-2 gap-3">
                  <Input
                    label={`Your Counter Rate (₹/${translateUnit(negotiatingOffer.unit, t)})`}
                    type="number"
                    step="0.01"
                    required
                    value={counterPrice}
                    onChange={(e) => setCounterPrice(e.target.value)}
                  />

                  <Input
                    label={`Quantity (${translateUnit(negotiatingOffer.unit, t)})`}
                    type="number"
                    step="0.01"
                    required
                    value={counterQuantity}
                    onChange={(e) => setCounterQuantity(e.target.value)}
                  />
                </div>

                <div>
                  <Input
                    label="Negotiation Message (Optional note to seller)"
                    placeholder="e.g. Can you supply by this Friday at this price?"
                    value={counterMessage}
                    onChange={(e) => setCounterMessage(e.target.value)}
                  />
                </div>

                <div className="flex justify-end gap-2 pt-1">
                  <Button
                    variant="outline"
                    type="button"
                    onClick={() => setNegotiatingOffer(null)}
                  >
                    {t("common.close", "Close")}
                  </Button>
                  <Button
                    type="submit"
                    variant="primary"
                    loading={submittingCounter}
                    icon={Send}
                  >
                    Send Counter Offer
                  </Button>
                </div>
              </form>
            )}
          </div>
        </Modal>
      )}

      {/* MODAL 2: CONFIRM DEAL MODAL */}
      {confirmDealOffer && (
        <Modal
          isOpen={Boolean(confirmDealOffer)}
          onClose={() => setConfirmDealOffer(null)}
          title="Confirm Deal & Create Legal Contract"
          subtitle={`#KS-OFFER-${confirmDealOffer.id} • ${translateCrop(
            confirmDealOffer.crop_name,
            t
          )}`}
          maxWidth="max-w-lg"
        >
          <div className="space-y-4">
            <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 space-y-3">
              <div className="flex items-center gap-2 text-emerald-900 font-bold text-sm">
                <CheckCircle2 size={18} className="text-emerald-600" />
                <span>Final Agreed Commercial Terms</span>
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs">
                <div>
                  <span className="text-emerald-700 block">Seller Name:</span>
                  <span className="font-bold text-gray-900 text-sm">
                    {confirmDealOffer.seller_name || confirmDealOffer.farmer_name}
                  </span>
                </div>

                <div>
                  <span className="text-emerald-700 block">Commodity:</span>
                  <span className="font-bold text-gray-900 text-sm">
                    {translateCrop(confirmDealOffer.crop_name, t)} ({translateGrade(confirmDealOffer.quality_grade, t)})
                  </span>
                </div>

                <div>
                  <span className="text-emerald-700 block">Agreed Rate:</span>
                  <span className="font-extrabold text-emerald-800 text-base">
                    ₹{confirmDealOffer.latest_counter_price || confirmDealOffer.offer_price} / {translateUnit(confirmDealOffer.unit, t)}
                  </span>
                </div>

                <div>
                  <span className="text-emerald-700 block">Agreed Quantity:</span>
                  <span className="font-bold text-gray-900 text-base">
                    {confirmDealOffer.latest_counter_quantity || confirmDealOffer.quantity} {translateUnit(confirmDealOffer.unit, t)}
                  </span>
                </div>

                <div className="col-span-2 pt-2 border-t border-emerald-200 flex items-center justify-between">
                  <span className="text-emerald-900 font-bold">Total Contract Value:</span>
                  <span className="font-black text-emerald-800 text-lg">
                    ₹{(
                      Number(confirmDealOffer.latest_counter_price || confirmDealOffer.offer_price) *
                      (confirmDealOffer.unit === "quintal"
                        ? Number(confirmDealOffer.latest_counter_quantity || confirmDealOffer.quantity)
                        : Number(confirmDealOffer.latest_counter_quantity || confirmDealOffer.quantity) / 100)
                    ).toLocaleString()}
                  </span>
                </div>
              </div>
            </div>

            <p className="text-xs text-gray-500 leading-relaxed">
              By confirming, this deal is finalized and an active contract will be generated in your KIRAN account. Both parties will be bound to the agreed delivery location and delivery timeline.
            </p>

            <div className="flex justify-end gap-2 pt-2 border-t border-gray-100">
              <Button
                variant="outline"
                onClick={() => setConfirmDealOffer(null)}
                disabled={confirmingDeal}
              >
                Cancel
              </Button>

              <Button
                variant="primary"
                icon={CheckCircle2}
                loading={confirmingDeal}
                onClick={handleConfirmDealSubmit}
                className="bg-emerald-600 hover:bg-emerald-700"
              >
                Confirm & Create Contract
              </Button>
            </div>
          </div>
        </Modal>
      )}

      {/* MODAL 3: DEAL CONFIRMED SUCCESS DIALOG */}
      {confirmedDealResult && (
        <Modal
          isOpen={Boolean(confirmedDealResult)}
          onClose={() => setConfirmedDealResult(null)}
          title="Deal Confirmed Successfully!"
          maxWidth="max-w-md"
        >
          <div className="space-y-4 text-center py-2">
            <div className="w-14 h-14 bg-emerald-100 text-emerald-600 rounded-full flex items-center justify-center mx-auto shadow-inner">
              <CheckCircle2 size={32} />
            </div>

            <div>
              <h3 className="text-lg font-bold text-gray-900">
                Contract Created #{confirmedDealResult.contractId}
              </h3>
              <p className="text-xs text-gray-500 mt-1">
                Your deal for {translateCrop(confirmedDealResult.crop, t)} with {confirmedDealResult.seller} has been contracted in the KIRAN platform.
              </p>
            </div>

            <div className="flex items-center justify-center gap-3 pt-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setConfirmedDealResult(null)}
              >
                Stay Here
              </Button>

              <Link to="/buyer/contracts">
                <Button size="sm" variant="primary" icon={ReceiptText}>
                  View Active Contracts
                </Button>
              </Link>
            </div>
          </div>
        </Modal>
      )}

      {/* MODAL 4: REJECT DEAL CONFIRMATION */}
      {rejectDealOffer && (
        <Modal
          isOpen={Boolean(rejectDealOffer)}
          onClose={() => setRejectDealOffer(null)}
          title="Reject Offer"
          subtitle={`#KS-OFFER-${rejectDealOffer.id}`}
          maxWidth="max-w-md"
        >
          <div className="space-y-4">
            <p className="text-sm text-gray-700">
              Are you sure you want to reject this offer from{" "}
              <strong>{rejectDealOffer.seller_name || rejectDealOffer.farmer_name}</strong> for{" "}
              <strong>{translateCrop(rejectDealOffer.crop_name, t)}</strong>?
            </p>
            <p className="text-xs text-gray-500">
              This will decline the proposal and notify the seller. This action cannot be undone.
            </p>

            <div className="flex justify-end gap-2 pt-2 border-t border-gray-100">
              <Button
                variant="outline"
                onClick={() => setRejectDealOffer(null)}
                disabled={rejectingDeal}
              >
                Back
              </Button>
              <Button
                variant="primary"
                loading={rejectingDeal}
                onClick={handleRejectDealSubmit}
                className="bg-red-600 hover:bg-red-700 text-white"
              >
                Confirm Rejection
              </Button>
            </div>
          </div>
        </Modal>
      )}

      {/* MODAL 5: CANCEL REQUEST CONFIRMATION */}
      {cancelDealOffer && (
        <Modal
          isOpen={Boolean(cancelDealOffer)}
          onClose={() => setCancelDealOffer(null)}
          title="Cancel Offer Request"
          subtitle={`#KS-OFFER-${cancelDealOffer.id}`}
          maxWidth="max-w-md"
        >
          <div className="space-y-4">
            <p className="text-sm text-gray-700">
              Are you sure you want to cancel your counter-offer for{" "}
              <strong>{translateCrop(cancelDealOffer.crop_name, t)}</strong>?
            </p>
            <p className="text-xs text-gray-500">
              This will withdraw your pending negotiation terms.
            </p>

            <div className="flex justify-end gap-2 pt-2 border-t border-gray-100">
              <Button
                variant="outline"
                onClick={() => setCancelDealOffer(null)}
                disabled={cancellingDeal}
              >
                Back
              </Button>
              <Button
                variant="primary"
                loading={cancellingDeal}
                onClick={handleCancelDealSubmit}
                className="bg-gray-800 hover:bg-gray-900 text-white"
              >
                Confirm Cancellation
              </Button>
            </div>
          </div>
        </Modal>
      )}

      {/* MODAL 6: CONSIGNMENT TRACKING MODAL */}
      {trackingContract && (
        <ConsignmentTrackingModal
          isOpen={Boolean(trackingContract)}
          onClose={() => setTrackingContract(null)}
          contract={trackingContract}
          onStageAdvanced={(contractId, newStage) => {
            setOffers((prev) =>
              prev.map((o) =>
                o.contract_id === contractId ? { ...o, contract_stage: newStage } : o
              )
            );
            fetchOffers();
          }}
        />
      )}
    </div>
  );
}

export default BuyerMyOffers;
