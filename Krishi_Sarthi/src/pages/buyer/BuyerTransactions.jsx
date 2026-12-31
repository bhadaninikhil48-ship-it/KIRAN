import { useState, useMemo, useEffect } from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import {
  ReceiptText,
  Search,
  Calendar,
  MapPin,
  Filter,
  ArrowUpDown,
  RotateCcw,
  Building2,
  User,
  CheckCircle2,
  FileCheck,
  ChevronRight,
  Info,
  TrendingUp,
  Package,
  Layers,
  Star,
  PhoneCall,
  RefreshCw,
  ExternalLink,
  ShieldCheck,
  X,
  CreditCard,
  Truck,
  Eye,
} from "lucide-react";
import api from "../../services/api";
import { Card } from "../../components/ui/Card";
import { Badge } from "../../components/ui/Badge";
import { Button } from "../../components/ui/Button";
import { Modal } from "../../components/ui/Modal";
import { Avatar } from "../../components/ui/Avatar";
import { CropImage } from "../../components/ui/CropImage";
import { LoadingState } from "../../components/ui/LoadingState";
import {
  translateCrop,
  translateGrade,
  translateUnit,
  translateStatus,
  translateDistrict,
  translateState,
} from "../../utils/translationHelpers";

export function BuyerTransactions() {
  const { t } = useTranslation();
  const [transactionsList, setTransactionsList] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedTransaction, setSelectedTransaction] = useState(null);
  const [selectedSellerProfile, setSelectedSellerProfile] = useState(null);
  const [demoReceiptModal, setDemoReceiptModal] = useState(null);
  const [refreshSpin, setRefreshSpin] = useState(false);

  const fetchTransactions = async ({ silent = false } = {}) => {
    try {
      if (!silent) setLoading(true);
      const res = await api.get("/api/contracts/buyer");
      const contracts = res?.contracts || res?.data?.contracts || (Array.isArray(res) ? res : []);
      const settled = contracts
        .filter((c) => c.status === "completed" || c.stage === "payment_successful")
        .map((c) => ({
          transactionId: `TX-${String(c.id).padStart(5, "0")}`,
          contractId: `CON-${String(c.id).padStart(4, "0")}`,
          cropName: c.crop_name,
          variety: c.crop_name,
          qualityGrade: c.quality_grade || "Grade A",
          sellerName: c.seller_name || "Partner Farmer",
          sellerAvatar: c.seller_avatar || null,
          sellerType: c.seller_type === "fpo" ? "FPO" : "Farmer",
          sellerLocation: `${c.seller_village ? c.seller_village + ", " : ""}${c.seller_district ? c.seller_district + ", " : ""}${c.seller_state || ""}`,
          sellerDistrict: c.seller_district || "District",
          sellerState: c.seller_state || "State",
          quantity: Number(c.quantity),
          unit: c.unit,
          agreedPrice: Number(c.agreed_price),
          totalAmount: Number(c.total_amount),
          paymentDate: c.created_at ? String(c.created_at).slice(0, 10) : "",
          paymentMethod: "Bank Transfer (NEFT)",
          deliveryLocation: c.delivery_location || "Central Warehouse",
          status: "Settled",
          referenceNumber: `REF-2026-${c.id}`,
        }));
      setTransactionsList(settled);
    } catch (e) {
      console.error(e);
    } finally {
      if (!silent) setLoading(false);
    }
  };

  useEffect(() => {
    fetchTransactions();
  }, []);

  // Filters State
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCrop, setSelectedCrop] = useState("all");
  const [selectedSellerType, setSelectedSellerType] = useState("all"); // 'all', 'Farmer', 'FPO'
  const [dateFilter, setDateFilter] = useState("all"); // 'all', 'today', '7days', '30days', 'this_month', 'custom'
  const [customStartDate, setCustomStartDate] = useState("");
  const [customEndDate, setCustomEndDate] = useState("");
  const [sortBy, setSortBy] = useState("newest"); // 'newest', 'oldest', 'highest_value', 'lowest_value', 'highest_quantity'

  // Soft refresh
  const handleRefresh = async () => {
    setRefreshSpin(true);
    await fetchTransactions({ silent: true });
    setRefreshSpin(false);
  };

  // Derive unique crops from transactions
  const uniqueCrops = useMemo(() => {
    return Array.from(new Set(transactionsList.map((t) => t.cropName))).sort();
  }, [transactionsList]);

  // Filter & Sort Logic
  const filteredTransactions = useMemo(() => {
    return transactionsList.filter((tx) => {
      // 1. Search Query
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const matchTxId = tx.transactionId?.toLowerCase().includes(q);
        const matchContractId = tx.contractId?.toLowerCase().includes(q);
        const matchCrop = tx.cropName?.toLowerCase().includes(q);
        const matchVariety = tx.variety?.toLowerCase().includes(q);
        const matchSeller = tx.sellerName?.toLowerCase().includes(q);
        const matchDistrict = tx.sellerDistrict?.toLowerCase().includes(q);
        const matchLocation = tx.deliveryLocation?.toLowerCase().includes(q);

        if (!matchTxId && !matchContractId && !matchCrop && !matchVariety && !matchSeller && !matchDistrict && !matchLocation) {
          return false;
        }
      }

      // 2. Crop Filter
      if (selectedCrop !== "all") {
        if (tx.cropName.toLowerCase() !== selectedCrop.toLowerCase()) return false;
      }

      // 3. Seller Type Filter
      if (selectedSellerType !== "all") {
        if (tx.sellerType.toLowerCase() !== selectedSellerType.toLowerCase()) return false;
      }

      // 4. Date Filter (Application reference: 2026-09-23, using paymentDate)
      if (dateFilter !== "all" && tx.paymentDate) {
        const refTime = new Date("2026-09-23T12:00:00").getTime();
        const dayMs = 24 * 60 * 60 * 1000;
        const pTime = new Date(tx.paymentDate + "T12:00:00").getTime();

        if (dateFilter === "today") {
          if (tx.paymentDate.slice(0, 10) !== "2026-09-23") return false;
        } else if (dateFilter === "7days") {
          const diffDays = (refTime - pTime) / dayMs;
          if (diffDays < 0 || diffDays > 7) return false;
        } else if (dateFilter === "30days") {
          const diffDays = (refTime - pTime) / dayMs;
          if (diffDays < 0 || diffDays > 30) return false;
        } else if (dateFilter === "this_month") {
          if (!tx.paymentDate.startsWith("2026-09")) return false;
        } else if (dateFilter === "custom") {
          if (customStartDate) {
            const start = new Date(customStartDate + "T00:00:00").getTime();
            if (pTime < start) return false;
          }
          if (customEndDate) {
            const end = new Date(customEndDate + "T23:59:59").getTime();
            if (pTime > end) return false;
          }
        }
      }

      return true;
    }).sort((a, b) => {
      if (sortBy === "newest") {
        return new Date(b.paymentDate) - new Date(a.paymentDate);
      }
      if (sortBy === "oldest") {
        return new Date(a.paymentDate) - new Date(b.paymentDate);
      }
      if (sortBy === "highest_value") {
        return b.totalAmount - a.totalAmount;
      }
      if (sortBy === "lowest_value") {
        return a.totalAmount - b.totalAmount;
      }
      if (sortBy === "highest_quantity") {
        return b.quantity - a.quantity;
      }
      return 0;
    });
  }, [
    transactionsList,
    searchQuery,
    selectedCrop,
    selectedSellerType,
    dateFilter,
    customStartDate,
    customEndDate,
    sortBy,
  ]);

  // Dynamic Summary Metrics
  const metrics = useMemo(() => {
    const completedPurchases = transactionsList.length;
    const totalVolume = transactionsList.reduce((acc, t) => acc + t.quantity, 0);
    const totalPaid = transactionsList.reduce((acc, t) => acc + t.totalAmount, 0);
    const avgRate = totalVolume > 0 ? Math.round(totalPaid / totalVolume) : 0;

    return {
      completedPurchases,
      totalVolume,
      totalPaid,
      avgRate,
    };
  }, [transactionsList]);

  const clearFilters = () => {
    setSearchQuery("");
    setSelectedCrop("all");
    setSelectedSellerType("all");
    setDateFilter("all");
    setCustomStartDate("");
    setCustomEndDate("");
    setSortBy("newest");
  };

  const hasActiveFilters =
    searchQuery ||
    selectedCrop !== "all" ||
    selectedSellerType !== "all" ||
    dateFilter !== "all" ||
    sortBy !== "newest";

  // Helper to open seller credentials
  const handleOpenSeller = (tx) => {
    setSelectedSellerProfile({
      id: tx.sellerId,
      sellerName: tx.sellerName,
      sellerType: tx.sellerType,
      isVerified: true,
      avatar: tx.sellerAvatar || null,
      crop: tx.cropName,
      variety: tx.variety,
      qualityGrade: tx.qualityGrade,
      village: tx.sellerLocation ? tx.sellerLocation.split(",")[0]?.trim() : "",
      district: tx.sellerDistrict,
      state: tx.sellerState,
      distanceKm: 38,
      rating: tx.sellerRating || 4.9,
      reviewsCount: 42,
      completedSales: 68,
      memberSince: "Jan 2024",
      primaryCrops: [tx.cropName],
      contactPhone: tx.sellerPhone,
      description: `Verified ${tx.sellerType} supplier with 100% fulfillment history.`,
    });
  };

  return (
    <div className="space-y-6 sm:space-y-8">
      {/* ======================================================== */}
      {/* 1. PAGE HEADER                                           */}
      {/* ======================================================== */}
      <div className="bg-white border border-gray-200/90 rounded-2xl p-5 sm:p-6 shadow-2xs flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <h1 className="text-2xl sm:text-3xl font-bold text-gray-900 tracking-tight">
              {t("buyer_transactions.title")}
            </h1>
            <Badge variant="emerald" dot>
              {t("buyer_transactions.settledOrders")}
            </Badge>
          </div>
          <p className="mt-1 text-xs sm:text-sm text-gray-500 max-w-2xl">
            {t("buyer_transactions.subtitle")}
          </p>
        </div>

        <div className="flex items-center gap-2.5 shrink-0 flex-wrap">
          <Button
            size="sm"
            variant="outline"
            icon={RefreshCw}
            loading={refreshSpin}
            onClick={handleRefresh}
            className="cursor-pointer"
            title={t("common.refresh")}
          >
            {t("common.refresh")}
          </Button>

          <Link to="/buyer/contracts">
            <Button
              size="sm"
              className="bg-emerald-600 hover:bg-emerald-700 text-white font-semibold cursor-pointer shadow-xs"
              icon={ReceiptText}
            >
              {t("buyer_contracts.title")}
            </Button>
          </Link>
        </div>
      </div>

      {/* ======================================================== */}
      {/* 2. SUMMARY METRICS ROW                                   */}
      {/* ======================================================== */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <Card className="p-4 border-gray-200/90 shadow-2xs bg-gradient-to-br from-white to-emerald-50/20">
          <div className="flex items-center justify-between pb-1.5">
            <span className="text-xs font-semibold text-gray-500 uppercase tracking-wider">
              {t("buyer_transactions.settledOrders")}
            </span>
            <div className="h-8 w-8 rounded-lg bg-emerald-100/70 text-emerald-700 flex items-center justify-center">
              <CheckCircle2 size={17} />
            </div>
          </div>
          <div className="text-2xl font-black text-gray-900 tracking-tight">
            {metrics.completedPurchases}
          </div>
          <span className="text-[11px] text-gray-500 mt-0.5 block">
            100% {t("buyer_transactions.paymentSettled")}
          </span>
        </Card>

        <Card className="p-4 border-gray-200/90 shadow-2xs bg-gradient-to-br from-white to-blue-50/20">
          <div className="flex items-center justify-between pb-1.5">
            <span className="text-xs font-semibold text-gray-500 uppercase tracking-wider">
              {t("buyer_transactions.tonnageReceived")}
            </span>
            <div className="h-8 w-8 rounded-lg bg-blue-100/70 text-blue-700 flex items-center justify-center">
              <Package size={17} />
            </div>
          </div>
          <div className="text-2xl font-black text-blue-900 tracking-tight">
            {metrics.totalVolume.toLocaleString()}{" "}
            <span className="text-sm font-normal text-blue-600">{translateUnit("quintal", t)}</span>
          </div>
          <span className="text-[11px] text-blue-600 mt-0.5 block">
            {t("buyer_transactions.tonnageReceived")}
          </span>
        </Card>

        <Card className="p-4 border-gray-200/90 shadow-2xs bg-gradient-to-br from-white to-purple-50/20">
          <div className="flex items-center justify-between pb-1.5">
            <span className="text-xs font-semibold text-gray-500 uppercase tracking-wider">
              {t("buyer_transactions.totalPurchased")}
            </span>
            <div className="h-8 w-8 rounded-lg bg-purple-100/70 text-purple-700 flex items-center justify-center">
              <CreditCard size={17} />
            </div>
          </div>
          <div className="text-2xl font-black text-purple-900 tracking-tight">
            ₹{(metrics.totalPaid / 100000).toFixed(1)}L
          </div>
          <span className="text-[11px] text-purple-600 mt-0.5 block">
            {t("buyer_transactions.paymentSettled")}
          </span>
        </Card>

        <Card className="p-4 border-gray-200/90 shadow-2xs bg-gradient-to-br from-white to-amber-50/20">
          <div className="flex items-center justify-between pb-1.5">
            <span className="text-xs font-semibold text-gray-500 uppercase tracking-wider">
              {t("buyer_transactions.avgProcurementRate")}
            </span>
            <div className="h-8 w-8 rounded-lg bg-amber-100/70 text-amber-700 flex items-center justify-center">
              <TrendingUp size={17} />
            </div>
          </div>
          <div className="text-2xl font-black text-amber-900 tracking-tight">
            ₹{metrics.avgRate.toLocaleString()}{" "}
            <span className="text-sm font-normal text-amber-600">/ {translateUnit("quintal", t)}</span>
          </div>
          <span className="text-[11px] text-amber-600 mt-0.5 block">
            {t("buyer_transactions.avgProcurementRate")}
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
              placeholder={t("buyer_transactions.searchPlaceholder")}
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

          {/* Seller Type Dropdown */}
          <div>
            <select
              value={selectedSellerType}
              onChange={(e) => setSelectedSellerType(e.target.value)}
              className="w-full px-3 py-2 bg-gray-50/70 border border-gray-200 rounded-lg text-xs focus:bg-white focus:outline-emerald-500 transition-colors cursor-pointer"
            >
              <option value="all">{t("buyer_offers.allTypes")}</option>
              <option value="Farmer">{t("buyer_offers.onlyFarmers")}</option>
              <option value="FPO">{t("buyer_offers.onlyFPOs")}</option>
            </select>
          </div>

          {/* Date Dropdown */}
          <div>
            <select
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value)}
              className="w-full px-3 py-2 bg-gray-50/70 border border-gray-200 rounded-lg text-xs focus:bg-white focus:outline-emerald-500 transition-colors cursor-pointer"
            >
              <option value="all">{t("common.all")} ({transactionsList.length})</option>
              <option value="today">{t("common.date")}: Today</option>
              <option value="7days">7 Days</option>
              <option value="30days">30 Days</option>
              <option value="this_month">This Month</option>
              <option value="custom">Custom Range</option>
            </select>
          </div>

          {/* Sort By */}
          <div>
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              className="w-full px-3 py-2 bg-gray-50/70 border border-gray-200 rounded-lg text-xs font-semibold text-gray-700 cursor-pointer"
            >
              <option value="newest">Newest First</option>
              <option value="oldest">Oldest First</option>
              <option value="highest_value">Highest Value</option>
              <option value="lowest_value">Lowest Value</option>
              <option value="highest_quantity">Highest Volume</option>
            </select>
          </div>
        </div>

        {/* Custom Range Drawer */}
        {dateFilter === "custom" && (
          <div className="pt-2 flex flex-wrap items-center gap-3 text-xs bg-gray-50/80 p-3 rounded-lg border border-gray-200">
            <span className="text-gray-600 font-medium">{t("common.date")}:</span>
            <div className="flex items-center gap-2">
              <label className="text-gray-500">{t("common.from") || "From"}:</label>
              <input
                type="date"
                value={customStartDate}
                onChange={(e) => setCustomStartDate(e.target.value)}
                className="px-2.5 py-1 bg-white border border-gray-300 rounded text-xs"
              />
            </div>
            <div className="flex items-center gap-2">
              <label className="text-gray-500">{t("common.to") || "To"}:</label>
              <input
                type="date"
                value={customEndDate}
                onChange={(e) => setCustomEndDate(e.target.value)}
                className="px-2.5 py-1 bg-white border border-gray-300 rounded text-xs"
              />
            </div>
          </div>
        )}

        {/* Sort & Result Count Bar */}
        <div className="pt-2.5 border-t border-gray-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-gray-600 font-medium">
              {filteredTransactions.length} / {transactionsList.length} {t("buyer_transactions.settledOrders")}
            </span>
            {selectedCrop !== "all" && (
              <span className="inline-flex items-center gap-1 bg-emerald-50 text-emerald-800 px-2 py-0.5 rounded text-[11px] font-semibold">
                {t("common.price")}: {translateCrop(selectedCrop, t)}
                <X size={12} className="cursor-pointer" onClick={() => setSelectedCrop("all")} />
              </span>
            )}
            {selectedSellerType !== "all" && (
              <span className="inline-flex items-center gap-1 bg-purple-50 text-purple-800 px-2 py-0.5 rounded text-[11px] font-semibold">
                {t("common.role")}: {selectedSellerType}
                <X size={12} className="cursor-pointer" onClick={() => setSelectedSellerType("all")} />
              </span>
            )}
          </div>
        </div>
      </Card>

      {/* ======================================================== */}
      {/* 4. TRANSACTION CARDS GRID (2 COLS DESKTOP, 1 COL MOB)    */}
      {/* ======================================================== */}
      {loading ? (
        <Card className="p-12 text-center border-gray-200/90 rounded-2xl bg-white shadow-2xs">
          <LoadingState message="Loading settled transactions..." />
        </Card>
      ) : transactionsList.length === 0 ? (
        <Card className="p-12 text-center border-gray-200/90 rounded-2xl bg-white shadow-2xs">
          <div className="max-w-md mx-auto space-y-4">
            <div className="w-16 h-16 bg-blue-50 text-blue-600 rounded-full flex items-center justify-center mx-auto shadow-inner">
              <ReceiptText size={32} />
            </div>
            <h3 className="text-lg font-bold text-gray-900">
              No settled transactions yet
            </h3>
            <p className="text-sm text-gray-500 leading-relaxed">
              Transactions will appear here once payment is completed and settled for your procurement contracts.
            </p>
            <div className="pt-2 flex justify-center gap-3">
              <Link to="/buyer/contracts">
                <Button className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold cursor-pointer">
                  View Contracts
                </Button>
              </Link>
            </div>
          </div>
        </Card>
      ) : filteredTransactions.length === 0 ? (
        <Card className="text-center py-12 px-6 border border-gray-200 rounded-2xl bg-white shadow-2xs">
          <div className="max-w-md mx-auto space-y-3">
            <div className="h-12 w-12 bg-gray-100 text-gray-500 rounded-full flex items-center justify-center mx-auto">
              <Filter size={24} />
            </div>
            <h3 className="text-base font-bold text-gray-900">
              {t("common.none")}
            </h3>
            <p className="text-xs text-gray-500 leading-relaxed">
              No transactions match your current search and filter criteria.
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
          {filteredTransactions.map((tx) => {
            const isFpo = tx.sellerType === "FPO";

            return (
              <Card
                key={tx.transactionId}
                className="bg-white border border-gray-200/90 hover:border-emerald-400 hover:shadow-md rounded-2xl p-5 transition-all duration-200 flex flex-col justify-between"
              >
                <div className="space-y-4">
                  {/* Row 1: Header Identity */}
                  <div className="flex items-start justify-between gap-3 pb-3 border-b border-gray-100">
                    <div className="flex items-center gap-3 min-w-0">
                      <CropImage
                        crop={tx.cropName}
                        size="card"
                        className="rounded-xl shadow-xs shrink-0 border border-gray-200"
                      />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-[11px] font-mono font-bold text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                            #{tx.transactionId}
                          </span>
                          <span className="text-xs font-semibold text-gray-500">
                            {tx.variety}
                          </span>
                          <span className="text-[10px] font-semibold text-gray-500 bg-gray-100 px-1.5 py-0.5 rounded">
                            {translateGrade(tx.qualityGrade, t)}
                          </span>
                        </div>
                        <h2 className="text-lg font-bold text-gray-900 mt-1 truncate">
                          {translateCrop(tx.cropName, t)}
                        </h2>
                      </div>
                    </div>

                    {/* Paid Amount */}
                    <div className="text-right shrink-0">
                      <span className="text-[10px] text-gray-400 uppercase font-semibold block">
                        {t("common.amount")}
                      </span>
                      <span className="text-xl sm:text-2xl font-black text-gray-900 tracking-tight">
                        ₹{tx.totalAmount.toLocaleString()}
                      </span>
                      <span className="text-[11px] font-bold text-emerald-700 block">
                        ₹{tx.agreedPrice.toLocaleString()} / {translateUnit(tx.unit, t)}
                      </span>
                    </div>
                  </div>

                  {/* Row 2: Seller Identity */}
                  <div className="p-3 bg-gray-50/70 rounded-xl border border-gray-100 flex items-center justify-between gap-2.5">
                    <button
                      type="button"
                      onClick={() => handleOpenSeller(tx)}
                      className="flex items-center gap-2.5 text-left group/seller cursor-pointer min-w-0"
                    >
                      <Avatar
                        src={tx.sellerAvatar || null}
                        name={tx.sellerName}
                        role={isFpo ? "fpo" : "farmer"}
                        size="sm"
                        ring
                        className="group-hover/seller:scale-105 transition-transform shrink-0"
                      />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="font-bold text-xs sm:text-sm text-gray-900 group-hover/seller:text-emerald-700 transition-colors truncate">
                            {tx.sellerName}
                          </span>
                          <span
                            className={`inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                              isFpo
                                ? "bg-indigo-50 text-indigo-700 border border-indigo-200"
                                : "bg-emerald-50 text-emerald-700 border border-emerald-200"
                            }`}
                          >
                            {isFpo ? t("common.fpo") : t("common.farmer")}
                          </span>
                        </div>
                        <p className="text-[11px] text-gray-500 flex items-center gap-1 mt-0.5 truncate">
                          <MapPin size={11} className="shrink-0 text-emerald-600" />
                          {tx.sellerLocation}
                        </p>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleOpenSeller(tx)}
                      className="text-xs font-semibold text-emerald-600 hover:text-emerald-800 shrink-0 cursor-pointer"
                    >
                      {t("buyer_offers.viewProfile")} →
                    </button>
                  </div>

                  {/* Row 3: Specifications & Dates Grid */}
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-xs">
                    <div className="p-2.5 bg-white rounded-lg border border-gray-100 shadow-2xs">
                      <span className="text-[10px] text-gray-400 block font-medium uppercase">
                        {t("buyer_requirements.quantityNeeded")}
                      </span>
                      <span className="font-bold text-gray-900 text-sm mt-0.5 block">
                        {tx.quantity.toLocaleString()} {translateUnit(tx.unit, t)}
                      </span>
                    </div>

                    <div className="p-2.5 bg-white rounded-lg border border-gray-100 shadow-2xs">
                      <span className="text-[10px] text-gray-400 block font-medium uppercase">
                        {t("buyer_transactions.completionDate")}
                      </span>
                      <span className="font-bold text-gray-800 text-sm mt-0.5 block flex items-center gap-1">
                        <CheckCircle2 size={13} className="text-emerald-600" />
                        {new Date(tx.deliveredDate).toLocaleDateString()}
                      </span>
                    </div>

                    <div className="col-span-2 sm:col-span-1 p-2.5 bg-white rounded-lg border border-gray-100 shadow-2xs">
                      <span className="text-[10px] text-gray-400 block font-medium uppercase">
                        {t("buyer_transactions.paymentSettled")}
                      </span>
                      <span className="font-bold text-emerald-800 text-sm mt-0.5 block">
                        {new Date(tx.paymentDate).toLocaleDateString()}
                      </span>
                    </div>
                  </div>

                  {/* Status & Contract Tags */}
                  <div className="p-2.5 bg-emerald-50/50 rounded-lg border border-emerald-100 flex items-center justify-between text-xs">
                    <div className="flex items-center gap-2">
                      <Badge variant="emerald" dot>
                        Delivered
                      </Badge>
                      <Badge variant="blue" dot>
                        {t("buyer_transactions.paymentSettled")}
                      </Badge>
                    </div>

                    <span className="text-[11px] font-mono text-gray-500">
                      Contract #{tx.contractId}
                    </span>
                  </div>
                </div>

                {/* Card Actions */}
                <div className="pt-4 mt-4 border-t border-gray-100 flex items-center justify-between gap-2.5">
                  <Button
                    size="sm"
                    variant="outline"
                    className="border-gray-200 text-gray-700 hover:bg-gray-50 text-xs font-semibold cursor-pointer"
                    icon={User}
                    onClick={() => handleOpenSeller(tx)}
                  >
                    {t("buyer_offers.viewProfile")}
                  </Button>

                  <Button
                    size="sm"
                    className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs cursor-pointer shadow-xs"
                    icon={ReceiptText}
                    onClick={() => setSelectedTransaction(tx)}
                  >
                    {t("common.details")}
                  </Button>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* ======================================================== */}
      {/* 5. TRANSACTION DETAIL MODAL                              */}
      {/* ======================================================== */}
      <Modal
        isOpen={Boolean(selectedTransaction)}
        onClose={() => setSelectedTransaction(null)}
        title={selectedTransaction ? `#${selectedTransaction.transactionId}: ${translateCrop(selectedTransaction.cropName, t)}` : t("common.details")}
        subtitle={selectedTransaction ? `${selectedTransaction.settlementReference}` : ""}
      >
        {selectedTransaction && (
          <div className="space-y-4 text-xs sm:text-sm text-gray-700">
            {/* Header Crop Summary */}
            <div className="p-3.5 bg-gray-50 rounded-xl border border-gray-200 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <CropImage
                  crop={selectedTransaction.cropName}
                  size="card"
                  className="rounded-xl shadow-xs shrink-0 border border-gray-200"
                />
                <div>
                  <h3 className="font-bold text-gray-900 text-base">
                    {translateCrop(selectedTransaction.cropName, t)} ({selectedTransaction.variety})
                  </h3>
                  <p className="text-xs text-gray-500">
                    {t("common.grade")}: <strong>{translateGrade(selectedTransaction.qualityGrade, t)}</strong> • #{selectedTransaction.contractId}
                  </p>
                </div>
              </div>

              <div className="text-right">
                <span className="text-[10px] text-gray-400 uppercase font-semibold block">
                  {t("common.total")}
                </span>
                <span className="font-black text-gray-900 text-lg">
                  ₹{selectedTransaction.totalAmount.toLocaleString()}
                </span>
              </div>
            </div>

            {/* Specifications Summary */}
            <div className="border border-gray-100 p-3.5 rounded-xl bg-gray-50/50 space-y-2 text-xs">
              <div className="flex justify-between items-center pb-2 border-b border-gray-200/60">
                <span className="text-gray-500">{t("buyer_requirements.quantityNeeded")}</span>
                <span className="font-bold text-gray-900">
                  {selectedTransaction.quantity.toLocaleString()} {translateUnit(selectedTransaction.unit, t)}
                </span>
              </div>

              <div className="flex justify-between items-center pb-2 border-b border-gray-200/60">
                <span className="text-gray-500">{t("common.rate")}</span>
                <span className="font-extrabold text-emerald-800">
                  ₹{selectedTransaction.agreedPrice.toLocaleString()} / {translateUnit(selectedTransaction.unit, t)}
                </span>
              </div>

              <div className="flex justify-between items-center pb-2 border-b border-gray-200/60">
                <span className="text-gray-500">{t("common.farmer")}</span>
                <span className="font-medium text-gray-800">
                  {selectedTransaction.sellerName} ({selectedTransaction.sellerType}) • {selectedTransaction.sellerLocation}
                </span>
              </div>

              <div className="flex justify-between items-center pb-2 border-b border-gray-200/60">
                <span className="text-gray-500">{t("buyer_requirements.warehouseLocation")}</span>
                <span className="font-medium text-gray-800 text-right">
                  {selectedTransaction.deliveryLocation}
                </span>
              </div>

              <div className="flex justify-between items-center pb-2 border-b border-gray-200/60">
                <span className="text-gray-500">{t("buyer_transactions.completionDate")}</span>
                <span className="font-medium text-gray-800">
                  {new Date(selectedTransaction.deliveredDate).toLocaleDateString()}
                </span>
              </div>

              <div className="flex justify-between items-center pb-2 border-b border-gray-200/60">
                <span className="text-gray-500">{t("buyer_transactions.paymentSettled")}</span>
                <span className="font-semibold text-emerald-800">
                  {new Date(selectedTransaction.paymentDate).toLocaleDateString()}
                </span>
              </div>

              <div className="flex justify-between items-center">
                <span className="text-gray-500">{t("common.status")}</span>
                <Badge variant="emerald" dot>
                  {t("buyer_transactions.paymentSettled")}
                </Badge>
              </div>
            </div>

            {/* Modal Actions */}
            <div className="pt-3 border-t border-gray-100 flex items-center justify-between">
              <Button
                variant="outline"
                size="sm"
                icon={ReceiptText}
                onClick={() => setDemoReceiptModal(selectedTransaction)}
                className="cursor-pointer"
              >
                {t("buyer_transactions.viewTaxReceipt")}
              </Button>

              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setSelectedTransaction(null)}
                >
                  {t("common.close")}
                </Button>
              </div>
            </div>
          </div>
        )}
      </Modal>

      {/* ======================================================== */}
      {/* 6. DEMO RECEIPT PREVIEW MODAL                            */}
      {/* ======================================================== */}
      <Modal
        isOpen={Boolean(demoReceiptModal)}
        onClose={() => setDemoReceiptModal(null)}
        title={t("buyer_transactions.viewTaxReceipt")}
        subtitle={demoReceiptModal ? `${demoReceiptModal.settlementReference}` : ""}
      >
        {demoReceiptModal && (
          <div className="space-y-4 text-xs sm:text-sm text-gray-700">
            <div className="p-4 bg-emerald-50/80 border border-emerald-200 rounded-xl space-y-3">
              <div className="flex items-center justify-between border-b border-emerald-200/80 pb-2">
                <div>
                  <h4 className="font-black text-emerald-950 text-base">
                    #{demoReceiptModal.transactionId}
                  </h4>
                </div>
                <Badge variant="emerald">
                  {t("buyer_transactions.paymentSettled")}
                </Badge>
              </div>

              <div className="space-y-1 text-xs text-emerald-900 leading-relaxed">
                <p>
                  <strong>{t("common.buyer")}:</strong> Commercial Buyer
                </p>
                <p>
                  <strong>{t("common.farmer")}:</strong> {demoReceiptModal.sellerName} ({demoReceiptModal.sellerType})
                </p>
                <p>
                  <strong>{t("crops.all_crops") || "Commodity"}:</strong> {translateCrop(demoReceiptModal.cropName, t)} ({demoReceiptModal.variety}, {translateGrade(demoReceiptModal.qualityGrade, t)})
                </p>
                <p>
                  <strong>{t("common.quantity")}:</strong> {demoReceiptModal.quantity} {translateUnit(demoReceiptModal.unit, t)} @ ₹{demoReceiptModal.agreedPrice} / {translateUnit(demoReceiptModal.unit, t)}
                </p>
                <p>
                  <strong>{t("common.total")}:</strong> ₹{demoReceiptModal.totalAmount.toLocaleString()}
                </p>
              </div>
            </div>

            <div className="flex justify-end pt-2">
              <Button
                size="sm"
                className="bg-emerald-600 hover:bg-emerald-700 text-white font-semibold"
                onClick={() => setDemoReceiptModal(null)}
              >
                {t("common.close")}
              </Button>
            </div>
          </div>
        )}
      </Modal>

      {/* ======================================================== */}
      {/* 7. SELLER PROFILE / CREDENTIALS MODAL                    */}
      {/* ======================================================== */}
      <Modal
        isOpen={Boolean(selectedSellerProfile)}
        onClose={() => setSelectedSellerProfile(null)}
        title={t("buyer_offers.viewProfile")}
        subtitle={
          selectedSellerProfile
            ? `${selectedSellerProfile.sellerName}`
            : ""
        }
      >
        {selectedSellerProfile && (
          <div className="space-y-4 text-xs sm:text-sm text-gray-700">
            {/* Header Row */}
            <div className="flex items-center gap-3.5 p-3.5 bg-gray-50 rounded-xl border border-gray-200">
              <Avatar
                src={selectedSellerProfile.avatar}
                name={selectedSellerProfile.sellerName}
                role={selectedSellerProfile.sellerType === "FPO" ? "fpo" : "farmer"}
                size="lg"
                ring
              />
              <div className="space-y-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <h3 className="font-bold text-gray-900 text-base">
                    {selectedSellerProfile.sellerName}
                  </h3>
                  <Badge variant={selectedSellerProfile.sellerType === "FPO" ? "purple" : "emerald"} dot>
                    {selectedSellerProfile.sellerType}
                  </Badge>
                </div>
                <p className="text-xs text-gray-500 flex items-center gap-1">
                  <MapPin size={12} className="text-emerald-600 shrink-0" />
                  {selectedSellerProfile.village ? `${selectedSellerProfile.village}, ` : ""}
                  {translateDistrict(selectedSellerProfile.district, t)}, {translateState(selectedSellerProfile.state, t)}
                </p>
              </div>
            </div>

            {/* Performance Stats */}
            <div className="grid grid-cols-3 gap-2.5 text-center">
              <div className="p-2.5 bg-emerald-50/70 border border-emerald-100 rounded-xl">
                <span className="text-[10px] text-emerald-800 uppercase font-semibold block">
                  {t("common.rate")}
                </span>
                <span className="text-base font-black text-emerald-950 flex items-center justify-center gap-1 mt-0.5">
                  <Star size={14} className="fill-amber-400 text-amber-500" />
                  {selectedSellerProfile.rating?.toFixed(1) || "4.9"}
                </span>
              </div>

              <div className="p-2.5 bg-blue-50/70 border border-blue-100 rounded-xl">
                <span className="text-[10px] text-blue-800 uppercase font-semibold block">
                  {t("buyer_transactions.settledOrders")}
                </span>
                <span className="text-base font-black text-blue-950 mt-0.5 block">
                  100%
                </span>
              </div>

              <div className="p-2.5 bg-gray-50 border border-gray-200 rounded-xl">
                <span className="text-[10px] text-gray-500 uppercase font-semibold block">
                  {t("common.status")}
                </span>
                <span className="text-sm font-bold text-gray-900 mt-1 block">
                  KYC Verified
                </span>
              </div>
            </div>

            {/* Modal Actions */}
            <div className="pt-2 border-t border-gray-100 flex justify-end">
              <Button
                size="sm"
                className="bg-emerald-600 hover:bg-emerald-700 text-white font-semibold cursor-pointer"
                onClick={() => setSelectedSellerProfile(null)}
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

export default BuyerTransactions;
