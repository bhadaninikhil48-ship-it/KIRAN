import { useState, useMemo, useEffect } from "react";
import { Link, useSearchParams, useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import {
  Search,
  Filter,
  ArrowUpDown,
  RotateCcw,
  Building2,
  User,
  CheckCircle2,
  MapPin,
  Calendar,
  Star,
  ReceiptText,
  ShoppingBasket,
  ChevronRight,
  ShieldCheck,
  Send,
  PhoneCall,
  Clock,
  Package,
  Layers,
  Sparkles,
  X,
  RefreshCw,
  SlidersHorizontal,
} from "lucide-react";
import api from "../../services/api";
import { Card } from "../../components/ui/Card";
import { Badge } from "../../components/ui/Badge";
import { Button } from "../../components/ui/Button";
import { Modal } from "../../components/ui/Modal";
import { Avatar } from "../../components/ui/Avatar";
import { CropImage } from "../../components/ui/CropImage";
import { Input } from "../../components/ui/Input";
import { LoadingState } from "../../components/ui/LoadingState";
import {
  translateCrop,
  translateState,
  translateDistrict,
  translateGrade,
  translateUnit,
} from "../../utils/translationHelpers";

function getHarvestCutoffDateIST(maxAgeDays = 30) {
  const todayIST = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
  const [y, m, d] = todayIST.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d - maxAgeDays)).toISOString().slice(0, 10);
}

function isHarvestDateEligible(dateStr, cutoffDate) {
  if (!dateStr || typeof dateStr !== "string") return false;
  const match = dateStr.trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return false;
  const iso = `${match[1]}-${match[2]}-${match[3]}`;
  return iso >= cutoffDate;
}

function formatHarvestDateDisplay(dateStr) {
  if (!dateStr) return "Unavailable";
  const match = String(dateStr).match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return "Unavailable";
  const [, y, m, d] = match;
  return `${d}/${m}/${y}`;
}

