import { useState, useMemo, useEffect } from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import {
  ShoppingBasket,
  PlusCircle,
  Search,
  Filter,
  ArrowUpDown,
  RotateCcw,
  Calendar,
  MapPin,
  Sparkles,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
  X,
  FileText,
  Clock,
  TrendingUp,
  Package,
  Layers,
  Info,
  ChevronRight,
  Eye,
  SlidersHorizontal,
  Trash2,
} from "lucide-react";
import api from "../../services/api";
import { Card } from "../../components/ui/Card";
import { Badge } from "../../components/ui/Badge";
import { Button } from "../../components/ui/Button";
import { Modal } from "../../components/ui/Modal";
import { CropImage } from "../../components/ui/CropImage";
import { Input } from "../../components/ui/Input";
import { Select } from "../../components/ui/Select";
import { LoadingState } from "../../components/ui/LoadingState";
import {
  translateCrop,
  translateUnit,
  translateGrade,
  translateStatus,
} from "../../utils/translationHelpers";

// Today's date in Asia/Kolkata (IST) formatted as YYYY-MM-DD
const getTodayIST = () => {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
};

// Safely formats a YYYY-MM-DD date string without timezone shift
const formatIsoDateDisplay = (isoDate) => {
  if (!isoDate) return "";
  const match = String(isoDate).match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return String(isoDate);
  const [, y, m, d] = match;
  const dt = new Date(Date.UTC(Number(y), Number(m) - 1, Number(d)));
  return dt.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
};

