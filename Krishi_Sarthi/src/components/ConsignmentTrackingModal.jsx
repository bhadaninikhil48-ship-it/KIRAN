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
  Check,
  ChevronRight,
  User,
  ShoppingBag,
  ExternalLink,
} from "lucide-react";
import { Modal } from "./ui/Modal";
import { Badge } from "./ui/Badge";
import { Button } from "./ui/Button";
import { CropImage } from "./ui/CropImage";
import { api } from "../services/api";
import {
  translateCrop,
  translateUnit,
  translateGrade,
  translateLocation,
} from "../utils/translationHelpers";

export const LIFECYCLE_STAGES = [
  { id: 1, key: "order_initiated", defaultLabel: "Order Initiated", icon: ClipboardList, contractStage: null },
  { id: 2, key: "order_confirmed", defaultLabel: "Order Confirmed", icon: ShieldCheck, contractStage: "order_confirmed" },
  { id: 3, key: "pickup_completed", defaultLabel: "Pickup Completed", icon: PackageCheck, contractStage: "pickup_completed" },
  { id: 4, key: "in_delivery", defaultLabel: "In Delivery", icon: Truck, contractStage: "in_delivery" },
  { id: 5, key: "delivered", defaultLabel: "Delivered", icon: CheckCircle2, contractStage: "delivered" },
  { id: 6, key: "payment_initiated", defaultLabel: "Payment Initiated", icon: CreditCard, contractStage: "payment_initiated" },
  { id: 7, key: "payment_successful", defaultLabel: "Payment Successful", icon: IndianRupee, contractStage: "payment_successful" },
];

export const CONTRACT_STAGE_TO_NUM = {
  order_confirmed: 2,
  pickup_completed: 3,
  in_delivery: 4,
  delivered: 5,
  payment_initiated: 6,
  payment_successful: 7,
};

export const NEXT_CONTRACT_STAGE = {
  order_confirmed: "pickup_completed",
  pickup_completed: "in_delivery",
  in_delivery: "delivered",
  delivered: "payment_initiated",
  payment_initiated: "payment_successful",
};

export function formatEventDate(baseDateStr, daysOffset = 0) {
  let baseDate;
  if (baseDateStr) {
    baseDate = new Date(baseDateStr);
    if (isNaN(baseDate.getTime())) {
      baseDate = new Date();
    }
  } else {
    baseDate = new Date();
  }
  const target = new Date(baseDate);
  target.setDate(target.getDate() + daysOffset);
  return target.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}

