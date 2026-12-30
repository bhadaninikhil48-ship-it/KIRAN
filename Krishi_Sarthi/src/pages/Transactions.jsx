import React, { useState, useRef, useEffect, useMemo, useCallback } from "react";
import { Link } from "react-router-dom";
import {
  CheckCircle2,
  Truck,
  RotateCcw,
  ShieldAlert,
  ArrowRight,
  Sparkles,
  PhoneCall,
  FileCheck,
  Calendar,
  MapPin,
  Package,
  Layers,
  Info,
  Clock,
  Search,
  Filter,
  ArrowUpDown,
  User,
  ChevronRight,
  ReceiptText,
  ClipboardList,
  ShieldCheck,
  PackageCheck,
  CreditCard,
  IndianRupee,
  Check,
  AlertTriangle,
} from "lucide-react";
import { Card } from "../components/ui/Card";
import { Badge } from "../components/ui/Badge";
import { StatusBadge } from "../components/ui/StatusBadge";
import { Button } from "../components/ui/Button";
import { Modal } from "../components/ui/Modal";
import { animateReveal } from "../utils/animations";
import {
  ConsignmentTrackingModal,
  CONTRACT_STAGE_TO_NUM,
  NEXT_CONTRACT_STAGE,
} from "../components/ConsignmentTrackingModal";
import { CropImage } from "../components/ui/CropImage";
import api from "../services/api";
import { useTranslation } from "react-i18next";
import {
  translateCrop,
  translateUnit,
  translateGrade,
  translateStatus,
} from "../utils/translationHelpers";

const CANCELLATION_REASONS = [
  "Buyer delayed payment / unresponsive",
  "Logistics / pickup vehicle failure",
  "Price or quantity renegotiation dispute",
  "Produce quality re-negotiation issue",
  "Force majeure / operational issue",
  "Other"
];

