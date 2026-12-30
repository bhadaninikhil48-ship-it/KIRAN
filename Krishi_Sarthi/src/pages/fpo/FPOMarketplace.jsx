import { useState, useEffect, useMemo } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { api } from "../../services/api";
import { Card } from "../../components/ui/Card";
import { Button } from "../../components/ui/Button";
import { Input } from "../../components/ui/Input";
import { Badge } from "../../components/ui/Badge";
import { Modal } from "../../components/ui/Modal";
import { CropImage } from "../../components/ui/CropImage";
import { LoadingState } from "../../components/ui/LoadingState";
import {
  Store,
  MapPin,
  Calendar,
  AlertCircle,
  CheckCircle2,
  RefreshCw,
  Send,
  ShoppingBasket,
  ArrowRight,
  TrendingUp,
  Package,
  Search,
} from "lucide-react";
import {
  translateCrop,
  translateGrade,
  translateUnit,
} from "../../utils/translationHelpers";

import { getEligibleLotsForRequirement } from "../../utils/lotUtils";

export { getEligibleLotsForRequirement };

export function FPOMarketplace() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [requirements, setRequirements] = useState([]);
  const [lots, setLots] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [searchTerm, setSearchTerm] = useState("");
  const [buyerFilter, setBuyerFilter] = useState("all"); // 'all' | 'best' | 'for_lots'
  const [cropFilter, setCropFilter] = useState("all");

  // Bidding Modal State
  const [biddingReq, setBiddingReq] = useState(null);
  const [submittingOffer, setSubmittingOffer] = useState(false);
  const [offerSuccess, setOfferSuccess] = useState(null);
  const [bidForm, setBidForm] = useState({
    fpo_lot_id: "",
    offered_price: "",
    quantity: "",
    message: "",
  });

  const loadMarketplaceData = async ({ silent = false } = {}) => {
    try {
      if (!silent) setLoading(true);
      setError(null);
      const [reqRes, lotsRes] = await Promise.all([
        api.get("/api/fpo/marketplace/requirements"),
        api.get("/api/fpo/lots").catch(() => ({ lots: [] })),
      ]);

      setRequirements(reqRes.requirements || []);

      const allLots = Array.isArray(lotsRes?.lots) && lotsRes.lots.length > 0
        ? lotsRes.lots
        : (Array.isArray(reqRes?.eligible_lots)
            ? reqRes.eligible_lots.map((l) => ({ ...l, status: l.status || "aggregated" }))
            : []);

      setLots(allLots);
    } catch (err) {
      console.error("Error loading marketplace data:", err);
      setError(err.message || t("common.loading"));
    } finally {
      if (!silent) setLoading(false);
    }
  };

  useEffect(() => {
    loadMarketplaceData();
  }, []);

  // Open Bid Modal
  const handleOpenBid = (req) => {
    setBiddingReq(req);
    setError(null);
    setOfferSuccess(null);

    const eligibleLots = getEligibleLotsForRequirement(req, lots);
    const firstEligible = eligibleLots.length > 0 ? eligibleLots[0] : null;

    setBidForm({
      fpo_lot_id: firstEligible ? String(firstEligible.id) : "",
      offered_price: req.max_price ? String(req.max_price) : (firstEligible?.expected_price ? String(firstEligible.expected_price) : ""),
      quantity: req.quantity ? String(req.quantity) : (firstEligible?.total_quantity ? String(firstEligible.total_quantity) : ""),
      message: `FPO Collective offer for ${translateCrop(req.crop_name, t)} consignment.`,
    });
  };

  // Submit Offer
  const handleSubmitOffer = async (e) => {
    e.preventDefault();
    if (!biddingReq || !bidForm.fpo_lot_id) {
      setError("Please select an aggregated lot for this offer.");
      return;
    }

    const qty = parseFloat(bidForm.quantity);
    const price = parseFloat(bidForm.offered_price);

    if (isNaN(qty) || qty <= 0) {
      setError("Please enter a valid positive offer quantity.");
      return;
    }

    if (isNaN(price) || price <= 0) {
      setError("Please enter a valid positive offer price.");
      return;
    }

    try {
      setSubmittingOffer(true);
      setError(null);

      await api.post("/api/fpo/marketplace/offers", {
        requirement_id: biddingReq.id,
        fpo_lot_id: parseInt(bidForm.fpo_lot_id, 10),
        offered_price: price,
        quantity: qty,
        message: bidForm.message ? bidForm.message.trim() : null,
      });

      setOfferSuccess("Marketplace offer submitted successfully!");
      await loadMarketplaceData({ silent: true });
      setTimeout(() => {
        setBiddingReq(null);
        navigate("/fpo/offers");
      }, 1500);
    } catch (err) {
      console.error("Error submitting offer:", err);
      setError(err.message || "Failed to submit offer.");
    } finally {
      setSubmittingOffer(false);
    }
  };

  const dynamicCrops = useMemo(() => {
    const cropSet = new Set();
    requirements.forEach((req) => {
      const name = String(req.crop_name || "").trim();
      if (name) cropSet.add(name);
    });
    return Array.from(cropSet).sort((a, b) => a.localeCompare(b));
  }, [requirements]);

  const listedLotCrops = useMemo(() => {
    const crops = new Set();
    lots.forEach((lot) => {
      const status = String(lot.status || "").trim().toLowerCase();
      if (status === "aggregated" || status === "offered") {
        const crop = String(lot.crop_name || lot.crop || "").trim().toLowerCase();
        if (crop) crops.add(crop);
      }
    });
    return crops;
  }, [lots]);

  const filteredRequirements = useMemo(() => {
    let list = [...requirements];

    const q = searchTerm.toLowerCase().trim();
    if (q) {
      list = list.filter((req) => {
        return (
          (req.crop_name && req.crop_name.toLowerCase().includes(q)) ||
          (req.buyer_name && req.buyer_name.toLowerCase().includes(q)) ||
          (req.location && req.location.toLowerCase().includes(q))
        );
      });
    }

    if (cropFilter !== "all") {
      const targetCrop = cropFilter.trim().toLowerCase();
      list = list.filter((req) => {
        const c = String(req.crop_name || "").trim().toLowerCase();
        return c === targetCrop;
      });
    }

    if (buyerFilter === "for_lots") {
      list = list.filter((req) => {
        const c = String(req.crop_name || "").trim().toLowerCase();
        return listedLotCrops.has(c);
      });
    } else if (buyerFilter === "best") {
      list.sort((a, b) => {
        const priceA = parseFloat(a.max_price) || 0;
        const priceB = parseFloat(b.max_price) || 0;
        if (priceB !== priceA) {
          return priceB - priceA;
        }
        const qtyA = parseFloat(a.quantity) || 0;
        const qtyB = parseFloat(b.quantity) || 0;
        return qtyB - qtyA;
      });
    }

    return list;
  }, [requirements, searchTerm, cropFilter, buyerFilter, listedLotCrops]);

  const activeEligibleLots = biddingReq ? getEligibleLotsForRequirement(biddingReq, lots) : [];
  const selectedLot = activeEligibleLots.find((l) => String(l.id) === String(bidForm.fpo_lot_id))
    || lots.find((l) => String(l.id) === String(bidForm.fpo_lot_id));

  const isSubmitDisabled =
    submittingOffer ||
    !bidForm.fpo_lot_id ||
    !bidForm.quantity ||
    parseFloat(bidForm.quantity) <= 0 ||
    !bidForm.offered_price ||
    parseFloat(bidForm.offered_price) <= 0;

  return (
    <div className="space-y-6 sm:space-y-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl sm:text-3xl font-bold text-gray-900 tracking-tight">
              {t("fpo.marketplace_title")}
            </h1>
            <Badge variant="emerald" dot>
              {t("fpo.corporate_demand")}
            </Badge>
          </div>
          <p className="mt-1 text-xs sm:text-sm text-gray-500">
            {t("fpo.dashboard_subtitle")}
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <Button size="sm" variant="outline" icon={RefreshCw} onClick={() => loadMarketplaceData({ silent: true })}>
            {t("common.refresh")}
          </Button>
          <Link to="/fpo/offers">
            <Button size="sm" className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold">
              {t("fpo.active_bids")}
            </Button>
          </Link>
        </div>
      </div>

      {error && (
        <div className="bg-red-50 border border-red-200 text-red-700 p-4 rounded-xl text-sm flex items-center gap-2">
          <AlertCircle size={18} className="shrink-0 text-red-600" />
          <span>{error}</span>
        </div>
      )}

      {/* Search & Filter Controls */}
      <div className="bg-white p-3.5 sm:p-4 rounded-2xl border border-gray-200 shadow-xs space-y-3">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-center">
          {/* Search Input */}
          <div className="md:col-span-6 relative">
            <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-gray-400">
              <Search size={16} />
            </div>
            <input
              type="text"
              placeholder={t("common.search")}
              className="w-full pl-10 pr-4 py-2.5 border border-gray-200 rounded-xl text-sm bg-white focus:outline-hidden focus:ring-2 focus:ring-emerald-500 shadow-xs"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
          </div>

          {/* Buyer Filter Dropdown */}
          <div className="md:col-span-3">
            <div className="relative">
              <select
                id="fpo-buyer-filter"
                aria-label="Buyer Filter"
                className="w-full pl-3.5 pr-8 py-2.5 border border-gray-200 rounded-xl text-sm bg-white font-medium text-gray-700 focus:outline-hidden focus:ring-2 focus:ring-emerald-500 cursor-pointer appearance-none shadow-xs"
                value={buyerFilter}
                onChange={(e) => setBuyerFilter(e.target.value)}
              >
                <option value="all">{t("common.all")} {t("common.buyer")}</option>
                <option value="best">Highest Rate</option>
                <option value="for_lots">{t("fpo.aggregated_lots")}</option>
              </select>
              <div className="absolute inset-y-0 right-0 pr-3 flex items-center pointer-events-none text-gray-400">
                <span className="text-xs">▼</span>
              </div>
            </div>
          </div>

          {/* Crop Filter Dropdown */}
          <div className="md:col-span-3">
            <div className="relative">
              <select
                id="fpo-crop-filter"
                aria-label="Crop Filter"
                className="w-full pl-3.5 pr-8 py-2.5 border border-gray-200 rounded-xl text-sm bg-white font-medium text-gray-700 focus:outline-hidden focus:ring-2 focus:ring-emerald-500 cursor-pointer appearance-none shadow-xs"
                value={cropFilter}
                onChange={(e) => setCropFilter(e.target.value)}
              >
                <option value="all">{t("crops.all_crops") || "All Crops"} ({dynamicCrops.length})</option>
                {dynamicCrops.map((crop) => (
                  <option key={crop} value={crop}>
                    {translateCrop(crop, t)}
                  </option>
                ))}
              </select>
              <div className="absolute inset-y-0 right-0 pr-3 flex items-center pointer-events-none text-gray-400">
                <span className="text-xs">▼</span>
              </div>
            </div>
          </div>
        </div>

        {/* Active Filter Indicators */}
        {(searchTerm || buyerFilter !== "all" || cropFilter !== "all") && (
          <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-gray-100 text-xs text-gray-600">
            <span className="font-semibold text-gray-700">{t("common.filter")}:</span>
            <button
              type="button"
              onClick={() => {
                setSearchTerm("");
                setBuyerFilter("all");
                setCropFilter("all");
              }}
              className="text-emerald-700 hover:text-emerald-800 underline text-xs ml-auto cursor-pointer font-medium"
            >
              {t("common.reset")}
            </button>
          </div>
        )}
      </div>

      {/* Requirements List */}
      {loading ? (
        <div className="flex justify-center items-center py-20">
          <LoadingState message={t("common.loading")} />
        </div>
      ) : filteredRequirements.length === 0 ? (
        <Card className="text-center py-16 px-6 border-dashed border-2 border-gray-200">
          <div className="max-w-md mx-auto space-y-4">
            <div className="h-16 w-16 bg-blue-50 text-blue-600 rounded-full flex items-center justify-center mx-auto">
              <Store size={32} />
            </div>
            <h2 className="text-xl font-bold text-gray-900">
              {t("common.none")}
            </h2>
            <p className="text-sm text-gray-500 leading-relaxed">
              {t("fpo.dashboard_subtitle")}
            </p>
            {(searchTerm || buyerFilter !== "all" || cropFilter !== "all") && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setSearchTerm("");
                  setBuyerFilter("all");
                  setCropFilter("all");
                }}
              >
                {t("common.reset")}
              </Button>
            )}
          </div>
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filteredRequirements.map((req) => {
            const eligibleLots = getEligibleLotsForRequirement(req, lots);
            const hasLots = eligibleLots.length > 0;

            return (
              <Card
                key={req.id}
                className="p-5 border-gray-200 hover:border-emerald-300 transition-all flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-start justify-between gap-3 mb-2">
                    <div className="flex items-start gap-3">
                      <CropImage
                        crop={req.crop_name}
                        size="card"
                        className="rounded-xl shadow-xs shrink-0 border border-gray-200 mt-0.5"
                      />
                      <div>
                        <h3 className="font-bold text-gray-900 text-lg">{translateCrop(req.crop_name, t)}</h3>
                        <p className="text-xs text-gray-500">
                          {t("common.buyer")}: <strong className="text-gray-800">{req.buyer_name || t("common.buyer")}</strong>
                        </p>
                      </div>
                    </div>
                    <Badge variant="blue">{translateGrade(req.quality_grade || "Grade A", t)}</Badge>
                  </div>

                  <div className="space-y-1.5 my-3 py-2 border-t border-b border-gray-100 text-xs">
                    <div className="flex justify-between">
                      <span className="text-gray-400">{t("buyer_requirements.quantityNeeded")}:</span>
                      <span className="font-bold text-gray-800">
                        {Number(req.quantity).toLocaleString()} {translateUnit(req.unit, t)}
                      </span>
                    </div>

                    <div className="flex justify-between">
                      <span className="text-gray-400">{t("buyer_requirements.targetPrice")}:</span>
                      <span className="font-bold text-emerald-700">
                        ₹{Number(req.max_price || 0).toLocaleString()} / {translateUnit(req.unit, t)}
                      </span>
                    </div>

                    <div className="flex justify-between items-center">
                      <span className="text-gray-400">{t("buyer_requirements.warehouseLocation")}:</span>
                      <span className="font-medium text-gray-700 flex items-center gap-1">
                        <MapPin size={11} className="text-gray-400" />
                        {req.location || "Regional Hub"}
                      </span>
                    </div>

                    {req.required_by && (
                      <div className="flex justify-between items-center">
                        <span className="text-gray-400">{t("buyer_requirements.requiredBy")}:</span>
                        <span className="text-gray-600 flex items-center gap-1">
                          <Calendar size={11} className="text-gray-400" />
                          {new Date(req.required_by).toLocaleDateString()}
                        </span>
                      </div>
                    )}
                  </div>

                  {/* Eligible FPO Lots Annotation */}
                  <div className="p-2.5 rounded-lg bg-gray-50 border border-gray-100 text-xs mb-3">
                    <div className="flex items-center gap-1.5 text-gray-700 font-semibold mb-1">
                      <Package size={13} className="text-emerald-600" />
                      <span>{t("fpo.aggregated_lots")}:</span>
                    </div>
                    {hasLots ? (
                      <p className="text-[11px] text-emerald-800">
                        {eligibleLots.length} ready lot(s):{" "}
                        <strong>{eligibleLots.map((l) => l.lot_number).join(", ")}</strong>
                      </p>
                    ) : (
                      <p className="text-[11px] text-gray-400">
                        {t("common.none")}
                      </p>
                    )}
                  </div>
                </div>

                <div className="pt-2 border-t border-gray-100 flex items-center justify-between text-xs">
                  <span className="text-gray-400">#{req.id}</span>
                  <Button
                    size="sm"
                    className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold"
                    icon={Send}
                    onClick={() => handleOpenBid(req)}
                  >
                    {t("fpo.pool_and_bid")}
                  </Button>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* Submit Bidding Offer Modal */}
      {biddingReq && (
        <Modal
          isOpen={true}
          onClose={() => setBiddingReq(null)}
          title={`${t("fpo.submit_bid")}: ${translateCrop(biddingReq.crop_name, t)}`}
        >
          <form onSubmit={handleSubmitOffer} className="space-y-4">
            {offerSuccess && (
              <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 p-3 rounded-xl text-xs flex items-center gap-2">
                <CheckCircle2 size={16} className="text-emerald-600" />
                <span>{offerSuccess}</span>
              </div>
            )}

            <div className="bg-blue-50/60 p-3 rounded-xl border border-blue-100 text-xs space-y-1 text-gray-700">
              <p>
                <strong>{t("common.buyer")}:</strong> {biddingReq.buyer_name || t("common.buyer")}
              </p>
              <p>
                <strong>{t("buyer_requirements.quantityNeeded")}:</strong> {biddingReq.quantity} {translateUnit(biddingReq.unit, t)}
              </p>
              <p>
                <strong>{t("buyer_requirements.targetPrice")}:</strong> ₹{biddingReq.max_price || "Market"} / {translateUnit(biddingReq.unit, t)}
              </p>
            </div>

            <div>
              <label className="block text-xs font-medium text-gray-700 mb-1">
                {t("fpo.aggregated_lots")} *
              </label>
              <select
                className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm bg-white"
                value={bidForm.fpo_lot_id}
                onChange={(e) => {
                  const newLotId = e.target.value;
                  const pickedLot = activeEligibleLots.find((l) => String(l.id) === String(newLotId));
                  setBidForm({
                    ...bidForm,
                    fpo_lot_id: newLotId,
                    quantity: pickedLot && (!bidForm.quantity || Number(bidForm.quantity) <= 0)
                      ? String(Math.min(Number(biddingReq.quantity || pickedLot.total_quantity), Number(pickedLot.total_quantity || biddingReq.quantity)))
                      : bidForm.quantity,
                  });
                }}
                required
              >
                <option value="">-- Choose Lot --</option>
                {activeEligibleLots.length > 0 ? (
                  activeEligibleLots.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.lot_number} ({l.total_quantity} {translateUnit(l.unit || "quintal", t)})
                    </option>
                  ))
                ) : (
                  <option value="" disabled>
                    {t("common.none")}
                  </option>
                )}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <Input
                label={`${t("buyer_requirements.quantityNeeded")} (${translateUnit(biddingReq.unit || "quintal", t)}) *`}
                type="number"
                step="0.01"
                placeholder="e.g. 40"
                value={bidForm.quantity}
                onChange={(e) => setBidForm({ ...bidForm, quantity: e.target.value })}
                required
                min="0.01"
              />

              <Input
                label={`${t("common.rate")} (₹ / ${translateUnit(biddingReq.unit || "quintal", t)}) *`}
                type="number"
                step="0.01"
                placeholder="e.g. 4000"
                value={bidForm.offered_price}
                onChange={(e) => setBidForm({ ...bidForm, offered_price: e.target.value })}
                required
                min="0.01"
              />
            </div>

            <Input
              label={t("common.details")}
              placeholder="e.g. Farm gate harvested, sorted Grade A"
              value={bidForm.message}
              onChange={(e) => setBidForm({ ...bidForm, message: e.target.value })}
            />

            <div className="flex justify-end gap-2 pt-3">
              <Button variant="outline" size="sm" type="button" onClick={() => setBiddingReq(null)}>
                {t("common.cancel")}
              </Button>
              <Button
                size="sm"
                className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold"
                type="submit"
                disabled={isSubmitDisabled}
              >
                {submittingOffer ? t("common.loading") : t("fpo.submit_bid")}
              </Button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}

export default FPOMarketplace;