export function ConsignmentTrackingModal({
  isOpen,
  onClose,
  contract,
  onStageAdvanced,
  readOnly = false,
}) {
  const { t } = useTranslation();
  const { user } = useContext(AuthContext);
  const isFarmer = user?.role === "farmer";
  const canAdvanceStage = !readOnly && !isFarmer;

  const [advancing, setAdvancing] = useState(false);
  const [localStage, setLocalStage] = useState(contract?.stage || "order_confirmed");
  const [errorMsg, setErrorMsg] = useState(null);

  const contractId = contract?.contract_id || contract?.rawId || contract?.id;
  const contractStage = contract?.stage;

  useEffect(() => {
    if (contractStage) {
      setLocalStage(contractStage);
    }
    setErrorMsg(null);
  }, [contractId, contractStage, isOpen]);

  if (!contract) return null;

  const rawStage = (contract.status === "completed" || localStage === "payment_successful")
    ? "payment_successful"
    : localStage || "order_confirmed";

  const currentStageNum = CONTRACT_STAGE_TO_NUM[rawStage] || 2;
  const isTransactionCompleted = currentStageNum === 7 || contract.status === "completed";
  const isInDelivery = currentStageNum === 4;
  const currentStageObj = LIFECYCLE_STAGES.find((s) => s.id === currentStageNum) || LIFECYCLE_STAGES[1];

  const nextStage = NEXT_CONTRACT_STAGE[rawStage];
  const nextStageObj = LIFECYCLE_STAGES.find((s) => s.contractStage === nextStage);

  const getStageLabel = (stage) => t(`modals.${stage.key}`, stage.defaultLabel);

  const handleAdvance = async () => {
    if (!nextStage || !contractId) return;

    setAdvancing(true);
    setErrorMsg(null);
    try {
      await api.patch(`/api/contracts/${contractId}/stage`, {
        stage: nextStage,
      });
      setLocalStage(nextStage);
      if (onStageAdvanced) {
        onStageAdvanced(contractId, nextStage);
      }
    } catch (err) {
      console.error("Error advancing contract stage:", err);
      setErrorMsg(err.message || "Failed to advance stage");
    } finally {
      setAdvancing(false);
    }
  };

  const cropName = contract.crop_name || contract.cropName;
  const qualityGrade = contract.quality_grade || contract.qualityGrade || "Grade A";
  const partnerName = contract.seller_name || contract.sellerName || contract.farmer_name || contract.buyer_name || contract.buyerName || "Verified Partner";
  const deliveryLoc = contract.delivery_location || contract.deliveryLocation || contract.location || "KIRAN Regional Hub";
  const unit = contract.unit || "kg";
  const quantity = Number(contract.quantity) || 0;

  const stageDates = {
    1: formatEventDate(contract.created_at || contract.createdAt, 0),
    2: formatEventDate(contract.created_at || contract.createdAt, 1),
    3: formatEventDate(contract.created_at || contract.createdAt, 2),
    4: formatEventDate(contract.created_at || contract.createdAt, 3),
    5: formatEventDate(contract.created_at || contract.createdAt, 4),
    6: formatEventDate(contract.created_at || contract.createdAt, 5),
    7: formatEventDate(contract.created_at || contract.createdAt, 6),
  };

  const totalWeightQuintal = unit === "kg"
    ? quantity / 100
    : quantity;

  const totalAmount = Number(contract.total_amount || contract.totalAmount || contract.contract_total_amount) || Math.round(
    Number(contract.agreed_price || contract.agreedPrice || contract.latest_counter_price || contract.offer_price || 0) * totalWeightQuintal
  );

  const agreedPrice = Number(contract.agreed_price || contract.agreedPrice || contract.latest_counter_price || contract.offer_price || 0);

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={`${translateCrop(cropName, t)} — ${t("modals.consignment_tracking", "Transaction & Consignment Tracking")}`}
      subtitle={`Contract #CON-${String(contractId).padStart(4, "0")} • ${t("modals.registered_farmgate", "Registered Location")}: ${translateLocation(deliveryLoc, t) || "KIRAN Regional Hub"}`}
      maxWidth="max-w-4xl"
    >
      <div className="space-y-6">
        {/* Error notification if advance fails */}
        {errorMsg && (
          <div className="p-3 bg-red-50 border border-red-200 text-red-700 rounded-xl text-xs font-semibold">
            {errorMsg}
          </div>
        )}

        {/* Top Status & Stage Controller */}
        <div className="bg-gradient-to-r from-emerald-50 via-white to-blue-50 border border-gray-200/90 rounded-2xl p-4 sm:p-5 flex flex-col md:flex-row md:items-center md:justify-between gap-4 shadow-2xs">
          <div className="flex items-center gap-4">
            <CropImage
              crop={cropName}
              size="lot"
              className="rounded-2xl shadow-sm shrink-0 border-2 border-emerald-200"
            />
            <div className="space-y-1">
              <span className="text-[11px] font-bold uppercase tracking-wider text-gray-500">
                {t("modals.current_status", "Current Transaction Status")} • {translateCrop(cropName, t)}
              </span>
              <div className="flex items-center gap-2.5 flex-wrap">
                <span
                  className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold ${
                    isTransactionCompleted
                      ? "bg-emerald-100 text-emerald-800 border border-emerald-300"
                      : isInDelivery
                      ? "bg-blue-100 text-blue-800 border border-blue-300"
                      : currentStageNum === 1
                      ? "bg-amber-100 text-amber-800 border border-amber-300"
                      : "bg-emerald-50 text-emerald-700 border border-emerald-200"
                  }`}
                >
                  <currentStageObj.icon size={14} />
                  <span>{getStageLabel(currentStageObj)}</span>
                </span>

                <span className="text-xs text-gray-600 font-medium">
                  {t("modals.stage_x_of_y", {
                    current: currentStageNum,
                    total: 7,
                    defaultValue: `Stage ${currentStageNum} of 7`,
                  })}
                </span>
              </div>

              <p className="text-xs text-gray-600 mt-1">
                {currentStageNum === 1 && t("modals.stage_1_desc", "Produce lot published on KIRAN exchange. Awaiting institutional buyer match & procurement contract.")}
                {currentStageNum === 2 && t("modals.stage_2_desc", "Contract generated & deal confirmed between farmer and buyer. Awaiting pickup.")}
                {currentStageNum === 3 && t("modals.stage_3_desc", "Harvest collected from farmgate location. Transport dispatch confirmed.")}
                {currentStageNum === 4 && t("modals.stage_4_desc", "Produce consignment is currently in transit to regional distribution hub.")}
                {currentStageNum === 5 && t("modals.stage_5_desc", "Consignment safely delivered to buyer aggregation center. Awaiting settlement release.")}
                {currentStageNum === 6 && t("modals.stage_6_desc", "Escrow payment clearance initiated to farmer's linked bank account.")}
                {currentStageNum === 7 && t("modals.stage_7_desc", "Transaction fully settled! Payment credited to farmer's linked bank account.")}
              </p>
            </div>
          </div>

          {/* Sequential Stage Advance Button (Only for authorized non-farmer roles) */}
          {!isTransactionCompleted && nextStage && canAdvanceStage && (
            <div className="flex items-center gap-2 shrink-0">
              <Button
                variant="primary"
                size="sm"
                loading={advancing}
                onClick={handleAdvance}
                icon={ChevronRight}
                className="bg-emerald-600 hover:bg-emerald-700 text-xs shadow-xs"
              >
                <span>
                  {t("modals.advance_to", "Advance Stage:")} {nextStageObj?.defaultLabel}
                </span>
              </Button>
            </div>
          )}
        </div>

        {/* PRODUCE / CONTRACT SPECIFICATIONS GRID */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-gray-50/80 p-4 rounded-xl border border-gray-200/80 text-xs">
          <div className="space-y-1">
            <span className="text-gray-400 uppercase tracking-wider text-[10px] font-semibold">
              {t("modals.produce_quality", "Produce & Quality")}
            </span>
            <div className="flex items-center gap-2.5 pt-0.5">
              <CropImage
                crop={cropName}
                size="card"
                className="rounded-xl shadow-2xs shrink-0 border border-gray-200"
              />
              <div className="min-w-0">
                <p className="font-bold text-gray-900 text-sm truncate">
                  {translateCrop(cropName, t)}
                </p>
                <span className="inline-block text-[10px] font-semibold bg-emerald-100 text-emerald-800 px-1.5 py-0.5 rounded">
                  {translateGrade(qualityGrade, t)}
                </span>
              </div>
            </div>
          </div>

          <div className="space-y-0.5">
            <span className="text-gray-400 uppercase tracking-wider text-[10px] font-semibold">
              {t("modals.consignment_volume", "Consignment Volume")}
            </span>
            <p className="font-bold text-gray-900 text-sm">
              {quantity.toLocaleString()} {translateUnit(unit, t)}
            </p>
            {unit === "kg" && (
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
              ₹{totalAmount.toLocaleString()}
            </p>
            <p className="text-[11px] text-gray-500">
              ₹{agreedPrice.toLocaleString()}/{translateUnit("q", t)} agreed
            </p>
          </div>

          <div className="space-y-0.5">
            <span className="text-gray-400 uppercase tracking-wider text-[10px] font-semibold">
              {t("modals.party", "Contract Partner")}
            </span>
            <p className="font-semibold text-gray-900 truncate">
              {partnerName}
            </p>
            <span className="inline-block text-[10px] text-emerald-700 font-bold bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-200">
              {contract.status === "completed" ? "Settled Deal" : "Active Contract"}
            </span>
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
                  width: `${((Math.min(currentStageNum, 7) - 1) / 6) * 100}%`,
                }}
              />

              {LIFECYCLE_STAGES.map((stage) => {
                const isCompleted = stage.id < currentStageNum;
                const isCurrent = stage.id === currentStageNum;
                const isPending = stage.id > currentStageNum;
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

        {/* METADATA FOOTER BAR */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 bg-gray-50 rounded-xl border border-gray-200 text-xs text-gray-600">
          <div className="flex items-center gap-2">
            <MapPin size={15} className="text-emerald-600 shrink-0" />
            <span>
              <strong>Delivery Facility:</strong> {contract.delivery_location || contract.location || "Central Mandi Warehouse"}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <Calendar size={15} className="text-blue-600 shrink-0" />
            <span>
              <strong>Target Fulfillment Date:</strong> {contract.required_by ? new Date(contract.required_by).toLocaleDateString() : "Flexible / Prompt Dispatch"}
            </span>
          </div>
        </div>

        {/* Modal Close Action */}
        <div className="flex justify-end pt-2 border-t border-gray-100">
          <Button variant="outline" size="sm" onClick={onClose}>
            {t("common.close", "Close")}
          </Button>
        </div>
      </div>
    </Modal>
  );
}

export default ConsignmentTrackingModal;
