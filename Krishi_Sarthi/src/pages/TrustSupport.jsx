import { useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Star,
  AlertCircle,
  CheckCircle2,
  Send,
  Truck,
  UserCheck,
} from "lucide-react";
import { Card, CardHeader } from "../components/ui/Card";
import { Badge } from "../components/ui/Badge";
import { StatusBadge } from "../components/ui/StatusBadge";
import { Button } from "../components/ui/Button";
import { Select } from "../components/ui/Select";
import {
  translateCrop,
  translateLocation,
  translateUnit,
  translateStatus,
} from "../utils/translationHelpers";

// Helper to localize issue categories
const translateIssueType = (type, t) => {
  if (!type) return "";
  const map = {
    "Payment Delay": t("support.issue_payment_delay", "Payment Delay"),
    "Delayed Transport Detention": t("support.issue_transport_detention", "Delayed Transport Detention"),
    "Weighment Discrepancy": t("support.issue_weighment_discrepancy", "Weighment Discrepancy"),
    "Crop Quality Downgrade": t("support.issue_quality_downgrade", "Crop Quality Downgrade"),
    "Transport Damage": t("support.issue_transport_damage", "Transport Damage"),
  };
  return map[type] || t(`support.issue_${type.toLowerCase().replace(/\s+/g, "_")}`, type);
};

// Helper to localize resolution status / ETA strings
const translateResolution = (eta, t) => {
  if (!eta || typeof eta !== "string") return eta || "";
  const trimmed = eta.trim();
  if (trimmed === "Within 24 Hours") {
    return t("support.res_within_24h", "Within 24 Hours");
  }
  const compMatch = trimmed.match(/^Compensated\s+₹([\d,]+)$/i);
  if (compMatch) {
    return t("support.res_compensated", "Compensated ₹{{amount}}", { amount: compMatch[1] });
  }
  const weightMatch = trimmed.match(/^Weight Rectified\s*\((.+?)\s*adjustment\)$/i);
  if (weightMatch) {
    return t("support.res_weight_rectified", "Weight Rectified ({{weight}} adjustment)", { weight: weightMatch[1] });
  }
  return eta;
};

// Helper to localize dates
const translateDate = (dateStr, t, lang) => {
  if (!dateStr || typeof dateStr !== "string") return dateStr || "";
  if (dateStr.trim().toLowerCase() === "today") {
    return t("common.today", "Today");
  }
  try {
    const d = new Date(dateStr);
    if (!isNaN(d.getTime())) {
      const localeCode = lang === "hi" ? "hi-IN" : lang === "mr" ? "mr-IN" : "en-IN";
      return d.toLocaleDateString(localeCode, {
        day: "2-digit",
        month: "short",
        year: "numeric",
      });
    }
  } catch (e) {
    // fallback
  }
  return dateStr;
};

