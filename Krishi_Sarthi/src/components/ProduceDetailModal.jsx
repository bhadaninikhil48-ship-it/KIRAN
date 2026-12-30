import { useState, useEffect, useContext } from "react";
import { useTranslation } from "react-i18next";
import { AuthContext } from "../context/AuthContext";
import {
  ClipboardList,
  ShieldCheck,
  PackageCheck,
  Truck,
  CheckCircle2,
  CreditCard,
  IndianRupee,
  MapPin,
  Calendar,
  Clock,
  Navigation,
  CheckCheck,
  Package,
  Sparkles,
  Check,
  ChevronRight,
} from "lucide-react";
import { Modal } from "./ui/Modal";
import { Badge } from "./ui/Badge";
import { Button } from "./ui/Button";
import { CropImage } from "./ui/CropImage";
import {
  translateCrop,
  translateUnit,
  translateGrade,
  translateLocation,
} from "../utils/translationHelpers";

export const LIFECYCLE_STAGES = [
  { id: 1, key: "order_initiated", defaultLabel: "Order Initiated", icon: ClipboardList },
  { id: 2, key: "order_confirmed", defaultLabel: "Order Confirmed", icon: ShieldCheck },
  { id: 3, key: "pickup_completed", defaultLabel: "Pickup Completed", icon: PackageCheck },
  { id: 4, key: "in_delivery", defaultLabel: "In Delivery", icon: Truck },
  { id: 5, key: "delivered", defaultLabel: "Delivered", icon: CheckCircle2 },
  { id: 6, key: "payment_initiated", defaultLabel: "Payment Initiated", icon: CreditCard },
  { id: 7, key: "payment_successful", defaultLabel: "Payment Successful", icon: IndianRupee },
];

export function getProduceStage(item) {
  if (!item) return 1;
  const saved = localStorage.getItem(`kiran_produce_stage_${item.id}`);
  if (saved !== null) {
    return Math.max(1, Math.min(7, parseInt(saved, 10)));
  }
  if (item.status === "sold") return 7;
  if (item.status === "in_transit" || item.status === "in delivery") return 4;
  
  // Deterministic demonstration baseline for pre-seeded database lots
  if (item.id === 1) return 4; // In Delivery with live tracking
  if (item.id === 3) return 7; // Payment Successful completed summary
  return 1; // Newly added or standard listing: Order Initiated (waiting for buyer)
}

export function formatEventDate(baseDateStr, daysOffset = 0) {
  let baseDate;
  if (baseDateStr) {
    baseDate = new Date(baseDateStr);
    if (isNaN(baseDate.getTime())) {
      baseDate = new Date("2026-09-20T10:00:00Z");
    }
  } else {
    baseDate = new Date("2026-09-20T10:00:00Z");
  }
  const target = new Date(baseDate);
  target.setDate(target.getDate() + daysOffset);
  return target.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}

