import { useTranslation } from "react-i18next";
import Badge from "./Badge";
import { translateStatus } from "../../utils/translationHelpers";

export function StatusBadge({ status, className = "" }) {
  const { t } = useTranslation();
  const normalized = (status || "").toLowerCase().trim();

  const getVariant = (norm) => {
    switch (norm) {
      case "accepted":
      case "confirmed":
      case "delivered":
      case "received":
      case "resolved":
      case "active":
      case "ready":
      case "completed":
      case "fulfilled":
        return "emerald";
      case "in transit":
      case "transport":
      case "in delivery":
      case "processing":
      case "listening":
      case "under review":
        return "blue";
      case "pending":
      case "negotiation":
      case "negotiating":
      case "pickup":
      case "contract created":
      case "settlement pending":
        return "amber";
      case "rejected":
      case "cancelled":
      case "disputed":
      case "error":
      case "expired":
        return "red";
      default:
        return "neutral";
    }
  };

  return (
    <Badge variant={getVariant(normalized)} dot size="sm" className={className}>
      {translateStatus(status, t)}
    </Badge>
  );
}

export default StatusBadge;
