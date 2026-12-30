import { useTranslation } from "react-i18next";
import {
  MapPin,
  Calendar,
  Package,
  CheckCircle2,
  TrendingUp,
  ShieldCheck,
  Truck,
  ArrowRight,
  Info,
  Navigation,
} from "lucide-react";
import { Modal } from "./ui/Modal";
import { Badge } from "./ui/Badge";
import { Button } from "./ui/Button";
import { Avatar } from "./ui/Avatar";
import { resolveBuyerProfile } from "./BuyerProfileModal";
import { calculateTransitDistance } from "../utils/distanceCalculator";
import { CropImage } from "./ui/CropImage";
import {
  translateCrop,
  translateUnit,
  translateGrade,
  translateLocation,
} from "../utils/translationHelpers";

export function BuyerOfferDetailsModal({
  isOpen,
  onClose,
  requirement,
  farmerOrigin,
  onSendProposal,
  sendActionLabel,
}) {
  const { t } = useTranslation();

  if (!requirement) return null;

  const profile = resolveBuyerProfile(requirement);
  const rawBuyerLocation =
    requirement.buyer_delivery_address ||
    [
      requirement.buyer_village,
      requirement.buyer_district,
      requirement.buyer_state,
      requirement.buyer_pincode ? `PIN: ${requirement.buyer_pincode}` : null,
    ]
      .filter(Boolean)
      .join(", ") ||
    requirement.location ||
    "";
  const buyerLocation = rawBuyerLocation
    ? translateLocation(rawBuyerLocation, t)
    : "Address not available";
  const origin =
    farmerOrigin && String(farmerOrigin).trim()
      ? translateLocation(farmerOrigin, t)
      : "Address not available";

  const transitInfo =
    farmerOrigin && rawBuyerLocation
      ? calculateTransitDistance(farmerOrigin, rawBuyerLocation)
      : { formatted: "📍 Distance unavailable", note: "GPS distance calculation unavailable (missing address)" };

  const offeredRate = requirement.max_price
    ? Number(requirement.max_price).toLocaleString()
    : t("modals.open_rate", "Open");
  const unit = requirement.unit || "quintal";
  const requiredQty = requirement.quantity || "100";
  const qualityGrade = requirement.quality_grade || "Grade A";
  const requiredByDate = requirement.required_by
    ? requirement.required_by.split("T")[0]
    : t("modals.prompt_dispatch", "Prompt Dispatch");

  const totalContractValue =
    requirement.estimatedLotValue ||
    (requirement.max_price
      ? Math.round(
          (Number(requiredQty) / (unit === "quintal" ? 1 : 100)) *
            Number(requirement.max_price)
        )
      : null);

  const actionLabel = sendActionLabel || t("modals.send_proposal", "Send Proposal");

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={t("modals.buyer_offer_title", "Procurement Requirement & Offer Details")}
      subtitle={`#REQ-${requirement.id || "101"} • ${translateCrop(requirement.crop_name, t)}`}
      maxWidth="max-w-xl"
    >
      <div className="space-y-5">
        {/* Buyer Identity Bar */}
        <div className="flex items-center justify-between p-3.5 rounded-2xl bg-gray-50/90 border border-gray-200">
          <div className="flex items-center gap-3 min-w-0">
            <Avatar
              name={profile.name}
              src={profile.avatar}
              role="buyer"
              size="lg"
              ring
              className="ring-emerald-500/20 shadow-2xs shrink-0"
            />
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 flex-wrap">
                <h4 className="font-bold text-gray-900 text-base truncate">{profile.name}</h4>
                <span className="text-emerald-600 shrink-0" title={t("roles.verified_buyer", "Verified Buyer")}>
                  <CheckCircle2 size={14} />
                </span>
              </div>
              <p className="text-xs text-gray-500 flex items-center gap-1 mt-0.5 truncate">
                <MapPin size={12} className="text-emerald-600 shrink-0" />
                <span className="truncate">{buyerLocation}</span>
              </p>
            </div>
          </div>

          <Badge variant="emerald" dot className="shrink-0 text-xs">
            {t("modals.open_order", "Open Order")}
          </Badge>
        </div>

        {/* Primary Offer Pricing Card */}
        <div className="bg-gradient-to-br from-emerald-50 via-white to-emerald-50/40 border-2 border-emerald-300 rounded-2xl p-4 sm:p-5 shadow-xs">
          <div className="flex items-center justify-between gap-4 flex-wrap">
            <div className="flex items-center gap-3.5">
              <CropImage crop={requirement.crop_name} size="lot" className="rounded-xl shadow-xs shrink-0 border border-emerald-200" />
              <div>
                <span className="text-[10px] uppercase font-bold text-emerald-800 tracking-wider block">
                  {t("modals.offered_rate", "Offered Rate")} • {translateCrop(requirement.crop_name, t)}
                </span>
                <div className="flex items-baseline gap-1 mt-0.5">
                  <span className="text-2xl sm:text-3xl font-extrabold text-emerald-700">
                    {requirement.max_price ? `₹${offeredRate}` : t("modals.open_rate", "Open Rate")}
                  </span>
                  <span className="text-xs font-semibold text-emerald-900">
                    / {translateUnit(unit, t)}
                  </span>
                </div>
              </div>
            </div>

            {totalContractValue && (
              <div className="text-right">
                <span className="text-[10px] uppercase font-semibold text-gray-400 block">
                  {t("modals.est_total_contract_value", "Est. Total Contract Value")}
                </span>
                <span className="text-base sm:text-lg font-bold text-gray-900">
                  ₹{totalContractValue.toLocaleString()}
                </span>
              </div>
            )}
          </div>

          <div className="mt-3 pt-3 border-t border-emerald-100/80 grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs text-emerald-900">
            <div className="flex items-center gap-1.5 flex-wrap">
              <TrendingUp size={13} className="text-emerald-600 shrink-0" />
              <span>
                <strong>{t("modals.apmc_min_price", "APMC Min Price")}:</strong>{" "}
                {requirement.apmcMinPrice
                  ? `₹${Number(requirement.apmcMinPrice).toLocaleString()} / ${translateUnit("quintal", t)}`
                  : t("modals.floor_benchmark", "Mandi Floor Benchmark")}
              </span>
            </div>
            <div className="flex items-center justify-between sm:justify-end gap-2 text-[11px] flex-wrap">
              <span className="text-gray-500 font-medium">
                MSP: <span className="font-semibold text-gray-700">{t("modals.msp_unavailable", "MSP Unavailable")}</span>
              </span>
              <span className="font-bold bg-white/80 px-2 py-0.5 rounded border border-emerald-200 text-emerald-800 shrink-0">
                {t("modals.prompt_escrow", "Prompt Escrow Settlement")}
              </span>
            </div>
          </div>
        </div>

        {/* Requirement Specs 4-Box Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
          <div className="bg-gray-50/80 p-3 rounded-xl border border-gray-100 space-y-1">
            <span className="text-gray-400 block text-[10px] uppercase font-semibold">
              {t("modals.crop_required", "Crop Required")}
            </span>
            <div className="flex items-center gap-2">
              <CropImage crop={requirement.crop_name} size="sm" className="rounded-md shrink-0" />
              <p className="font-bold text-gray-900 text-sm truncate">
                {translateCrop(requirement.crop_name, t)}
              </p>
            </div>
          </div>

          <div className="bg-gray-50/80 p-3 rounded-xl border border-gray-100 space-y-0.5">
            <span className="text-gray-400 block text-[10px] uppercase font-semibold">
              {t("modals.volume_needed", "Volume Needed")}
            </span>
            <p className="font-bold text-gray-900 text-sm flex items-center gap-1.5">
              <Package size={14} className="text-emerald-600" />
              <span>{requiredQty} {translateUnit(unit, t)}</span>
            </p>
          </div>

          <div className="bg-gray-50/80 p-3 rounded-xl border border-gray-100 space-y-0.5">
            <span className="text-gray-400 block text-[10px] uppercase font-semibold">
              {t("modals.target_grade", "Target Grade")}
            </span>
            <p className="font-bold text-emerald-800 text-sm flex items-center gap-1.5">
              <ShieldCheck size={14} className="text-emerald-600" />
              <span>{translateGrade(qualityGrade, t)}</span>
            </p>
          </div>

          <div className="bg-gray-50/80 p-3 rounded-xl border border-gray-100 space-y-0.5">
            <span className="text-gray-400 block text-[10px] uppercase font-semibold">
              {t("modals.need_by_date", "Need-by Date")}
            </span>
            <p className="font-semibold text-gray-900 flex items-center gap-1.5">
              <Calendar size={14} className="text-emerald-600" />
              <span>{requiredByDate}</span>
            </p>
          </div>
        </div>

        {/* Logistics & Transit Distance Breakdown */}
        <div className="bg-blue-50/60 border border-blue-200/80 rounded-2xl p-4 space-y-2.5">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <div className="flex items-center gap-2 text-xs font-bold text-blue-900">
              <Truck size={16} className="text-blue-600 shrink-0" />
              <span>{t("modals.transit_logistics", "Transit & Logistics Distance")}</span>
            </div>
            <span className="text-xs font-bold text-blue-700 bg-white px-2.5 py-0.5 rounded-full border border-blue-200">
              {requirement.distance_text ||
                (requirement.distance_km != null
                  ? `📍 ~${requirement.distance_km} km away`
                  : transitInfo.formatted || "📍 Distance unavailable")}
            </span>
          </div>

          <div className="text-xs text-gray-600 space-y-1.5 bg-white/90 p-3 rounded-xl border border-blue-100">
            <div className="flex items-start justify-between gap-3 text-[11px]">
              <span className="text-gray-500 shrink-0">{t("modals.farmer_origin", "Farmer Origin")}:</span>
              <span className="font-bold text-gray-900 text-right">{origin}</span>
            </div>
            <div className="flex items-start justify-between gap-3 text-[11px]">
              <span className="text-gray-500 shrink-0">{t("modals.buyer_delivery_point", "Buyer Delivery Point")}:</span>
              <span className="font-bold text-gray-900 text-right">{buyerLocation}</span>
            </div>
            <div className="pt-1 text-[11px] text-blue-700 font-medium">
              ℹ{" "}
              {requirement.distance_km != null
                ? `Approx. ${requirement.distance_km} km geographic distance calculated between farmer origin and buyer requirement location`
                : transitInfo.note || "GPS distance calculation active"}
            </div>
          </div>
        </div>

        {/* Modal Action Controls */}
        <div className="flex items-center justify-end gap-3 pt-2 border-t border-gray-100">
          <Button variant="outline" size="sm" onClick={onClose}>
            {t("common.close", "Close")}
          </Button>

          {onSendProposal && (
            <Button
              variant="primary"
              size="sm"
              icon={ArrowRight}
              onClick={() => {
                onClose();
                onSendProposal(requirement);
              }}
            >
              {actionLabel}
            </Button>
          )}
        </div>
      </div>
    </Modal>
  );
}

export default BuyerOfferDetailsModal;
