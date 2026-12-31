import { useTranslation } from "react-i18next";
import { AlertTriangle, ArrowLeft, CheckCircle2, Info, ShieldAlert } from "lucide-react";
import { Modal } from "./ui/Modal";
import { translateCrop, translateUnit } from "../utils/translationHelpers";

/**
 * Farmer-Side MSP Advisory / Protection Alert Modal.
 *
 * Appears when a farmer's action price is below the official Government of India MSP.
 * The warning is strictly advisory and farmer-friendly:
 * - Farmer can click "Edit / Go Back" to adjust the price.
 * - Farmer can click "Proceed Anyway" to execute the real action.
 */
export function MspAlertModal({
  isOpen,
  onClose,
  onProceed,
  mspData,
  actionType = "default",
  isSubmitting = false,
}) {
  const { t } = useTranslation();

  if (!isOpen || !mspData) return null;

  const cropDisplay = translateCrop(mspData.crop, t);
  const unitDisplay = translateUnit(mspData.unit || "quintal", t);
  const diffDisplay = mspData.difference != null ? Number(mspData.difference).toLocaleString("en-IN") : "";

  // Dynamic button labels based on specific action context
  let proceedBtnKey = "msp_alert.proceed_anyway";
  let defaultProceedText = "Proceed Anyway";

  if (actionType === "accept_offer" || actionType === "accept_counter") {
    proceedBtnKey = "msp_alert.accept_anyway";
    defaultProceedText = "Accept Anyway";
  } else if (actionType === "counter_offer") {
    proceedBtnKey = "msp_alert.send_anyway";
    defaultProceedText = "Send Anyway";
  } else if (actionType === "create_listing") {
    proceedBtnKey = "msp_alert.list_anyway";
    defaultProceedText = "List Anyway";
  } else if (actionType === "edit_listing") {
    proceedBtnKey = "msp_alert.save_anyway";
    defaultProceedText = "Save Anyway";
  }

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={t("msp_alert.title", "Minimum Support Price (MSP) Advisory")}
      subtitle={t("msp_alert.subtitle", "Price comparison with Government of India benchmark")}
      maxWidth="max-w-md"
    >
      <div className="space-y-4">
        {/* Banner */}
        <div className="flex items-start gap-3 bg-amber-50 border border-amber-200/90 rounded-xl p-3.5 text-amber-900">
          <ShieldAlert className="w-6 h-6 text-amber-600 shrink-0 mt-0.5" />
          <div className="text-xs leading-relaxed">
            <span className="font-semibold block text-sm text-amber-950 mb-0.5">
              {t("msp_alert.advisory_badge", "Advisory Price Notice")}
            </span>
            {t(
              "msp_alert.explanation",
              "Your price is ₹{{diff}} below the official MSP for {{crop}} ({{season}} {{year}}). MSP is established by the Government of India as an advisory benchmark. You can still continue if you want.",
              {
                diff: diffDisplay,
                crop: cropDisplay,
                season: mspData.season || "Marketing Season",
                year: mspData.marketingYear || "2026-27",
              }
            )}
          </div>
        </div>

        {/* Price Comparison Matrix */}
        <div className="grid grid-cols-2 gap-3 bg-gray-50/80 rounded-xl p-3.5 border border-gray-200/70 text-center">
          <div className="bg-white rounded-lg p-2.5 shadow-xs border border-gray-100">
            <span className="text-[11px] font-medium text-gray-500 uppercase tracking-wider block">
              {t("msp_alert.your_price", "Your Price")}
            </span>
            <span className="text-base sm:text-lg font-bold text-gray-900 block mt-0.5">
              ₹{Number(mspData.farmerPrice).toLocaleString("en-IN")}
            </span>
            <span className="text-[10px] text-gray-400 block">
              / {unitDisplay}
            </span>
          </div>

          <div className="bg-emerald-50/70 rounded-lg p-2.5 shadow-xs border border-emerald-200/60">
            <span className="text-[11px] font-medium text-emerald-800 uppercase tracking-wider block">
              {t("msp_alert.official_msp", "Official MSP")}
            </span>
            <span className="text-base sm:text-lg font-bold text-emerald-700 block mt-0.5">
              ₹{Number(mspData.officialMsp).toLocaleString("en-IN")}
            </span>
            <span className="text-[10px] text-emerald-600/80 block">
              / {unitDisplay}
            </span>
          </div>
        </div>

        {/* Difference Row */}
        <div className="flex items-center justify-between px-3 py-2 bg-amber-100/60 text-amber-950 rounded-lg text-xs font-medium">
          <span>{t("msp_alert.difference_below", "Difference below MSP:")}</span>
          <span className="font-bold text-amber-900 bg-amber-200/80 px-2 py-0.5 rounded-md">
            -₹{diffDisplay} / {unitDisplay}
          </span>
        </div>

        {/* Legal/Official Reference Notice */}
        <div className="flex items-center gap-1.5 text-[11px] text-gray-500 px-1">
          <Info size={13} className="text-gray-400 shrink-0" />
          <span>
            {t(
              "msp_alert.reference_info",
              "Reference: Cabinet Committee on Economic Affairs (CCEA), Govt. of India ({{year}}).",
              { year: mspData.marketingYear || "2026-27" }
            )}
          </span>
        </div>

        {/* Action Buttons */}
        <div className="pt-2 grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            className="w-full flex items-center justify-center gap-1.5 px-4 py-2.5 text-xs sm:text-sm font-semibold text-gray-700 bg-white hover:bg-gray-100 border border-gray-300 rounded-xl transition-colors cursor-pointer"
          >
            <ArrowLeft size={16} />
            {t("msp_alert.go_back", "Edit / Go Back")}
          </button>

          <button
            type="button"
            onClick={onProceed}
            disabled={isSubmitting}
            className="w-full flex items-center justify-center gap-1.5 px-4 py-2.5 text-xs sm:text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl shadow-xs transition-colors cursor-pointer disabled:opacity-50"
          >
            <CheckCircle2 size={16} />
            {isSubmitting
              ? t("common.loading", "Processing...")
              : t(proceedBtnKey, defaultProceedText)}
          </button>
        </div>
      </div>
    </Modal>
  );
}

export default MspAlertModal;
