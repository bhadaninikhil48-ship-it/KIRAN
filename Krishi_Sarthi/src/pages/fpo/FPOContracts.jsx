import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { api } from "../../services/api";
import { Card } from "../../components/ui/Card";
import { Button } from "../../components/ui/Button";
import { Badge } from "../../components/ui/Badge";
import { StatusBadge } from "../../components/ui/StatusBadge";
import { CropImage } from "../../components/ui/CropImage";
import { LoadingState } from "../../components/ui/LoadingState";
import {
  ReceiptText,
  ShieldCheck,
  Calendar,
  MapPin,
  RefreshCw,
  Building,
  Mail,
  AlertCircle,
  PackageCheck,
  FileCheck,
  Truck,
} from "lucide-react";
import {
  translateCrop,
  translateGrade,
  translateUnit,
  translateStatus,
} from "../../utils/translationHelpers";

export function FPOContracts() {
  const { t } = useTranslation();
  const [contracts, setContracts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const loadContracts = async ({ silent = false } = {}) => {
    try {
      if (!silent) setLoading(true);
      setError(null);
      const res = await api.get("/api/fpo/contracts");
      setContracts(res.contracts || []);
    } catch (err) {
      console.error("Error loading FPO contracts:", err);
      setError(err.message || t("common.loading"));
    } finally {
      if (!silent) setLoading(false);
    }
  };

  useEffect(() => {
    loadContracts();
  }, []);

  return (
    <div className="space-y-6 sm:space-y-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl sm:text-3xl font-bold text-gray-900 tracking-tight">
              {t("fpo.contracts_title")}
            </h1>
            <Badge variant="emerald" dot>
              {t("fpo.active_contracts")}
            </Badge>
          </div>
          <p className="mt-1 text-xs sm:text-sm text-gray-500">
            {t("fpo.dashboard_subtitle")}
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <Button size="sm" variant="outline" icon={RefreshCw} onClick={() => loadContracts({ silent: true })}>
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

      {/* Contracts Listing */}
      {loading ? (
        <div className="flex justify-center items-center py-20">
          <LoadingState message={t("common.loading")} />
        </div>
      ) : contracts.length === 0 ? (
        <Card className="text-center py-16 px-6 border-dashed border-2 border-gray-200">
          <div className="max-w-md mx-auto space-y-4">
            <div className="h-16 w-16 bg-emerald-50 text-emerald-600 rounded-full flex items-center justify-center mx-auto">
              <ReceiptText size={32} />
            </div>
            <h2 className="text-xl font-bold text-gray-900">{t("common.none")}</h2>
            <p className="text-sm text-gray-500 leading-relaxed">
              {t("fpo.dashboard_subtitle")}
            </p>
            <Link to="/fpo/marketplace">
              <Button size="sm" className="bg-emerald-600 hover:bg-emerald-700 text-white">
                {t("fpo.explore_board")}
              </Button>
            </Link>
          </div>
        </Card>
      ) : (
        <div className="space-y-5">
          {contracts.map((contract) => (
            <Card key={contract.id} className="p-6 border-gray-200 hover:border-emerald-300 transition-all">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-gray-100">
                <div className="flex items-start gap-3.5">
                  <CropImage
                    crop={contract.crop_name}
                    size="card"
                    className="rounded-xl shadow-xs shrink-0 border border-gray-200 mt-0.5"
                  />
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <h2 className="text-lg sm:text-xl font-bold text-gray-900">
                        #{contract.id}: {translateCrop(contract.crop_name, t)}
                      </h2>
                      <StatusBadge status={contract.status === "active" ? "Confirmed" : contract.status || "Active"} />
                      {contract.lot_number && (
                        <Badge variant="purple">
                          {t("fpo.aggregated_lots")}: {contract.lot_number}
                        </Badge>
                      )}
                    </div>
                    <p className="text-xs text-gray-500 mt-1 flex flex-wrap items-center gap-2">
                      <span>{t("common.date")}: {new Date(contract.created_at).toLocaleDateString()}</span>
                      <span>•</span>
                      <span>Offer #{contract.offer_id}</span>
                      <span>•</span>
                      <span>Demand #{contract.requirement_id}</span>
                    </p>
                  </div>
                </div>

                <div className="flex sm:flex-col items-baseline sm:items-end justify-between">
                  <span className="text-xs text-gray-400 uppercase">{t("common.total")}</span>
                  <span className="text-2xl sm:text-3xl font-extrabold text-emerald-700">
                    ₹{Number(contract.total_amount).toLocaleString()}
                  </span>
                </div>
              </div>

              {/* Terms Breakdown */}
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4 py-4 text-xs sm:text-sm">
                <div>
                  <span className="text-xs text-gray-400 block">{t("common.rate")}</span>
                  <span className="font-bold text-gray-900 text-base">
                    ₹{Number(contract.agreed_price).toLocaleString()} / {translateUnit(contract.unit, t)}
                  </span>
                </div>

                <div>
                  <span className="text-xs text-gray-400 block">{t("common.quantity")}</span>
                  <span className="font-bold text-gray-900 text-base">
                    {Number(contract.quantity).toLocaleString()} {translateUnit(contract.unit, t)}
                  </span>
                  <span className="text-[11px] text-gray-500 block mt-0.5">
                    {t("common.grade")}: {translateGrade(contract.quality_grade || "Grade A", t)}
                  </span>
                </div>

                <div>
                  <span className="text-xs text-gray-400 block">{t("buyer_requirements.warehouseLocation")}</span>
                  <span className="font-bold text-gray-900 text-base flex items-center gap-1">
                    <MapPin size={14} className="text-emerald-600 shrink-0" />
                    <span className="truncate">{contract.delivery_location || "Buyer Receiving Warehouse"}</span>
                  </span>
                </div>

                <div className="bg-emerald-50/70 p-3 rounded-xl border border-emerald-200 text-xs">
                  <span className="text-[11px] font-semibold text-emerald-800 uppercase tracking-wider block">
                    {t("common.buyer")}
                  </span>
                  <p className="font-bold text-gray-900 text-sm mt-0.5">{contract.buyer_name}</p>
                </div>
              </div>

              {/* Footer */}
              <div className="pt-3 border-t border-gray-100 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs">
                <div className="flex items-center gap-2 text-gray-600">
                  <PackageCheck size={14} className="text-emerald-600" />
                  <span>
                    Depot: <strong>{contract.aggregation_center || "Regional Hub"}</strong>
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <Link to="/support">
                    <Button size="xs" variant="outline" icon={ShieldCheck}>
                      {t("support.title")}
                    </Button>
                  </Link>
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}

export default FPOContracts;