export function ProduceDetailModal({
  isOpen,
  onClose,
  item,
  onStageChange,
  allowSimulation = false,
}) {
  const { t } = useTranslation();
  const { user } = useContext(AuthContext) || {};
  const [currentStage, setCurrentStage] = useState(1);

  // Role-gated: Strictly hidden for farmer role (must remain read-only view)
  const canSimulate = Boolean(allowSimulation && user?.role && user.role !== "farmer");

  const itemId = item?.id;

  useEffect(() => {
    if (itemId != null && item) {
      setCurrentStage(getProduceStage(item));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [itemId, isOpen]);

  if (!item) return null;

  const handleUpdateStage = (newStage) => {
    setCurrentStage(newStage);
    localStorage.setItem(`kiran_produce_stage_${item.id}`, newStage.toString());
    if (onStageChange) {
      onStageChange(item.id, newStage);
    }
  };

  // Generate realistic sequential dates for each stage based on listing date
  const stageDates = {
    1: formatEventDate(item.created_at, 0),
    2: formatEventDate(item.created_at, 2),
    3: formatEventDate(item.created_at, 4),
    4: formatEventDate(item.created_at, 5),
    5: formatEventDate(item.created_at, 7),
    6: formatEventDate(item.created_at, 7),
    7: formatEventDate(item.created_at, 8),
  };

  const currentStageObj = LIFECYCLE_STAGES.find((s) => s.id === currentStage) || LIFECYCLE_STAGES[0];
  const isTransactionCompleted = currentStage === 7;
  const isInDelivery = currentStage === 4;

  // Real or estimated prices
  const estimatedRate = 2750;
  const totalWeightQuintal = item.unit === "kg" ? Number(item.quantity) / 100 : Number(item.quantity);
  const estimatedGross = Math.round(totalWeightQuintal * estimatedRate);

  const getStageLabel = (stage) => t(`modals.${stage.key}`, stage.defaultLabel);

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={`${translateCrop(item.crop_name, t)} — ${t("modals.consignment_tracking", "Transaction & Consignment Tracking")}`}
      subtitle={`${t("modals.lot_id", "Lot ID")} #KS-LOT-${item.id} • ${t("modals.registered_farmgate", "Registered Farmgate")}: ${translateLocation(item.location, t) || "Indore, Madhya Pradesh"}`}
      maxWidth="max-w-4xl"
    >
      <div className="space-y-6">
        {/* Top Status & Prototype Stage Controller */}
        <div className="bg-gradient-to-r from-emerald-50 via-white to-blue-50 border border-gray-200/90 rounded-2xl p-4 sm:p-5 flex flex-col md:flex-row md:items-center md:justify-between gap-4 shadow-2xs">
          <div className="flex items-center gap-4">
            <CropImage
              crop={item.crop_name}
              size="lot"
              className="rounded-2xl shadow-sm shrink-0 border-2 border-emerald-200"
            />
            <div className="space-y-1">
              <span className="text-[11px] font-bold uppercase tracking-wider text-gray-500">
                {t("modals.current_status", "Current Transaction Status")} • {translateCrop(item.crop_name, t)}
              </span>
              <div className="flex items-center gap-2.5 flex-wrap">
                <span
                  className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold ${
                    isTransactionCompleted
                      ? "bg-emerald-100 text-emerald-800 border border-emerald-300"
                      : isInDelivery
                      ? "bg-blue-100 text-blue-800 border border-blue-300"
                      : currentStage === 1
                      ? "bg-amber-100 text-amber-800 border border-amber-300"
                      : "bg-emerald-50 text-emerald-700 border border-emerald-200"
                  }`}
                >
                  <currentStageObj.icon size={14} />
                  <span>{getStageLabel(currentStageObj)}</span>
                </span>

                <span className="text-xs text-gray-600 font-medium">
                  {t("modals.stage_x_of_y", { current: currentStage, total: 7, defaultValue: `Stage ${currentStage} of 7` })}
                </span>
              </div>

              <p className="text-xs text-gray-600 mt-1">
                {currentStage === 1 && t("modals.stage_1_desc", "Produce lot published on KIRAN exchange. Awaiting institutional buyer match & procurement contract.")}
                {currentStage === 2 && t("modals.stage_2_desc", "Buyer purchase order accepted. Consignment verification & quality inspection scheduled.")}
                {currentStage === 3 && t("modals.stage_3_desc", "Harvest collected from farmgate location. Transport dispatch confirmed.")}
                {currentStage === 4 && t("modals.stage_4_desc", "Produce consignment is currently in transit to regional distribution hub.")}
                {currentStage === 5 && t("modals.stage_5_desc", "Consignment safely delivered to buyer aggregation center. Awaiting settlement release.")}
                {currentStage === 6 && t("modals.stage_6_desc", "Escrow payment clearance initiated to farmer's linked bank account.")}
                {currentStage === 7 && t("modals.stage_7_desc", "Transaction fully settled! Payment credited to farmer's linked SBI account.")}
              </p>
            </div>
          </div>

          {/* Demo stage controller (role-gated: strictly hidden for Farmer role) */}
          {canSimulate && (
            <div className="flex items-center gap-2 bg-white/80 p-2 rounded-xl border border-gray-200 shrink-0">
              <span className="text-[11px] font-semibold text-gray-500 hidden sm:inline">
                {t("modals.simulate", "Simulate:")}
              </span>
              <select
                value={currentStage}
                onChange={(e) => handleUpdateStage(parseInt(e.target.value, 10))}
                aria-label="Simulate Lifecycle Stage"
                className="text-xs font-semibold bg-gray-50 border border-gray-300 rounded-lg px-2.5 py-1.5 text-gray-800 focus:outline-none focus:ring-2 focus:ring-emerald-500 cursor-pointer"
              >
                {LIFECYCLE_STAGES.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.id}. {getStageLabel(s)}
                  </option>
                ))}
              </select>

              {currentStage < 7 && (
                <button
                  type="button"
                  onClick={() => handleUpdateStage(currentStage + 1)}
                  title="Advance to next lifecycle stage"
                  className="text-xs font-semibold px-2.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg transition-colors cursor-pointer flex items-center gap-1 shadow-2xs"
                >
                  <span>{t("modals.advance", "Advance")}</span>
                  <ChevronRight size={13} />
                </button>
              )}
            </div>
          )}
        </div>

        {/* PRODUCE LOT SPECIFICATIONS GRID */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-gray-50/80 p-4 rounded-xl border border-gray-200/80 text-xs">
          <div className="space-y-1">
            <span className="text-gray-400 uppercase tracking-wider text-[10px] font-semibold">
              {t("modals.produce_quality", "Produce & Quality")}
            </span>
            <div className="flex items-center gap-2.5 pt-0.5">
              <CropImage crop={item.crop_name} size="card" className="rounded-xl shadow-2xs shrink-0 border border-gray-200" />
              <div className="min-w-0">
                <p className="font-bold text-gray-900 text-sm truncate">{translateCrop(item.crop_name, t)}</p>
                <span className="inline-block text-[10px] font-semibold bg-emerald-100 text-emerald-800 px-1.5 py-0.5 rounded">
                  {translateGrade(item.quality_grade, t)}
                </span>
              </div>
            </div>
          </div>

          <div className="space-y-0.5">
            <span className="text-gray-400 uppercase tracking-wider text-[10px] font-semibold">
              {t("modals.consignment_volume", "Consignment Volume")}
            </span>
            <p className="font-bold text-gray-900 text-sm">
              {item.quantity} {translateUnit(item.unit, t)}
            </p>
            {item.unit === "kg" && (
              <p className="text-[11px] text-gray-500">
                ({totalWeightQuintal.toFixed(1)} {translateUnit("quintals", t)})
              </p>
            )}
          </div>

          <div className="space-y-0.5">
            <span className="text-gray-400 uppercase tracking-wider text-[10px] font-semibold">
              {t("modals.target_payout", "Target Value / Payout")}
            </span>
            <p className="font-bold text-emerald-700 text-sm">
              ₹{estimatedGross.toLocaleString()}
            </p>
            <p className="text-[11px] text-gray-500">
              ₹{estimatedRate.toLocaleString()}/{translateUnit("q", t)} {t("modals.floor_benchmark", "benchmark")}
            </p>
          </div>

          <div className="space-y-0.5">
            <span className="text-gray-400 uppercase tracking-wider text-[10px] font-semibold">
              {t("modals.buyer_placement", "Buyer Placement")}
            </span>
            <p className="font-semibold text-gray-900 truncate">
              {currentStage >= 2
                ? "FreshMart Agri Logistics"
                : t("modals.awaiting_match", "Awaiting Procurement Match")}
            </p>
            <p className="text-[11px] text-gray-500 truncate">
              {currentStage >= 2 ? "Contract #KS-4091" : t("modals.listed_on_exchange", "Listed on KIRAN Exchange")}
            </p>
          </div>
        </div>

        {/* HORIZONTAL TRANSACTION LIFECYCLE */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between">
            <h4 className="text-xs font-bold uppercase tracking-wider text-gray-700 flex items-center gap-1.5">
              <Clock size={14} className="text-emerald-600" />
              <span>{t("modals.transaction_lifecycle", "Complete Transaction Lifecycle")}</span>
            </h4>
            <span className="text-[11px] text-gray-500 font-medium">
              {t("modals.timeline", "Horizontal Progress Timeline")}
            </span>
          </div>

          <div className="w-full bg-white border border-gray-200 rounded-2xl p-4 sm:p-5 shadow-2xs overflow-x-auto pb-4 pt-4">
            <div className="min-w-[720px] flex items-start justify-between relative px-2">
              <div className="absolute top-5 left-8 right-8 h-1 bg-gray-200 -z-0" />
              <div
                className="absolute top-5 left-8 h-1 bg-emerald-500 transition-all duration-300 -z-0"
                style={{
                  width: `${((Math.min(currentStage, 7) - 1) / 6) * 100}%`,
                }}
              />

              {LIFECYCLE_STAGES.map((stage) => {
                const isCompleted = stage.id < currentStage;
                const isCurrent = stage.id === currentStage;
                const isPending = stage.id > currentStage;
                const StageIcon = stage.icon;
                const stageDate = isPending ? t("statuses.Pending", "Pending") : stageDates[stage.id];
                const stageTitle = getStageLabel(stage);

                return (
                  <div
                    key={stage.id}
                    className="flex flex-col items-center text-center relative z-10 flex-1 px-1"
                  >
                    <div
                      className={`w-10 h-10 rounded-full flex items-center justify-center transition-all ${
                        isCompleted
                          ? "bg-emerald-600 text-white shadow-xs ring-4 ring-emerald-50"
                          : isCurrent
                          ? "bg-blue-600 text-white shadow-md ring-4 ring-blue-100 scale-110"
                          : "bg-white text-gray-400 border-2 border-gray-300 shadow-2xs"
                      }`}
                      title={`${stageTitle} — ${stageDate}`}
                    >
                      {isCompleted ? (
                        <Check size={18} strokeWidth={3} />
                      ) : (
                        <StageIcon size={18} />
                      )}
                    </div>

                    <span
                      className={`text-xs mt-2 font-bold leading-tight ${
                        isCurrent
                          ? "text-blue-700"
                          : isCompleted
                          ? "text-gray-900"
                          : "text-gray-400 font-medium"
                      }`}
                    >
                      {stageTitle}
                    </span>

                    <span
                      className={`text-[11px] mt-1 font-semibold ${
                        isCurrent
                          ? "text-blue-700 bg-blue-50 px-2 py-0.5 rounded-full"
                          : isCompleted
                          ? "text-emerald-700"
                          : "text-gray-400 font-normal"
                      }`}
                    >
                      {stageDate}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* LIVE IN-TRANSIT LOCATION SECTION */}
        {isInDelivery && (
          <div className="bg-gradient-to-br from-blue-50/80 via-white to-emerald-50/40 border-2 border-blue-200 rounded-2xl p-5 shadow-xs space-y-4 animate-fadeIn">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-blue-100">
              <div className="flex items-center gap-2">
                <span className="relative flex h-3 w-3">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-blue-400 opacity-75"></span>
                  <span className="relative inline-flex rounded-full h-3 w-3 bg-blue-600"></span>
                </span>
                <h4 className="text-xs sm:text-sm font-bold text-gray-900 uppercase tracking-wider">
                  {t("modals.live_tracking", "Live Consignment Tracking & In-Transit Location")}
                </h4>
              </div>
              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-blue-700 bg-blue-100 px-3 py-1 rounded-full">
                <Truck size={14} />
                <span>{t("statuses.In Delivery", "Status: In Delivery")}</span>
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div className="bg-white border border-blue-100 rounded-xl p-3.5 shadow-2xs flex items-start gap-3">
                <div className="p-2 rounded-lg bg-blue-50 text-blue-700 shrink-0 mt-0.5">
                  <Navigation size={18} />
                </div>
                <div>
                  <span className="text-[10px] font-semibold text-gray-400 uppercase tracking-wider block">
                    {t("modals.current_highway", "Current Highway Location")}
                  </span>
                  <p className="text-sm font-bold text-gray-900 mt-0.5">
                    Dewas → Gaya Highway (NH 52, Near Indore Logistics Hub)
                  </p>
                  <p className="text-xs text-gray-500 mt-0.5">
                    {t("modals.speed_gps", "Speed: 54 km/h • GPS Signal: Active")}
                  </p>
                </div>
              </div>

              <div className="bg-white border border-blue-100 rounded-xl p-3.5 shadow-2xs flex items-start gap-3">
                <div className="p-2 rounded-lg bg-emerald-50 text-emerald-700 shrink-0 mt-0.5">
                  <Truck size={18} />
                </div>
                <div>
                  <span className="text-[10px] font-semibold text-gray-400 uppercase tracking-wider block">
                    {t("modals.assigned_fleet", "Assigned Fleet & Transporter")}
                  </span>
                  <p className="text-sm font-bold text-gray-900 mt-0.5">
                    KIRAN Agri Reefer #MP-09-AG-8821
                  </p>
                  <p className="text-xs text-gray-500 mt-0.5">
                    {t("modals.driver", "Driver")}: Ramesh Singh (+91 98260 12345)
                  </p>
                </div>
              </div>
            </div>

            <div className="pt-2">
              <div className="flex items-center justify-between text-xs font-medium text-gray-600 mb-1.5">
                <span>{t("profile.farmgate_location", "Farmgate")}: {translateLocation(item.location, t) || "Indore"}</span>
                <span className="font-bold text-blue-700">65% {t("modals.transit_completed", "Transit Completed")}</span>
                <span>{t("modals.destination", "Destination")}: FreshMart Regional Hub</span>
              </div>
              <div className="w-full bg-gray-200 h-2.5 rounded-full overflow-hidden">
                <div className="bg-gradient-to-r from-emerald-500 to-blue-600 h-2.5 rounded-full w-[65%]" />
              </div>
            </div>
          </div>
        )}

        {/* COMPLETED TRANSACTION SUMMARY */}
        {isTransactionCompleted && (
          <div className="bg-gradient-to-br from-emerald-50/90 via-white to-emerald-50/50 border-2 border-emerald-300 rounded-2xl p-5 shadow-xs space-y-4 animate-fadeIn">
            <div className="flex items-center justify-between pb-3 border-b border-emerald-100">
              <div className="flex items-center gap-2">
                <div className="h-8 w-8 rounded-xl bg-emerald-600 text-white flex items-center justify-center shadow-xs">
                  <CheckCheck size={18} />
                </div>
                <div>
                  <h4 className="text-sm font-bold text-gray-900">
                    {t("modals.transaction_settled", "Transaction Successfully Completed & Settled")}
                  </h4>
                  <p className="text-xs text-emerald-700">
                    {t("modals.milestones_verified", "All fulfillment milestones verified and escrow funds settled")}
                  </p>
                </div>
              </div>
              <Badge variant="emerald" dot>
                {t("modals.finalized", "Finalized")}
              </Badge>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="p-3.5 bg-white rounded-xl border border-emerald-200/80 shadow-2xs flex items-center gap-3">
                <div className="h-9 w-9 rounded-full bg-emerald-100 text-emerald-800 flex items-center justify-center shrink-0">
                  <PackageCheck size={18} />
                </div>
                <div>
                  <p className="text-xs font-bold text-gray-900">✓ {t("modals.pickup_completed", "Pickup Completed")}</p>
                  <p className="text-xs text-gray-500">{stageDates[3]}</p>
                </div>
              </div>

              <div className="p-3.5 bg-white rounded-xl border border-emerald-200/80 shadow-2xs flex items-center gap-3">
                <div className="h-9 w-9 rounded-full bg-emerald-100 text-emerald-800 flex items-center justify-center shrink-0">
                  <CheckCircle2 size={18} />
                </div>
                <div>
                  <p className="text-xs font-bold text-gray-900">✓ {t("modals.delivered", "Delivered")}</p>
                  <p className="text-xs text-gray-500">{stageDates[5]}</p>
                </div>
              </div>

              <div className="p-3.5 bg-white rounded-xl border border-emerald-200/80 shadow-2xs flex items-center gap-3">
                <div className="h-9 w-9 rounded-full bg-emerald-100 text-emerald-800 flex items-center justify-center shrink-0">
                  <IndianRupee size={18} />
                </div>
                <div>
                  <p className="text-xs font-bold text-gray-900">✓ {t("modals.payment_successful", "Payment Successful")}</p>
                  <p className="text-xs text-gray-500">{stageDates[7]}</p>
                </div>
              </div>
            </div>

            <div className="text-xs bg-emerald-100/60 text-emerald-900 rounded-xl p-3 border border-emerald-200/80 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <span className="font-medium">
                ₹{estimatedGross.toLocaleString()} {t("modals.settlement_receipt", "settled to Farmer SBI Account (Ending ...4091)")}
              </span>
              <span className="font-bold text-[11px] text-emerald-800 bg-white/80 px-2 py-0.5 rounded border border-emerald-200">
                UTR #KIRAN-2026-SETTLE-0926
              </span>
            </div>
          </div>
        )}

        {/* Farmgate & Scheduling Metadata */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs text-gray-600 bg-gray-50 p-4 rounded-xl border border-gray-200/80">
          <div className="flex items-center gap-2">
            <MapPin size={15} className="text-gray-400 shrink-0" />
            <span>{t("modals.farmgate_location", "Farmgate Location:")} <strong className="text-gray-800">{translateLocation(item.location, t) || "Indore, Madhya Pradesh"}</strong></span>
          </div>

          <div className="flex items-center gap-2">
            <Calendar size={15} className="text-gray-400 shrink-0" />
            <span>{t("modals.harvest_ready", "Harvest Ready Date:")} <strong className="text-gray-800">{item.available_from ? String(item.available_from).split("T")[0] : t("modals.prompt", "Prompt")}</strong></span>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="flex items-center justify-end gap-3 pt-2 border-t border-gray-100">
          <Button variant="outline" size="sm" onClick={onClose}>
            {t("common.close", "Close")}
          </Button>
        </div>
      </div>
    </Modal>
  );
}

export default ProduceDetailModal;