export function Transactions() {
  const { t } = useTranslation();
  const [contracts, setContracts] = useState([]);
  const [selectedContractId, setSelectedContractId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Logistics tracking states for active contracts
  const [deliveryStatus, setDeliveryStatus] = useState("Pending"); // Pending, In Transit, Delivered
  const [showBackupBuyers, setShowBackupBuyers] = useState(false);
  const [backupRequirements, setBackupRequirements] = useState([]);
  const [backupLoading, setBackupLoading] = useState(false);
  const [cancelModalContract, setCancelModalContract] = useState(null);
  const [cancelReason, setCancelReason] = useState(CANCELLATION_REASONS[0]);
  const [cancelNotes, setCancelNotes] = useState("");
  const [cancellingDeal, setCancellingDeal] = useState(false);
  const [contactedBuyerModal, setContactedBuyerModal] = useState(null);
  const [completingContractId, setCompletingContractId] = useState(null);
  const [trackingContract, setTrackingContract] = useState(null);

  // Completed Transaction History Filters State
  const [historySearch, setHistorySearch] = useState("");
  const [historyCrop, setHistoryCrop] = useState("all");
  const [historyDate, setHistoryDate] = useState("all");
  const [historyStartDate, setHistoryStartDate] = useState("");
  const [historyEndDate, setHistoryEndDate] = useState("");
  const [historyBuyer, setHistoryBuyer] = useState("all");
  const [historySort, setHistorySort] = useState("newest"); // 'newest', 'oldest', 'highest_value', 'lowest_value'

  // Selected completed transaction for detail modal
  const [selectedCompletedTx, setSelectedCompletedTx] = useState(null);

  const backupRef = useRef(null);

  const loadContracts = async ({ silent = false } = {}) => {
    try {
      if (!silent) setLoading(true);
      setError(null);
      const res = await api.get("/api/contracts/farmer");
      const list = res?.contracts || res?.data?.contracts || (Array.isArray(res) ? res : []);
      setContracts(list);
    } catch (err) {
      console.error("Error fetching farmer contracts:", err);
      setError("Failed to load your transaction contracts.");
    } finally {
      if (!silent) setLoading(false);
    }
  };

  useEffect(() => {
    loadContracts();
  }, []);

  useEffect(() => {
    if (showBackupBuyers && backupRef.current) {
      animateReveal(backupRef.current, { duration: 0.35 });
    }
  }, [showBackupBuyers]);

  // Actionable contracts: active consignments plus cancelled contracts undergoing recovery
  const actionableContracts = useMemo(() => {
    return contracts.filter((c) => c.status !== "completed");
  }, [contracts]);

  // Active (in-flight) contracts
  const activeContracts = useMemo(() => {
    return contracts.filter((c) => c.status !== "completed" && c.status !== "cancelled");
  }, [contracts]);

  const cancelledContracts = useMemo(() => {
    return contracts.filter((c) => c.status === "cancelled");
  }, [contracts]);

  const completedContracts = useMemo(() => {
    return contracts.filter((c) => c.status === "completed");
  }, [contracts]);

  // Maintain activeContract selection across actionable contracts
  useEffect(() => {
    if (actionableContracts.length > 0) {
      const exists = actionableContracts.some((c) => c.id === selectedContractId);
      if (!exists) {
        setSelectedContractId(actionableContracts[0].id);
      }
    } else {
      setSelectedContractId(null);
    }
  }, [actionableContracts, selectedContractId]);

  const activeContract =
    actionableContracts.find((c) => c.id === selectedContractId) ||
    actionableContracts[0] ||
    null;

  // Fetch backup buyers specific to activeContract (strictly same crop, current buyer excluded)
  const fetchBackupBuyersForContract = useCallback(async (contract) => {
    if (!contract || !contract.id) {
      setBackupRequirements([]);
      return;
    }
    try {
      setBackupLoading(true);
      const res = await api.get(`/api/contracts/${contract.id}/backup-buyers`);
      const buyers = res?.backupBuyers || [];
      setBackupRequirements(buyers);
    } catch (err) {
      console.error("Error fetching backup buyers for contract:", err);
      try {
        const fallbackRes = await api.get("/api/buyer/requirements/open", {
          params: {
            crop: contract.crop_name,
            excludeBuyerId: contract.buyer_id
          }
        });
        const reqs = (fallbackRes?.requirements || []).filter(
          (r) =>
            r.crop_name?.trim().toLowerCase() === contract.crop_name?.trim().toLowerCase() &&
            Number(r.buyer_id) !== Number(contract.buyer_id)
        );
        setBackupRequirements(reqs);
      } catch (fallbackErr) {
        setBackupRequirements([]);
      }
    } finally {
      setBackupLoading(false);
    }
  }, []);

  // When activeContract changes, auto-load its specific backup buyers
  useEffect(() => {
    if (activeContract) {
      fetchBackupBuyersForContract(activeContract);
      if (activeContract.status === "cancelled") {
        setShowBackupBuyers(true);
      }
    } else {
      setBackupRequirements([]);
    }
  }, [activeContract?.id, fetchBackupBuyersForContract]);

  const handleConfirmCancellation = async (e) => {
    e?.preventDefault();
    if (!cancelModalContract) return;
    try {
      setCancellingDeal(true);
      const finalReason = cancelReason === "Other" && cancelNotes.trim() ? cancelNotes.trim() : cancelReason;
      await api.post(`/api/contracts/${cancelModalContract.id}/cancel`, {
        reason: finalReason
      });
      const targetId = cancelModalContract.id;
      setCancelModalContract(null);
      setCancelNotes("");
      await loadContracts({ silent: true });
      setSelectedContractId(targetId);
      setShowBackupBuyers(true);
    } catch (err) {
      console.error("Error cancelling contract:", err);
      alert(err.response?.data?.message || "Failed to cancel deal.");
    } finally {
      setCancellingDeal(false);
    }
  };


  // Timeline steps for active contract connected to shared DB
  const rawStage = (activeContract?.status === "completed" || activeContract?.stage === "payment_successful")
    ? "payment_successful"
    : activeContract?.stage || "order_confirmed";

  const stageNum = CONTRACT_STAGE_TO_NUM[rawStage] || (activeContract?.status === "completed" ? 7 : 2);
  const nextStage = NEXT_CONTRACT_STAGE[rawStage];

  const getTimelineSteps = () => {
    return [
      {
        id: "order_initiated",
        label: t("modals.order_initiated", "Order Initiated"),
        icon: ClipboardList,
        completed: true,
        current: false,
      },
      {
        id: "order_confirmed",
        label: t("modals.order_confirmed", "Order Confirmed"),
        icon: ShieldCheck,
        completed: stageNum > 2,
        current: stageNum === 2,
      },
      {
        id: "pickup_completed",
        label: t("modals.pickup_completed", "Pickup Completed"),
        icon: PackageCheck,
        completed: stageNum > 3,
        current: stageNum === 3,
      },
      {
        id: "in_delivery",
        label: t("modals.in_delivery", "In Delivery"),
        icon: Truck,
        completed: stageNum > 4,
        current: stageNum === 4,
      },
      {
        id: "delivered",
        label: t("modals.delivered", "Delivered"),
        icon: CheckCircle2,
        completed: stageNum > 5,
        current: stageNum === 5,
      },
      {
        id: "payment_initiated",
        label: t("modals.payment_initiated", "Payment Initiated"),
        icon: CreditCard,
        completed: stageNum > 6,
        current: stageNum === 6,
      },
      {
        id: "payment_successful",
        label: t("modals.payment_successful", "Payment Successful"),
        icon: IndianRupee,
        completed: stageNum === 7,
        current: stageNum === 7,
      },
    ];
  };

  const timelineSteps = getTimelineSteps();

  // Controlled completion action
  const handleCompleteContract = async (contractId) => {
    try {
      setCompletingContractId(contractId);
      await api.patch(`/api/contracts/${contractId}/status`, { status: "completed" });
      setDeliveryStatus("Pending");
      await loadContracts({ silent: true });
    } catch (err) {
      console.error("Error completing contract:", err);
      alert(err.response?.data?.message || "Failed to mark contract as completed.");
    } finally {
      setCompletingContractId(null);
    }
  };

  // Dynamic filter options derived from real completed transactions
  const uniqueHistoryCrops = useMemo(() => {
    return Array.from(new Set(completedContracts.map((c) => c.crop_name).filter(Boolean)));
  }, [completedContracts]);

  const uniqueHistoryBuyers = useMemo(() => {
    return Array.from(new Set(completedContracts.map((c) => c.buyer_name).filter(Boolean)));
  }, [completedContracts]);

  // Filter and sort completed transaction history
  const filteredHistory = useMemo(() => {
    return completedContracts
      .filter((tx) => {
        // 1. Search (crop, contract ID, buyer)
        if (historySearch.trim()) {
          const q = historySearch.toLowerCase().trim();
          const matchCrop = tx.crop_name?.toLowerCase().includes(q);
          const matchId = String(tx.id).includes(q.replace("#", ""));
          const matchBuyer = tx.buyer_name?.toLowerCase().includes(q);
          if (!matchCrop && !matchId && !matchBuyer) return false;
        }

        // 2. Crop
        if (historyCrop !== "all") {
          if (tx.crop_name?.toLowerCase() !== historyCrop.toLowerCase()) return false;
        }

        // 3. Buyer
        if (historyBuyer !== "all") {
          if (tx.buyer_name?.toLowerCase() !== historyBuyer.toLowerCase()) return false;
        }

        // 4. Date (filtering on real created_at date)
        if (historyDate !== "all" && tx.created_at) {
          const txDate = new Date(tx.created_at);
          const now = new Date();

          if (historyDate === "today") {
            const isToday =
              txDate.getDate() === now.getDate() &&
              txDate.getMonth() === now.getMonth() &&
              txDate.getFullYear() === now.getFullYear();
            if (!isToday) return false;
          } else if (historyDate === "7days") {
            const sevenDaysAgo = new Date();
            sevenDaysAgo.setDate(now.getDate() - 7);
            if (txDate < sevenDaysAgo) return false;
          } else if (historyDate === "30days") {
            const thirtyDaysAgo = new Date();
            thirtyDaysAgo.setDate(now.getDate() - 30);
            if (txDate < thirtyDaysAgo) return false;
          } else if (historyDate === "this_month") {
            const isThisMonth =
              txDate.getMonth() === now.getMonth() &&
              txDate.getFullYear() === now.getFullYear();
            if (!isThisMonth) return false;
          } else if (historyDate === "custom") {
            if (historyStartDate) {
              const start = new Date(historyStartDate);
              start.setHours(0, 0, 0, 0);
              if (txDate < start) return false;
            }
            if (historyEndDate) {
              const end = new Date(historyEndDate);
              end.setHours(23, 59, 59, 999);
              if (txDate > end) return false;
            }
          }
        }

        return true;
      })
      .sort((a, b) => {
        if (historySort === "newest") {
          return new Date(b.created_at || 0) - new Date(a.created_at || 0);
        }
        if (historySort === "oldest") {
          return new Date(a.created_at || 0) - new Date(b.created_at || 0);
        }
        if (historySort === "highest_value") {
          return Number(b.total_amount || 0) - Number(a.total_amount || 0);
        }
        if (historySort === "lowest_value") {
          return Number(a.total_amount || 0) - Number(b.total_amount || 0);
        }
        return 0;
      });
  }, [
    completedContracts,
    historySearch,
    historyCrop,
    historyBuyer,
    historyDate,
    historyStartDate,
    historyEndDate,
    historySort,
  ]);

  const clearHistoryFilters = () => {
    setHistorySearch("");
    setHistoryCrop("all");
    setHistoryDate("all");
    setHistoryStartDate("");
    setHistoryEndDate("");
    setHistoryBuyer("all");
    setHistorySort("newest");
  };

  const hasActiveHistoryFilters =
    historySearch ||
    historyCrop !== "all" ||
    historyDate !== "all" ||
    historyBuyer !== "all" ||
    historySort !== "newest";

  return (
    <div className="space-y-8 sm:space-y-10">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-gray-900 tracking-tight">
            {t("transactions.title")}
          </h1>
          <p className="mt-1 text-xs sm:text-sm text-gray-500">
            {t("transactions.subtitle")}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            size="xs"
            variant="outline"
            icon={RotateCcw}
            onClick={() => {
              setDeliveryStatus("Pending");
              loadContracts();
            }}
          >
            {t("transactions.refreshStatus")}
          </Button>
        </div>
      </div>

      {loading ? (
        <div className="flex justify-center items-center py-24">
          <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-emerald-600"></div>
        </div>
      ) : error ? (
        <div className="bg-red-50 border border-red-200 text-red-700 p-4 rounded-xl text-sm">
          {error}
        </div>
      ) : (
        <>
          {/* ======================================================== */}
          {/* 1. ACTIVE / ONGOING TRANSACTIONS SECTION                  */}
          {/* ======================================================== */}
          <div className="space-y-6">
            <div className="flex items-center justify-between pb-2 border-b border-gray-200">
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-lg sm:text-xl font-bold text-gray-900">
                    {t("transactions.activeConsignments")}
                  </h2>
                  <Badge variant="emerald" dot>
                    {t("transactions.inFlightTracking")}
                  </Badge>
                </div>
                <p className="text-xs text-gray-500 mt-0.5">
                  {t("transactions.subtitle")}
                </p>
              </div>

              {actionableContracts.length > 0 && (
                <span className="text-xs font-semibold text-emerald-800 bg-emerald-50 px-2.5 py-1 rounded-full border border-emerald-200">
                  {actionableContracts.length} {actionableContracts.length === 1 ? t("transactions.activeContractCount") : t("transactions.activeContractsCount")}
                </span>
              )}
            </div>

            {actionableContracts.length === 0 ? (
              /* No Active Contracts Notice */
              <Card className="text-center py-10 px-6 border-dashed border-2 border-gray-300">
                <div className="max-w-md mx-auto space-y-3">
                  <div className="h-12 w-12 bg-emerald-50 text-emerald-600 rounded-full flex items-center justify-center mx-auto">
                    <FileCheck size={24} />
                  </div>
                  <h3 className="text-base font-bold text-gray-900">
                    {t("transactions.noActiveConsignments")}
                  </h3>
                  <p className="text-xs text-gray-500 leading-relaxed">
                    {t("transactions.noActiveDesc")}
                  </p>
                  <div className="pt-2 flex flex-wrap justify-center gap-2.5">
                    <Link to="/offers">
                      <Button size="xs" variant="outline">
                        {t("transactions.viewSubmittedOffers")}
                      </Button>
                    </Link>
                    <Link to="/buyers">
                      <Button size="xs" className="bg-emerald-600 hover:bg-emerald-700 text-white">
                        {t("transactions.browseOpenReqs")}
                      </Button>
                    </Link>
                  </div>
                </div>
              </Card>
            ) : (
              <>
                {/* Contract Selector Tabs */}
                {actionableContracts.length > 1 && (
                  <div className="flex items-center gap-2 overflow-x-auto pb-2">
                    <span className="text-xs font-semibold text-gray-400 uppercase tracking-wider flex-shrink-0">
                      {t("transactions.activeContractsTabs")}
                    </span>
                    {actionableContracts.map((c) => (
                      <button
                        key={c.id}
                        onClick={() => {
                          setSelectedContractId(c.id);
                          setDeliveryStatus("Pending");
                        }}
                        className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-all flex items-center gap-1.5 ${
                          selectedContractId === c.id
                            ? c.status === "cancelled"
                              ? "bg-red-700 text-white shadow-xs"
                              : "bg-emerald-700 text-white shadow-xs"
                            : c.status === "cancelled"
                            ? "bg-red-50 border border-red-200 text-red-700 hover:bg-red-100"
                            : "bg-white border border-gray-200 text-gray-700 hover:bg-gray-50"
                        }`}
                      >
                        <CropImage crop={c.crop_name} size="xs" className="rounded shrink-0" />
                        <span>#{c.id} • {translateCrop(c.crop_name, t)} ({Number(c.quantity).toLocaleString()} {translateUnit(c.unit, t)})</span>
                        {c.status === "cancelled" && (
                          <span className="bg-red-100 text-red-800 text-[10px] font-bold px-1.5 py-0.2 rounded-full border border-red-300">
                            Cancelled
                          </span>
                        )}
                      </button>
                    ))}
                  </div>
                )}

                {/* Cancelled Deal Recovery Notice */}
                {activeContract.status === "cancelled" && (
                  <div className="bg-red-50 border border-red-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-2xs">
                    <div className="flex items-start gap-3">
                      <div className="p-2 bg-red-100 text-red-700 rounded-lg shrink-0 mt-0.5">
                        <AlertTriangle size={18} />
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <h4 className="font-bold text-red-900 text-sm sm:text-base">
                            Contract #{activeContract.id} Cancelled • Deal Recovery Protocol Active
                          </h4>
                          <Badge variant="red" size="xs">
                            Cancelled
                          </Badge>
                        </div>
                        <p className="text-xs text-red-700 mt-0.5">
                          Original Buyer: <strong>{activeContract.buyer_name || t("common.buyer")}</strong> • Reason:{" "}
                          <em>{activeContract.cancellation_reason || "Deal terminated before delivery"}</em>
                        </p>
                        {activeContract.cancelled_at && (
                          <span className="text-[11px] text-red-500 block mt-0.5">
                            Cancelled on {new Date(activeContract.cancelled_at).toLocaleString()}
                          </span>
                        )}
                      </div>
                    </div>

                    <Button
                      size="sm"
                      className="bg-amber-600 hover:bg-amber-700 text-white shrink-0"
                      onClick={() => {
                        setShowBackupBuyers(true);
                        fetchBackupBuyersForContract(activeContract);
                      }}
                      icon={Sparkles}
                    >
                      View Backup Buyers
                    </Button>
                  </div>
                )}


                {/* Visual Status Progression Timeline (Section 14) */}
                <Card className="border-gray-200/90 overflow-hidden">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 mb-4 border-b border-gray-100">
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="text-base font-bold text-gray-900">
                          {t("contracts.tracking_title", "Consignment & Transaction Tracking")}
                        </h3>
                        <Badge variant="emerald" dot>
                          Stage {stageNum} of 7: {timelineSteps.find((s) => s.current)?.label || (stageNum === 7 ? "Payment Successful" : "Active")}
                        </Badge>
                      </div>
                      <p className="text-xs text-gray-500 mt-0.5">
                        Contract #{activeContract.id} • {t("transactions.buyer", "Buyer")}: {activeContract.buyer_name || t("common.buyer", "Buyer")}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      {activeContract.status !== "cancelled" && activeContract.status !== "completed" && (
                        <Button
                          size="xs"
                          variant="outline"
                          onClick={() => setCancelModalContract(activeContract)}
                          className="text-xs text-red-600 border-red-200 hover:bg-red-50 flex items-center gap-1"
                        >
                          <AlertTriangle size={13} />
                          <span>Cancel Deal</span>
                        </Button>
                      )}
                      <Button
                        size="xs"
                        variant="outline"
                        onClick={() => setTrackingContract(activeContract)}
                        className="text-xs flex items-center gap-1.5"
                      >
                        <Truck size={14} className="text-emerald-600" />
                        <span>Track Consignment</span>
                      </Button>
                    </div>

                  </div>

                  {/* Responsive Horizontal Stepper */}
                  <div className="py-2 overflow-x-auto">
                    <div className="flex items-center justify-between min-w-[650px] px-2">
                      {timelineSteps.map((step, idx) => {
                        const Icon = step.icon;
                        return (
                          <React.Fragment key={step.id}>
                            {/* Node */}
                            <div
                              className="flex flex-col items-center text-center group cursor-pointer"
                              onClick={() => setTrackingContract(activeContract)}
                            >
                              <div
                                className={`h-9 w-9 rounded-full flex items-center justify-center font-bold text-xs transition-all duration-200 ${
                                  step.completed
                                    ? "bg-emerald-600 text-white shadow-xs"
                                    : step.current
                                    ? "bg-emerald-100 text-emerald-800 ring-4 ring-emerald-50 border border-emerald-400 font-extrabold animate-pulse"
                                    : "bg-gray-100 text-gray-400 border border-gray-200"
                                }`}
                              >
                                {step.completed ? (
                                  <Check size={18} strokeWidth={3} />
                                ) : (
                                  <Icon size={16} />
                                )}
                              </div>
                              <span
                                className={`text-xs mt-2 font-medium max-w-[85px] leading-tight ${
                                  step.completed
                                    ? "text-emerald-800 font-semibold"
                                    : step.current
                                    ? "text-gray-900 font-bold"
                                    : "text-gray-400"
                                }`}
                              >
                                {step.label}
                              </span>
                            </div>

                            {/* Connecting Line */}
                            {idx < timelineSteps.length - 1 && (
                              <div
                                className={`flex-1 h-0.5 mx-2 transition-all duration-200 ${
                                  timelineSteps[idx + 1].completed || step.completed
                                    ? "bg-emerald-500"
                                    : "bg-gray-200"
                                }`}
                              />
                            )}
                          </React.Fragment>
                        );
                      })}
                    </div>
                  </div>
                </Card>

                {/* Active Transaction Details Card */}
                <Card className="border-gray-200/90 hover:border-emerald-300">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-gray-100">
                    <div className="flex items-start gap-3.5">
                      <CropImage
                        crop={activeContract.crop_name}
                        size="card"
                        className="rounded-xl shadow-xs shrink-0 border border-gray-200 mt-0.5"
                      />
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <h2 className="text-lg sm:text-xl font-bold text-gray-900">
                            {activeContract.buyer_name ? `${activeContract.buyer_name}` : t("common.buyer")}
                          </h2>
                          <StatusBadge status="Confirmed" />
                        </div>
                        <p className="text-xs sm:text-sm text-gray-500 mt-0.5">
                          {t("market.commodity")}: <strong>{translateCrop(activeContract.crop_name, t)}</strong>
                          {activeContract.quality_grade ? ` (${translateGrade(activeContract.quality_grade, t)})` : ""} •{" "}
                          {Number(activeContract.quantity).toLocaleString()} {translateUnit(activeContract.unit, t)} •{" "}
                          {t("buyer_requirements.warehouseLocation")}: <strong>{activeContract.delivery_location || t("common.location")}</strong>
                        </p>
                      </div>
                    </div>

                    <div className="flex sm:flex-col items-baseline sm:items-end justify-between gap-1">
                      <span className="text-xs text-gray-400 uppercase">{t("transactions.totalAmount")}</span>
                      <span className="text-2xl sm:text-3xl font-extrabold text-emerald-700">
                        ₹{Number(activeContract.total_amount).toLocaleString()}
                      </span>
                    </div>
                  </div>

                  {/* Specifications Grid */}
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-4 py-4 text-xs sm:text-sm">
                    <div>
                      <span className="text-xs text-gray-400 block">{t("transactions.agreedRate")}</span>
                      <span className="font-bold text-gray-900 text-base">
                        ₹{Number(activeContract.agreed_price).toLocaleString()} / {translateUnit(activeContract.unit, t)}
                      </span>
                      <span className="text-[11px] text-emerald-600 block mt-0.5">{t("contracts.demo_deed")}</span>
                    </div>

                    <div>
                      <span className="text-xs text-gray-400 block">{t("transactions.volume")}</span>
                      <span className="font-bold text-gray-900 text-base">
                        {Number(activeContract.quantity).toLocaleString()} {translateUnit(activeContract.unit, t)}
                      </span>
                      <span className="text-[11px] text-gray-500 block mt-0.5">
                        Contract #{activeContract.id}
                      </span>
                    </div>

                    {/* Consignment Lifecycle & Actions */}
                    <div className="bg-gray-50/80 p-3 rounded-xl border border-gray-200/70">
                      <span className="text-xs text-gray-500 block font-medium">{t("contracts.tracking_title", "Consignment Tracking")}</span>
                      <div className="mt-1 flex items-center gap-1.5">
                        <Truck size={16} className="text-emerald-600" />
                        <span className="font-bold text-emerald-700 capitalize">
                          {rawStage.replace(/_/g, " ")}
                        </span>
                      </div>

                      <div className="mt-2 space-y-1.5">
                        <button
                          type="button"
                          onClick={() => setTrackingContract(activeContract)}
                          className="text-xs font-semibold text-emerald-600 hover:text-emerald-800 hover:underline flex items-center gap-1 cursor-pointer"
                        >
                          View Live Stages <ArrowRight size={13} />
                        </button>
                        {(stageNum === 7 || activeContract.status === "completed") && (
                          <span className="text-[11px] text-emerald-700 font-medium flex items-center gap-1">
                            <CheckCircle2 size={13} /> Deal Fulfilled
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Payment & Settlement Status */}
                    <div className="bg-emerald-50/60 p-3 rounded-xl border border-emerald-200/70">
                      <span className="text-xs text-emerald-800 block font-medium">Payment & Settlement</span>
                      <div className="mt-1 flex items-center gap-1.5">
                        <CreditCard size={16} className="text-emerald-700" />
                        <span className="font-bold text-emerald-800">
                          {stageNum >= 7 ? "Payment Settled" : stageNum === 6 ? "Processing" : "Escrow / On Delivery"}
                        </span>
                      </div>
                      <div className="mt-2 text-[11px] text-emerald-700 flex items-start gap-1">
                        <Info size={12} className="mt-0.5 flex-shrink-0" />
                        <span>{stageNum >= 7 ? "Full amount disbursed directly" : "Direct payout upon verified delivery"}</span>
                      </div>
                    </div>
                  </div>

                  <div className="pt-3 border-t border-gray-100 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 text-xs text-gray-400">
                    <span className="flex items-center gap-1">
                      <Calendar size={13} /> {t("common.date")}: {new Date(activeContract.created_at).toLocaleDateString()}
                      {activeContract.required_by && (
                        <> • {t("buyers.needBy")}: {new Date(activeContract.required_by).toLocaleDateString()}</>
                      )}
                    </span>
                    {activeContract.buyer_phone && (
                      <span className="text-gray-600 font-medium flex items-center gap-1">
                        <PhoneCall size={13} /> {t("common.phone")}: {activeContract.buyer_phone}
                      </span>
                    )}
                  </div>
                </Card>
              </>
            )}

            {/* Backup Buyer / Deal Recovery (Section 15) */}
            <div className="bg-gradient-to-br from-amber-50/80 via-white to-orange-50/60 border border-amber-200/90 rounded-2xl p-5 sm:p-7 shadow-xs">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold uppercase tracking-wider text-amber-900 bg-amber-100 px-2.5 py-0.5 rounded-full flex items-center gap-1">
                      <ShieldAlert size={14} className="text-amber-700" />
                      {t("transactions.dealRecoveryTitle")}
                    </span>
                    <span className="text-xs text-amber-800 font-medium">
                      {t("transactions.instantSafetyNet")}
                    </span>
                  </div>
                  <h3 className="text-lg sm:text-xl font-bold text-gray-900">
                    {activeContract?.status === "cancelled"
                      ? `Deal Recovery for ${translateCrop(activeContract.crop_name, t)}`
                      : t("transactions.buyerCancelsHelp")}
                  </h3>
                  <p className="text-xs sm:text-sm text-gray-600 max-w-xl leading-relaxed">
                    {activeContract
                      ? `Contingency buyers with verified open demand for ${translateCrop(activeContract.crop_name, t)}. Current buyer (${activeContract.buyer_name || "Contracted Buyer"}) is excluded.`
                      : t("transactions.dealRecoveryDesc")}
                  </p>
                </div>

                <Button
                  size="md"
                  className="bg-amber-600 hover:bg-amber-700 text-white flex-shrink-0"
                  onClick={() => {
                    setShowBackupBuyers((prev) => !prev);
                    if (!showBackupBuyers && activeContract) {
                      fetchBackupBuyersForContract(activeContract);
                    }
                  }}
                >
                  {showBackupBuyers ? t("transactions.hideBackupBuyer") : t("transactions.findBackupBuyer")}
                </Button>
              </div>

              {/* GSAP Revealed Backup Buyers List */}
              {showBackupBuyers && (
                <div ref={backupRef} className="mt-6 pt-5 border-t border-amber-200/80 space-y-3">
                  <div className="flex items-center justify-between">
                    <h4 className="text-sm font-bold text-gray-800 flex items-center gap-1.5">
                      <Sparkles size={16} className="text-amber-600" />
                      {activeContract
                        ? `Backup Buyers for ${translateCrop(activeContract.crop_name, t)}`
                        : t("transactions.activeOpenDemands")}
                    </h4>
                    {activeContract && backupRequirements.length > 0 && (
                      <span className="text-xs font-semibold text-emerald-800 bg-emerald-50 px-2.5 py-0.5 rounded-full border border-emerald-200">
                        {backupRequirements.length} {backupRequirements.length === 1 ? "eligible buyer" : "eligible buyers"}
                      </span>
                    )}
                  </div>

                  {backupLoading ? (
                    <div className="flex justify-center items-center py-8">
                      <div className="animate-spin rounded-full h-7 w-7 border-b-2 border-amber-600"></div>
                    </div>
                  ) : backupRequirements.length === 0 ? (
                    <div className="bg-amber-50/60 border border-dashed border-amber-300 rounded-xl p-6 text-center">
                      <div className="mx-auto w-10 h-10 bg-amber-100 text-amber-700 rounded-full flex items-center justify-center mb-2">
                        <ShieldAlert size={20} />
                      </div>
                      <h5 className="font-bold text-gray-900 text-sm sm:text-base">
                        No Backup Buyer Available
                      </h5>
                      <p className="text-xs text-gray-600 mt-1 max-w-md mx-auto">
                        Currently, no eligible buyer is available for <strong>{activeContract ? translateCrop(activeContract.crop_name, t) : "this crop"}</strong>.
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {backupRequirements.map((req) => (
                        <div
                          key={req.id}
                          className="bg-white border border-gray-200 hover:border-amber-400 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-2xs transition-all"
                        >
                          <div className="flex items-start gap-3">
                            <CropImage
                              crop={req.crop_name}
                              size="card"
                              className="rounded-xl shadow-xs shrink-0 border border-gray-200 mt-0.5"
                            />
                            <div>
                              <div className="flex items-center gap-2">
                                <h5 className="font-bold text-gray-900 text-sm sm:text-base">
                                  {req.buyer_name || t("common.buyer")}
                                </h5>
                                {req.quality_grade && (
                                  <span className="text-[11px] font-semibold text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                                    {translateGrade(req.quality_grade, t)}
                                  </span>
                                )}
                              </div>
                              <p className="text-xs text-gray-500 mt-0.5 flex flex-wrap items-center gap-2">
                                <span className="font-semibold text-gray-800">{translateCrop(req.crop_name, t)}</span>
                                <span>•</span>
                                <span>{Number(req.quantity).toLocaleString()} {translateUnit(req.unit || activeContract?.unit || "quintal", t)}</span>
                                <span>•</span>
                                <span className="flex items-center gap-1">
                                  <MapPin size={11} /> {req.location || req.delivery_location || "Warehouse"}
                                  {req.distance_text && (
                                    <span className="text-amber-800 font-medium">({req.distance_text})</span>
                                  )}
                                </span>
                              </p>
                            </div>
                          </div>

                          <div className="flex items-center gap-3 justify-between sm:justify-end">
                            <div className="text-right">
                              <span className="text-xs text-gray-400 block">{t("transactions.targetBudget")}</span>
                              <span className="text-base sm:text-lg font-bold text-gray-900">
                                {(req.max_price != null && !isNaN(Number(req.max_price)) && Number(req.max_price) > 0)
                                  ? `₹${Number(req.max_price).toLocaleString("en-IN")} / ${translateUnit(req.unit || activeContract?.unit || "quintal", t)}`
                                  : (req.target_price != null && !isNaN(Number(req.target_price)) && Number(req.target_price) > 0)
                                  ? `₹${Number(req.target_price).toLocaleString("en-IN")} / ${translateUnit(req.unit || activeContract?.unit || "quintal", t)}`
                                  : t("transactions.priceNotSpecified", "Price not specified")}
                              </span>
                            </div>
                            <Button
                              size="sm"
                              className="bg-emerald-600 hover:bg-emerald-700 text-white"
                              onClick={() => setContactedBuyerModal(req)}
                              icon={PhoneCall}
                            >
                              {t("transactions.connectInstantly")}
                            </Button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* ======================================================== */}
          {/* 2. COMPLETED TRANSACTION HISTORY SECTION                 */}
          {/* ======================================================== */}
          <div className="space-y-6 pt-4 border-t-2 border-gray-200">
            <div className="flex items-center justify-between pb-2 border-b border-gray-200">
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-lg sm:text-xl font-bold text-gray-900">
                    {t("transactions.completedHistory")}
                  </h2>
                  <Badge variant="blue" dot>
                    {t("transactions.settledDeals")}
                  </Badge>
                </div>
                <p className="text-xs text-gray-500 mt-0.5">
                  {t("transactions.completedHistoryDesc")}
                </p>
              </div>

              {completedContracts.length > 0 && (
                <span className="text-xs font-semibold text-blue-800 bg-blue-50 px-2.5 py-1 rounded-full border border-blue-200">
                  {completedContracts.length} {t("transactions.completedDealsCount")}
                </span>
              )}
            </div>

            {completedContracts.length === 0 ? (
              /* Empty History State */
              <Card className="text-center py-14 px-6 border-dashed border-2 border-gray-300">
                <div className="max-w-md mx-auto space-y-3">
                  <div className="h-12 w-12 bg-blue-50 text-blue-600 rounded-full flex items-center justify-center mx-auto">
                    <ReceiptText size={24} />
                  </div>
                  <h3 className="text-base font-bold text-gray-900">
                    {t("transactions.noCompletedTx")}
                  </h3>
                  <p className="text-xs text-gray-500 leading-relaxed">
                    {t("transactions.noCompletedTxDesc")}
                  </p>
                </div>
              </Card>
            ) : (
              <div className="space-y-5">
                {/* Practical Filter Bar */}
                <Card className="p-4 sm:p-5 border-gray-200/90 shadow-2xs space-y-3.5">
                  <div className="flex items-center justify-between pb-3 border-b border-gray-100">
                    <div className="flex items-center gap-2">
                      <Filter size={16} className="text-gray-500" />
                      <h3 className="text-xs sm:text-sm font-bold text-gray-900 uppercase tracking-wider">
                        {t("transactions.historyFilters")}
                      </h3>
                    </div>
                    {hasActiveHistoryFilters && (
                      <button
                        type="button"
                        onClick={clearHistoryFilters}
                        className="text-xs text-emerald-600 hover:text-emerald-700 font-semibold hover:underline"
                      >
                        {t("transactions.resetAllFilters")}
                      </button>
                    )}
                  </div>

                  {/* Filter Controls Grid */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 text-xs">
                    {/* Search Query */}
                    <div className="relative sm:col-span-2 lg:col-span-2">
                      <Search size={15} className="absolute left-3 top-2.5 text-gray-400" />
                      <input
                        type="text"
                        placeholder={t("transactions.searchCropContract")}
                        value={historySearch}
                        onChange={(e) => setHistorySearch(e.target.value)}
                        className="w-full pl-9 pr-3 py-2 bg-gray-50/70 border border-gray-200 rounded-lg text-xs focus:bg-white focus:outline-emerald-500 transition-colors"
                      />
                    </div>

                    {/* Crop Filter */}
                    <div>
                      <select
                        value={historyCrop}
                        onChange={(e) => setHistoryCrop(e.target.value)}
                        className="w-full px-3 py-2 bg-gray-50/70 border border-gray-200 rounded-lg text-xs focus:bg-white focus:outline-emerald-500 transition-colors"
                      >
                        <option value="all">{t("transactions.allCrops")}</option>
                        {uniqueHistoryCrops.map((c) => (
                          <option key={c} value={c}>
                            {translateCrop(c, t)}
                          </option>
                        ))}
                      </select>
                    </div>

                    {/* Buyer Filter */}
                    <div>
                      <select
                        value={historyBuyer}
                        onChange={(e) => setHistoryBuyer(e.target.value)}
                        className="w-full px-3 py-2 bg-gray-50/70 border border-gray-200 rounded-lg text-xs focus:bg-white focus:outline-emerald-500 transition-colors"
                      >
                        <option value="all">{t("transactions.allBuyers")}</option>
                        {uniqueHistoryBuyers.map((b) => (
                          <option key={b} value={b}>
                            {b}
                          </option>
                        ))}
                      </select>
                    </div>

                    {/* Date Filter (Contract/Deal Date) */}
                    <div>
                      <select
                        value={historyDate}
                        onChange={(e) => setHistoryDate(e.target.value)}
                        className="w-full px-3 py-2 bg-gray-50/70 border border-gray-200 rounded-lg text-xs focus:bg-white focus:outline-emerald-500 transition-colors"
                      >
                        <option value="all">{t("transactions.allDates")}</option>
                        <option value="today">{t("transactions.submittedToday")}</option>
                        <option value="7days">{t("transactions.last7Days")}</option>
                        <option value="30days">{t("transactions.last30Days")}</option>
                        <option value="this_month">{t("transactions.thisMonth")}</option>
                        <option value="custom">{t("transactions.customRange")}</option>
                      </select>
                    </div>
                  </div>

                  {/* Custom Date Range Row */}
                  {historyDate === "custom" && (
                    <div className="pt-2 flex flex-wrap items-center gap-3 text-xs bg-gray-50/80 p-3 rounded-lg border border-gray-200">
                      <span className="text-gray-600 font-medium">{t("transactions.customRange")}:</span>
                      <div className="flex items-center gap-2">
                        <label className="text-gray-500">From:</label>
                        <input
                          type="date"
                          value={historyStartDate}
                          onChange={(e) => setHistoryStartDate(e.target.value)}
                          className="px-2.5 py-1 bg-white border border-gray-300 rounded text-xs"
                        />
                      </div>
                      <div className="flex items-center gap-2">
                        <label className="text-gray-500">To:</label>
                        <input
                          type="date"
                          value={historyEndDate}
                          onChange={(e) => setHistoryEndDate(e.target.value)}
                          className="px-2.5 py-1 bg-white border border-gray-300 rounded text-xs"
                        />
                      </div>
                    </div>
                  )}

                  {/* Sort & Count Row */}
                  <div className="pt-2.5 border-t border-gray-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                    <span className="text-gray-500">
                      {t("common.showing", "Showing")} <strong>{filteredHistory.length}</strong> / <strong>{completedContracts.length}</strong>
                    </span>

                    <div className="flex items-center gap-2">
                      <span className="text-gray-500 flex items-center gap-1 font-medium">
                        <ArrowUpDown size={13} /> {t("offers.sortBy")}:
                      </span>
                      <select
                        value={historySort}
                        onChange={(e) => setHistorySort(e.target.value)}
                        className="px-2.5 py-1 bg-white border border-gray-200 rounded-lg text-xs font-semibold text-gray-700"
                      >
                        <option value="newest">{t("transactions.sortNewest")}</option>
                        <option value="oldest">{t("transactions.sortOldest")}</option>
                        <option value="highest_value">{t("transactions.sortHighestValue")}</option>
                        <option value="lowest_value">{t("transactions.sortLowestValue")}</option>
                      </select>
                    </div>
                  </div>
                </Card>

                {/* Filter Zero Result State */}
                {filteredHistory.length === 0 ? (
                  <Card className="text-center py-12 px-4 border-dashed border border-gray-300">
                    <Package className="mx-auto h-10 w-10 text-gray-400" />
                    <h4 className="mt-2 text-sm font-semibold text-gray-900">{t("transactions.noCompletedTx")}</h4>
                    <p className="mt-1 text-xs text-gray-500">
                      {t("transactions.noCompletedTxDesc")}
                    </p>
                    <Button size="xs" variant="outline" onClick={clearHistoryFilters} className="mt-3">
                      {t("transactions.resetAllFilters")}
                    </Button>
                  </Card>
                ) : (
                  /* Completed Deals Grid */
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {filteredHistory.map((tx) => (
                      <Card
                        key={tx.id}
                        className="p-5 border-gray-200/90 hover:border-emerald-300 hover:shadow-xs transition-all flex flex-col justify-between"
                      >
                        <div>
                          {/* Top Row: Crop image, name, buyer, status badge */}
                          <div className="flex items-start justify-between gap-3">
                            <div className="flex items-start gap-3">
                              <CropImage
                                crop={tx.crop_name}
                                size="card"
                                className="rounded-xl shadow-xs shrink-0 border border-gray-200 mt-0.5"
                              />
                              <div>
                                <div className="flex items-center gap-2 flex-wrap">
                                  <h3 className="font-bold text-gray-900 text-base">
                                    {translateCrop(tx.crop_name, t)}
                                  </h3>
                                  {tx.quality_grade && (
                                    <span className="text-[11px] font-semibold text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                                      {translateGrade(tx.quality_grade, t)}
                                    </span>
                                  )}
                                </div>

                                <div className="flex items-center gap-1.5 mt-1 text-xs text-gray-600">
                                  <Badge variant="blue" size="xs" className="gap-1">
                                    <User size={11} /> {t("common.buyer")}
                                  </Badge>
                                  <span className="font-semibold text-gray-900 truncate">
                                    {tx.buyer_name || t("common.buyer")}
                                  </span>
                                </div>
                              </div>
                            </div>

                            <Badge variant="emerald" size="xs" dot className="shrink-0 capitalize">
                              {t("offers.dealAccepted")}
                            </Badge>
                          </div>

                          {/* Financial & Volume Metrics */}
                          <div className="mt-4 pt-3 border-t border-gray-100 grid grid-cols-2 gap-2 text-xs">
                            <div>
                              <span className="text-gray-400 block text-[11px] uppercase">{t("transactions.volume")}</span>
                              <span className="font-bold text-gray-900 text-sm">
                                {Number(tx.quantity).toLocaleString()} {translateUnit(tx.unit, t)}
                              </span>
                            </div>

                            <div>
                              <span className="text-gray-400 block text-[11px] uppercase">{t("transactions.agreedRate")}</span>
                              <span className="font-semibold text-emerald-700 text-sm">
                                ₹{Number(tx.agreed_price).toLocaleString()} / {translateUnit(tx.unit, t)}
                              </span>
                            </div>

                            <div className="col-span-2 pt-2 border-t border-gray-50 flex items-baseline justify-between">
                              <span className="text-gray-500 font-medium">{t("transactions.totalAmount")}:</span>
                              <span className="text-lg font-extrabold text-emerald-800">
                                ₹{Number(tx.total_amount).toLocaleString()}
                              </span>
                            </div>
                          </div>

                          {/* Location & Dates */}
                          <div className="mt-3 pt-2 border-t border-gray-50 space-y-1 text-xs text-gray-500">
                            <div className="flex items-center gap-1.5">
                              <MapPin size={12} className="text-gray-400 shrink-0" />
                              <span className="truncate">{t("buyer_requirements.warehouseLocation")}: {tx.delivery_location || t("common.location")}</span>
                            </div>
                            <div className="flex items-center gap-1.5">
                              <Calendar size={12} className="text-gray-400 shrink-0" />
                              <span>{t("transactions.completionDate")}: {new Date(tx.created_at).toLocaleDateString()}</span>
                              {tx.required_by && (
                                <>
                                  <span className="text-gray-300">•</span>
                                  <span>{t("buyers.needBy")}: {new Date(tx.required_by).toLocaleDateString()}</span>
                                </>
                              )}
                            </div>
                          </div>
                        </div>

                        {/* Bottom Action */}
                        <div className="mt-4 pt-3 border-t border-gray-100 flex items-center justify-between">
                          <span className="text-[11px] text-gray-400 font-mono">
                            Ref #DEAL-{tx.id}
                          </span>
                          <Button
                            size="xs"
                            variant="outline"
                            onClick={() => setSelectedCompletedTx(tx)}
                            className="text-emerald-700 border-emerald-200 hover:bg-emerald-50"
                          >
                            {t("transactions.viewReceipt")}
                            <ChevronRight size={13} />
                          </Button>
                        </div>
                      </Card>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </>
      )}

      {/* Completed Transaction Detail Modal */}
      <Modal
        isOpen={Boolean(selectedCompletedTx)}
        onClose={() => setSelectedCompletedTx(null)}
        title={t("transactions.viewReceipt")}
        subtitle={selectedCompletedTx ? `${t("transactions.dealReference")} #DEAL-${selectedCompletedTx.id}` : ""}
        maxWidth="max-w-xl"
      >
        {selectedCompletedTx && (
          <div className="space-y-4 text-xs sm:text-sm text-gray-700">
            {/* Header info */}
            <div className="flex items-start gap-3.5 p-3.5 bg-gray-50/80 rounded-xl border border-gray-200">
              <CropImage
                crop={selectedCompletedTx.crop_name}
                size="card"
                className="rounded-xl shadow-xs shrink-0 border border-gray-200 mt-0.5"
              />
              <div className="space-y-1 min-w-0">
                <div className="flex items-center gap-2">
                  <h4 className="font-bold text-gray-900 text-base">
                    {translateCrop(selectedCompletedTx.crop_name, t)}
                  </h4>
                  {selectedCompletedTx.quality_grade && (
                    <span className="text-[11px] font-semibold text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                      {translateGrade(selectedCompletedTx.quality_grade, t)}
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-1.5 text-xs text-gray-600">
                  <Badge variant="blue" size="xs">
                    <User size={11} className="mr-1 inline" /> {t("common.buyer")}
                  </Badge>
                  <span className="font-bold text-gray-900 truncate">
                    {selectedCompletedTx.buyer_name || t("common.buyer")}
                  </span>
                </div>

                {selectedCompletedTx.buyer_email && (
                  <p className="text-[11px] text-gray-500">
                    {t("common.details")}: {selectedCompletedTx.buyer_email}
                  </p>
                )}
              </div>
            </div>

            {/* Lifecycle Stepper (Compact 4-step) */}
            <div className="p-3 bg-white rounded-xl border border-gray-200 space-y-2">
              <span className="text-[11px] font-semibold text-gray-400 uppercase tracking-wider block">
                {t("contracts.tracking_title")}
              </span>
              <div className="grid grid-cols-4 gap-1 text-center">
                {[
                  { label: t("offers.dealAccepted"), done: true },
                  { label: t("buyer_contracts.stageTransport"), done: true },
                  { label: t("buyer_contracts.stageInDelivery"), done: true },
                  { label: t("buyer_transactions.paymentSettled"), done: true },
                ].map((step, idx) => (
                  <div key={idx} className="flex flex-col items-center">
                    <div className="h-6 w-6 rounded-full bg-emerald-600 text-white flex items-center justify-center text-xs mb-1">
                      <CheckCircle2 size={14} />
                    </div>
                    <span className="text-[10px] font-semibold text-emerald-800 leading-tight">
                      {step.label}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* Specifications Summary */}
            <div className="border border-gray-100 p-3.5 rounded-xl bg-gray-50/50 space-y-2.5">
              <div className="flex justify-between items-center pb-2 border-b border-gray-200/60">
                <span className="text-gray-500">{t("transactions.volume")}</span>
                <span className="font-bold text-gray-900">
                  {Number(selectedCompletedTx.quantity).toLocaleString()} {translateUnit(selectedCompletedTx.unit, t)}
                </span>
              </div>

              <div className="flex justify-between items-center pb-2 border-b border-gray-200/60">
                <span className="text-gray-500">{t("transactions.agreedRate")}</span>
                <span className="font-bold text-emerald-700">
                  ₹{Number(selectedCompletedTx.agreed_price).toLocaleString()} / {translateUnit(selectedCompletedTx.unit, t)}
                </span>
              </div>

              <div className="flex justify-between items-center pb-2 border-b border-gray-200/60">
                <span className="text-gray-500">{t("transactions.totalAmount")}</span>
                <span className="text-base font-extrabold text-gray-900">
                  ₹{Number(selectedCompletedTx.total_amount).toLocaleString()}
                </span>
              </div>

              <div className="flex justify-between items-center pb-2 border-b border-gray-200/60">
                <span className="text-gray-500">{t("buyer_requirements.warehouseLocation")}</span>
                <span className="font-medium text-gray-800 text-right truncate max-w-[240px]">
                  {selectedCompletedTx.delivery_location || t("common.location")}
                </span>
              </div>

              <div className="flex justify-between items-center pb-2 border-b border-gray-200/60">
                <span className="text-gray-500">{t("transactions.completionDate")}</span>
                <span className="font-medium text-gray-800">
                  {new Date(selectedCompletedTx.created_at).toLocaleDateString()}
                </span>
              </div>

              {selectedCompletedTx.required_by && (
                <div className="flex justify-between items-center pb-2 border-b border-gray-200/60">
                  <span className="text-gray-500">{t("buyers.needBy")}</span>
                  <span className="font-medium text-gray-800">
                    {new Date(selectedCompletedTx.required_by).toLocaleDateString()}
                  </span>
                </div>
              )}

              {/* Settlement Status (Honest, no fake claims) */}
              <div className="flex justify-between items-center pt-1">
                <span className="text-gray-500">{t("buyer_transactions.paymentSettled")}</span>
                <Badge variant="emerald" dot>
                  {t("offers.dealAccepted")}
                </Badge>
              </div>
            </div>

            {/* Honest Payment note */}
            <div className="p-3 bg-amber-50/70 border border-amber-200/70 rounded-xl text-amber-900 text-xs flex items-start gap-2">
              <Info size={14} className="text-amber-600 shrink-0 mt-0.5" />
              <span>
                {t("contracts.demo_tracking")}
              </span>
            </div>

            {/* Footer action */}
            <div className="pt-2 flex justify-end">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setSelectedCompletedTx(null)}
              >
                {t("common.close")}
              </Button>
            </div>
          </div>
        )}
      </Modal>

      {/* Contact Backup Buyer Feedback Modal */}
      <Modal
        isOpen={Boolean(contactedBuyerModal)}
        onClose={() => setContactedBuyerModal(null)}
        title={t("transactions.dealRecoveryTitle")}
        subtitle={`${contactedBuyerModal?.buyer_name || t("common.buyer")}`}
      >
        <div className="space-y-4 text-xs sm:text-sm text-gray-700">
          <div className="p-3.5 bg-emerald-50 border border-emerald-200 rounded-xl text-emerald-900 flex items-start gap-3">
            {contactedBuyerModal?.crop_name && (
              <CropImage
                crop={contactedBuyerModal.crop_name}
                size="card"
                className="rounded-xl shadow-xs shrink-0 border border-emerald-300 mt-0.5"
              />
            )}
            <div>
              <p className="font-semibold">{t("transactions.instantSafetyNet")}</p>
              <p className="mt-1 text-xs text-emerald-800">
                {translateCrop(contactedBuyerModal?.crop_name, t)} • <strong>
                  {(contactedBuyerModal?.max_price != null && !isNaN(Number(contactedBuyerModal.max_price)) && Number(contactedBuyerModal.max_price) > 0)
                    ? `₹${Number(contactedBuyerModal.max_price).toLocaleString("en-IN")} / ${translateUnit(contactedBuyerModal.unit || "quintal", t)}`
                    : (contactedBuyerModal?.target_price != null && !isNaN(Number(contactedBuyerModal.target_price)) && Number(contactedBuyerModal.target_price) > 0)
                    ? `₹${Number(contactedBuyerModal.target_price).toLocaleString("en-IN")} / ${translateUnit(contactedBuyerModal.unit || "quintal", t)}`
                    : t("transactions.priceNotSpecified", "Price not specified")}
                </strong>
              </p>
            </div>
          </div>

          <div className="space-y-2 border border-gray-100 p-3 rounded-lg bg-gray-50/50">
            <div className="flex justify-between">
              <span className="text-gray-500">{t("transactions.volume")}:</span>
              <strong>{contactedBuyerModal?.quantity} {translateUnit(contactedBuyerModal?.unit, t)}</strong>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-500">{t("buyer_requirements.warehouseLocation")}:</span>
              <strong>{contactedBuyerModal?.location || contactedBuyerModal?.delivery_location || "Warehouse"}</strong>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-500">{t("buyers.needBy")}:</span>
              <strong>{contactedBuyerModal?.required_by ? new Date(contactedBuyerModal.required_by).toLocaleDateString() : t("buyers.promptDispatch")}</strong>
            </div>
          </div>

          <div className="flex gap-2">
            <Link to="/sell" className="flex-1">
              <Button className="w-full bg-emerald-600 hover:bg-emerald-700 text-white">
                {t("buyers.sendProposal")}
              </Button>
            </Link>
            <Button
              variant="outline"
              onClick={() => setContactedBuyerModal(null)}
            >
              {t("common.close")}
            </Button>
          </div>
        </div>
      </Modal>

      {/* Consignment Tracking Modal */}
      <ConsignmentTrackingModal
        isOpen={Boolean(trackingContract)}
        onClose={() => setTrackingContract(null)}
        contract={trackingContract}
        readOnly={true}
      />

      {/* Deal Cancellation Modal */}
      <Modal
        isOpen={Boolean(cancelModalContract)}
        onClose={() => setCancelModalContract(null)}
        title="Cancel Confirmed Deal"
        subtitle={cancelModalContract ? `#${cancelModalContract.id} - ${translateCrop(cancelModalContract.crop_name, t)}` : ""}
        maxWidth="max-w-md"
      >
        {cancelModalContract && (
          <form onSubmit={handleConfirmCancellation} className="space-y-4 text-xs sm:text-sm text-gray-700">
            <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-red-800 space-y-1">
              <p className="font-bold flex items-center gap-1.5">
                <AlertTriangle size={16} className="text-red-600" />
                Are you sure you want to cancel this deal?
              </p>
              <p className="text-xs text-red-700">
                Cancelling will terminate contract #{cancelModalContract.id} with <strong>{cancelModalContract.buyer_name}</strong>.
                Our Deal Recovery protocol will immediately surface eligible backup buyers for <strong>{translateCrop(cancelModalContract.crop_name, t)}</strong>.
              </p>
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">
                Select Cancellation Reason *
              </label>
              <select
                className="w-full text-xs p-2.5 border border-gray-300 rounded-lg bg-white focus:ring-2 focus:ring-emerald-500 focus:outline-hidden"
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
              >
                {CANCELLATION_REASONS.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </div>

            {cancelReason === "Other" && (
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  Specify Reason Details *
                </label>
                <textarea
                  className="w-full text-xs p-2.5 border border-gray-300 rounded-lg bg-white focus:ring-2 focus:ring-emerald-500 focus:outline-hidden"
                  rows={3}
                  value={cancelNotes}
                  onChange={(e) => setCancelNotes(e.target.value)}
                  placeholder="Explain why this deal is being cancelled..."
                  required
                />
              </div>
            )}

            <div className="pt-2 flex items-center justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setCancelModalContract(null)}
              >
                {t("common.cancel")}
              </Button>
              <Button
                type="submit"
                size="sm"
                className="bg-red-600 hover:bg-red-700 text-white"
                disabled={cancellingDeal}
              >
                {cancellingDeal ? "Cancelling Deal..." : "Confirm Cancellation"}
              </Button>
            </div>
          </form>
        )}
      </Modal>

    </div>
  );
}

export default Transactions;