export function BuyerRequirements() {
  const { t } = useTranslation();
  const [requirementsList, setRequirementsList] = useState([]);
  const [loading, setLoading] = useState(true);
  const [posting, setPosting] = useState(false);
  const [showPostModal, setShowPostModal] = useState(false);
  const [selectedRequirement, setSelectedRequirement] = useState(null);
  const [manageModal, setManageModal] = useState(null);
  const [refreshSpin, setRefreshSpin] = useState(false);
  const [successMsg, setSuccessMsg] = useState(null);

  // Form State for "Post Requirement"
  const [formData, setFormData] = useState({
    crop_name: "",
    variety: "",
    quantity: "",
    unit: "quintal",
    quality_grade: "Grade A",
    target_price: "",
    delivery_location: "KIRAN Central Warehouse, Mahamaya, RiverView Colony",
    preferred_region: "Nashik / Pune",
    required_by: "",
    buyer_notes: "",
  });

  // Filters State
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCrop, setSelectedCrop] = useState("all");
  const [selectedStatus, setSelectedStatus] = useState("all"); // 'all', 'Open', 'Fulfilled', 'Cancelled'
  const [selectedRegion, setSelectedRegion] = useState("all");
  const [dateFilter, setDateFilter] = useState("all"); // 'all', 'today', '7days', '30days'
  const [sortBy, setSortBy] = useState("newest"); // 'newest', 'oldest', 'highest_value', 'lowest_value', 'earliest_deadline'

  // Fetch real buyer requirements from MySQL DB (silent background refresh avoids flashing LoadingState)
  const fetchRequirements = async ({ silent = false } = {}) => {
    try {
      if (!silent) setLoading(true);
      const res = await api.get("/api/buyer/requirements/my");
      const list = res?.requirements || res?.data?.requirements || (Array.isArray(res) ? res : []);
      const normalized = list.map((r) => {
        const qty = Number(r.quantity) || 0;
        const rate = Number(r.max_price) || 0;
        const unit = (r.unit || "kg").toLowerCase();
        let qtyInQuintals = qty;
        if (unit === "kg") qtyInQuintals = qty / 100;
        else if (unit === "tonne" || unit === "tonnes") qtyInQuintals = qty * 10;
        const estimatedValue = Math.round(qtyInQuintals * rate);

        return {
          id: `REQ-${String(r.id).padStart(4, "0")}`,
          rawId: r.id,
          cropName: r.crop_name,
          variety: r.quality_grade || "Standard Quality",
          qualityGrade: r.quality_grade || "Grade A",
          targetQuantity: qty,
          unit: r.unit || "kg",
          targetRate: rate,
          priceUnit: r.unit || "kg",
          estimatedValue,
          deliveryLocation: r.location || "Default Facility",
          preferredRegion: r.location || "All Regions",
          requiredBy: r.required_by ? String(r.required_by).slice(0, 10) : "",
          createdAt: r.created_at ? String(r.created_at).slice(0, 10) : "",
          isExpired: Boolean(r.is_expired),
          status:
            r.effective_status === "expired"
              ? "Expired"
              : r.status === "open"
              ? "Open"
              : r.status === "fulfilled"
              ? "Fulfilled"
              : "Cancelled",
          rawStatus: r.status,
          buyerNotes: r.notes || "",
          demoOffersCount: 0,
        };
      });
      setRequirementsList(normalized);
    } catch (err) {
      console.error("Failed to load buyer requirements:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchRequirements();
  }, []);

  // Soft refresh
  const handleRefresh = async () => {
    setRefreshSpin(true);
    await fetchRequirements({ silent: true });
    setRefreshSpin(false);
    setSuccessMsg(t("buyer_requirements.refresh"));
    setTimeout(() => setSuccessMsg(null), 3000);
  };

  // Derive unique crops & regions from database dataset
  const uniqueCrops = useMemo(() => {
    return Array.from(new Set(requirementsList.map((r) => r.cropName).filter(Boolean))).sort();
  }, [requirementsList]);

  const uniqueRegions = useMemo(() => {
    return Array.from(new Set(requirementsList.map((r) => r.preferredRegion).filter(Boolean))).sort();
  }, [requirementsList]);

  // Filter & Sort Logic
  const filteredRequirements = useMemo(() => {
    return requirementsList.filter((req) => {
      // 1. Search Query
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const matchId = req.id?.toLowerCase().includes(q);
        const matchCrop = req.cropName?.toLowerCase().includes(q);
        const matchVariety = req.variety?.toLowerCase().includes(q);
        const matchLocation = req.deliveryLocation?.toLowerCase().includes(q);
        const matchRegion = req.preferredRegion?.toLowerCase().includes(q);

        if (!matchId && !matchCrop && !matchVariety && !matchLocation && !matchRegion) {
          return false;
        }
      }

      // 2. Crop Filter
      if (selectedCrop !== "all") {
        if (req.cropName.toLowerCase() !== selectedCrop.toLowerCase()) return false;
      }

      // 3. Status Filter
      if (selectedStatus !== "all") {
        if (req.status.toLowerCase() !== selectedStatus.toLowerCase()) return false;
      }

      // 4. Region Filter
      if (selectedRegion !== "all") {
        if (req.preferredRegion.toLowerCase() !== selectedRegion.toLowerCase()) return false;
      }

      // 5. Date Filter
      if (dateFilter !== "all" && req.createdAt) {
        const now = new Date().getTime();
        const dayMs = 24 * 60 * 60 * 1000;
        const cTime = new Date(req.createdAt).getTime();

        if (dateFilter === "today") {
          const todayStr = new Date().toISOString().slice(0, 10);
          if (req.createdAt.slice(0, 10) !== todayStr) return false;
        } else if (dateFilter === "7days") {
          const diffDays = (now - cTime) / dayMs;
          if (diffDays < 0 || diffDays > 7) return false;
        } else if (dateFilter === "30days") {
          const diffDays = (now - cTime) / dayMs;
          if (diffDays < 0 || diffDays > 30) return false;
        }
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
        return b.estimatedValue - a.estimatedValue;
      }
      if (sortBy === "lowest_value") {
        return a.estimatedValue - b.estimatedValue;
      }
      if (sortBy === "earliest_deadline") {
        return new Date(a.requiredBy) - new Date(b.requiredBy);
      }
      return 0;
    });
  }, [
    requirementsList,
    searchQuery,
    selectedCrop,
    selectedStatus,
    selectedRegion,
    dateFilter,
    sortBy,
  ]);

  // Dynamic Summary Metrics
  const metrics = useMemo(() => {
    const totalActive = requirementsList.filter((r) => r.status === "Open").length;
    const totalVolumeKg = requirementsList.reduce((acc, r) => {
      const q = r.targetQuantity || 0;
      const u = (r.unit || "kg").toLowerCase();
      if (u === "quintal" || u === "quintals" || u === "q") return acc + q * 100;
      if (u === "tonne" || u === "tonnes" || u === "t") return acc + q * 1000;
      return acc + q;
    }, 0);
    const totalEstValue = requirementsList.reduce((acc, r) => acc + (r.estimatedValue || 0), 0);

    return {
      totalActive,
      totalVolume: totalVolumeKg,
      totalEstValue,
    };
  }, [requirementsList]);

  const clearFilters = () => {
    setSearchQuery("");
    setSelectedCrop("all");
    setSelectedStatus("all");
    setSelectedRegion("all");
    setDateFilter("all");
    setSortBy("newest");
  };

  const hasActiveFilters =
    searchQuery ||
    selectedCrop !== "all" ||
    selectedStatus !== "all" ||
    selectedRegion !== "all" ||
    dateFilter !== "all" ||
    sortBy !== "newest";

  // Handle Post New Requirement directly to Backend DB
  const handlePostSubmit = async (e) => {
    e.preventDefault();
    const rawQty = String(formData.quantity ?? "").trim();
    const numQty = Number(rawQty);
    if (!formData.crop_name.trim() || rawQty === "" || !Number.isFinite(numQty) || numQty <= 0) {
      alert(t("buyer_requirements.invalidQuantity", "Please enter a valid positive quantity."));
      return;
    }

    const rawTargetPrice = String(formData.target_price ?? "").trim();
    const parsedTargetPrice = rawTargetPrice !== "" ? Number(rawTargetPrice) : null;
    if (rawTargetPrice !== "" && (!Number.isFinite(parsedTargetPrice) || parsedTargetPrice < 0)) {
      alert(t("buyer_requirements.invalidPrice", "Please enter a valid target price."));
      return;
    }

    const todayIST = getTodayIST();
    if (!formData.required_by) {
      alert(t("buyer_requirements.requiredUntilErrorMissing", "Please select a Required Until date."));
      return;
    }
    if (formData.required_by < todayIST) {
      alert(t("buyer_requirements.requiredUntilErrorPast", "Required Until date cannot be earlier than today."));
      return;
    }

    try {
      setPosting(true);
      const payload = {
        crop_name: formData.crop_name.trim(),
        quantity: numQty,
        unit: formData.unit || "quintal",
        quality_grade: formData.quality_grade || "Grade A",
        max_price: parsedTargetPrice,
        delivery_location: formData.delivery_location || null,
        location: formData.delivery_location || null,
        required_by: formData.required_by,
        notes: formData.buyer_notes || null,
      };

      await api.post("/api/buyer/requirements", payload);
      setShowPostModal(false);
      await fetchRequirements({ silent: true });
      setSuccessMsg(`Procurement requirement created for ${formData.crop_name}!`);
      setTimeout(() => setSuccessMsg(null), 4000);

      // Reset Form
      setFormData({
        crop_name: "",
        variety: "",
        quantity: "",
        unit: "quintal",
        quality_grade: "Grade A",
        target_price: "",
        delivery_location: "KIRAN Central Warehouse, Mahamaya, RiverView Colony",
        preferred_region: "Nashik / Pune",
        required_by: "",
        buyer_notes: "",
      });
    } catch (err) {
      console.error("Error creating requirement:", err);
      alert(err.response?.data?.message || "Failed to create requirement");
    } finally {
      setPosting(false);
    }
  };

  // Handle Cancel/Delete Requirement
  const handleCancelRequirement = async (reqId) => {
    if (!window.confirm("Are you sure you want to cancel this procurement requirement?")) {
      return;
    }
    try {
      await api.delete(`/api/buyer/requirements/${reqId}`);
      setManageModal(null);
      await fetchRequirements({ silent: true });
      setSuccessMsg("Requirement successfully cancelled.");
      setTimeout(() => setSuccessMsg(null), 3000);
    } catch (err) {
      console.error("Error cancelling requirement:", err);
      alert("Failed to cancel requirement.");
    }
  };

  return (
    <div className="space-y-6 sm:space-y-8">
      {/* ======================================================== */}
      {/* 1. HEADER SECTION                                        */}
      {/* ======================================================== */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-2 border-b border-gray-100">
        <div>
          <div className="flex items-center gap-2">
            <span className="p-2 rounded-xl bg-emerald-100/80 text-emerald-800">
              <ShoppingBasket size={22} />
            </span>
            <h1 className="text-xl sm:text-2xl font-black text-gray-900 tracking-tight">
              {t("buyer_requirements.title")}
            </h1>
          </div>
          <p className="text-xs sm:text-sm text-gray-500 mt-1">
            {t("buyer_requirements.subtitle")}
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

          <Button
            size="sm"
            onClick={() => setShowPostModal(true)}
            className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold shadow-xs cursor-pointer"
            icon={PlusCircle}
          >
            {t("buyer_requirements.postNew")}
          </Button>
        </div>
      </div>

      {/* Success Notification Banner */}
      {successMsg && (
        <div className="p-3.5 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl text-xs font-semibold flex items-center justify-between shadow-xs animate-in fade-in duration-200">
          <div className="flex items-center gap-2">
            <CheckCircle2 size={16} className="text-emerald-600 shrink-0" />
            <span>{successMsg}</span>
          </div>
          <button
            type="button"
            onClick={() => setSuccessMsg(null)}
            className="text-emerald-600 hover:text-emerald-800 cursor-pointer"
          >
            <X size={14} />
          </button>
        </div>
      )}

      {/* ======================================================== */}
      {/* 2. SUMMARY METRICS CARDS                                 */}
      {/* ======================================================== */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5 sm:gap-4">
        <Card className="p-4 border-gray-200/90 shadow-2xs bg-gradient-to-br from-white to-emerald-50/20">
          <div className="flex items-center justify-between pb-1.5">
            <span className="text-xs font-semibold text-gray-500 uppercase tracking-wider">
              {t("buyer_dashboard.activeRequirements", "Active Requirements")}
            </span>
            <div className="h-8 w-8 rounded-lg bg-emerald-100/70 text-emerald-700 flex items-center justify-center">
              <ShoppingBasket size={17} />
            </div>
          </div>
          <div className="text-2xl font-black text-gray-900 tracking-tight">
            {metrics.totalActive}
          </div>
          <span className="text-[11px] text-emerald-600 mt-0.5 block">
            {t("buyer_requirements.statusOpen", "Accepting Bids")}
          </span>
        </Card>

        <Card className="p-4 border-gray-200/90 shadow-2xs bg-gradient-to-br from-white to-blue-50/20">
          <div className="flex items-center justify-between pb-1.5">
            <span className="text-xs font-semibold text-gray-500 uppercase tracking-wider">
              {t("buyer_requirements.totalTargetVolume", "Total Target Volume")}
            </span>
            <div className="h-8 w-8 rounded-lg bg-blue-100/70 text-blue-700 flex items-center justify-center">
              <Package size={17} />
            </div>
          </div>
          <div className="text-2xl font-black text-blue-900 tracking-tight">
            {metrics.totalVolume.toLocaleString()} <span className="text-sm font-semibold text-gray-500">kg</span>
          </div>
          <span className="text-[11px] text-blue-600 mt-0.5 block">
            {t("buyer_requirements.acrossRequirements", "Across active requirements")}
          </span>
        </Card>

        <Card className="p-4 border-gray-200/90 shadow-2xs bg-gradient-to-br from-white to-purple-50/20">
          <div className="flex items-center justify-between pb-1.5">
            <span className="text-xs font-semibold text-gray-500 uppercase tracking-wider">
              {t("buyer_dashboard.procurementSpend", "Procurement Spend")}
            </span>
            <div className="h-8 w-8 rounded-lg bg-purple-100/70 text-purple-700 flex items-center justify-center">
              <TrendingUp size={17} />
            </div>
          </div>
          <div className="text-2xl font-black text-purple-900 tracking-tight">
            ₹{(metrics.totalEstValue / 100000).toFixed(1)}L
          </div>
          <span className="text-[11px] text-purple-600 mt-0.5 block">
            {t("buyer_dashboard.totalPurchasedValue", "Total committed procurement")}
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
              {t("common.filter", "Filter")}
            </h3>
          </div>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={clearFilters}
              className="text-xs text-emerald-600 hover:text-emerald-700 font-semibold hover:underline cursor-pointer"
            >
              {t("common.reset", "Reset Filters")}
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
              placeholder={t("buyer_requirements.searchPlaceholder", "Search requirement ID, crop, variety...")}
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
              <option value="all">{t("buyer_requirements.allCrops", "All Crops")} ({uniqueCrops.length})</option>
              {uniqueCrops.map((c) => (
                <option key={c} value={c}>
                  {translateCrop(c, t)}
                </option>
              ))}
            </select>
          </div>

          {/* Status Dropdown */}
          <div>
            <select
              value={selectedStatus}
              onChange={(e) => setSelectedStatus(e.target.value)}
              className="w-full px-3 py-2 bg-gray-50/70 border border-gray-200 rounded-lg text-xs focus:bg-white focus:outline-emerald-500 transition-colors cursor-pointer"
            >
              <option value="all">{t("buyer_requirements.allStatuses", "All Statuses")}</option>
              <option value="Open">{t("buyer_requirements.statusOpen", "Accepting Bids")}</option>
              <option value="Expired">{t("buyer_requirements.statusExpired", "Expired")}</option>
              <option value="Fulfilled">Fulfilled</option>
              <option value="Cancelled">Cancelled</option>
            </select>
          </div>

          {/* Sort By */}
          <div>
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              className="w-full px-3 py-2 bg-gray-50/70 border border-gray-200 rounded-lg text-xs focus:bg-white focus:outline-emerald-500 transition-colors cursor-pointer font-medium"
            >
              <option value="newest">{t("buyer_requirements.sortNewest", "Newest First")}</option>
              <option value="oldest">{t("buyer_requirements.sortOldest", "Oldest First")}</option>
              <option value="highest_value">{t("buyer_requirements.sortHighestBudget", "Highest Target Price")}</option>
              <option value="lowest_value">{t("buyer_requirements.sortLowestBudget", "Lowest Target Price")}</option>
            </select>
          </div>

          {/* Date Filter */}
          <div>
            <select
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value)}
              className="w-full px-3 py-2 bg-gray-50/70 border border-gray-200 rounded-lg text-xs focus:bg-white focus:outline-emerald-500 transition-colors cursor-pointer"
            >
              <option value="all">{t("buyer_requirements.allDates", "All Dates")}</option>
              <option value="today">{t("buyer_requirements.dateToday", "Created Today")}</option>
              <option value="7days">{t("buyer_requirements.dateLast7Days", "Last 7 Days")}</option>
              <option value="30days">{t("buyer_requirements.dateLast30Days", "Last 30 Days")}</option>
            </select>
          </div>
        </div>
      </Card>

      {/* ======================================================== */}
      {/* 4. REQUIREMENTS LIST / EMPTY STATE                       */}
      {/* ======================================================== */}
      {loading ? (
        <Card className="p-12 text-center border-gray-200/90 rounded-2xl bg-white shadow-2xs">
          <LoadingState message={t("common.loading")} />
        </Card>
      ) : requirementsList.length === 0 ? (
        /* Empty State: Buyer has 0 requirements in database */
        <Card className="p-12 text-center border-gray-200/90 rounded-2xl bg-white shadow-2xs">
          <div className="max-w-md mx-auto space-y-4">
            <div className="w-16 h-16 bg-emerald-50 text-emerald-600 rounded-full flex items-center justify-center mx-auto shadow-inner">
              <ShoppingBasket size={32} />
            </div>
            <h3 className="text-lg font-bold text-gray-900">
              No procurement requirements yet
            </h3>
            <p className="text-sm text-gray-500 leading-relaxed">
              Create your first procurement requirement to broadcast your demand and start sourcing crops directly from nearby farmers.
            </p>
            <div className="pt-2">
              <Button
                onClick={() => setShowPostModal(true)}
                className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold px-5 py-2.5 rounded-xl shadow-xs"
                icon={PlusCircle}
              >
                {t("buyer_requirements.postNew")}
              </Button>
            </div>
          </div>
        </Card>
      ) : filteredRequirements.length === 0 ? (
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
              No requirements match your current search or filter criteria.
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
          {filteredRequirements.map((req) => {
            const isOpen = req.status === "Open";

            return (
              <Card
                key={req.id}
                className="bg-white border border-gray-200/90 hover:border-emerald-400 hover:shadow-md rounded-2xl p-5 transition-all duration-200 flex flex-col justify-between"
              >
                <div className="space-y-4">
                  {/* Row 1: Header Identity */}
                  <div className="flex items-start justify-between gap-3 pb-3 border-b border-gray-100">
                    <div className="flex items-center gap-3 min-w-0">
                      <CropImage
                        crop={req.cropName}
                        size="card"
                        className="rounded-xl shadow-xs shrink-0 border border-gray-200"
                      />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-[11px] font-mono font-bold text-blue-800 bg-blue-50 px-2 py-0.5 rounded border border-blue-200">
                            #{req.id}
                          </span>
                          <span className="text-xs font-semibold text-gray-500">
                            {req.variety}
                          </span>
                          <span className="text-[10px] font-semibold text-gray-500 bg-gray-100 px-1.5 py-0.5 rounded">
                            {translateGrade(req.qualityGrade, t)}
                          </span>
                        </div>
                        <h2 className="text-lg font-bold text-gray-900 mt-1 truncate">
                          {translateCrop(req.cropName, t)}
                        </h2>
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      <Badge variant={isOpen ? "emerald" : req.status === "Expired" ? "amber" : "gray"} dot>
                        {req.status === "Expired"
                          ? t("buyer_requirements.statusExpired", "Expired")
                          : translateStatus(req.status, t)}
                      </Badge>
                      <span className="text-[11px] text-gray-400 block mt-1">
                        {isOpen
                          ? t("buyer_requirements.statusOpen")
                          : req.status === "Expired"
                          ? t("buyer_requirements.statusExpired", "Expired")
                          : req.status}
                      </span>
                    </div>
                  </div>

                  {/* Row 2: Target Volume & Budget Metrics */}
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-xs">
                    <div className="p-2.5 bg-gray-50/70 rounded-lg border border-gray-100">
                      <span className="text-[10px] text-gray-400 block font-medium uppercase">
                        {t("buyer_requirements.quantityNeeded")}
                      </span>
                      <span className="font-bold text-gray-900 text-sm mt-0.5 block">
                        {req.targetQuantity.toLocaleString()} {translateUnit(req.unit, t)}
                      </span>
                    </div>

                    <div className="p-2.5 bg-gray-50/70 rounded-lg border border-gray-100">
                      <span className="text-[10px] text-gray-400 block font-medium uppercase">
                        {t("buyer_requirements.targetPrice")}
                      </span>
                      <span className="font-extrabold text-emerald-700 text-sm mt-0.5 block">
                        ₹{req.targetRate.toLocaleString()} / {translateUnit(req.unit, t)}
                      </span>
                    </div>

                    <div className="col-span-2 sm:col-span-1 p-2.5 bg-gray-50/70 rounded-lg border border-gray-100">
                      <span className="text-[10px] text-gray-400 block font-medium uppercase">
                        {t("common.total")}
                      </span>
                      <span className="font-bold text-gray-900 text-sm mt-0.5 block">
                        ₹{req.estimatedValue.toLocaleString()}
                      </span>
                    </div>
                  </div>

                  {/* Row 3: Destination & Sourcing Preferences */}
                  <div className="space-y-1.5 text-xs">
                    <div className="flex items-center gap-1.5 text-gray-600 bg-gray-50/60 p-2 rounded-lg border border-gray-100">
                      <MapPin size={13} className="text-emerald-600 shrink-0" />
                      <span className="truncate">
                        <strong>{t("buyer_requirements.warehouseLocation")}:</strong> {req.deliveryLocation}
                      </span>
                    </div>

                    <div className="flex items-center justify-between text-[11px] text-gray-500 px-1 pt-0.5 flex-wrap gap-2">
                      <span className={`flex items-center gap-1 ${req.isExpired ? "text-amber-700 font-semibold" : ""}`}>
                        <Calendar size={12} className={req.isExpired ? "text-amber-600" : "text-gray-400"} />
                        <strong>{t("buyer_requirements.requiredUntilLabel", "Required Until")}:</strong>{" "}
                        {req.requiredBy ? formatIsoDateDisplay(req.requiredBy) : "Flexible"}
                      </span>

                      <span>
                        {t("common.date")}: {req.createdAt ? new Date(req.createdAt).toLocaleDateString() : ""}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Card Actions */}
                <div className="pt-4 mt-4 border-t border-gray-100 flex items-center justify-between gap-2.5">
                  <Button
                    size="sm"
                    variant="outline"
                    className="border-gray-200 text-gray-700 hover:bg-gray-50 text-xs font-semibold cursor-pointer"
                    icon={Eye}
                    onClick={() => setSelectedRequirement(req)}
                  >
                    {t("common.details")}
                  </Button>

                  <div className="flex items-center gap-2">
                    <Link to={`/buyer/offers?crop=${encodeURIComponent(req.cropName)}`}>
                      <Button
                        size="sm"
                        variant="outline"
                        className="border-emerald-200 text-emerald-800 hover:bg-emerald-50 text-xs font-semibold cursor-pointer"
                      >
                        {t("buyer_offers.title")} →
                      </Button>
                    </Link>

                    {isOpen && (
                      <Button
                        size="sm"
                        variant="outline"
                        className="border-red-200 text-red-700 hover:bg-red-50 font-medium text-xs cursor-pointer"
                        onClick={() => handleCancelRequirement(req.rawId)}
                      >
                        Cancel
                      </Button>
                    )}
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* ======================================================== */}
      {/* 5. POST REQUIREMENT MODAL                                */}
      {/* ======================================================== */}
      <Modal
        isOpen={showPostModal}
        onClose={() => setShowPostModal(false)}
        title={t("buyer_requirements.postNew")}
        subtitle={t("buyer_requirements.subtitle")}
      >
        <form onSubmit={handlePostSubmit} className="space-y-4 text-xs sm:text-sm text-gray-700">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">
                {t("buyer_requirements.cropNeeded")} *
              </label>
              <div className="flex items-center gap-2">
                {formData.crop_name.trim() && (
                  <CropImage crop={formData.crop_name} size="sm" className="rounded-lg shrink-0 border border-gray-200" />
                )}
                <div className="flex-1">
                  <Input
                    type="text"
                    value={formData.crop_name}
                    onChange={(e) => setFormData({ ...formData, crop_name: e.target.value })}
                    placeholder="e.g. Onion, Wheat, Tomato, Soybean"
                    required
                  />
                </div>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">
                {t("common.variety")}
              </label>
              <Input
                type="text"
                value={formData.variety}
                onChange={(e) => setFormData({ ...formData, variety: e.target.value })}
                placeholder="e.g. Red Garwa, Sharbati Gold"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">
                {t("buyer_requirements.quantityNeeded")} *
              </label>
              <Input
                type="number"
                value={formData.quantity}
                onChange={(e) => setFormData({ ...formData, quantity: e.target.value })}
                placeholder="e.g. 500"
                min="1"
                step="any"
                required
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">
                {t("common.unit")}
              </label>
              <Select
                value={formData.unit}
                onChange={(e) => setFormData({ ...formData, unit: e.target.value })}
                options={[
                  { value: "quintal", label: translateUnit("quintal", t) },
                  { value: "kg", label: translateUnit("kg", t) },
                  { value: "tonne", label: translateUnit("tonne", t) },
                ]}
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">
                {t("common.grade")}
              </label>
              <Select
                value={formData.quality_grade}
                onChange={(e) => setFormData({ ...formData, quality_grade: e.target.value })}
                options={[
                  { value: "Grade A", label: translateGrade("Grade A", t) },
                  { value: "Grade B", label: translateGrade("Grade B", t) },
                  { value: "Grade C", label: translateGrade("Grade C", t) },
                  { value: "Export Quality", label: translateGrade("Export Quality", t) },
                ]}
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">
                {t("buyer_requirements.targetPrice")} (₹)
              </label>
              <Input
                type="number"
                value={formData.target_price}
                onChange={(e) => setFormData({ ...formData, target_price: e.target.value })}
                placeholder="e.g. 2600"
                min="1"
                step="any"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">
                {t("buyer_requirements.requiredUntilLabel", "Required Until (Last Date to Receive Crops)")} *
              </label>
              <Input
                type="date"
                value={formData.required_by}
                min={getTodayIST()}
                required
                onChange={(e) => setFormData({ ...formData, required_by: e.target.value })}
              />
              <p className="mt-1 text-[11px] text-gray-500">
                {t("buyer_requirements.requiredUntilHelper", "Your requirement remains active through the end of this date (IST) and automatically expires the following day.")}
              </p>
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">
                {t("buyer_requirements.preferredRegion")}
              </label>
              <Input
                type="text"
                value={formData.preferred_region}
                onChange={(e) => setFormData({ ...formData, preferred_region: e.target.value })}
                placeholder="e.g. Nashik, Pune, Indore"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-gray-700 mb-1">
              {t("buyer_requirements.warehouseLocation")}
            </label>
            <Input
              type="text"
              value={formData.delivery_location}
              onChange={(e) => setFormData({ ...formData, delivery_location: e.target.value })}
              placeholder="e.g. Vashi APMC Cold Hub, Navi Mumbai"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-gray-700 mb-1">
              {t("buyer_requirements.buyerNotes")}
            </label>
            <textarea
              value={formData.buyer_notes}
              onChange={(e) => setFormData({ ...formData, buyer_notes: e.target.value })}
              rows={2}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg text-xs focus:outline-emerald-500"
              placeholder="Specify acceptable moisture, packaging specifications, or lot inspection requirements..."
            />
          </div>

          <div className="pt-2 border-t border-gray-100 flex items-center justify-end gap-2.5">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setShowPostModal(false)}
            >
              {t("common.cancel")}
            </Button>
            <Button
              type="submit"
              size="sm"
              disabled={posting}
              className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold cursor-pointer"
            >
              {posting ? "Saving..." : t("buyer_requirements.submitRequirement")}
            </Button>
          </div>
        </form>
      </Modal>

      {/* ======================================================== */}
      {/* 6. REQUIREMENT DETAIL MODAL                              */}
      {/* ======================================================== */}
      <Modal
        isOpen={Boolean(selectedRequirement)}
        onClose={() => setSelectedRequirement(null)}
        title={selectedRequirement ? `#${selectedRequirement.id}: ${translateCrop(selectedRequirement.cropName, t)}` : t("common.details")}
        subtitle={t("buyer_requirements.subtitle")}
      >
        {selectedRequirement && (
          <div className="space-y-4 text-xs sm:text-sm text-gray-700">
            {/* Crop Header Card */}
            <div className="p-3.5 bg-gray-50 rounded-xl border border-gray-200 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <CropImage
                  crop={selectedRequirement.cropName}
                  size="card"
                  className="rounded-xl shadow-xs shrink-0 border border-gray-200"
                />
                <div>
                  <h3 className="font-bold text-gray-900 text-base">
                    {translateCrop(selectedRequirement.cropName, t)} ({selectedRequirement.variety})
                  </h3>
                  <p className="text-xs text-gray-500">
                    {t("common.grade")}: <strong>{translateGrade(selectedRequirement.qualityGrade, t)}</strong> • {t("common.status")}:{" "}
                    <span className="font-bold text-emerald-700">{translateStatus(selectedRequirement.status, t)}</span>
                  </p>
                </div>
              </div>

              <div className="text-right">
                <span className="text-[10px] text-gray-400 uppercase font-semibold block">
                  {t("common.total")}
                </span>
                <span className="font-black text-gray-900 text-lg">
                  ₹{selectedRequirement.estimatedValue.toLocaleString()}
                </span>
              </div>
            </div>

            {/* Section: PROCUREMENT TARGET */}
            <div className="border border-gray-200 p-4 rounded-xl bg-white space-y-3">
              <h4 className="font-bold text-gray-900 text-xs uppercase tracking-wider flex items-center gap-1.5 pb-2 border-b border-gray-100">
                <ShoppingBasket size={15} className="text-emerald-700" />
                {t("buyer_requirements.title")}
              </h4>

              <div className="grid grid-cols-2 gap-3 text-xs">
                <div>
                  <span className="text-gray-400 block font-medium">{t("buyer_requirements.quantityNeeded")}:</span>
                  <span className="font-bold text-gray-900 text-sm">
                    {selectedRequirement.targetQuantity.toLocaleString()} {translateUnit(selectedRequirement.unit, t)}
                  </span>
                </div>

                <div>
                  <span className="text-gray-400 block font-medium">{t("buyer_requirements.targetPrice")}:</span>
                  <span className="font-bold text-emerald-800 text-sm">
                    ₹{selectedRequirement.targetRate.toLocaleString()} / {translateUnit(selectedRequirement.unit, t)}
                  </span>
                </div>

                <div>
                  <span className="text-gray-400 block font-medium">{t("buyer_requirements.warehouseLocation")}:</span>
                  <span className="font-medium text-gray-900">
                    {selectedRequirement.deliveryLocation}
                  </span>
                </div>

                <div>
                  <span className="text-gray-400 block font-medium">{t("buyer_requirements.requiredUntilLabel", "Required Until (Last Date to Receive Crops)")}:</span>
                  <span className={`font-semibold flex items-center gap-1 ${selectedRequirement.isExpired ? "text-amber-700" : "text-gray-900"}`}>
                    <Calendar size={13} className={selectedRequirement.isExpired ? "text-amber-600" : "text-gray-500"} />
                    {selectedRequirement.requiredBy ? formatIsoDateDisplay(selectedRequirement.requiredBy) : "Flexible"}
                  </span>
                </div>

                <div>
                  <span className="text-gray-400 block font-medium">{t("buyer_requirements.preferredRegion")}:</span>
                  <span className="font-medium text-gray-800">
                    {selectedRequirement.preferredRegion}
                  </span>
                </div>

                <div>
                  <span className="text-gray-400 block font-medium">{t("common.date")}:</span>
                  <span className="font-medium text-gray-800">
                    {selectedRequirement.createdAt ? new Date(selectedRequirement.createdAt).toLocaleDateString() : ""}
                  </span>
                </div>
              </div>
            </div>

            {/* Buyer Procurement Notes */}
            {selectedRequirement.buyerNotes && (
              <div className="p-3 bg-gray-50 rounded-xl border border-gray-200 space-y-1">
                <span className="text-[10px] text-gray-400 font-bold uppercase block">
                  {t("buyer_requirements.buyerNotes")}
                </span>
                <p className="text-xs text-gray-700 leading-relaxed">
                  {selectedRequirement.buyerNotes}
                </p>
              </div>
            )}

            {/* Modal Actions */}
            <div className="pt-2 border-t border-gray-100 flex items-center justify-between">
              <Link to={`/buyer/offers?crop=${encodeURIComponent(selectedRequirement.cropName)}`}>
                <Button
                  size="sm"
                  variant="outline"
                  className="border-emerald-300 text-emerald-800 hover:bg-emerald-50 cursor-pointer"
                >
                  {t("buyer_offers.title")} →
                </Button>
              </Link>

              <Button
                size="sm"
                className="bg-emerald-600 hover:bg-emerald-700 text-white font-semibold cursor-pointer"
                onClick={() => setSelectedRequirement(null)}
              >
                {t("common.close")}
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}

export default BuyerRequirements;