export function BuyerOffers() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  // Real data states
  const [sellersList, setSellersList] = useState([]);
  const [myRequirements, setMyRequirements] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshSpin, setRefreshSpin] = useState(false);
  const [isLocationConfigured, setIsLocationConfigured] = useState(true);

  // Requirement Filter Toggle & Selection (Default = OFF: discover nearby farmers)
  const initialCrop = searchParams.get("crop") || "";
  const [filterByRequirement, setFilterByRequirement] = useState(Boolean(initialCrop));
  const [selectedRequirementId, setSelectedRequirementId] = useState("");

  // Filters state
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCrop, setSelectedCrop] = useState(initialCrop || "all");
  const [selectedState, setSelectedState] = useState("all");
  const [selectedSellerType, setSelectedSellerType] = useState("all");
  const [sortBy, setSortBy] = useState("nearest"); // 'nearest', 'newest', 'lowest_price', 'highest_price'

  // Deal / Send Offer Modal State
  const [selectedSellerProfile, setSelectedSellerProfile] = useState(null);
  const [selectedDealProduce, setSelectedDealProduce] = useState(null);
  const [dealSubmitting, setDealSubmitting] = useState(false);
  const [dealError, setDealError] = useState("");
  const [toastMsg, setToastMsg] = useState("");

  // Deal Form State
  const [dealForm, setDealForm] = useState({
    quantity: "",
    agreed_price: "",
    delivery_location: "KIRAN Central Warehouse, Mahamaya, RiverView Colony",
    required_by: "",
  });

  // Fetch real sellers and real buyer requirements (silent avoids full-page flash on refresh)
  const fetchData = async ({ silent = false } = {}) => {
    try {
      if (!silent) setLoading(true);
      const [sellersRes, reqsRes] = await Promise.allSettled([
        api.get("/api/buyer/sellers/nearby"),
        api.get("/api/buyer/requirements/my"),
      ]);

      if (sellersRes.status === "fulfilled") {
        // api.js returns the unwrapped JSON body directly; support legacy { data: ... } fallback defensively
        const data =
          sellersRes.value?.sellers !== undefined
            ? sellersRes.value
            : sellersRes.value?.data || {};
        setSellersList(Array.isArray(data.sellers) ? data.sellers : []);
        setIsLocationConfigured(Boolean(data.buyer_location_configured));
      }

      if (reqsRes.status === "fulfilled") {
        const data =
          reqsRes.value?.requirements !== undefined
            ? reqsRes.value
            : reqsRes.value?.data || {};
        const reqs = Array.isArray(data.requirements) ? data.requirements : [];
        setMyRequirements(reqs);

        // If initialCrop was set from URL, find matching requirement
        if (initialCrop) {
          const match = reqs.find((r) => r.crop_name.toLowerCase() === initialCrop.toLowerCase());
          if (match) {
            setSelectedRequirementId(String(match.id));
          }
        }
      }
    } catch (err) {
      console.error("Error loading sellers/requirements:", err);
    } finally {
      if (!silent) setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  const handleRefresh = async () => {
    setRefreshSpin(true);
    await fetchData({ silent: true });
    setRefreshSpin(false);
  };

  // Synchronize requirement dropdown selection with crop filter
  const handleRequirementToggle = (enable) => {
    setFilterByRequirement(enable);
    if (!enable) {
      setSelectedRequirementId("");
      setSelectedCrop("all");
      setSearchParams({});
    } else if (myRequirements.length > 0) {
      const first = myRequirements[0];
      setSelectedRequirementId(String(first.id));
      setSelectedCrop(first.crop_name);
      setSearchParams({ crop: first.crop_name });
    }
  };

  const handleSelectRequirement = (reqId) => {
    setSelectedRequirementId(reqId);
    if (!reqId || reqId === "all") {
      setSelectedCrop("all");
      setSearchParams({});
    } else {
      const match = myRequirements.find((r) => String(r.id) === String(reqId));
      if (match) {
        setSelectedCrop(match.crop_name);
        setSearchParams({ crop: match.crop_name });
      }
    }
  };

  // Dynamic filter options derived from real dataset
  const uniqueCrops = useMemo(() => {
    return Array.from(new Set(sellersList.map((s) => s.crop).filter(Boolean))).sort();
  }, [sellersList]);

  const uniqueStates = useMemo(() => {
    return Array.from(new Set(sellersList.map((s) => s.state).filter(Boolean))).sort();
  }, [sellersList]);

  // Filter & Sort Engine
  const filteredSellers = useMemo(() => {
    const harvestCutoff = getHarvestCutoffDateIST(30);
    return sellersList.filter((seller) => {
      // 0. Defensive 30-day IST harvest-date eligibility guard (matches backend enforcement)
      if (!isHarvestDateEligible(seller.expectedHarvestDate, harvestCutoff)) {
        return false;
      }

      // 1. Search Query
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const matchName = seller.sellerName?.toLowerCase().includes(q);
        const matchCrop = seller.crop?.toLowerCase().includes(q);
        const matchVariety = seller.variety?.toLowerCase().includes(q);
        const matchDistrict = seller.district?.toLowerCase().includes(q);
        const matchState = seller.state?.toLowerCase().includes(q);
        const matchVillage = seller.village?.toLowerCase().includes(q);
        if (!matchName && !matchCrop && !matchVariety && !matchDistrict && !matchState && !matchVillage) {
          return false;
        }
      }

      // 2. Crop Filter (either manual or triggered by requirement filter)
      if (selectedCrop !== "all") {
        if (seller.crop.toLowerCase() !== selectedCrop.toLowerCase()) return false;
      }

      // 3. State Filter
      if (selectedState !== "all") {
        if (seller.state?.toLowerCase() !== selectedState.toLowerCase()) return false;
      }

      // 4. Seller Type Filter
      if (selectedSellerType !== "all") {
        if (seller.sellerType?.toLowerCase() !== selectedSellerType.toLowerCase()) return false;
      }

      return true;
    }).sort((a, b) => {
      if (sortBy === "nearest") {
        if (a.distance_km != null && b.distance_km != null) return a.distance_km - b.distance_km;
        if (a.distance_km != null) return -1;
        if (b.distance_km != null) return 1;
        return new Date(b.createdAt) - new Date(a.createdAt);
      }
      if (sortBy === "lowest_price") {
        return (a.price || 0) - (b.price || 0);
      }
      if (sortBy === "highest_price") {
        return (b.price || 0) - (a.price || 0);
      }
      if (sortBy === "newest") {
        return new Date(b.createdAt) - new Date(a.createdAt);
      }
      return 0;
    });
  }, [
    sellersList,
    searchQuery,
    selectedCrop,
    selectedState,
    selectedSellerType,
    sortBy,
  ]);

  const clearFilters = () => {
    setSearchQuery("");
    setSelectedCrop("all");
    setSelectedState("all");
    setSelectedSellerType("all");
    setSortBy("nearest");
    setFilterByRequirement(false);
    setSelectedRequirementId("");
    setSearchParams({});
  };

  const hasActiveFilters =
    searchQuery ||
    selectedCrop !== "all" ||
    selectedState !== "all" ||
    selectedSellerType !== "all" ||
    sortBy !== "nearest" ||
    filterByRequirement;

  // Send Offer Modal Trigger (sends pending offer for seller consent; never creates binding contract directly)
  const handleOpenDealModal = (seller) => {
    setDealError("");
    setSelectedDealProduce(seller);
    const todayIST = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Kolkata",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date());
    const rawAvail = seller.availableFrom ? String(seller.availableFrom).slice(0, 10) : "";
    const defaultReqBy = rawAvail && rawAvail >= todayIST ? rawAvail : "";
    setDealForm({
      quantity: seller.quantity != null ? String(seller.quantity) : "",
      agreed_price: seller.price != null ? String(seller.price) : "",
      delivery_location: "KIRAN Central Warehouse, Mahamaya, RiverView Colony",
      required_by: defaultReqBy,
    });
  };

  // Submit Pending Offer to Farmer (POST /api/offers/buyer — requires explicit seller acceptance)
  const handleConfirmDeal = async (e) => {
    e.preventDefault();
    if (!selectedDealProduce) return;
    setDealError("");

    const rawQty = String(dealForm.quantity ?? "").trim();
    const rawPrice = String(dealForm.agreed_price ?? "").trim();
    const numQty = Number(rawQty);
    const numPrice = Number(rawPrice);
    if (rawQty === "" || !Number.isFinite(numQty) || numQty <= 0) {
      setDealError("Please enter a valid positive offer quantity.");
      return;
    }
    if (numQty > Number(selectedDealProduce.quantity) + 0.001) {
      setDealError(`Offer quantity cannot exceed available lot (${selectedDealProduce.quantity} ${selectedDealProduce.unit}).`);
      return;
    }
    if (rawPrice === "" || !Number.isFinite(numPrice) || numPrice <= 0) {
      setDealError("Please enter a valid positive offer price.");
      return;
    }
    if (!String(dealForm.delivery_location || "").trim()) {
      setDealError("Please specify a delivery destination warehouse or facility.");
      return;
    }

    try {
      setDealSubmitting(true);
      const payload = {
        produce_id: selectedDealProduce.id,
        listing_id: selectedDealProduce.id,
        quantity: numQty,
        offer_price: numPrice,
        price_per_quintal: numPrice,
        delivery_location: dealForm.delivery_location.trim(),
        delivery_destination: dealForm.delivery_location.trim(),
        required_by: dealForm.required_by || null,
        required_by_date: dealForm.required_by || null,
      };

      await api.post("/api/offers/buyer", payload);
      const successText = `Offer sent to ${selectedDealProduce.sellerName} successfully (Pending Seller Approval).`;
      setSelectedDealProduce(null);
      setDealError("");
      setToastMsg(successText);
      // Navigate to buyer's Sent Offers tab so status "Pending Seller Approval" is immediately visible
      navigate("/buyer/my-offers?tab=sent", {
        state: { toast: successText },
      });
    } catch (err) {
      console.error("Error sending offer:", err);
      setDealError(
        err?.message ||
          err?.response?.data?.message ||
          "Failed to send offer. Please check stock availability and try again."
      );
    } finally {
      setDealSubmitting(false);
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
            className="text-emerald-700 hover:text-emerald-900 cursor-pointer"
          >
            <X size={16} />
          </button>
        </div>
      )}
      {/* ======================================================== */}
      {/* 1. HEADER SECTION & REQUIREMENT TOGGLE                   */}
      {/* ======================================================== */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 pb-2 border-b border-gray-100">
        <div>
          <div className="flex items-center gap-2">
            <span className="p-2 rounded-xl bg-emerald-100/80 text-emerald-800">
              <MapPin size={22} />
            </span>
            <h1 className="text-xl sm:text-2xl font-black text-gray-900 tracking-tight">
              {t("buyer_offers.title")}
            </h1>
          </div>
          <p className="text-xs sm:text-sm text-gray-500 mt-1">
            Discover real farmers with available produce lots near your location.
          </p>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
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

          {/* Toggle Requirement Sourcing Mode */}
          <button
            type="button"
            onClick={() => handleRequirementToggle(!filterByRequirement)}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer shadow-2xs ${
              filterByRequirement
                ? "bg-emerald-600 text-white hover:bg-emerald-700"
                : "bg-white border border-gray-300 text-gray-700 hover:bg-gray-50"
            }`}
          >
            <ShoppingBasket size={14} />
            <span>Filter by My Requirements</span>
            {filterByRequirement && <CheckCircle2 size={13} className="ml-1 text-emerald-200" />}
          </button>
        </div>
      </div>

      {/* Requirement Filter Active Banner & Dropdown */}
      {filterByRequirement && (
        <Card className="p-3.5 bg-emerald-50/80 border-emerald-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs shadow-2xs">
          <div className="flex items-center gap-2 text-emerald-900">
            <ShoppingBasket size={16} className="text-emerald-700 shrink-0" />
            <span className="font-semibold">
              Filtering nearby farmers matching your requirement:
            </span>
          </div>

          <div className="flex items-center gap-2">
            {myRequirements.length > 0 ? (
              <select
                value={selectedRequirementId}
                onChange={(e) => handleSelectRequirement(e.target.value)}
                className="px-3 py-1.5 bg-white border border-emerald-300 rounded-lg text-xs font-semibold text-emerald-900 focus:outline-emerald-500 cursor-pointer shadow-xs"
              >
                <option value="all">-- All My Requirements ({myRequirements.length}) --</option>
                {myRequirements.map((r) => (
                  <option key={r.id} value={r.id}>
                    #{r.id} • {translateCrop(r.crop_name, t)} ({r.quantity} {r.unit})
                  </option>
                ))}
              </select>
            ) : (
              <span className="text-xs text-emerald-700 italic">
                You have no active requirements yet.{" "}
                <Link to="/buyer/requirements" className="underline font-bold">
                  Create one now
                </Link>
              </span>
            )}

            <button
              type="button"
              onClick={() => handleRequirementToggle(false)}
              className="text-emerald-700 hover:text-emerald-900 font-bold p-1 cursor-pointer"
              title="Clear requirement filter"
            >
              <X size={15} />
            </button>
          </div>
        </Card>
      )}

      {/* ======================================================== */}
      {/* 2. FILTER & SEARCH CONTROLS                              */}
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
          <div className="relative sm:col-span-2 lg:col-span-2">
            <Search size={15} className="absolute left-3 top-2.5 text-gray-400" />
            <input
              type="text"
              placeholder="Search by farmer name, crop, district, or state..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-9 pr-3 py-2 bg-gray-50/70 border border-gray-200 rounded-lg text-xs focus:bg-white focus:outline-emerald-500 transition-colors"
            />
          </div>

          {/* Crop Dropdown */}
          <div>
            <select
              value={selectedCrop}
              onChange={(e) => {
                setSelectedCrop(e.target.value);
                if (filterByRequirement) setFilterByRequirement(false);
              }}
              className="w-full px-3 py-2 bg-gray-50/70 border border-gray-200 rounded-lg text-xs focus:bg-white focus:outline-emerald-500 transition-colors cursor-pointer"
            >
              <option value="all">{t("buyer_offers.filterCrop")} ({uniqueCrops.length})</option>
              {uniqueCrops.map((c) => (
                <option key={c} value={c}>
                  {translateCrop(c, t)}
                </option>
              ))}
            </select>
          </div>

          {/* State Dropdown */}
          <div>
            <select
              value={selectedState}
              onChange={(e) => setSelectedState(e.target.value)}
              className="w-full px-3 py-2 bg-gray-50/70 border border-gray-200 rounded-lg text-xs focus:bg-white focus:outline-emerald-500 transition-colors cursor-pointer"
            >
              <option value="all">{t("buyer_offers.filterState")} ({uniqueStates.length})</option>
              {uniqueStates.map((st) => (
                <option key={st} value={st}>
                  {translateState(st, t)}
                </option>
              ))}
            </select>
          </div>

          {/* Sort By Dropdown */}
          <div>
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              className="w-full px-3 py-2 bg-white border border-gray-200 rounded-lg text-xs font-semibold text-gray-700 cursor-pointer"
            >
              <option value="nearest">Distance: Nearest First</option>
              <option value="lowest_price">Price: Low to High</option>
              <option value="highest_price">Price: High to Low</option>
              <option value="newest">Newest Listed</option>
            </select>
          </div>
        </div>

        {/* Results summary bar */}
        <div className="pt-2 border-t border-gray-100 flex items-center justify-between text-xs text-gray-500">
          <span>
            Found <strong>{filteredSellers.length}</strong> available farmer produce lot{filteredSellers.length !== 1 ? "s" : ""}
          </span>
          {sortBy === "nearest" && (
            <span className="text-emerald-700 font-medium flex items-center gap-1">
              <MapPin size={12} /> Distance calculated from your profile address
            </span>
          )}
        </div>
      </Card>

      {/* ======================================================== */}
      {/* 3. SELLERS LIST / EMPTY STATES                           */}
      {/* ======================================================== */}
      {loading ? (
        <Card className="p-12 text-center border-gray-200/90 rounded-2xl bg-white shadow-2xs">
          <LoadingState message="Discovering nearby farmers with available produce..." />
        </Card>
      ) : sellersList.length === 0 ? (
        /* Empty State: No farmers near location */
        <Card className="p-12 text-center border-gray-200/90 rounded-2xl bg-white shadow-2xs">
          <div className="max-w-md mx-auto space-y-4">
            <div className="w-16 h-16 bg-gray-100 text-gray-400 rounded-full flex items-center justify-center mx-auto">
              <MapPin size={32} />
            </div>
            <h3 className="text-lg font-bold text-gray-900">
              No farmers available near your selected location
            </h3>
            <p className="text-sm text-gray-500 leading-relaxed">
              We couldn't find any available produce lots in this area. You can adjust your delivery address or expand your search preferences.
            </p>
            <div className="pt-2">
              <Link to="/profile">
                <Button variant="outline" className="cursor-pointer">
                  Try Different Location
                </Button>
              </Link>
            </div>
          </div>
        </Card>
      ) : filteredSellers.length === 0 && filterByRequirement ? (
        /* Empty State: Requirement Filter match = 0 */
        <Card className="p-10 text-center border-gray-200/90 rounded-2xl bg-white shadow-2xs">
          <div className="max-w-md mx-auto space-y-4">
            <div className="w-14 h-14 bg-amber-50 text-amber-600 rounded-full flex items-center justify-center mx-auto">
              <ShoppingBasket size={28} />
            </div>
            <h3 className="text-base font-bold text-gray-900">
              No farmers currently match this requirement near your selected location
            </h3>
            <p className="text-xs text-gray-500 leading-relaxed">
              No sellers have listed available lots for{" "}
              <strong>{translateCrop(selectedCrop, t)}</strong> in this region. You can clear the requirement filter to browse all available crops or adjust your location.
            </p>
            <div className="pt-2 flex items-center justify-center gap-3">
              <Button
                size="sm"
                onClick={() => handleRequirementToggle(false)}
                className="bg-emerald-600 hover:bg-emerald-700 text-white font-semibold cursor-pointer"
              >
                Clear Requirement Filter
              </Button>
              <Link to="/profile">
                <Button size="sm" variant="outline" className="cursor-pointer">
                  Try Different Location
                </Button>
              </Link>
            </div>
          </div>
        </Card>
      ) : filteredSellers.length === 0 ? (
        /* General Filter Mismatch */
        <Card className="p-8 text-center border-gray-200/90 rounded-2xl bg-white shadow-2xs">
          <div className="max-w-md mx-auto space-y-3">
            <div className="w-12 h-12 bg-gray-100 text-gray-400 rounded-full flex items-center justify-center mx-auto">
              <Filter size={24} />
            </div>
            <h3 className="text-sm font-bold text-gray-900">
              {t("common.none")}
            </h3>
            <p className="text-xs text-gray-500 leading-relaxed">
              No available produce lots match your search and filter criteria.
            </p>
            <div className="pt-2 flex justify-center">
              <Button size="sm" variant="outline" onClick={clearFilters} className="cursor-pointer">
                {t("common.reset")}
              </Button>
            </div>
          </div>
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filteredSellers.map((seller) => {
            const hasDistance = seller.distance_km != null;

            return (
              <Card
                key={seller.id}
                className="group bg-white border border-gray-200/90 hover:border-emerald-400 hover:shadow-md rounded-2xl p-4 sm:p-5 transition-all duration-200 flex flex-col justify-between"
              >
                <div>
                  {/* Top Farmer Identity Header */}
                  <div className="flex items-start justify-between gap-3 pb-3 border-b border-gray-100">
                    <button
                      type="button"
                      onClick={() => setSelectedSellerProfile(seller)}
                      className="flex items-center gap-2.5 text-left group/seller cursor-pointer min-w-0"
                    >
                      <Avatar
                        src={seller.sellerAvatar || seller.avatar || null}
                        name={seller.sellerName}
                        role="farmer"
                        size="md"
                        ring
                        className="group-hover/seller:scale-105 transition-transform shrink-0"
                      />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <h4 className="font-bold text-gray-900 text-sm group-hover/seller:text-emerald-700 transition-colors truncate">
                            {seller.sellerName}
                          </h4>
                          <ShieldCheck size={14} className="text-emerald-600 shrink-0" title="Verified Producer" />
                        </div>
                        <div className="flex items-center gap-1.5 text-[11px] text-gray-500">
                          <Badge variant="emerald" size="xs">
                            <User size={10} className="mr-0.5 inline" /> {seller.sellerType}
                          </Badge>
                          <span>•</span>
                          <span className="flex items-center gap-0.5 font-semibold text-amber-600">
                            <Star size={11} className="fill-amber-400 text-amber-500" />
                            {seller.rating.toFixed(1)}
                          </span>
                        </div>
                      </div>
                    </button>

                    <span className="text-[11px] font-mono text-gray-400 shrink-0">
                      #{seller.id}
                    </span>
                  </div>

                  {/* Crop Details Card */}
                  <div className="flex items-start gap-3.5 p-3 rounded-xl bg-gray-50/70 border border-gray-100 mt-3">
                    <CropImage
                      crop={seller.crop}
                      size="card"
                      className="rounded-xl shadow-2xs shrink-0 border border-gray-200 mt-0.5"
                    />

                    <div className="space-y-1 min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-1">
                        <h3 className="font-bold text-gray-900 text-base truncate">
                          {translateCrop(seller.crop, t)}
                        </h3>
                        <span className="text-[11px] font-semibold text-emerald-800 bg-emerald-100/70 px-2 py-0.5 rounded shrink-0">
                          {translateGrade(seller.quality, t)}
                        </span>
                      </div>

                      <div className="pt-1 flex items-baseline justify-between">
                        <div>
                          <span className="text-[10px] text-gray-400 uppercase block">Available Lot</span>
                          <span className="font-bold text-gray-900 text-xs sm:text-sm">
                            {seller.quantity.toLocaleString()} {translateUnit(seller.unit, t)}
                          </span>
                        </div>
                        <div className="text-right">
                          <span className="text-[10px] text-gray-400 uppercase block">Asking Price</span>
                          <span className="font-black text-emerald-700 text-base sm:text-lg">
                            ₹{seller.price.toLocaleString()}
                            <span className="text-xs font-normal text-gray-500"> / {translateUnit(seller.unit, t)}</span>
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Location & Distance Information */}
                  <div className="mt-3.5 space-y-1.5 text-xs text-gray-500">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 truncate">
                        <MapPin size={13} className="text-gray-400 shrink-0" />
                        <span className="truncate">
                          <strong>{translateDistrict(seller.district, t)}</strong>, {translateState(seller.state, t)}
                        </span>
                      </div>
                      <span className={`text-[11px] font-semibold px-2 py-0.5 rounded shrink-0 ${
                        hasDistance ? "text-emerald-800 bg-emerald-50 border border-emerald-200" : "text-gray-600 bg-gray-100"
                      }`}>
                        {seller.distance_text}
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5 text-[11px] text-gray-400">
                      <Calendar size={12} className="shrink-0" />
                      <span>Harvest: <strong className="text-gray-700">{formatHarvestDateDisplay(seller.expectedHarvestDate)}</strong></span>
                    </div>
                  </div>
                </div>

                {/* Card Action Footer */}
                <div className="mt-4 pt-3 border-t border-gray-100 flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => setSelectedSellerProfile(seller)}
                    className="text-xs font-semibold text-gray-600 hover:text-emerald-700 hover:underline flex items-center gap-1 cursor-pointer"
                  >
                    {t("buyer_offers.viewProfile")}
                  </button>

                  <Button
                    size="sm"
                    onClick={() => handleOpenDealModal(seller)}
                    className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs cursor-pointer shadow-xs"
                    icon={Send}
                  >
                    Send Offer
                  </Button>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* ======================================================== */}
      {/* 4. SEND OFFER MODAL (PENDING SELLER APPROVAL)            */}
      {/* ======================================================== */}
      <Modal
        isOpen={Boolean(selectedDealProduce)}
        onClose={() => {
          setSelectedDealProduce(null);
          setDealError("");
        }}
        title="Send Offer to Farmer"
        subtitle={selectedDealProduce ? `Propose purchase terms to ${selectedDealProduce.sellerName}` : ""}
        maxWidth="max-w-xl"
      >
        {selectedDealProduce && (
          <form onSubmit={handleConfirmDeal} className="space-y-4 text-xs sm:text-sm text-gray-700">
            {dealError && (
              <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs flex items-start gap-2">
                <X size={15} className="shrink-0 mt-0.5 cursor-pointer" onClick={() => setDealError("")} />
                <span>{dealError}</span>
              </div>
            )}
            {/* Produce Header Banner */}
            <div className="flex items-start gap-4 p-4 bg-emerald-50/70 rounded-xl border border-emerald-200">
              <CropImage
                crop={selectedDealProduce.crop}
                size="lg"
                className="rounded-xl shadow-xs shrink-0 border border-emerald-300"
              />
              <div className="space-y-1 min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-xl font-bold text-gray-900">
                    {translateCrop(selectedDealProduce.crop, t)}
                  </h3>
                  <span className="text-xs font-bold text-emerald-800 bg-emerald-100 px-2.5 py-0.5 rounded-full">
                    {translateGrade(selectedDealProduce.quality, t)}
                  </span>
                </div>
                <p className="text-xs text-emerald-800 font-medium">
                  Farmer: <strong>{selectedDealProduce.sellerName}</strong> • {selectedDealProduce.district}, {selectedDealProduce.state}
                </p>
                <p className="text-xs text-emerald-700">
                  Distance: <strong>{selectedDealProduce.distance_text}</strong>
                </p>
              </div>
            </div>

            {/* Form Fields: Quantity & Price */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  Offered Quantity ({translateUnit(selectedDealProduce.unit, t)}) *
                </label>
                <Input
                  type="number"
                  min="1"
                  max={selectedDealProduce.quantity}
                  step="any"
                  value={dealForm.quantity}
                  onChange={(e) => setDealForm({ ...dealForm, quantity: e.target.value })}
                  required
                />
                <span className="text-[11px] text-gray-400 mt-0.5 block">
                  Available lot: {selectedDealProduce.quantity} {selectedDealProduce.unit}
                </span>
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  Offered Price per {translateUnit(selectedDealProduce.unit, t)} (₹) *
                </label>
                <Input
                  type="number"
                  min="1"
                  step="any"
                  value={dealForm.agreed_price}
                  onChange={(e) => setDealForm({ ...dealForm, agreed_price: e.target.value })}
                  required
                />
                <span className="text-[11px] text-gray-400 mt-0.5 block">
                  Farmer asking price: ₹{selectedDealProduce.price}
                </span>
              </div>
            </div>

            {/* Total Calculation Card */}
            <div className="p-3.5 bg-gray-50 rounded-xl border border-gray-200 flex items-center justify-between">
              <div>
                <span className="text-xs text-gray-500 font-medium">Total Offer Amount:</span>
                <p className="text-[11px] text-gray-400">
                  {Number(dealForm.quantity) || 0} {selectedDealProduce.unit} × ₹{Number(dealForm.agreed_price) || 0}
                </p>
              </div>
              <span className="text-xl font-black text-gray-900">
                ₹{((Number(dealForm.quantity) || 0) * (Number(dealForm.agreed_price) || 0)).toLocaleString()}
              </span>
            </div>

            {/* Delivery Location & Required By */}
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  Delivery Destination Warehouse / Facility *
                </label>
                <Input
                  type="text"
                  value={dealForm.delivery_location}
                  onChange={(e) => setDealForm({ ...dealForm, delivery_location: e.target.value })}
                  placeholder="e.g. KIRAN Central Hub, Mahamaya, RiverView Colony"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  Required By Date
                </label>
                <Input
                  type="date"
                  value={dealForm.required_by}
                  onChange={(e) => setDealForm({ ...dealForm, required_by: e.target.value })}
                />
              </div>
            </div>

            {/* Trust & Approval Disclaimer */}
            <div className="p-3 bg-blue-50/70 border border-blue-200 rounded-xl text-blue-900 text-xs flex items-start gap-2">
              <ShieldCheck size={16} className="text-blue-700 shrink-0 mt-0.5" />
              <p>
                Sending this offer submits a purchase proposal to the farmer for approval (Status: <strong>Pending Seller Approval</strong>). A binding contract (<strong>Order Confirmed</strong>) is created only after the farmer accepts your offer.
              </p>
            </div>

            {/* Modal Actions */}
            <div className="pt-3 border-t border-gray-100 flex items-center justify-end gap-3">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  setSelectedDealProduce(null);
                  setDealError("");
                }}
              >
                {t("common.cancel")}
              </Button>

              <Button
                type="submit"
                size="sm"
                disabled={dealSubmitting}
                className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold cursor-pointer shadow-xs"
                icon={Send}
              >
                {dealSubmitting ? "Sending Offer..." : "Send Offer"}
              </Button>
            </div>
          </form>
        )}
      </Modal>

      {/* ======================================================== */}
      {/* 5. SELLER PROFILE MODAL                                  */}
      {/* ======================================================== */}
      <Modal
        isOpen={Boolean(selectedSellerProfile)}
        onClose={() => setSelectedSellerProfile(null)}
        title={t("buyer_offers.viewProfile")}
        subtitle={selectedSellerProfile ? `#${selectedSellerProfile.id}` : ""}
        maxWidth="max-w-xl"
      >
        {selectedSellerProfile && (
          <div className="space-y-5 text-xs sm:text-sm text-gray-700">
            {/* Header Identity */}
            <div className="flex items-start gap-4 p-4 bg-gradient-to-r from-emerald-50/70 via-gray-50 to-white rounded-xl border border-emerald-100">
              <Avatar
                src={selectedSellerProfile.sellerAvatar || selectedSellerProfile.avatar || null}
                name={selectedSellerProfile.sellerName}
                role="farmer"
                size="xl"
                ring
                className="shrink-0"
              />
              <div className="space-y-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <h3 className="font-extrabold text-gray-900 text-lg">
                    {selectedSellerProfile.sellerName}
                  </h3>
                  <ShieldCheck size={17} className="text-emerald-600 shrink-0" />
                </div>
                <div className="flex items-center gap-2 text-xs text-gray-500">
                  <Badge variant="emerald" size="xs">
                    <User size={10} className="mr-0.5 inline" /> {selectedSellerProfile.sellerType}
                  </Badge>
                  <span>•</span>
                  <span className="flex items-center gap-0.5 font-bold text-amber-600">
                    <Star size={12} className="fill-amber-400 text-amber-500" />
                    {selectedSellerProfile.rating.toFixed(1)}
                  </span>
                </div>
                <p className="text-xs text-gray-600 flex items-center gap-1 mt-1">
                  <MapPin size={13} className="text-gray-400 shrink-0" />
                  {selectedSellerProfile.village ? `${selectedSellerProfile.village}, ` : ""}
                  {selectedSellerProfile.district}, {selectedSellerProfile.state}
                </p>
              </div>
            </div>

            {/* Profile Metrics */}
            <div className="grid grid-cols-2 gap-3">
              <div className="p-3 bg-gray-50 rounded-xl border border-gray-100">
                <span className="text-gray-400 text-[11px] block">Distance</span>
                <span className="font-bold text-gray-900 text-sm">{selectedSellerProfile.distance_text}</span>
              </div>
              <div className="p-3 bg-gray-50 rounded-xl border border-gray-100">
                <span className="text-gray-400 text-[11px] block">Phone Contact</span>
                <span className="font-bold text-gray-900 text-sm">{selectedSellerProfile.phone || "Available on Deal"}</span>
              </div>
            </div>

            <div className="pt-2 border-t border-gray-100 flex items-center justify-between">
              <Button
                size="sm"
                variant="outline"
                onClick={() => setSelectedSellerProfile(null)}
              >
                {t("common.close")}
              </Button>

              <Button
                size="sm"
                className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold"
                onClick={() => {
                  const target = selectedSellerProfile;
                  setSelectedSellerProfile(null);
                  handleOpenDealModal(target);
                }}
              >
                Initiate Deal with Farmer →
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}

export default BuyerOffers;