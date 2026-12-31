import { useState, useMemo, useEffect } from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import {
  ReceiptText,
  Search,
  Filter,
  ArrowUpDown,
  RotateCcw,
  Building2,
  User,
  CheckCircle2,
  Clock,
  Truck,
  MapPin,
  Calendar,
  FileText,
  ShieldCheck,
  ChevronRight,
  X,
  PhoneCall,
  Sparkles,
  RefreshCw,
  ShoppingBasket,
  TrendingUp,
  Package,
  Layers,
  Star,
  ExternalLink,
  Info,
  AlertTriangle,
  Ban,
  ArrowRight,
} from "lucide-react";
import api from "../../services/api";
import { Card } from "../../components/ui/Card";
import { Badge } from "../../components/ui/Badge";
import { Button } from "../../components/ui/Button";
import { Modal } from "../../components/ui/Modal";
import { Avatar } from "../../components/ui/Avatar";
import { CropImage } from "../../components/ui/CropImage";
import { LoadingState } from "../../components/ui/LoadingState";
import { ConsignmentTrackingModal } from "../../components/ConsignmentTrackingModal";
import {
  translateCrop,
  translateGrade,
  translateUnit,
  translateStatus,
  translateDistrict,
  translateState,
} from "../../utils/translationHelpers";

export const STAGE_CONFIG = {
  order_confirmed: {
    label: "Order Confirmed",
    pct: 15,
    badgeVariant: "emerald",
    nextStage: "pickup_completed",
    nextBtnText: "Mark Pickup Completed",
    nextBtnVariant: "amber",
  },
  pickup_completed: {
    label: "Pickup Completed",
    pct: 35,
    badgeVariant: "amber",
    nextStage: "in_delivery",
    nextBtnText: "Mark In Delivery",
    nextBtnVariant: "blue",
  },
  in_delivery: {
    label: "In Delivery",
    pct: 60,
    badgeVariant: "blue",
    nextStage: "delivered",
    nextBtnText: "Mark Delivered",
    nextBtnVariant: "purple",
  },
  delivered: {
    label: "Delivered",
    pct: 80,
    badgeVariant: "purple",
    nextStage: "payment_initiated",
    nextBtnText: "Initiate Payment",
    nextBtnVariant: "indigo",
  },
  payment_initiated: {
    label: "Payment Initiated",
    pct: 95,
    badgeVariant: "indigo",
    nextStage: "payment_successful",
    nextBtnText: "Complete Payment",
    nextBtnVariant: "emerald",
  },
  payment_successful: {
    label: "Payment Successful",
    pct: 100,
    badgeVariant: "emerald",
    nextStage: null,
    nextBtnText: null,
  },
  cancelled: {
    label: "Cancelled",
    pct: 0,
    badgeVariant: "red",
    nextStage: null,
    nextBtnText: null,
  },
};

const CANCELLATION_REASONS = [
  "Farmer unavailable",
  "Quality issue on inspection",
  "Logistics failure",
  "Mutual agreement",
  "Price discrepancy",
  "Other",
];

