import { useState, useEffect, useRef, useContext } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import {
  Mic,
  TrendingUp,
  Store,
  ShoppingBasket,
  Users,
  ReceiptText,
  ArrowUpRight,
  ShieldCheck,
  MapPin,
  Sparkles,
  Volume2,
  ChevronRight,
  Package,
} from "lucide-react";

import { animateStagger, animateCounter } from "../utils/animations";
import { Card } from "../components/ui/Card";
import { Badge } from "../components/ui/Badge";
import { Button } from "../components/ui/Button";
import { Avatar } from "../components/ui/Avatar";
import { CropImage } from "../components/ui/CropImage";
import { Modal } from "../components/ui/Modal";
import { AuthContext } from "../context/AuthContext";
import { api } from "../services/api";
import {
  translateCrop,
  translateUnit,
  translateGrade,
  translateDistrict,
  translateStatus,
  translateLocation,
  translateMarket,
} from "../utils/translationHelpers";

export function Dashboard() {
  const { t } = useTranslation();
  const { user } = useContext(AuthContext);

  const [isListening, setIsListening] = useState(false);
  const [language, setLanguage] = useState("hi-IN");
  const [voiceStatus, setVoiceStatus] = useState("Ready");
  const [voiceTranscript, setVoiceTranscript] = useState("");
  const [voiceResponse, setVoiceResponse] = useState("");

  // Backend data states
  const [marketPrices, setMarketPrices] = useState([]);
  const [activeLot, setActiveLot] = useState(null);
  const [produceStats, setProduceStats] = useState({ total: 0, available: 0, sold: 0 });
  const [myProduce, setMyProduce] = useState([]);
  const [farmerContracts, setFarmerContracts] = useState([]);
  const [statModal, setStatModal] = useState({ isOpen: false, type: null, title: "", subtitle: "" });
  const [bestOpp, setBestOpp] = useState(null);
  const [loadingData, setLoadingData] = useState(true);

  const scoreRef = useRef(null);
  const cardsContainerRef = useRef(null);
  const actionsRef = useRef(null);

  // Load real backend data
  useEffect(() => {
    const fetchDashboardData = async () => {
      try {
        setLoadingData(true);

        // 1. Fetch Market Prices
        const priceRes = await api.get("/api/market/prices").catch(() => null);
        const prices = priceRes?.prices || [];
        setMarketPrices(prices);

        // 2. Fetch Farmer Produce
        const prodRes = await api.get("/api/produce/my").catch(() => null);
        const produceList = prodRes?.produce || [];
        setMyProduce(produceList);

        // 3. Fetch Farmer Contracts
        const contractsRes = await api.get("/api/contracts/farmer").catch(() => null);
        const contractsList = contractsRes?.contracts || [];
        setFarmerContracts(contractsList);

        // 4. Fetch Farmer Offers (for accepted offers)
        const offersRes = await api.get("/api/offers/my").catch(() => null);
        const offersList = offersRes?.offers || [];

        // 5. Fetch Produce Stats
        const statsRes = await api.get("/api/produce/stats").catch(() => null);
        const totalCount = statsRes?.total ?? produceList.length;
        const availableCount = statsRes?.available ?? produceList.filter((p) => p.status === "available").length;
        const soldCount = statsRes?.sold ?? produceList.filter((p) => p.status === "sold").length;
        const completedDealsCount = Math.max(soldCount, contractsList.length);

        setProduceStats({
          total: totalCount,
          available: availableCount,
          sold: completedDealsCount,
        });

        // 6. Resolve Lower Section Crop / Deal according to strict priority:
        // Priority 1: In Delivery / Dispatched / Active fulfillment
        const inDeliveryDeal = contractsList.find((c) =>
          ["in_delivery", "in_transit", "dispatched", "transport"].includes(c.status?.toLowerCase())
        );

        // Priority 2: Confirmed / Active Deal
        const activeConfirmedDeal = inDeliveryDeal || contractsList.find((c) =>
          ["active", "confirmed", "accepted"].includes(c.status?.toLowerCase())
        ) || (contractsList.length > 0 ? contractsList[0] : null);

        const acceptedOffer = !activeConfirmedDeal ? offersList.find((o) => o.status === "accepted") : null;

        if (inDeliveryDeal) {
          setActiveLot({
            isDeal: true,
            deliveryStatus: "in_delivery",
            dealStatusLabel: "In Delivery",
            crop_name: inDeliveryDeal.crop_name,
            quantity: inDeliveryDeal.quantity,
            unit: inDeliveryDeal.unit,
            quality_grade: inDeliveryDeal.quality_grade,
            status: "In Delivery",
            agreed_price: inDeliveryDeal.agreed_price,
            total_amount: inDeliveryDeal.total_amount,
            buyer_name: inDeliveryDeal.buyer_name,
            location: inDeliveryDeal.delivery_location,
            id: inDeliveryDeal.id,
          });
        } else if (activeConfirmedDeal) {
          setActiveLot({
            isDeal: true,
            deliveryStatus: "confirmed",
            dealStatusLabel: activeConfirmedDeal.status === "completed" ? "Completed Deal" : "Confirmed Deal",
            crop_name: activeConfirmedDeal.crop_name,
            quantity: activeConfirmedDeal.quantity,
            unit: activeConfirmedDeal.unit,
            quality_grade: activeConfirmedDeal.quality_grade,
            status: activeConfirmedDeal.status === "completed" ? "Completed" : "Contract Active",
            agreed_price: activeConfirmedDeal.agreed_price,
            total_amount: activeConfirmedDeal.total_amount,
            buyer_name: activeConfirmedDeal.buyer_name,
            location: activeConfirmedDeal.delivery_location,
            id: activeConfirmedDeal.id,
          });
        } else if (acceptedOffer) {
          setActiveLot({
            isDeal: true,
            deliveryStatus: "confirmed",
            dealStatusLabel: "Confirmed Deal",
            crop_name: acceptedOffer.crop_name,
            quantity: acceptedOffer.quantity,
            unit: acceptedOffer.unit,
            quality_grade: acceptedOffer.quality_grade,
            status: "Offer Accepted",
            agreed_price: acceptedOffer.offer_price,
            buyer_name: acceptedOffer.buyer_name,
            id: acceptedOffer.id,
          });
        } else if (produceList.length > 0) {
          // Priority 3: Most recent farmer crop/listing
          setActiveLot({
            ...produceList[0],
            isDeal: false,
          });
        } else {
          // Priority 4: No deals and no listings
          setActiveLot(null);
        }

        // 7. Fetch Best Opportunities (Open buyer requirements or highest market rate)
        const reqRes = await api.get("/api/buyer/requirements/open").catch(() => null);
        const reqs = reqRes?.requirements || [];
        if (reqs.length > 0) {
          setBestOpp({
            type: "buyer",
            title: reqs[0].buyer_name || "Institutional Procurement Hub",
            crop: reqs[0].crop_name,
            grade: reqs[0].quality_grade || "Grade A",
            price: Number(reqs[0].max_price || 0),
            quantity: Number(reqs[0].quantity),
            unit: reqs[0].unit,
            location: reqs[0].location || "Regional Hub",
            distance_km: reqs[0].distance_km,
            distance_text: reqs[0].distance_text,
            score: 92,
            demand: "High",
            deliveryDate: reqs[0].required_by,
          });
        } else if (prices.length > 0) {
          setBestOpp({
            type: "market",
            title: `${translateMarket(prices[0].market_name, t)} Auction`,
            crop: prices[0].crop_name,
            grade: "Mandi Standard",
            price: Number(prices[0].modal_price),
            quantity: Number(prices[0].arrival_quantity || 100),
            unit: prices[0].arrival_unit || "quintal",
            location: `${prices[0].district || ""}, ${prices[0].state || ""}`,
            score: 88,
            demand: "Active Session",
            deliveryDate: prices[0].price_date,
          });
        }
      } catch (err) {
        console.error("Dashboard data fetch error:", err);
      } finally {
        setLoadingData(false);
      }
    };

    fetchDashboardData();
  }, []);

  const hasAnimatedCardsRef = useRef(false);

  // GSAP entrance and score animation (cards animate ONCE after initial load)
  useEffect(() => {
    if (!loadingData && cardsContainerRef.current && !hasAnimatedCardsRef.current) {
      hasAnimatedCardsRef.current = true;
      const cards = cardsContainerRef.current.querySelectorAll(".dashboard-card");
      animateStagger(cards, {
        delay: 0.1,
        duration: 0.45,
      });
    }

    if (!loadingData && scoreRef.current && bestOpp) {
      animateCounter(scoreRef.current, bestOpp.score || 90, 1.2);
    }
  }, [loadingData, bestOpp]);

  const startVoice = () => {
    const SpeechRecognition =
      window.SpeechRecognition || window.webkitSpeechRecognition;

    if (!SpeechRecognition) {
      alert("Voice recognition is not supported in this browser.");
      return;
    }

    const recognition = new SpeechRecognition();

    recognition.lang = language;
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;

    setVoiceStatus("Listening...");
    setIsListening(true);
    setVoiceTranscript("");
    setVoiceResponse("");

    recognition.onstart = () => {
      setVoiceStatus("Listening...");
    };

    recognition.onspeechstart = () => {
      setVoiceStatus("Processing...");
    };

    recognition.onresult = (event) => {
      const text = event.results[0][0].transcript.toLowerCase();
      setVoiceTranscript(event.results[0][0].transcript);
      setVoiceStatus("Response Ready");

      // Match against real market prices from DB
      let matchedPrice = null;
      for (const p of marketPrices) {
        if (text.includes(p.crop_name.toLowerCase())) {
          matchedPrice = p;
          break;
        }
      }

      let message;
      if (matchedPrice) {
        message = `Today's ${translateCrop(matchedPrice.crop_name, t)} modal price is ₹${Number(matchedPrice.modal_price).toLocaleString()} per ${matchedPrice.arrival_unit || "quintal"} in ${translateMarket(matchedPrice.market_name, t)}.`;
      } else if (marketPrices.length > 0) {
        message = `Available live mandi prices in ${translateMarket(marketPrices[0].market_name, t)}: ${translateCrop(marketPrices[0].crop_name, t)} at ₹${Number(marketPrices[0].modal_price).toLocaleString()}/quintal.`;
      } else {
        message = `I heard: "${event.results[0][0].transcript}". Please ask for Mandi rates of Tomato, Potato, Onion, or Wheat.`;
      }

      setVoiceResponse(message);

      if ("speechSynthesis" in window) {
        const speech = new SpeechSynthesisUtterance(message);
        speech.lang = language;
        window.speechSynthesis.speak(speech);
      }
    };

    recognition.onerror = (e) => {
      setVoiceStatus("Ready");
      setIsListening(false);
      if (e.error !== "no-speech") {
        setVoiceResponse("Could not understand your voice. Please try again.");
      }
    };

    recognition.onend = () => {
      setIsListening(false);
      setTimeout(() => {
        setVoiceStatus((prev) => (prev === "Response Ready" ? prev : "Ready"));
      }, 800);
    };

    try {
      recognition.start();
    } catch (err) {
      console.warn("Speech recognition error:", err);
      setIsListening(false);
      setVoiceStatus("Ready");
    }
  };

  const topMarketPrice = marketPrices[0];

  const availableProduce = myProduce.filter((p) => p.status === "available");
  const soldProduce = myProduce.filter((p) => p.status === "sold");
  const completedDeals = [
    ...farmerContracts.map((c) => ({
      ...c,
      isContract: true,
    })),
    ...soldProduce.map((p) => ({
      ...p,
      isContract: false,
    })),
  ];

  const openStatModal = (type) => {
    let title = "";
    let subtitle = "";
    if (type === "total") {
      title = t("dashboard.totalLotsListed");
      subtitle = `${myProduce.length} ${t("dashboard.noProduceDesc")}`;
    } else if (type === "available") {
      title = t("dashboard.activeAvailableLots");
      subtitle = `${availableProduce.length} ${t("dashboard.activeAvailableLots")}`;
    } else if (type === "sold") {
      title = t("dashboard.completedDealsSold");
      subtitle = `${completedDeals.length} ${t("dashboard.noCompletedDealsDesc")}`;
    }
    setStatModal({ isOpen: true, type, title, subtitle });
  };

  const closeStatModal = () => {
    setStatModal({ isOpen: false, type: null, title: "", subtitle: "" });
  };

  return (
    <div ref={cardsContainerRef} className="space-y-6 sm:space-y-8">
      {/* 1. Dashboard Header Section */}
      <div className="dashboard-card flex flex-col md:flex-row md:items-center md:justify-between gap-4 bg-gradient-to-r from-emerald-900 to-emerald-800 text-white p-5 sm:p-7 rounded-2xl shadow-sm">
        <div className="flex items-center gap-4 sm:gap-5 min-w-0">
          <Link
            to="/profile"
            title="View & Edit Profile Photo"
            className="shrink-0 transition-transform hover:scale-105"
          >
            <Avatar
              src={user?.avatar}
              name={user?.name || "Farmer"}
              role={user?.role || "farmer"}
              size="xl"
              ring
              className="border-2 border-emerald-400/30 shadow-md"
            />
          </Link>

          <div className="space-y-1.5 min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-xs uppercase tracking-wider font-semibold px-2 py-0.5 rounded-full bg-emerald-500/30 text-emerald-200 border border-emerald-400/30">
                KIRAN Live Exchange
              </span>

              <span className="text-xs text-emerald-200">
                {t("dashboard.mandiSession")}
              </span>
            </div>

            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white truncate">
              {t("dashboard.greeting")}, {user?.name || "Farmer"}
            </h1>

            <p className="text-emerald-100/90 text-sm max-w-xl truncate">
              {t("dashboard.subtitle")}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5 sm:gap-3 flex-wrap shrink-0">
          <Link to="/sell?action=new" state={{ newCrop: true }}>
            <Button
              variant="secondary"
              size="sm"
              className="bg-white text-emerald-950 hover:bg-emerald-50 font-bold border border-white shadow-sm"
              icon={ShoppingBasket}
            >
              {t("dashboard.listProduce")}
            </Button>
          </Link>

          {/* View Best Match Button */}
          <Link to="/opportunities">
            <Button
              variant="primary"
              size="sm"
              className="bg-emerald-800 text-white border-2 border-emerald-300/80 hover:bg-emerald-700 hover:border-emerald-200 font-bold shadow-sm"
              icon={TrendingUp}
            >
              {t("dashboard.viewBestMatch")}
            </Button>
          </Link>
        </div>
      </div>

      {/* 2. Quick Actions (Exact Order: 1. Market Prices, 2. Sell Produce, 3. Find Buyers, 4. Transactions) */}
      <div ref={actionsRef} className="dashboard-card space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-base sm:text-lg font-bold text-gray-900">
            {t("dashboard.quickActions")}
          </h2>

          <span className="text-xs text-gray-500 font-medium">
            {t("dashboard.directAccess")}
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          {/* Action 1: Market Prices */}
          <Link
            to="/markets"
            className="bg-white border border-gray-200/90 hover:border-blue-500 hover:shadow-sm rounded-xl p-4 sm:p-5 transition-all text-left group"
          >
            <div className="h-10 w-10 rounded-xl bg-blue-50 text-blue-700 flex items-center justify-center mb-3 group-hover:scale-105 transition-transform">
              <Store size={20} />
            </div>

            <p className="font-semibold text-gray-900 text-sm sm:text-base group-hover:text-blue-700 transition-colors">
              {t("dashboard.marketPrices")}
            </p>

            <p className="text-xs text-gray-500 mt-1">
              {t("dashboard.marketPricesDescription")}
            </p>
          </Link>

          {/* Action 2: Sell Produce (Navigates directly to Sell New Crop) */}
          <Link
            to="/sell?action=new"
            state={{ newCrop: true }}
            className="bg-white border border-gray-200/90 hover:border-emerald-500 hover:shadow-sm rounded-xl p-4 sm:p-5 transition-all text-left group"
          >
            <div className="h-10 w-10 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center mb-3 group-hover:scale-105 transition-transform">
              <ShoppingBasket size={20} />
            </div>

            <p className="font-semibold text-gray-900 text-sm sm:text-base group-hover:text-emerald-700 transition-colors">
              {t("dashboard.sellProduce")}
            </p>

            <p className="text-xs text-gray-500 mt-1">
              {t("dashboard.sellProduceDescription")}
            </p>
          </Link>

          {/* Action 3: Find Buyers */}
          <Link
            to="/buyers"
            className="bg-white border border-gray-200/90 hover:border-purple-500 hover:shadow-sm rounded-xl p-4 sm:p-5 transition-all text-left group"
          >
            <div className="h-10 w-10 rounded-xl bg-purple-50 text-purple-700 flex items-center justify-center mb-3 group-hover:scale-105 transition-transform">
              <Users size={20} />
            </div>

            <p className="font-semibold text-gray-900 text-sm sm:text-base group-hover:text-purple-700 transition-colors">
              {t("dashboard.findBuyers")}
            </p>

            <p className="text-xs text-gray-500 mt-1">
              {t("dashboard.findBuyersDescription")}
            </p>
          </Link>

          {/* Action 4: Transactions */}
          <Link
            to="/transactions"
            className="bg-white border border-gray-200/90 hover:border-amber-500 hover:shadow-sm rounded-xl p-4 sm:p-5 transition-all text-left group"
          >
            <div className="h-10 w-10 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center mb-3 group-hover:scale-105 transition-transform">
              <ReceiptText size={20} />
            </div>

            <p className="font-semibold text-gray-900 text-sm sm:text-base group-hover:text-amber-700 transition-colors">
              {t("dashboard.transactions")}
            </p>

            <p className="text-xs text-gray-500 mt-1">
              {t("dashboard.transactionsDescription")}
            </p>
          </Link>
        </div>
      </div>

      {/* Produce Statistics Summary Bar */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card
          onClick={() => openStatModal("total")}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => e.key === "Enter" && openStatModal("total")}
          className="p-4 border-gray-200/90 hover:border-gray-400 hover:shadow-xs transition-all cursor-pointer flex items-center justify-between group"
        >
          <div>
            <p className="text-xs font-semibold text-gray-500 uppercase tracking-wider group-hover:text-gray-700 transition-colors">
              {t("dashboard.totalLotsListed")}
            </p>
            <h3 className="text-2xl font-bold text-gray-900 mt-0.5">
              {myProduce.length || produceStats.total}
            </h3>
          </div>
          <div className="h-10 w-10 rounded-xl bg-gray-100 text-gray-700 flex items-center justify-center group-hover:scale-105 transition-transform">
            <Package size={20} />
          </div>
        </Card>

        <Card
          onClick={() => openStatModal("available")}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => e.key === "Enter" && openStatModal("available")}
          className="p-4 border-gray-200/90 hover:border-emerald-400 hover:shadow-xs transition-all cursor-pointer flex items-center justify-between group"
        >
          <div>
            <p className="text-xs font-semibold text-gray-500 uppercase tracking-wider group-hover:text-emerald-700 transition-colors">
              {t("dashboard.activeAvailableLots")}
            </p>
            <h3 className="text-2xl font-bold text-emerald-600 mt-0.5">
              {availableProduce.length || produceStats.available}
            </h3>
          </div>
          <div className="h-10 w-10 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center group-hover:scale-105 transition-transform">
            <ShoppingBasket size={20} />
          </div>
        </Card>

        <Card
          onClick={() => openStatModal("sold")}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => e.key === "Enter" && openStatModal("sold")}
          className="p-4 border-gray-200/90 hover:border-blue-400 hover:shadow-xs transition-all cursor-pointer flex items-center justify-between group"
        >
          <div>
            <p className="text-xs font-semibold text-gray-500 uppercase tracking-wider group-hover:text-blue-700 transition-colors">
              {t("dashboard.completedDealsSold")}
            </p>
            <h3 className="text-2xl font-bold text-blue-600 mt-0.5">
              {completedDeals.length}
            </h3>
          </div>
          <div className="h-10 w-10 rounded-xl bg-blue-50 text-blue-700 flex items-center justify-center group-hover:scale-105 transition-transform">
            <ReceiptText size={20} />
          </div>
        </Card>
      </div>

      {/* Grid container */}
      <div className="space-y-6">
        {/* Market Intelligence & Farmer Produce */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5 sm:gap-6">
          {/* Today's Market Price Card */}
          <Card className="dashboard-card border-gray-200/90 hover:border-emerald-300">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <CropImage
                  crop={topMarketPrice?.crop_name || "Tomato"}
                  size="card"
                  className="rounded-xl shadow-xs shrink-0 border border-gray-200"
                />
                <div>
                  <p className="text-xs font-semibold text-gray-500 uppercase tracking-wider">
                    {t("dashboard.liveMandiBenchmark")}
                  </p>

                  <h3 className="text-lg font-bold text-gray-900 mt-0.5">
                    {topMarketPrice
                      ? `${translateCrop(topMarketPrice.crop_name, t)} (${translateMarket(topMarketPrice.market_name, t)})`
                      : t("dashboard.todayTomatoPrice")}
                  </h3>
                </div>
              </div>

              <Badge variant="emerald" dot className="shrink-0">
                {topMarketPrice?.district ? translateDistrict(topMarketPrice.district, t) : "Live Feed"}
              </Badge>
            </div>

            <div className="mt-4 flex items-baseline gap-2">
              <span className="text-3xl sm:text-4xl font-extrabold text-gray-900 tracking-tight">
                {topMarketPrice
                  ? `₹${Number(topMarketPrice.modal_price).toLocaleString()}`
                  : "₹2,750"}
              </span>

              <span className="text-sm font-medium text-gray-500">
                / {translateUnit(topMarketPrice?.arrival_unit || "quintal", t)}
              </span>
            </div>

            <div className="mt-4 pt-4 border-t border-gray-100 grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs">
              <div>
                <span className="text-gray-400 block">
                  {t("dashboard.minPrice")}
                </span>
                <span className="font-semibold text-gray-700">
                  {topMarketPrice?.min_price
                    ? `₹${Number(topMarketPrice.min_price).toLocaleString()}/q`
                    : "—"}
                </span>
              </div>

              <div>
                <span className="text-gray-400 block">
                  {t("dashboard.maxPrice")}
                </span>
                <span className="font-semibold text-gray-700">
                  {topMarketPrice?.max_price
                    ? `₹${Number(topMarketPrice.max_price).toLocaleString()}/q`
                    : "—"}
                </span>
              </div>

              <div>
                <span className="text-gray-400 block">
                  {t("dashboard.arrivalVolume")}
                </span>
                <span className="font-semibold text-gray-700">
                  {topMarketPrice?.arrival_quantity
                    ? `${Number(topMarketPrice.arrival_quantity)} ${translateUnit(topMarketPrice.arrival_unit || "q", t)}`
                    : "Active"}
                </span>
              </div>
            </div>
          </Card>

          {/* Your Produce Lot Card */}
          <Card className="dashboard-card border-gray-200/90 hover:border-emerald-300">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                {activeLot?.crop_name && (
                  <CropImage
                    crop={activeLot.crop_name}
                    size="card"
                    className="rounded-xl shadow-xs shrink-0 border border-gray-200"
                  />
                )}
                <div>
                  <p className="text-xs font-semibold text-gray-500 uppercase tracking-wider">
                    {activeLot?.isDeal
                      ? (activeLot?.deliveryStatus === "in_delivery" ? t("dashboard.activeDispatchDeal") : t("dashboard.confirmedDeal"))
                      : t("dashboard.activeFarmLot")}
                  </p>

                  <h3 className="text-lg font-bold text-gray-900 mt-0.5">
                    {activeLot ? `${translateCrop(activeLot.crop_name, t)} Lot` : t("dashboard.activeFarmLot")}
                  </h3>
                </div>
              </div>

              {activeLot ? (
                <Badge
                  variant={activeLot.isDeal ? (activeLot.deliveryStatus === "in_delivery" ? "purple" : "emerald") : "green"}
                  className="shrink-0 capitalize"
                >
                  {translateStatus(activeLot.dealStatusLabel || activeLot.status, t)}
                </Badge>
              ) : (
                <Badge variant="gray" className="shrink-0">{t("dashboard.noActiveLot")}</Badge>
              )}
            </div>

            <div className="mt-4 flex items-baseline gap-2">
              <span className="text-3xl sm:text-4xl font-extrabold text-emerald-700 tracking-tight">
                {activeLot
                  ? `${activeLot.quantity} ${translateUnit(activeLot.unit, t)}`
                  : "0 kg"}
              </span>

              {activeLot && activeLot.unit === "kg" && (
                <span className="text-sm font-medium text-gray-500">
                  ({(Number(activeLot.quantity) / 100).toFixed(1)} {t("dashboard.quintals")})
                </span>
              )}

              {activeLot?.agreed_price && (
                <span className="text-xs sm:text-sm font-semibold text-emerald-800 ml-auto bg-emerald-50 px-2.5 py-1 rounded-lg border border-emerald-200">
                  ₹{Number(activeLot.agreed_price).toLocaleString()} / {translateUnit(activeLot.unit, t)}
                </span>
              )}
            </div>

            <div className="mt-4 pt-4 border-t border-gray-100 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2 font-medium text-gray-700 flex-wrap">
                {activeLot?.crop_name ? (
                  <>
                    <CropImage crop={activeLot.crop_name} size="xs" className="rounded shrink-0" />
                    <span className="font-semibold text-gray-900">{translateCrop(activeLot.crop_name, t)}</span>
                  </>
                ) : (
                  <span>{t("dashboard.listYourHarvest")}</span>
                )}
                {activeLot?.quality_grade && (
                  <>
                    <span className="text-gray-300">•</span>
                    <span className="text-emerald-700 font-semibold bg-emerald-50 px-2 py-0.5 rounded">
                      {translateGrade(activeLot.quality_grade, t)}
                    </span>
                  </>
                )}
                {activeLot?.buyer_name && (
                  <>
                    <span className="text-gray-300">•</span>
                    <span className="text-gray-600">
                      Buyer: <strong className="text-gray-900">{activeLot.buyer_name}</strong>
                    </span>
                  </>
                )}
              </div>

              {activeLot?.isDeal ? (
                <Link
                  to="/transactions"
                  className="text-emerald-600 hover:text-emerald-700 font-semibold flex items-center gap-0.5 hover:underline"
                >
                  {t("dashboard.viewDealDetails")}
                  <ChevronRight size={14} />
                </Link>
              ) : (
                <Link
                  to="/sell?action=new"
                  state={{ newCrop: true }}
                  className="text-emerald-600 hover:text-emerald-700 font-semibold flex items-center gap-0.5 hover:underline"
                >
                  {activeLot ? t("dashboard.updateLot") : t("dashboard.listHarvestBtn")}
                  <ChevronRight size={14} />
                </Link>
              )}
            </div>
          </Card>
        </div>

        {/* Best Selling Opportunity */}
        {bestOpp && (
          <div className="dashboard-card">
            <Link
              to="/opportunities"
              className="block group bg-gradient-to-br from-emerald-50/70 via-white to-white border-2 border-emerald-500/70 hover:border-emerald-600 rounded-2xl p-5 sm:p-7 shadow-xs hover:shadow-md transition-all duration-200"
            >
              <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-5">
                <div className="flex items-start gap-4">
                  <CropImage
                    crop={bestOpp.crop}
                    size="lot"
                    className="rounded-2xl shadow-sm shrink-0 border border-emerald-200 hidden sm:block"
                  />
                  <div className="space-y-2">
                    <div className="flex items-center gap-2">
                      <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-800 bg-emerald-100 px-2.5 py-0.5 rounded-full">
                        <Sparkles size={12} className="text-emerald-600" />
                        {t("dashboard.bestOpportunity")}
                      </span>

                      <span className="text-xs text-gray-500 hidden sm:inline">
                        {t("dashboard.maximizedNetRealization")}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-baseline gap-3">
                      <h2 className="text-2xl sm:text-3xl font-bold text-gray-900">
                        {bestOpp.title}
                      </h2>

                      <span className="text-xs sm:text-sm text-gray-500 flex items-center gap-1">
                        <MapPin size={14} className="text-gray-400" />
                        {translateLocation(bestOpp.location, t)}
                      </span>

                      {bestOpp.type === "buyer" && (
                        <span className="text-xs font-semibold text-emerald-800 bg-emerald-100/70 px-2 py-0.5 rounded">
                          {bestOpp.distance_text || (bestOpp.distance_km != null ? `📍 ~${bestOpp.distance_km} km away` : "📍 Distance unavailable")}
                        </span>
                      )}
                    </div>

                    <div className="flex items-baseline gap-2">
                      <span className="text-3xl sm:text-4xl font-extrabold text-emerald-700">
                        ₹{bestOpp.price.toLocaleString()}
                      </span>

                      <span className="text-sm font-medium text-gray-500">
                        / {bestOpp.unit || "quintal"}
                      </span>

                      {bestOpp.price && bestOpp.quantity && (
                        <span className="text-xs font-semibold text-emerald-700 bg-emerald-100/70 px-2 py-0.5 rounded ml-1">
                          Est. Payout: ₹{(bestOpp.price * (bestOpp.unit === "quintal" ? bestOpp.quantity : bestOpp.quantity / 100)).toLocaleString()}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Opportunity Details */}
                <div className="flex items-center gap-4 sm:gap-6 bg-white p-4 rounded-xl border border-emerald-200 shadow-2xs">
                  <div className="text-right">
                    <div className="flex items-baseline justify-end gap-1">
                      <span
                        ref={scoreRef}
                        className="text-3xl sm:text-4xl font-black text-emerald-600"
                      >
                        {bestOpp.score}
                      </span>

                      <span className="text-sm font-bold text-gray-400">
                        /100
                      </span>
                    </div>

                    <p className="text-xs font-semibold text-gray-700 uppercase tracking-wide">
                      {t("dashboard.opportunityScore")}
                    </p>
                  </div>

                  <div className="h-10 w-px bg-gray-200 hidden sm:block" />

                  <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-xs">
                    <div>
                      <span className="text-gray-400 block">{t("common.crop", "Crop")}</span>
                      <div className="flex items-center gap-1.5 mt-0.5">
                        <CropImage crop={bestOpp.crop} size="xs" className="rounded shrink-0" />
                        <span className="font-bold text-gray-900">{translateCrop(bestOpp.crop, t)}</span>
                      </div>
                    </div>

                    <div>
                      <span className="text-gray-400 block">{t("common.grade", "Grade")}</span>
                      <span className="font-bold text-emerald-700">{translateGrade(bestOpp.grade, t)}</span>
                    </div>

                    <div>
                      <span className="text-gray-400 block">{t("common.quantity", "Volume")}</span>
                      <span className="font-bold text-gray-800">{bestOpp.quantity} {translateUnit(bestOpp.unit, t)}</span>
                    </div>

                    <div>
                      <span className="text-gray-400 block">Delivery</span>
                      <span className="font-bold text-gray-800">
                        {bestOpp.deliveryDate ? String(bestOpp.deliveryDate).split("T")[0] : "Prompt"}
                      </span>
                    </div>
                  </div>

                  <div className="p-2 rounded-lg bg-emerald-50 text-emerald-600 group-hover:translate-x-1 transition-transform">
                    <ArrowUpRight size={22} />
                  </div>
                </div>
              </div>

              <p className="text-[11px] text-gray-400 mt-3 pt-3 border-t border-emerald-100 flex items-center gap-1.5">
                <ShieldCheck size={13} className="text-emerald-600" />
                {t("dashboard.opportunityDisclaimer")}
              </p>
            </Link>
          </div>
        )}

        {/* Multilingual Voice Assistant */}
        <Card className="dashboard-card border-gray-200/90 overflow-hidden">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-emerald-800 bg-emerald-100 px-2 py-0.5 rounded-full flex items-center gap-1">
                  🎙 {t("dashboard.voiceAssistant")}
                </span>

                <span
                  className={`text-xs font-semibold px-2 py-0.5 rounded-full transition-colors ${
                    voiceStatus === "Listening..."
                      ? "bg-red-100 text-red-700 animate-pulse"
                      : voiceStatus === "Processing..."
                      ? "bg-blue-100 text-blue-700"
                      : voiceStatus === "Response Ready"
                      ? "bg-emerald-100 text-emerald-700"
                      : "bg-gray-100 text-gray-600"
                  }`}
                >
                  {t("dashboard.status")}: {voiceStatus}
                </span>
              </div>

              <h3 className="text-lg font-bold text-gray-900">
                {t("dashboard.multilingualSpeech")}
              </h3>

              <p className="text-xs sm:text-sm text-gray-500">
                {t("dashboard.voiceDescription")}
              </p>
            </div>

            {/* Language Selector */}
            <div className="flex items-center gap-3">
              <div className="flex items-center gap-1.5 bg-gray-50 border border-gray-200 rounded-lg p-1">
                <button
                  type="button"
                  onClick={() => setLanguage("hi-IN")}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors ${
                    language === "hi-IN"
                      ? "bg-white text-emerald-700 shadow-2xs font-semibold"
                      : "text-gray-600 hover:text-gray-900"
                  }`}
                >
                  हिंदी (Hindi)
                </button>

                <button
                  type="button"
                  onClick={() => setLanguage("en-IN")}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors ${
                    language === "en-IN"
                      ? "bg-white text-emerald-700 shadow-2xs font-semibold"
                      : "text-gray-600 hover:text-gray-900"
                  }`}
                >
                  English
                </button>
              </div>

              <button
                type="button"
                onClick={startVoice}
                aria-label={
                  isListening
                    ? "Listening active"
                    : "Start voice assistant"
                }
                className={`relative p-3.5 rounded-full text-white transition-all shadow-sm active:scale-95 cursor-pointer ${
                  isListening
                    ? "bg-red-600 hover:bg-red-700 ring-4 ring-red-200 animate-pulse"
                    : "bg-emerald-600 hover:bg-emerald-700"
                }`}
              >
                <Mic size={20} />

                {isListening && (
                  <span className="absolute -top-1 -right-1 flex h-3 w-3">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-75"></span>
                    <span className="relative inline-flex rounded-full h-3 w-3 bg-red-500"></span>
                  </span>
                )}
              </button>
            </div>
          </div>

          {/* Voice Output */}
          {(voiceTranscript || voiceResponse || isListening) && (
            <div className="mt-4 pt-4 border-t border-gray-100 bg-gray-50/60 rounded-xl p-3.5 text-xs sm:text-sm space-y-2">
              {voiceTranscript && (
                <div className="flex items-start gap-2 text-gray-600">
                  <span className="font-semibold text-gray-800">
                    {t("dashboard.youAsked")}:
                  </span>

                  <span className="italic">
                    "{voiceTranscript}"
                  </span>
                </div>
              )}

              {voiceResponse && (
                <div className="flex items-start gap-2 text-emerald-800 bg-emerald-50/80 p-2.5 rounded-lg border border-emerald-200/60">
                  <Volume2
                    size={16}
                    className="text-emerald-600 flex-shrink-0 mt-0.5"
                  />

                  <span className="font-medium">
                    {voiceResponse}
                  </span>
                </div>
              )}

              {isListening && (
                <div className="flex items-center gap-2 text-red-600 font-medium">
                  <span className="h-2 w-2 rounded-full bg-red-500 animate-ping"></span>
                  {t("dashboard.speakCropName")}
                </div>
              )}
            </div>
          )}
        </Card>
      </div>

      {/* Stat Cards Detail Modal */}
      <Modal
        isOpen={statModal.isOpen}
        onClose={closeStatModal}
        title={statModal.title}
        subtitle={statModal.subtitle}
        maxWidth="max-w-2xl"
      >
        <div className="space-y-4">
          {/* Total Lots or Active Available Lots */}
          {(statModal.type === "total" || statModal.type === "available") && (
            <>
              {((statModal.type === "total" ? myProduce : availableProduce).length === 0) ? (
                <div className="text-center py-10 px-4 bg-gray-50 rounded-xl border border-dashed border-gray-200">
                  <Package className="mx-auto h-12 w-12 text-gray-400" />
                  <h4 className="mt-3 text-sm font-semibold text-gray-900">
                    {statModal.type === "total" ? t("dashboard.noProduceListings") : t("dashboard.activeAvailableLots")}
                  </h4>
                  <p className="mt-1 text-xs text-gray-500 max-w-sm mx-auto">
                    {statModal.type === "total"
                      ? t("dashboard.noProduceDesc")
                      : t("dashboard.noProduceDesc")}
                  </p>
                  <div className="mt-4">
                    <Link
                      to="/sell?action=new"
                      state={{ newCrop: true }}
                      onClick={closeStatModal}
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 transition-colors shadow-2xs"
                    >
                      <ShoppingBasket size={14} />
                      {t("dashboard.listNewProduce")}
                    </Link>
                  </div>
                </div>
              ) : (
                <div className="space-y-3">
                  {(statModal.type === "total" ? myProduce : availableProduce).map((item, idx) => {
                    const statusVariant =
                      item.status === "available" ? "emerald" :
                      item.status === "sold" ? "blue" :
                      item.status === "in_negotiation" ? "amber" : "neutral";

                    return (
                      <div
                        key={item.id || idx}
                        className="bg-white border border-gray-200/90 hover:border-gray-300 rounded-xl p-4 transition-all shadow-2xs"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex items-center gap-3">
                            <CropImage
                              crop={item.crop_name}
                              size="card"
                              className="rounded-lg shadow-2xs shrink-0 border border-gray-100"
                            />
                            <div>
                              <h4 className="font-bold text-gray-900 text-base">
                                {translateCrop(item.crop_name, t)}
                              </h4>
                              <p className="text-xs text-gray-500 flex items-center gap-1.5 mt-0.5">
                                <MapPin size={12} className="text-gray-400" />
                                {item.location || t("navbar.primary_farmgate")}
                              </p>
                            </div>
                          </div>

                          <Badge variant={statusVariant} size="xs" dot className="capitalize shrink-0">
                            {translateStatus(item.status || "available", t)}
                          </Badge>
                        </div>

                        <div className="mt-3.5 pt-3 border-t border-gray-100 grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-xs">
                          <div>
                            <span className="text-gray-500 block">{t("common.quantity")}</span>
                            <span className="font-semibold text-gray-900">
                              {item.quantity} {translateUnit(item.unit || "kg", t)}
                            </span>
                          </div>
                          <div>
                            <span className="text-gray-500 block">{t("common.grade")}</span>
                            <span className="font-semibold text-emerald-700">
                              {translateGrade(item.quality_grade || "Grade A", t)}
                            </span>
                          </div>
                          <div>
                            <span className="text-gray-500 block">{t("common.date")}</span>
                            <span className="font-medium text-gray-800">
                              {item.created_at ? new Date(item.created_at).toLocaleDateString() : "Recently"}
                            </span>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          )}

          {/* Completed Deals / Sold Modal Content */}
          {statModal.type === "sold" && (
            <>
              {completedDeals.length === 0 ? (
                <div className="text-center py-10 px-4 bg-gray-50 rounded-xl border border-dashed border-gray-200">
                  <ReceiptText className="mx-auto h-12 w-12 text-gray-400" />
                  <h4 className="mt-3 text-sm font-semibold text-gray-900">
                    {t("dashboard.noCompletedDeals")}
                  </h4>
                  <p className="mt-1 text-xs text-gray-500 max-w-sm mx-auto">
                    {t("dashboard.noCompletedDealsDesc")}
                  </p>
                  <div className="mt-4">
                    <Link
                      to="/opportunities"
                      onClick={closeStatModal}
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 transition-colors shadow-2xs"
                    >
                      <TrendingUp size={14} />
                      {t("dashboard.findBuyersOpp")}
                    </Link>
                  </div>
                </div>
              ) : (
                <div className="space-y-3">
                  {completedDeals.map((deal, idx) => {
                    const statusVal = deal.status?.toLowerCase() || "completed";
                    const isDelivery = ["in_delivery", "in_transit", "dispatched"].includes(statusVal);
                    const isConfirmed = ["active", "confirmed", "accepted"].includes(statusVal);

                    const statusVariant = isDelivery ? "purple" : isConfirmed ? "emerald" : "blue";
                    const statusLabel = isDelivery ? t("dashboard.inTransitDelivery") : isConfirmed ? t("dashboard.dealConfirmed") : translateStatus(statusVal, t);

                    return (
                      <div
                        key={deal.id || idx}
                        className="bg-white border border-gray-200/90 hover:border-gray-300 rounded-xl p-4 transition-all shadow-2xs"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex items-center gap-3">
                            <CropImage
                              crop={deal.crop_name}
                              size="card"
                              className="rounded-lg shadow-2xs shrink-0 border border-gray-100"
                            />
                            <div>
                              <div className="flex items-center gap-2">
                                <h4 className="font-bold text-gray-900 text-base">
                                  {translateCrop(deal.crop_name, t)}
                                </h4>
                                {deal.quality_grade && (
                                  <span className="text-[11px] font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                                    {translateGrade(deal.quality_grade, t)}
                                  </span>
                                )}
                              </div>
                              <p className="text-xs text-gray-600 mt-0.5">
                                Buyer: <strong className="text-gray-900">{deal.buyer_name || (deal.isContract ? "Verified Enterprise Buyer" : "Private Buyer")}</strong>
                              </p>
                            </div>
                          </div>

                          <Badge variant={statusVariant} size="xs" dot className="capitalize shrink-0">
                            {statusLabel}
                          </Badge>
                        </div>

                        <div className="mt-3.5 pt-3 border-t border-gray-100 grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
                          <div>
                            <span className="text-gray-500 block">{t("common.quantity")}</span>
                            <span className="font-semibold text-gray-900">
                              {deal.quantity} {translateUnit(deal.unit || "kg", t)}
                            </span>
                          </div>
                          <div>
                            <span className="text-gray-500 block">{t("dashboard.agreedPrice")}</span>
                            <span className="font-semibold text-emerald-700">
                              ₹{Number(deal.agreed_price || deal.expected_price || 0).toLocaleString()} / {translateUnit(deal.unit || "kg", t)}
                            </span>
                          </div>
                          <div>
                            <span className="text-gray-500 block">{t("dashboard.totalValue")}</span>
                            <span className="font-bold text-gray-900">
                              ₹{Number(deal.total_amount || (deal.agreed_price ? deal.agreed_price * deal.quantity : 0)).toLocaleString()}
                            </span>
                          </div>
                          <div>
                            <span className="text-gray-500 block">{t("dashboard.deliveryRequired")}</span>
                            <span className="font-medium text-gray-700 truncate block" title={deal.delivery_location || "Mandi Gate"}>
                              {deal.required_by ? new Date(deal.required_by).toLocaleDateString() : deal.delivery_location || "Standard Delivery"}
                            </span>
                          </div>
                        </div>

                        <div className="mt-3 pt-2.5 border-t border-gray-50 flex items-center justify-between text-xs">
                          <span className="text-gray-400">
                            Ref #{deal.id ? `DEAL-${deal.id}` : `TX-${idx + 1}`}
                          </span>
                          <Link
                            to="/transactions"
                            onClick={closeStatModal}
                            className="text-emerald-600 hover:text-emerald-700 font-semibold inline-flex items-center gap-1 hover:underline"
                          >
                            {t("dashboard.viewContractPayment")}
                            <ArrowUpRight size={13} />
                          </Link>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          )}

          {/* Modal Footer */}
          <div className="pt-3 border-t border-gray-100 flex items-center justify-between">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={closeStatModal}
              className="text-gray-600 border-gray-300 hover:bg-gray-100"
            >
              {t("common.close")}
            </Button>

            {statModal.type === "sold" ? (
              <Link to="/transactions" onClick={closeStatModal}>
                <Button
                  variant="primary"
                  size="sm"
                  className="bg-emerald-600 hover:bg-emerald-700 text-white"
                  icon={ReceiptText}
                >
                  {t("dashboard.goToTransactions")}
                </Button>
              </Link>
            ) : (
              <Link to="/sell?action=new" state={{ newCrop: true }} onClick={closeStatModal}>
                <Button
                  variant="primary"
                  size="sm"
                  className="bg-emerald-600 hover:bg-emerald-700 text-white"
                  icon={ShoppingBasket}
                >
                  {t("dashboard.listProduceLot")}
                </Button>
              </Link>
            )}
          </div>
        </div>
      </Modal>
    </div>
  );
}

export default Dashboard;