export function TrustSupport() {
  const { t, i18n } = useTranslation();
  const [buyerRating, setBuyerRating] = useState(4);
  const [buyerHoverRating, setBuyerHoverRating] = useState(0);
  const [buyerRatingSubmitted, setBuyerRatingSubmitted] = useState(false);

  const [transporterRating, setTransporterRating] = useState(5);
  const [transporterHoverRating, setTransporterHoverRating] = useState(0);
  const [transporterSubmitted, setTransporterSubmitted] = useState(false);

  const [showComplaint, setShowComplaint] = useState(false);
  const [issueType, setIssueType] = useState("Payment Delay");
  const [txnRef, setTxnRef] = useState("KS-TXN-2026-0482");
  const [description, setDescription] = useState("");
  const [urgency, setUrgency] = useState("High");

  // Submitted ticket state
  const [submittedTicket, setSubmittedTicket] = useState(null);

  // Demo History
  const [history, setHistory] = useState([
    {
      id: "KS-2026-001",
      txn: "KS-TXN-2026-0482",
      type: "Payment Delay",
      date: "12 Sep 2026",
      status: "Under Review",
      eta: "Within 24 Hours",
    },
    {
      id: "KS-2025-089",
      txn: "KS-TXN-2025-9122",
      type: "Delayed Transport Detention",
      date: "14 Aug 2025",
      status: "Resolved",
      eta: "Compensated ₹1,200",
    },
    {
      id: "KS-2025-042",
      txn: "KS-TXN-2025-3011",
      type: "Weighment Discrepancy",
      date: "03 May 2025",
      status: "Resolved",
      eta: "Weight Rectified (40 kg adjustment)",
    },
  ]);

  const handleComplaintSubmit = (e) => {
    e.preventDefault();
    const newTicket = {
      id: `KS-2026-${String(history.length + 1).padStart(3, "0")}`,
      txn: txnRef,
      type: issueType,
      date: "Today",
      status: "Under Review",
      eta: "Within 24 Hours",
    };
    setSubmittedTicket(newTicket);
    setHistory([newTicket, ...history]);
    setShowComplaint(false);
    setDescription("");
  };

  return (
    <div className="space-y-6 sm:space-y-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-gray-900 tracking-tight">
            {t("support.title")}
          </h1>
          <p className="mt-1 text-xs sm:text-sm text-gray-500">
            {t("support.subtitle")}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Badge variant="emerald" dot>
            {t("support.ombudsman_active")}
          </Badge>
        </div>
      </div>

      {/* Top 2 Columns: Buyer Rating & Transporter Rating */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5 sm:gap-6">
        {/* Buyer Rating Card */}
        <Card className="border-gray-200/90">
          <div className="flex items-start justify-between">
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-base sm:text-lg font-bold text-gray-900">
                  {t("support.rate_buyer")}
                </h3>
                <Badge variant="emerald">{t("support.recent_deal")}</Badge>
              </div>
              <p className="text-xs sm:text-sm text-gray-500 mt-1">
                FreshMart Logistics • {t("support.order_prefix", "Order")} #KS-TXN-2026-0482
              </p>
            </div>
            <div className="h-9 w-9 rounded-full bg-emerald-50 text-emerald-700 flex items-center justify-center">
              <UserCheck size={20} />
            </div>
          </div>

          <div className="mt-4 pt-4 border-t border-gray-100 space-y-3">
            <span className="text-xs text-gray-500 block">
              {t("support.rate_question")}
            </span>

            {/* Interactive Stars */}
            <div className="flex items-center gap-1.5">
              {[1, 2, 3, 4, 5].map((star) => (
                <button
                  key={star}
                  type="button"
                  aria-label={t("support.rate_star_aria", "Rate {{star}} star", { star })}
                  onMouseEnter={() => setBuyerHoverRating(star)}
                  onMouseLeave={() => setBuyerHoverRating(0)}
                  onClick={() => {
                    setBuyerRating(star);
                    setBuyerRatingSubmitted(true);
                  }}
                  className="p-1 text-2xl transition-transform hover:scale-115 focus:outline-none"
                >
                  <Star
                    size={26}
                    className={`${
                      (buyerHoverRating || buyerRating) >= star
                        ? "fill-amber-400 text-amber-400"
                        : "text-gray-300"
                    }`}
                  />
                </button>
              ))}
              <span className="ml-2 text-xs font-bold text-gray-700">
                {buyerRating}/5
              </span>
            </div>

            {buyerRatingSubmitted && (
              <p className="text-xs text-emerald-700 font-medium flex items-center gap-1">
                <CheckCircle2 size={14} /> {t("support.rating_saved")}
              </p>
            )}
          </div>
        </Card>

        {/* Transporter Rating Card */}
        <Card className="border-gray-200/90">
          <div className="flex items-start justify-between">
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-base sm:text-lg font-bold text-gray-900">
                  {t("support.rate_transporter")}
                </h3>
                <Badge variant="blue">{t("support.logistics_partner", "Logistics Partner")}</Badge>
              </div>
              <p className="text-xs sm:text-sm text-gray-500 mt-1">
                Malwa Kisan Express ({t("support.truck", "Truck")} MP-09-AB-1234)
              </p>
            </div>
            <div className="h-9 w-9 rounded-full bg-blue-50 text-blue-700 flex items-center justify-center">
              <Truck size={20} />
            </div>
          </div>

          <div className="mt-4 pt-4 border-t border-gray-100 space-y-3">
            <span className="text-xs text-gray-500 block">
              {t("support.rate_transporter_q")}
            </span>

            {/* Interactive Stars */}
            <div className="flex items-center gap-1.5">
              {[1, 2, 3, 4, 5].map((star) => (
                <button
                  key={star}
                  type="button"
                  aria-label={t("support.rate_transporter_star_aria", "Rate transporter {{star}} star", { star })}
                  onMouseEnter={() => setTransporterHoverRating(star)}
                  onMouseLeave={() => setTransporterHoverRating(0)}
                  onClick={() => {
                    setTransporterRating(star);
                    setTransporterSubmitted(true);
                  }}
                  className="p-1 text-2xl transition-transform hover:scale-115 focus:outline-none"
                >
                  <Star
                    size={26}
                    className={`${
                      (transporterHoverRating || transporterRating) >= star
                        ? "fill-amber-400 text-amber-400"
                        : "text-gray-300"
                    }`}
                  />
                </button>
              ))}
              <span className="ml-2 text-xs font-bold text-gray-700">
                {transporterRating}/5
              </span>
            </div>

            {transporterSubmitted && (
              <p className="text-xs text-emerald-700 font-medium flex items-center gap-1">
                <CheckCircle2 size={14} /> {t("support.rating_saved")}
              </p>
            )}
          </div>
        </Card>
      </div>

      {/* Complaint / Dispute Section */}
      <Card className="border-gray-200/90">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-gray-100">
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-base sm:text-lg font-bold text-gray-900">
                {t("support.raise_complaint")}
              </h3>
              <Badge variant="amber">{t("support.toll_free")} {t("sidebar.helpdesk_number")}</Badge>
            </div>
            <p className="text-xs sm:text-sm text-gray-500 mt-0.5">
              {t("support.complaint_subtitle")}
            </p>
          </div>

          <Button
            variant={showComplaint ? "outline" : "danger"}
            size="sm"
            onClick={() => setShowComplaint((prev) => !prev)}
            icon={AlertCircle}
          >
            {showComplaint ? t("common.close") : t("support.raise_complaint")}
          </Button>
        </div>

        {/* Complaint Submission Form */}
        {showComplaint && (
          <form onSubmit={handleComplaintSubmit} className="pt-4 space-y-4 text-xs sm:text-sm">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <Select
                label={t("support.transaction_ref")}
                value={txnRef}
                onChange={(e) => setTxnRef(e.target.value)}
                required
              >
                <option value="KS-TXN-2026-0482">#KS-TXN-2026-0482 (FreshMart • {translateCrop("Tomato", t)})</option>
                <option value="KS-TXN-2026-0410">#KS-TXN-2026-0410 ({translateLocation("Indore", t)} {t("support.mandi_suffix", "Mandi")} • 500 {translateUnit("kg", t)})</option>
                <option value="General">{t("support.general_issue", "General / Platform Issue")}</option>
              </Select>

              <Select
                label={t("support.issue_category")}
                value={issueType}
                onChange={(e) => setIssueType(e.target.value)}
                required
              >
                <option value="Payment Delay">{t("support.issue_payment_delay", "Payment Delay")}</option>
                <option value="Weighment Discrepancy">{t("support.issue_weighment_discrepancy", "Weighment Discrepancy")}</option>
                <option value="Crop Quality Downgrade">{t("support.issue_quality_downgrade", "Crop Quality Downgrade")}</option>
                <option value="Transport Damage">{t("support.issue_transport_damage", "Transport Damage")}</option>
              </Select>

              <Select
                label={t("support.urgency_level")}
                value={urgency}
                onChange={(e) => setUrgency(e.target.value)}
              >
                <option value="High">{t("support.urgency_high", "High")}</option>
                <option value="Critical">{t("support.urgency_critical", "Critical")}</option>
                <option value="Normal">{t("support.urgency_normal", "Normal")}</option>
              </Select>
            </div>

            <div>
              <label className="block text-xs sm:text-sm font-medium text-gray-700 mb-1.5">
                {t("support.issue_details")}
              </label>
              <textarea
                rows={3}
                required
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder={t("support.details_placeholder", "State exact details...")}
                className="w-full rounded-lg border border-gray-300 p-3 text-sm focus:border-emerald-600 focus:ring-2 focus:ring-emerald-500/20 outline-none"
              />
            </div>

            <div className="flex justify-end gap-3 pt-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setShowComplaint(false)}
              >
                {t("common.cancel")}
              </Button>
              <Button
                type="submit"
                size="sm"
                className="bg-red-600 hover:bg-red-700 text-white"
                icon={Send}
              >
                {t("support.submit_ticket")}
              </Button>
            </div>
          </form>
        )}

        {/* Success Banner when ticket submitted */}
        {submittedTicket && (
          <div className="mt-4 p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-xs sm:text-sm space-y-2">
            <div className="flex items-center gap-2 text-emerald-800 font-bold">
              <CheckCircle2 size={18} className="text-emerald-600" />
              <span>{t("support.ticket_received")}</span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2 border-t border-emerald-200/80 text-emerald-900">
              <div>
                <span className="text-emerald-700 text-[11px] block">{t("support.ticket_id")}:</span>
                <strong className="font-mono">{submittedTicket.id}</strong>
              </div>
              <div>
                <span className="text-emerald-700 text-[11px] block">{t("common.status")}:</span>
                <span className="font-bold text-blue-700">{translateStatus(submittedTicket.status, t)}</span>
              </div>
              <div>
                <span className="text-emerald-700 text-[11px] block">{t("support.resolution_eta")}:</span>
                <span>{translateResolution(submittedTicket.eta, t)}</span>
              </div>
            </div>
          </div>
        )}
      </Card>

      {/* Transaction Grievance History */}
      <Card className="border-gray-200/90">
        <CardHeader
          title={t("support.ticket_history")}
          subtitle={t("support.complaint_subtitle")}
        />

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs sm:text-sm">
            <thead className="bg-gray-50/80 border-b border-gray-200 text-[11px] uppercase font-semibold text-gray-500">
              <tr>
                <th className="py-3 px-4">{t("support.ticket_id")}</th>
                <th className="py-3 px-4">{t("support.deal_reference", "Deal Reference")}</th>
                <th className="py-3 px-4">{t("support.issue_category")}</th>
                <th className="py-3 px-4">{t("common.date")}</th>
                <th className="py-3 px-4">{t("common.status")}</th>
                <th className="py-3 px-4">{t("support.resolution_eta")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {history.map((h) => (
                <tr key={h.id} className="hover:bg-gray-50/70 transition-colors">
                  <td className="py-3 px-4 font-mono font-bold text-gray-900">
                    {h.id}
                  </td>
                  <td className="py-3 px-4 text-gray-600 font-mono text-xs">
                    {h.txn}
                  </td>
                  <td className="py-3 px-4 font-medium text-gray-800">
                    {translateIssueType(h.type, t)}
                  </td>
                  <td className="py-3 px-4 text-gray-500">
                    {translateDate(h.date, t, i18n?.language)}
                  </td>
                  <td className="py-3 px-4">
                    <StatusBadge status={h.status} />
                  </td>
                  <td className="py-3 px-4 text-gray-600 font-medium">
                    {translateResolution(h.eta, t)}
                  </td>
                </tr>
              ))}
              {history.length === 0 && (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-gray-500">
                    <AlertCircle className="mx-auto mb-2 text-gray-400" size={24} />
                    <p className="font-medium text-gray-700">{t("support.no_tickets_title", "No Support Tickets Found")}</p>
                    <p className="text-xs text-gray-500">{t("support.no_tickets_desc", "You haven't raised any grievance or support tickets yet.")}</p>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}

export default TrustSupport;