export function BuyerContracts() {
  const { t } = useTranslation();
  const [contractsList, setContractsList] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshSpin, setRefreshSpin] = useState(false);
  const [actionLoadingId, setActionLoadingId] = useState(null);

  // Filters state
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCrop, setSelectedCrop] = useState("all");
  const [selectedStage, setSelectedStage] = useState("all");
  const [selectedStatus, setSelectedStatus] = useState("all");
  const [sortBy, setSortBy] = useState("newest"); // 'newest', 'oldest', 'highest_value', 'lowest_value'

  // Modals state
  const [selectedContract, setSelectedContract] = useState(null);
  const [selectedSellerProfile, setSelectedSellerProfile] = useState(null);
  const [trackingContract, setTrackingContract] = useState(null);

  // Cancellation Modal state
  const [cancelModalContract, setCancelModalContract] = useState(null);
  const [cancelReason, setCancelReason] = useState(CANCELLATION_REASONS[0]);
  const [cancelNotes, setCancelNotes] = useState("");
  const [cancelSubmitting, setCancelSubmitting] = useState(false);

  // Fetch real buyer contracts from MySQL (silent background refresh avoids unmounting list/modals)
  const fetchContracts = async ({ silent = false } = {}) => {
    try {
      if (!silent) setLoading(true);
      const res = await api.get("/api/contracts/buyer");
      const contracts = res?.contracts || res?.data?.contracts || (Array.isArray(res) ? res : []);
      const normalized = contracts.map((c) => {
        const stageKey = c.stage || (c.status === "completed" ? "payment_successful" : c.status === "cancelled" ? "cancelled" : "order_confirmed");
        const stageInfo = STAGE_CONFIG[stageKey] || STAGE_CONFIG.order_confirmed;

        return {
          id: `CON-${String(c.id).padStart(4, "0")}`,
          rawId: c.id,
          produceId: c.produce_id,
          cropName: c.crop_name,
          variety: c.crop_name,
          qualityGrade: c.quality_grade || "Grade A",
          sellerId: c.farmer_id || c.fpo_id,
          sellerName: c.seller_name || "Partner Farmer",
          sellerAvatar: c.seller_avatar || null,
          sellerType: c.seller_type === "fpo" ? "FPO" : "Farmer",
          sellerLocation: `${c.seller_village ? c.seller_village + ", " : ""}${c.seller_district ? c.seller_district + ", " : ""}${c.seller_state || ""}`,
          sellerDistrict: c.seller_district || "Local Region",
          sellerState: c.seller_state || "India",
          sellerPhone: c.farmer_phone || c.fpo_phone || "+91 98765 43210",
          quantity: Number(c.quantity) || 0,
          unit: c.unit || "kg",
          agreedPrice: Number(c.agreed_price) || 0,
          totalAmount: Number(c.total_amount) || 0,
          deliveryLocation: c.delivery_location || "Default Warehouse",
          requiredBy: c.required_by ? String(c.required_by).slice(0, 10) : "",
          createdAt: c.created_at ? String(c.created_at).slice(0, 10) : "",
          status: c.status,
          stage: stageKey,
          stageLabel: stageInfo.label,
          progressPct: stageInfo.pct,
          badgeVariant: stageInfo.badgeVariant,
          nextStage: stageInfo.nextStage,
          nextBtnText: stageInfo.nextBtnText,
          nextBtnVariant: stageInfo.nextBtnVariant,
          cancelledBy: c.cancelled_by,
          cancellationReason: c.cancellation_reason,
          cancelledAt: c.cancelled_at,
        };
      });
      setContractsList(normalized);
    } catch (err) {
      console.error("Error fetching buyer contracts:", err);
    } finally {
      if (!silent) setLoading(false);
    }
  };

  useEffect(() => {
    fetchContracts();
  }, []);

  const handleRefresh = async () => {
    setRefreshSpin(true);
    await fetchContracts({ silent: true });
    setRefreshSpin(false);
  };

  // Handle Sequential Stage Advancement
  const handleAdvanceStage = async (contract) => {
    if (!contract.nextStage) return;

    try {
      setActionLoadingId(contract.rawId);
      await api.patch(`/api/contracts/${contract.rawId}/stage`, {
        stage: contract.nextStage,
      });
      await fetchContracts({ silent: true });
    } catch (err) {
      console.error("Error advancing contract stage:", err);
      alert(err.response?.data?.message || "Failed to advance stage.");
    } finally {
      setActionLoadingId(null);
    }
  };

  // Handle Deal Cancellation
  const handleConfirmCancellation = async (e) => {
    e.preventDefault();
    if (!cancelModalContract) return;

    const finalReason = cancelReason === "Other" ? cancelNotes.trim() : cancelReason;
    if (!finalReason) {
      alert("Please provide a reason for cancellation.");
      return;
    }

    try {
      setCancelSubmitting(true);
      await api.post(`/api/contracts/${cancelModalContract.rawId}/cancel`, {
        reason: finalReason,
      });
      setCancelModalContract(null);
      setCancelReason(CANCELLATION_REASONS[0]);
      setCancelNotes("");
      await fetchContracts({ silent: true });
    } catch (err) {
      console.error("Error cancelling contract:", err);
      alert(err.response?.data?.message || "Failed to cancel deal.");
    } finally {
      setCancelSubmitting(false);
    }
  };

  // Derive unique crops from active contracts
  const uniqueCrops = useMemo(() => {
    return Array.from(new Set(contractsList.map((c) => c.cropName).filter(Boolean))).sort();
  }, [contractsList]);

  // Filter & Sort Engine
  const filteredContracts = useMemo(() => {
    return contractsList.filter((contract) => {
      // 1. Search Query
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const matchId = contract.id?.toLowerCase().includes(q);
        const matchCrop = contract.cropName?.toLowerCase().includes(q);
        const matchVariety = contract.variety?.toLowerCase().includes(q);
        const matchSeller = contract.sellerName?.toLowerCase().includes(q);
        const matchDistrict = contract.sellerDistrict?.toLowerCase().includes(q);
        const matchState = contract.sellerState?.toLowerCase().includes(q);
        const matchLocation = contract.deliveryLocation?.toLowerCase().includes(q);

        if (!matchId && !matchCrop && !matchVariety && !matchSeller && !matchDistrict && !matchState && !matchLocation) {
          return false;
        }
      }

      // 2. Crop Filter
      if (selectedCrop !== "all") {
        if (contract.cropName.toLowerCase() !== selectedCrop.toLowerCase()) return false;
      }

      // 3. Stage Filter
      if (selectedStage !== "all") {
        if (contract.stage !== selectedStage) return false;
      }

      // 4. Status Filter
      if (selectedStatus !== "all") {
        if (contract.status !== selectedStatus) return false;
      }

      return true;
    }).sort((a, b) => {
      if (sortBy === "newest") {
        return new Date(b.createdAt) - new Date(a.createdAt);
      }
      if (sortBy === "oldest") {
        return new Date(a.createdAt) - new Date(b.createdAt);
      }
      if (sortBy === "highest_value") {
        return b.totalAmount - a.totalAmount;
      }
      if (sortBy === "lowest_value") {
        return a.totalAmount - b.totalAmount;
      }
      return 0;
    });
  }, [
    contractsList,
    searchQuery,
    selectedCrop,
    selectedStage,
    selectedStatus,
    sortBy,
  ]);

  // Dynamic Summary Metrics
  const metrics = useMemo(() => {
    const totalActive = contractsList.filter((c) => c.status === "active").length;
    const completedCount = contractsList.filter((c) => c.status === "completed" || c.stage === "payment_successful").length;
    const cancelledCount = contractsList.filter((c) => c.status === "cancelled").length;
    const totalCommittedValue = contractsList.reduce((acc, c) => acc + c.totalAmount, 0);

    return {
      totalActive,
      completedCount,
      cancelledCount,
      totalCommittedValue,
    };
  }, [contractsList]);

  const clearFilters = () => {
    setSearchQuery("");
    setSelectedCrop("all");
    setSelectedStage("all");
    setSelectedStatus("all");
    setSortBy("newest");
  };

  const hasActiveFilters =
    searchQuery ||
    selectedCrop !== "all" ||
    selectedStage !== "all" ||
    selectedStatus !== "all" ||
    sortBy !== "newest";

  return (
    <div className="space-y-6 sm:space-y-8">
      {/* ======================================================== */}
      {/* 1. HEADER SECTION                                        */}
      {/* ======================================================== */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-2 border-b border-gray-100">
        <div>
          <div className="flex items-center gap-2">
            <span className="p-2 rounded-xl bg-emerald-100/80 text-emerald-800">
              <ReceiptText size={22} />
            </span>
            <h1 className="text-xl sm:text-2xl font-black text-gray-900 tracking-tight">
              {t("buyer_contracts.title")}
            </h1>
          </div>
          <p className="text-xs sm:text-sm text-gray-500 mt-1">
            Real confirmed contracts, sequential lifecycle tracking, and verified settlements.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <Button
            variant="outline"
            size="sm"
            onClick={handleRefresh}
            loading={refreshSpin}
            className="border-gray-200 text-gray-700 hover:bg-gray-50 shadow-2xs cursor-pointer"
            icon={RefreshCw}
          >
            {t("buyer_requirements.refresh")}
          </Button>

          <Link to="/buyer/offers">
            <Button
              size="sm"
              className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold shadow-xs cursor-pointer"
              icon={ShoppingBasket}
            >
              Find More Farmers
            </Button>
          </Link>
        </div>
      </div>

      {/* ======================================================== */}
      {/* 2. SUMMARY METRICS CARDS                                 */}
      {/* ======================================================== */}
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-3.5 sm:gap-4">
        <Card className="p-4 border-gray-200/90 shadow-2xs bg-gradient-to-br from-white to-blue-50/20">
          <div className="flex items-center justify-between pb-1.5">
            <span className="text-xs font-semibold text-gray-500 uppercase tracking-wider">
              Active Contracts
            </span>
            <div className="h-8 w-8 rounded-lg bg-blue-100/70 text-blue-700 flex items-center justify-center">
              <Clock size={17} />
            </div>
          </div>
          <div className="text-2xl font-black text-blue-900 tracking-tight">
            {metrics.totalActive}
          </div>
          <span className="text-[11px] text-blue-600 mt-0.5 block">
            Fulfillment in progress
          </span>
        </Card>

        <Card className="p-4 border-gray-200/90 shadow-2xs bg-gradient-to-br from-white to-emerald-50/20">
          <div className="flex items-center justify-between pb-1.5">
            <span className="text-xs font-semibold text-gray-500 uppercase tracking-wider">
              Completed Deals
            </span>
            <div className="h-8 w-8 rounded-lg bg-emerald-100/70 text-emerald-700 flex items-center justify-center">
              <CheckCircle2 size={17} />
            </div>
          </div>
          <div className="text-2xl font-black text-emerald-900 tracking-tight">
            {metrics.completedCount}
          </div>
          <span className="text-[11px] text-emerald-600 mt-0.5 block">
            Payment settled
          </span>
        </Card>

        <Card className="p-4 border-gray-200/90 shadow-2xs bg-gradient-to-br from-white to-red-50/20">
          <div className="flex items-center justify-between pb-1.5">
            <span className="text-xs font-semibold text-gray-500 uppercase tracking-wider">
              Cancelled Deals
            </span>
            <div className="h-8 w-8 rounded-lg bg-red-100/70 text-red-700 flex items-center justify-center">
              <Ban size={17} />
            </div>
          </div>
          <div className="text-2xl font-black text-red-900 tracking-tight">
            {metrics.cancelledCount}
          </div>
          <span className="text-[11px] text-red-600 mt-0.5 block">
            Prior to delivery
          </span>
        </Card>

        <Card className="p-4 border-gray-200/90 shadow-2xs bg-gradient-to-br from-white to-purple-50/20">
          <div className="flex items-center justify-between pb-1.5">
            <span className="text-xs font-semibold text-gray-500 uppercase tracking-wider">
              Total Contract Value
            </span>
            <div className="h-8 w-8 rounded-lg bg-purple-100/70 text-purple-700 flex items-center justify-center">
              <TrendingUp size={17} />
            </div>
          </div>
          <div className="text-2xl font-black text-purple-900 tracking-tight">
            ₹{(metrics.totalCommittedValue / 100000).toFixed(1)}L
          </div>
          <span className="text-[11px] text-purple-600 mt-0.5 block">
            Across confirmed deals
          </span>
        </Card>
      </div>

      {/* ======================================================== */}
      {/* 3. FILTER & SEARCH BAR                                   */}
      {/* ======================================================== */}
      <Card className="p-4 sm:p-5 border-gray-200/90 shadow-2xs space-y-3.5">
        <div className="flex items-center justify-between pb-3 border-b border-gray-100">
          <div className="flex items-center gap-2">
            <Filter size={16} className="text-gray-500" />
            <h3 className="text-xs sm:text-sm font-bold text-gray-900 uppercase tracking-wider">
              {t("common.filter")}
            </h3>
          </div>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={clearFilters}
              className="text-xs text-emerald-600 hover:text-emerald-700 font-semibold hover:underline cursor-pointer"
            >
              {t("common.reset")}
            </button>
          )}
        </div>

        {/* Filter Controls Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 text-xs">
          {/* Search */}
          <div className="relative sm:col-span-2 lg:col-span-1">
            <Search size={15} className="absolute left-3 top-2.5 text-gray-400" />
            <input
              type="text"
              placeholder="Search by contract ID, crop, or farmer..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-9 pr-3 py-2 bg-gray-50/70 border border-gray-200 rounded-lg text-xs focus:bg-white focus:outline-emerald-500 transition-colors"
            />
          </div>

          {/* Crop Dropdown */}
          <div>
            <select
              value={selectedCrop}
              onChange={(e) => setSelectedCrop(e.target.value)}
              className="w-full px-3 py-2 bg-gray-50/70 border border-gray-200 rounded-lg text-xs focus:bg-white focus:outline-emerald-500 transition-colors cursor-pointer"
            >
              <option value="all">{t("buyer_requirements.allCrops")} ({uniqueCrops.length})</option>
              {uniqueCrops.map((c) => (
                <option key={c} value={c}>
                  {translateCrop(c, t)}
                </option>
              ))}
            </select>
          </div>

          {/* Stage Dropdown */}
          <div>
            <select
              value={selectedStage}
              onChange={(e) => setSelectedStage(e.target.value)}
              className="w-full px-3 py-2 bg-gray-50/70 border border-gray-200 rounded-lg text-xs focus:bg-white focus:outline-emerald-500 transition-colors cursor-pointer"
            >
              <option value="all">All Stages</option>
              <option value="order_confirmed">Order Confirmed</option>
              <option value="pickup_completed">Pickup Completed</option>
              <option value="in_delivery">In Delivery</option>
              <option value="delivered">Delivered</option>
              <option value="payment_initiated">Payment Initiated</option>
              <option value="payment_successful">Payment Successful</option>
              <option value="cancelled">Cancelled</option>
            </select>
          </div>

          {/* Status Dropdown */}
          <div>
            <select
              value={selectedStatus}
              onChange={(e) => setSelectedStatus(e.target.value)}
              className="w-full px-3 py-2 bg-gray-50/70 border border-gray-200 rounded-lg text-xs focus:bg-white focus:outline-emerald-500 transition-colors cursor-pointer"
            >
              <option value="all">All Statuses</option>
              <option value="active">Active</option>
              <option value="completed">Completed</option>
              <option value="cancelled">Cancelled</option>
            </select>
          </div>

          {/* Sort By Dropdown */}
          <div>
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              className="w-full px-3 py-2 bg-white border border-gray-200 rounded-lg text-xs font-semibold text-gray-700 cursor-pointer"
            >
              <option value="newest">Newest First</option>
              <option value="oldest">Oldest First</option>
              <option value="highest_value">Highest Contract Value</option>
              <option value="lowest_value">Lowest Contract Value</option>
            </select>
          </div>
        </div>
      </Card>

      {/* ======================================================== */}
      {/* 4. CONTRACTS LIST / EMPTY STATES                         */}
      {/* ======================================================== */}
      {loading ? (
        <Card className="p-12 text-center border-gray-200/90 rounded-2xl bg-white shadow-2xs">
          <LoadingState message="Loading your contracts from database..." />
        </Card>
      ) : contractsList.length === 0 ? (
        /* Empty State: Buyer has 0 confirmed deals */
        <Card className="p-12 text-center border-gray-200/90 rounded-2xl bg-white shadow-2xs">
          <div className="max-w-md mx-auto space-y-4">
            <div className="w-16 h-16 bg-blue-50 text-blue-600 rounded-full flex items-center justify-center mx-auto shadow-inner">
              <ReceiptText size={32} />
            </div>
            <h3 className="text-lg font-bold text-gray-900">
              No confirmed deals yet
            </h3>
            <p className="text-sm text-gray-500 leading-relaxed">
              Confirmed deals and procurement contracts will appear here once you initiate or accept a deal with a farmer.
            </p>
            <div className="pt-2">
              <Link to="/buyer/offers">
                <Button
                  className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold px-5 py-2.5 rounded-xl shadow-xs"
                  icon={ShoppingBasket}
                >
                  Discover Farmers & Available Lots
                </Button>
              </Link>
            </div>
          </div>
        </Card>
      ) : filteredContracts.length === 0 ? (
        /* Empty State: Filter mismatch */
        <Card className="p-8 text-center border-gray-200/90 rounded-2xl bg-white shadow-2xs">
          <div className="max-w-md mx-auto space-y-3">
            <div className="w-12 h-12 bg-gray-100 text-gray-400 rounded-full flex items-center justify-center mx-auto">
              <Filter size={24} />
            </div>
            <h3 className="text-sm font-bold text-gray-900">
              {t("common.none")}
            </h3>
            <p className="text-xs text-gray-500 leading-relaxed">
              No contracts match your search and filter criteria.
            </p>
            <div className="pt-2 flex justify-center">
              <Button size="sm" variant="outline" onClick={clearFilters} className="cursor-pointer">
                {t("common.reset")}
              </Button>
            </div>
          </div>
        </Card>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {filteredContracts.map((contract) => {
            const isCancelled = contract.status === "cancelled" || contract.stage === "cancelled";
            const isCompleted = contract.status === "completed" || contract.stage === "payment_successful";
            const canCancel = !isCancelled && !isCompleted && ["order_confirmed", "pickup_completed", "in_delivery"].includes(contract.stage);

            return (
              <Card
                key={contract.id}
                className="bg-white border border-gray-200/90 hover:border-emerald-400 hover:shadow-md rounded-2xl p-5 transition-all duration-200 flex flex-col justify-between"
              >
                <div className="space-y-4">
                  {/* Row 1: Crop Identity & Total Value Header */}
                  <div className="flex items-start justify-between gap-3 pb-3 border-b border-gray-100">
                    <div className="flex items-center gap-3 min-w-0">
                      <CropImage
                        crop={contract.cropName}
                        size="card"
                        className="rounded-xl shadow-xs shrink-0 border border-gray-200"
                      />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-[11px] font-mono font-bold text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                            #{contract.id}
                          </span>
                          <span className="text-[10px] font-semibold text-gray-500 bg-gray-100 px-1.5 py-0.5 rounded">
                            {translateGrade(contract.qualityGrade, t)}
                          </span>
                        </div>
                        <h2 className="text-lg font-bold text-gray-900 mt-1 truncate">
                          {translateCrop(contract.cropName, t)}
                        </h2>
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      <span className="text-[10px] text-gray-400 uppercase font-semibold block">
                        Contract Value
                      </span>
                      <span className="text-xl sm:text-2xl font-black text-gray-900 tracking-tight">
                        ₹{contract.totalAmount.toLocaleString()}
                      </span>
                      <span className="text-[11px] font-bold text-emerald-700 block">
                        ₹{contract.agreedPrice.toLocaleString()} / {translateUnit(contract.unit, t)}
                      </span>
                    </div>
                  </div>

                  {/* Row 2: Seller Identity */}
                  <div className="p-3 bg-gray-50/70 rounded-xl border border-gray-100 flex items-center justify-between gap-2.5">
                    <button
                      type="button"
                      onClick={() => setSelectedSellerProfile(contract)}
                      className="flex items-center gap-2.5 text-left group/seller cursor-pointer min-w-0"
                    >
                      <Avatar
                        src={contract.sellerAvatar || null}
                        name={contract.sellerName}
                        role={contract.sellerType === "FPO" ? "fpo" : "farmer"}
                        size="sm"
                        ring
                        className="group-hover/seller:scale-105 transition-transform shrink-0"
                      />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="font-bold text-xs sm:text-sm text-gray-900 group-hover/seller:text-emerald-700 transition-colors truncate">
                            {contract.sellerName}
                          </span>
                          <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                            {contract.sellerType}
                          </span>
                        </div>
                        <p className="text-[11px] text-gray-500 flex items-center gap-1 mt-0.5 truncate">
                          <MapPin size={11} className="shrink-0 text-emerald-600" />
                          {contract.sellerLocation}
                        </p>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => setSelectedSellerProfile(contract)}
                      className="text-xs font-semibold text-emerald-600 hover:text-emerald-800 shrink-0 cursor-pointer"
                    >
                      {t("buyer_offers.viewProfile")} →
                    </button>
                  </div>

                  {/* Row 3: Specifications Grid */}
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-xs">
                    <div className="p-2.5 bg-white rounded-lg border border-gray-100 shadow-2xs">
                      <span className="text-[10px] text-gray-400 block font-medium uppercase">
                        Contract Quantity
                      </span>
                      <span className="font-bold text-gray-900 text-sm mt-0.5 block">
                        {contract.quantity.toLocaleString()} {translateUnit(contract.unit, t)}
                      </span>
                    </div>

                    <div className="p-2.5 bg-white rounded-lg border border-gray-100 shadow-2xs">
                      <span className="text-[10px] text-gray-400 block font-medium uppercase">
                        Required By
                      </span>
                      <span className="font-bold text-gray-900 text-sm mt-0.5 block flex items-center gap-1">
                        <Calendar size={13} className="text-gray-500" />
                        {contract.requiredBy ? new Date(contract.requiredBy).toLocaleDateString() : "Flexible"}
                      </span>
                    </div>

                    <div className="col-span-2 sm:col-span-1 p-2.5 bg-white rounded-lg border border-gray-100 shadow-2xs">
                      <span className="text-[10px] text-gray-400 block font-medium uppercase">
                        Contract Date
                      </span>
                      <span className="font-bold text-gray-800 text-sm mt-0.5 block">
                        {contract.createdAt ? new Date(contract.createdAt).toLocaleDateString() : ""}
                      </span>
                    </div>
                  </div>

                  {/* Delivery Location Note */}
                  <div className="text-[11px] text-gray-600 bg-gray-50/60 p-2 rounded-lg border border-gray-100 flex items-center gap-1.5">
                    <MapPin size={13} className="text-emerald-600 shrink-0" />
                    <span className="truncate">
                      <strong>Delivery Destination:</strong> {contract.deliveryLocation}
                    </span>
                  </div>

                  {/* Row 4: Sequential Fulfillment Progress Tracker */}
                  <div className="space-y-2 pt-1 border-t border-gray-100">
                    <div className="flex items-center justify-between text-xs">
                      <div className="flex items-center gap-1.5">
                        <Truck size={14} className="text-emerald-700" />
                        <span className="font-bold text-gray-900">
                          {t("common.status")}:
                        </span>
                        <Badge variant={contract.badgeVariant} dot>
                          {contract.stageLabel}
                        </Badge>
                      </div>
                      <span className="text-[11px] font-bold text-gray-500">
                        {contract.progressPct}%
                      </span>
                    </div>

                    {/* Progress Bar Line */}
                    <div className="w-full bg-gray-100 rounded-full h-2 overflow-hidden">
                      <div
                        className={`h-2 rounded-full transition-all duration-500 ${
                          isCancelled
                            ? "bg-red-500"
                            : isCompleted
                            ? "bg-emerald-600"
                            : contract.stage === "in_delivery"
                            ? "bg-blue-600"
                            : contract.stage === "pickup_completed"
                            ? "bg-amber-500"
                            : "bg-emerald-500"
                        }`}
                        style={{ width: `${contract.progressPct}%` }}
                      />
                    </div>

                    {/* Cancellation reason banner if cancelled */}
                    {isCancelled && contract.cancellationReason && (
                      <div className="p-2.5 bg-red-50 border border-red-200 rounded-lg text-red-800 text-[11px]">
                        <strong>Cancellation Reason:</strong> {contract.cancellationReason}
                      </div>
                    )}
                  </div>
                </div>

                {/* Card Action Controls */}
                <div className="pt-4 mt-4 border-t border-gray-100 flex items-center justify-between gap-2.5 flex-wrap">
                  <div className="flex items-center gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      className="border-gray-200 text-gray-700 hover:bg-gray-50 text-xs font-semibold cursor-pointer"
                      icon={FileText}
                      onClick={() => setSelectedContract(contract)}
                    >
                      {t("common.details")}
                    </Button>

                    <Button
                      size="sm"
                      variant="outline"
                      className="border-emerald-200 text-emerald-700 hover:bg-emerald-50 text-xs font-semibold cursor-pointer"
                      icon={Truck}
                      onClick={() => setTrackingContract(contract)}
                    >
                      Track
                    </Button>

                    {/* Cancel Deal Action (Allowed only prior to delivery) */}
                    {canCancel && (
                      <Button
                        size="sm"
                        variant="outline"
                        className="border-red-200 text-red-700 hover:bg-red-50 text-xs font-semibold cursor-pointer"
                        icon={Ban}
                        onClick={() => {
                          setCancelModalContract(contract);
                          setCancelReason(CANCELLATION_REASONS[0]);
                          setCancelNotes("");
                        }}
                      >
                        Cancel Deal
                      </Button>
                    )}
                  </div>

                  {/* Sequential Stage Advance Button */}
                  <div>
                    {contract.nextBtnText && !isCancelled && (
                      <Button
                        size="sm"
                        disabled={actionLoadingId === contract.rawId}
                        className={`text-white font-bold text-xs cursor-pointer shadow-xs ${
                          contract.stage === "delivered"
                            ? "bg-indigo-600 hover:bg-indigo-700"
                            : contract.stage === "payment_initiated"
                            ? "bg-emerald-600 hover:bg-emerald-700"
                            : "bg-emerald-600 hover:bg-emerald-700"
                        }`}
                        onClick={() => handleAdvanceStage(contract)}
                      >
                        {actionLoadingId === contract.rawId ? "Updating..." : `${contract.nextBtnText} →`}
                      </Button>
                    )}

                    {isCompleted && (
                      <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-lg border border-emerald-200">
                        <CheckCircle2 size={13} /> Sourced & Paid
                      </span>
                    )}
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* ======================================================== */}
      {/* 5. CONTRACT DETAIL MODAL                                 */}
      {/* ======================================================== */}
      <Modal
        isOpen={Boolean(selectedContract)}
        onClose={() => setSelectedContract(null)}
        title={selectedContract ? `#${selectedContract.id}: ${translateCrop(selectedContract.cropName, t)}` : "Contract Details"}
        subtitle={selectedContract ? `Status: ${selectedContract.stageLabel}` : ""}
      >
        {selectedContract && (
          <div className="space-y-4 text-xs sm:text-sm text-gray-700">
            {/* Header Identity Row */}
            <div className="p-3.5 bg-gray-50 rounded-xl border border-gray-200 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <CropImage
                  crop={selectedContract.cropName}
                  size="card"
                  className="rounded-xl shadow-xs shrink-0 border border-gray-200"
                />
                <div>
                  <h3 className="font-bold text-gray-900 text-base">
                    {translateCrop(selectedContract.cropName, t)}
                  </h3>
                  <p className="text-xs text-gray-500">
                    Grade: <strong>{translateGrade(selectedContract.qualityGrade, t)}</strong> • Stage:{" "}
                    <span className="font-bold text-emerald-700">{selectedContract.stageLabel}</span>
                  </p>
                </div>
              </div>

              <div className="text-right">
                <span className="text-[10px] text-gray-400 uppercase font-semibold block">
                  Total Value
                </span>
                <span className="font-black text-gray-900 text-lg">
                  ₹{selectedContract.totalAmount.toLocaleString()}
                </span>
              </div>
            </div>

            {/* Specifications Summary */}
            <div className="border border-gray-100 p-3.5 rounded-xl bg-gray-50/50 space-y-2 text-xs">
              <div className="flex justify-between items-center pb-2 border-b border-gray-200/60">
                <span className="text-gray-500">Contract Quantity:</span>
                <span className="font-bold text-gray-900">
                  {selectedContract.quantity.toLocaleString()} {translateUnit(selectedContract.unit, t)}
                </span>
              </div>

              <div className="flex justify-between items-center pb-2 border-b border-gray-200/60">
                <span className="text-gray-500">Agreed Price per Unit:</span>
                <span className="font-extrabold text-emerald-800">
                  ₹{selectedContract.agreedPrice.toLocaleString()} / {translateUnit(selectedContract.unit, t)}
                </span>
              </div>

              <div className="flex justify-between items-center pb-2 border-b border-gray-200/60">
                <span className="text-gray-500">Partner Farmer:</span>
                <span className="font-medium text-gray-800">
                  {selectedContract.sellerName} ({selectedContract.sellerPhone})
                </span>
              </div>

              <div className="flex justify-between items-center pb-2 border-b border-gray-200/60">
                <span className="text-gray-500">Origin Location:</span>
                <span className="font-medium text-gray-800 text-right">
                  {selectedContract.sellerLocation}
                </span>
              </div>

              <div className="flex justify-between items-center pb-2 border-b border-gray-200/60">
                <span className="text-gray-500">Delivery Location:</span>
                <span className="font-medium text-gray-800 text-right">
                  {selectedContract.deliveryLocation}
                </span>
              </div>

              <div className="flex justify-between items-center">
                <span className="text-gray-500">Contract Created Date:</span>
                <span className="font-medium text-gray-800">
                  {selectedContract.createdAt ? new Date(selectedContract.createdAt).toLocaleDateString() : ""}
                </span>
              </div>
            </div>

            {/* If Cancelled, show cancellation details */}
            {selectedContract.status === "cancelled" && (
              <div className="p-3 bg-red-50 border border-red-200 rounded-xl space-y-1 text-xs text-red-900">
                <h4 className="font-bold flex items-center gap-1.5">
                  <AlertTriangle size={14} className="text-red-600" />
                  Deal Cancelled
                </h4>
                <p>
                  <strong>Reason:</strong> {selectedContract.cancellationReason || "Mutual agreement"}
                </p>
                {selectedContract.cancelledAt && (
                  <p className="text-[11px] text-red-700">
                    Cancelled on {new Date(selectedContract.cancelledAt).toLocaleString()}
                  </p>
                )}
              </div>
            )}

            <div className="pt-2 border-t border-gray-100 flex justify-end">
              <Button
                size="sm"
                className="bg-emerald-600 hover:bg-emerald-700 text-white font-semibold cursor-pointer"
                onClick={() => setSelectedContract(null)}
              >
                {t("common.close")}
              </Button>
            </div>
          </div>
        )}
      </Modal>

      {/* ======================================================== */}
      {/* 6. DEAL CANCELLATION WARNING & REASON MODAL              */}
      {/* ======================================================== */}
      <Modal
        isOpen={Boolean(cancelModalContract)}
        onClose={() => setCancelModalContract(null)}
        title="Cancel Confirmed Deal"
        subtitle={cancelModalContract ? `#${cancelModalContract.id} - ${cancelModalContract.cropName}` : ""}
      >
        {cancelModalContract && (
          <form onSubmit={handleConfirmCancellation} className="space-y-4 text-xs sm:text-sm text-gray-700">
            {/* Warning Alert */}
            <div className="p-3.5 bg-red-50 border border-red-200 rounded-xl text-red-900 flex items-start gap-2.5">
              <AlertTriangle size={18} className="text-red-600 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <h4 className="font-bold text-red-800">
                  Are you sure you want to cancel this deal?
                </h4>
                <p className="text-xs text-red-700 leading-relaxed">
                  Cancelling will immediately terminate the contract with farmer <strong>{cancelModalContract.sellerName}</strong> and revert the {cancelModalContract.quantity} {cancelModalContract.unit} lot back to available stock. This action cannot be undone.
                </p>
              </div>
            </div>

            {/* Mandatory Structured Reason Dropdown */}
            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-gray-700">
                Select Cancellation Reason *
              </label>
              <select
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
                className="w-full px-3 py-2 bg-white border border-gray-300 rounded-lg text-xs font-medium focus:outline-emerald-500 cursor-pointer"
                required
              >
                {CANCELLATION_REASONS.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </div>

            {/* Additional Explanation if 'Other' */}
            {cancelReason === "Other" && (
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-gray-700">
                  Please provide details *
                </label>
                <textarea
                  value={cancelNotes}
                  onChange={(e) => setCancelNotes(e.target.value)}
                  rows={2}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg text-xs focus:outline-emerald-500"
                  placeholder="Explain why this deal is being cancelled..."
                  required
                />
              </div>
            )}

            {/* Modal Actions */}
            <div className="pt-3 border-t border-gray-100 flex items-center justify-end gap-2.5">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setCancelModalContract(null)}
              >
                {t("common.cancel")}
              </Button>

              <Button
                type="submit"
                size="sm"
                disabled={cancelSubmitting}
                className="bg-red-600 hover:bg-red-700 text-white font-bold cursor-pointer"
              >
                {cancelSubmitting ? "Cancelling Deal..." : "Confirm Cancellation"}
              </Button>
            </div>
          </form>
        )}
      </Modal>

      {/* ======================================================== */}
      {/* 7. SELLER PROFILE MODAL                                  */}
      {/* ======================================================== */}
      <Modal
        isOpen={Boolean(selectedSellerProfile)}
        onClose={() => setSelectedSellerProfile(null)}
        title={t("buyer_offers.viewProfile")}
        subtitle={selectedSellerProfile ? `${selectedSellerProfile.sellerName}` : ""}
      >
        {selectedSellerProfile && (
          <div className="space-y-4 text-xs sm:text-sm text-gray-700">
            <div className="flex items-center gap-3 p-3 bg-gray-50 rounded-xl border border-gray-200">
              <Avatar
                src={selectedSellerProfile.sellerAvatar || null}
                name={selectedSellerProfile.sellerName}
                role={selectedSellerProfile.sellerType === "FPO" ? "fpo" : "farmer"}
                size="lg"
                ring
              />
              <div>
                <h3 className="font-bold text-gray-900 text-base">
                  {selectedSellerProfile.sellerName}
                </h3>
                <p className="text-xs text-gray-500">
                  {selectedSellerProfile.sellerLocation}
                </p>
                <p className="text-xs text-emerald-700 font-semibold mt-0.5">
                  Phone: {selectedSellerProfile.sellerPhone}
                </p>
              </div>
            </div>

            <div className="pt-2 border-t border-gray-100 flex justify-end">
              <Button
                size="sm"
                className="bg-emerald-600 hover:bg-emerald-700 text-white font-semibold"
                onClick={() => setSelectedSellerProfile(null)}
              >
                {t("common.close")}
              </Button>
            </div>
          </div>
        )}
      </Modal>

      {/* Real Consignment Tracking Modal */}
      <ConsignmentTrackingModal
        isOpen={Boolean(trackingContract)}
        onClose={() => setTrackingContract(null)}
        contract={trackingContract}
        onStageAdvanced={() => fetchContracts({ silent: true })}
      />
    </div>
  );
}

export default BuyerContracts;
