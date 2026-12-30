
import { useState, useMemo, useRef, useEffect } from "react";
import { useTranslation } from "react-i18next";
import {
  Search,
  Info,
  RefreshCw,
  CheckCircle2,
  TrendingUp,
  Calendar,
} from "lucide-react";

import { Card, CardHeader } from "../components/ui/Card";
import { Badge } from "../components/ui/Badge";
import { Button } from "../components/ui/Button";
import { Input } from "../components/ui/Input";
import { Select } from "../components/ui/Select";
import { EmptyState } from "../components/ui/EmptyState";
import { LoadingState } from "../components/ui/LoadingState";
import { CropImage } from "../components/ui/CropImage";
import { animateStagger } from "../utils/animations";
import { translateCrop, translateDistrict, translateState, translateMarket } from "../utils/translationHelpers";

import PriceTrend from "../components/PriceTrend";


const allMandiData = [
  {
    id: 1,
    commodity: "Onion",
    market: "Lasalgaon APMC",
    state: "Maharashtra",
    minPrice: 1600,
    maxPrice: 2100,
    modalPrice: 1850,
    arrival: "850 Tonnes",
    distance: 35,
    transportCost: 180,
    storageCost: 60,
    trend: "+4%",
    isUp: true,
  },
];

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL;

// Today's date in IST (Asia/Kolkata)
const getTodayIST = () => {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
};

// Formats YYYY-MM-DD to "23 Sep 2026"
const formatDisplayDate = (isoDate) => {
  if (!isoDate) return "";
  const parts = String(isoDate).split("-");
  if (parts.length !== 3) return isoDate;
  const [year, month, day] = parts;
  const monthNames = [
    "Jan", "Feb", "Mar", "Apr", "May", "Jun",
    "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
  ];
  const mIndex = parseInt(month, 10) - 1;
  return `${parseInt(day, 10)} ${monthNames[mIndex] || month} ${year}`;
};

// Formats database fetched_at timestamp into { date: "YYYY-MM-DD", time: "HH:mm" } in IST
const formatLastUpdated = (timestamp) => {
  if (!timestamp) return { date: "—", time: "" };
  try {
    const d = new Date(timestamp);
    if (isNaN(d.getTime())) return { date: "—", time: "" };

    const dateStr = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Kolkata",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(d);

    const timeStr = new Intl.DateTimeFormat("en-GB", {
      timeZone: "Asia/Kolkata",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).format(d);

    return { date: dateStr, time: timeStr };
  } catch {
    return { date: "—", time: "" };
  }
};

export function MarketIntelligence() {
  const { t } = useTranslation();
  const [searchQuery, setSearchQuery] = useState("");
  const [cropFilter, setCropFilter] = useState("All");
  const [marketFilter, setMarketFilter] = useState("All");
  const [sortBy, setSortBy] = useState("modalPriceDesc");
  const [quantity, setQuantity] = useState(8); // quintals
  const [isLoading, setIsLoading] = useState(false);
  const [apiData, setApiData] = useState([]);
  const [selectedState, setSelectedState] = useState("Maharashtra");
  const [districts, setDistricts] = useState([]);
  const [selectedDistrict, setSelectedDistrict] = useState("");
  const [markets, setMarkets] = useState([]);
  const [selectedMarket, setSelectedMarket] = useState("");
  const [dataDate, setDataDate] = useState("");
  const [selectedDate, setSelectedDate] = useState("");
  const [isUserDateSelected, setIsUserDateSelected] = useState(false);
  const [userSelectedDate, setUserSelectedDate] = useState("");
  const [refreshTick, setRefreshTick] = useState(0);
  const [lastUpdated, setLastUpdated] = useState(null);
  const [selectedTrendRow, setSelectedTrendRow] = useState(null);

  const containerRef = useRef(null);

  useEffect(() => {
    if (containerRef.current) {
      animateStagger(
        containerRef.current.querySelectorAll(".stagger-box"),
        {
          delay: 0.05,
        }
      );
    }
  }, []);

  useEffect(() => {
    let isCancelled = false;

    const fetchMarketData = async () => {
      setIsLoading(true);
      try {
        let url =
          `${API_BASE_URL}/price?state=${encodeURIComponent(selectedState)}`;

        if (selectedDistrict) {
          url += `&district=${encodeURIComponent(selectedDistrict)}`;
        }

        if (selectedMarket) {
          url += `&market=${encodeURIComponent(selectedMarket)}`;
        }

        // Include date parameter ONLY if the user explicitly picked a date
        if (isUserDateSelected && userSelectedDate) {
          url += `&date=${encodeURIComponent(userSelectedDate)}`;
        }

        const response = await fetch(url);

        if (!response.ok) {
          throw new Error("Failed to fetch market data");
        }

        const data = await response.json();

        if (isCancelled) return;

        setApiData(data.records || []);
        setLastUpdated(data.lastUpdated || null);

        const effectiveDate = data.selectedDate || data.records?.[0]?.arrival_date || "";
        setDataDate(effectiveDate);

        // Update picker display WITHOUT re-triggering this fetch effect
        if (!isUserDateSelected) {
          setSelectedDate(effectiveDate);
        }
      } catch (error) {
        if (!isCancelled) {
          console.error("Market API Error =", error);
          setApiData([]);
        }
      } finally {
        if (!isCancelled) {
          setIsLoading(false);
        }
      }
    };

    fetchMarketData();

    return () => {
      isCancelled = true;
    };
  }, [selectedState, selectedDistrict, selectedMarket, userSelectedDate, isUserDateSelected, refreshTick]);


  useEffect(() => {
    let isCancelled = false;
    const fetchDistricts = async () => {
      try {
        const stateName = selectedState
          .toLowerCase()
          .replace(/\s+/g, "-");

        const response = await fetch(
          `https://aniket-thapa.github.io/india-pincode-api/states/${stateName}.json`
        );

        if (!response.ok) {
          throw new Error("Failed to fetch districts");
        }

        const data = await response.json();

        if (!isCancelled) {
          setDistricts(data.districts || []);
        }
      } catch (error) {
        console.error("District API Error =", error);
        if (!isCancelled) {
          setDistricts([]);
        }
      }
    };

    fetchDistricts();
    return () => {
      isCancelled = true;
    };
  }, [selectedState]);

  useEffect(() => {
    const fetchMarkets = async () => {
      if (!selectedDistrict) {
        setMarkets([]);
        setSelectedMarket("");
        return;
      }

      try {
        const response = await fetch(
          `${API_BASE_URL}/price/markets?state=${encodeURIComponent(
            selectedState
          )}&district=${encodeURIComponent(selectedDistrict)}`
        );

        if (!response.ok) {
          throw new Error("Failed to fetch markets");
        }

        const data = await response.json();

        console.log("MARKETS =", data.markets);

        setMarkets(data.markets || []);
        setSelectedMarket("");
      } catch (error) {
        console.error("Market API Error =", error);
        setMarkets([]);
        setSelectedMarket("");
      }
    };

    fetchMarkets();
  }, [selectedState, selectedDistrict]);

  const handleDateChange = (e) => {
    const newDate = e.target.value;
    if (!newDate) {
      setIsUserDateSelected(false);
      setUserSelectedDate("");
      setSelectedDate("");
    } else {
      setIsUserDateSelected(true);
      setUserSelectedDate(newDate);
      setSelectedDate(newDate);
    }
  };

  const handleStateChange = (e) => {
    setSelectedState(e.target.value);
    setSelectedDistrict("");
    setSelectedMarket("");
    setIsUserDateSelected(false);
    setUserSelectedDate("");
    setSelectedDate("");
  };

  const handleRefresh = () => {
    setIsUserDateSelected(false);
    setUserSelectedDate("");
    setSelectedDate("");
    setRefreshTick((n) => n + 1);
  };

  // Filtered and sorted real API data
  const filteredData = useMemo(() => {
    return apiData
      .map((item) => ({
        id: `${item.state || ""}|${item.district || ""}|${item.market || ""}|${item.commodity || ""}|${item.variety || ""}|${item.grade || ""}|${item.arrival_date || ""}`,

        state: item.state,
        district: item.district,
        market: item.market,
        commodity: item.commodity,
        variety: item.variety,
        grade: item.grade,
        arrivalDate: item.arrival_date,
        fetchedAt: item.fetched_at,

        minPrice: Number(item.min_price),
        maxPrice: Number(item.max_price),
        modalPrice: Number(item.modal_price),

        // These will be connected later
        distance: null,
        transportCost: null,
        storageCost: null,
        trend: null,
      }))
      .filter((item) => {
        const q = searchQuery.toLowerCase();
        const matchesSearch =
          !q ||
          item.market?.toLowerCase().includes(q) ||
          translateMarket(item.market, t).toLowerCase().includes(q) ||
          item.commodity?.toLowerCase().includes(q) ||
          translateCrop(item.commodity, t).toLowerCase().includes(q) ||
          item.state?.toLowerCase().includes(q) ||
          translateState(item.state, t).toLowerCase().includes(q) ||
          item.district?.toLowerCase().includes(q) ||
          translateDistrict(item.district, t).toLowerCase().includes(q);

        const matchesCrop =
          cropFilter === "All" ||
          item.commodity?.toLowerCase() === cropFilter.toLowerCase();

        const matchesMarket =
          marketFilter === "All" ||
          item.market?.toLowerCase().includes(marketFilter.toLowerCase());

        return matchesSearch && matchesCrop && matchesMarket;
      })
      .sort((a, b) => {
        if (sortBy === "modalPriceDesc") {
          return b.modalPrice - a.modalPrice;
        }

        if (sortBy === "modalPriceAsc") {
          return a.modalPrice - b.modalPrice;
        }

        return 0;
      });
  }, [apiData, searchQuery, cropFilter, marketFilter, sortBy, t]);



  // Selected reference mandi for calculation
  const refMandi = filteredData[0] || allMandiData[0];

  const estNetPerQuintal =
    refMandi.modalPrice -
    refMandi.transportCost -
    refMandi.storageCost;

  const estTotalNet = estNetPerQuintal * quantity;

  return (
    <div ref={containerRef} className="space-y-6 sm:space-y-8">

      {/* Header */}
      <div className="stagger-box flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-gray-900 tracking-tight">
            {t("market.title", "Market Intelligence & Mandi Analytics")}
          </h1>

          <p className="mt-1 text-xs sm:text-sm text-gray-500">
            {t("market.subtitle", "Real-time APMC price benchmarks, arrival volumes, and logistics-adjusted net realizations.")}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            size="sm"
            variant="outline"
            icon={RefreshCw}
            loading={isLoading}
            onClick={handleRefresh}
          >
            {t("common.refresh", "Sync APMC Feeds")}
          </Button>
        </div>
      </div>


      {/* Filter and Search Bar */}

      <Card className="stagger-box p-3 sm:p-4 border-gray-200/90">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">

          {/* State Filter */}
          <Select
            value={selectedState}
            onChange={handleStateChange}
          >
            {[
              "Andhra Pradesh", "Arunachal Pradesh", "Assam", "Bihar", "Chhattisgarh", "Goa",
              "Gujarat", "Haryana", "Himachal Pradesh", "Jharkhand", "Karnataka", "Kerala",
              "Madhya Pradesh", "Maharashtra", "Manipur", "Meghalaya", "Mizoram", "Nagaland",
              "Odisha", "Punjab", "Rajasthan", "Sikkim", "Tamil Nadu", "Telangana",
              "Tripura", "Uttar Pradesh", "Uttarakhand", "West Bengal"
            ].map((stateName) => (
              <option key={stateName} value={stateName}>
                {translateState(stateName, t)}
              </option>
            ))}
          </Select>

          <Select
            value={selectedDistrict}
            onChange={(e) => setSelectedDistrict(e.target.value)}
            disabled={districts.length === 0}
          >
            <option value="">
              {districts.length === 0
                ? t("common.loading", "Loading Districts...")
                : `${t("common.all", "All")} ${t("common.district", "District")}`}
            </option>

            {districts.map((district) => {
              const name = typeof district === "string" ? district : (district?.name || "");
              const key = typeof district === "string" ? district : (district?.slug || district?.name || "");
              return (
                <option key={key} value={name}>
                  {translateDistrict(name, t)}
                </option>
              );
            })}
          </Select>

          <Select
            value={selectedMarket}
            onChange={(e) => setSelectedMarket(e.target.value)}
            disabled={!selectedDistrict}
          >
            <option value="">
              {!selectedDistrict
                ? t("common.filter", "Select District First")
                : markets.length === 0
                  ? t("common.loading", "Loading Markets...")
                  : `${t("common.all", "All")} ${t("market.mandi_name", "Markets")}`}
            </option>

            {markets.map((market) => (
              <option key={market} value={market}>
                {translateMarket(market, t)}
              </option>
            ))}
          </Select>

          {/* Search */}
          <Input
            placeholder={t("market.search_placeholder", "Search commodity, mandi, state...")}
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            icon={Search}
          />

          <Input
            type="date"
            value={selectedDate}
            onChange={handleDateChange}
            max={getTodayIST()}
            className="text-sm text-gray-700 bg-white"
          />

        </div>

      </Card>


      {/* Mandi Intelligence Table & Mobile Cards */}
      <div className="stagger-box">

        {isLoading ? (

          <LoadingState
            message="Fetching real-time APMC Mandi feeds..."
          />

        ) : filteredData.length === 0 ? (
          apiData.length === 0 ? (
            <EmptyState
              title={
                isUserDateSelected && selectedDate
                  ? `Oops! We don't have price data available for ${
                      selectedDistrict && selectedDistrict.trim() && selectedDistrict !== "All District"
                        ? `${translateDistrict(selectedDistrict.trim(), t)}, ${translateState(selectedState.trim(), t)}`
                        : translateState(selectedState.trim(), t)
                    } on ${formatDisplayDate(selectedDate)}.`
                  : `Oops! We don't have price data available for ${
                      selectedDistrict && selectedDistrict.trim() && selectedDistrict !== "All District"
                        ? `${translateDistrict(selectedDistrict.trim(), t)}, ${translateState(selectedState.trim(), t)}`
                        : translateState(selectedState.trim(), t)
                    }.`
              }
              description={
                isUserDateSelected
                  ? "No APMC mandi price records were recorded for this date. Try selecting a different date or view the latest available market data."
                  : "No APMC mandi price records have been published for this location yet. Try selecting a different district or state."
              }
              actionLabel={isUserDateSelected ? "Show Latest Available Date" : "Reset All Filters"}
              onAction={() => {
                setSearchQuery("");
                setCropFilter("All");
                setMarketFilter("All");
                setSortBy("modalPriceDesc");
                setIsUserDateSelected(false);
                setUserSelectedDate("");
                setSelectedDate("");
              }}
            />
          ) : (
            <EmptyState
              title="No Mandi Price Records Found"
              description="No markets match your search criteria. Try adjusting the crop or market filters."
              actionLabel="Reset All Filters"
              onAction={() => {
                setSearchQuery("");
                setCropFilter("All");
                setMarketFilter("All");
                setSortBy("modalPriceDesc");
              }}
            />
          )
        ) : (

          <>

            {/* Desktop / Tablet Table View */}
            <div className="hidden md:block bg-[#fbfaf7] rounded-2xl border border-stone-200 shadow-sm overflow-hidden">

              <div className="overflow-x-auto">

                <table className="w-full text-left text-sm">


                  {/* Table Header */}
                  <thead className="bg-[#00A651] text-stone-100 text-xs font-semibold">

                    <tr>

                      <th className="py-4 px-5">
                        {t("market.commodity", "Commodity")}
                      </th>
                      <th className="py-4 px-5">
                        {t("market.mandi_name", "APMC Market")}
                      </th>

                      <th className="py-4 px-5">
                        {t("market.min_rate", "Min Price")}
                      </th>

                      <th className="py-4 px-5">
                        {t("market.max_rate", "Max Price")}
                      </th>

                      <th className="py-4 px-5">
                        {t("market.modal_rate", "Modal Price")}
                      </th>

                      <th className="py-4 px-5">
                        {t("market.reported_on", "Last Updated On")}
                      </th>

                      <th className="py-4 px-5">
                        {t("opportunities.net_realization", "Est. Net Realization")}
                      </th>

                      <th className="py-4 px-5">
                        {t("market.trend", "Price Trend")}
                      </th>

                    </tr>

                  </thead>


                  {/* Table Body */}
                  <tbody className="divide-y divide-stone-200">

                    {filteredData.map((row) => {

                      const net =
                        row.modalPrice -
                        row.transportCost -
                        row.storageCost;

                      return (

                        <tr
                          key={row.id}
                          className="bg-[#fbfaf7] hover:bg-[#f1f3ed] transition-colors"
                        >

                          {/* Commodity & Mandi */}
                          <td className="py-4 px-5">
                            <div className="flex items-center gap-3.5">
                              <CropImage
                                crop={row.commodity}
                                size="table"
                                className="rounded-xl shadow-xs shrink-0"
                              />
                              <div>
                                <div className="font-bold text-stone-900 text-base sm:text-lg leading-tight">
                                  {translateCrop(row.commodity, t)}
                                </div>
                                <span className="text-[11px] text-stone-500 font-medium mt-0.5 block">
                                  {t("dashboard.liveMandiBenchmark", "Mandi Benchmark")}
                                </span>
                              </div>
                            </div>
                          </td>

                          {/* Mandi */}
                          <td className="py-4 px-5">


                            <div className="font-semibold text-stone-800">
                              {translateMarket(row.market, t)}
                            </div>
                            <span className="text-xs text-stone-500">
                              {translateDistrict(row.district, t)}
                            </span>

                          </td>


                          {/* Min Price */}
                          <td className="py-4 px-5 text-stone-600 font-medium">
                            ₹{row.minPrice}/q
                          </td>


                          {/* Max Price */}
                          <td className="py-4 px-5 text-stone-600 font-medium">
                            ₹{row.maxPrice}/q
                          </td>


                          {/* Modal Price */}
                          <td className="py-4 px-5">

                            <div className="font-bold text-[#465a4b] text-base">
                              ₹{row.modalPrice}
                            </div>

                          </td>

                          <td className="text-center align-middle py-4 px-5">
                            {(() => {
                              const updateInfo = formatLastUpdated(row.fetchedAt || lastUpdated);
                              return (
                                <div className="font-semibold text-[#465a4b] text-sm leading-snug">
                                  <div>{updateInfo.date}</div>
                                  {updateInfo.time && (
                                    <div className="text-xs text-stone-500 font-normal mt-0.5">
                                      ({updateInfo.time} IST)
                                    </div>
                                  )}
                                </div>
                              );
                            })()}
                          </td>

                          {/* Net Realization */}
                          <td className="py-4 px-5">

                            <div className="font-bold text-[#536b58] text-base">
                              ₹{net}/q
                            </div>

                            <span className="text-[11px] text-stone-400">
                              ₹{(row.transportCost || 0) + (row.storageCost || 0)} costs
                            </span>

                          </td>


                          {/* Arrival
                          <td className="py-4 px-5 text-stone-600">
                            {row.arrival || "—"}
                          </td> */}

                          {/* Price Trend */}
                          <td className="py-4 px-5 text-center">
                            <button
                              onClick={() => setSelectedTrendRow(row)}
                              className="inline-flex items-center justify-center
               w-9 h-9 rounded-full
               text-emerald-700
               hover:bg-emerald-50
               hover:text-emerald-800
               transition-colors"
                              title="7 din ka bhav dekhein"
                            >
                              <TrendingUp size={20} />
                            </button>
                          </td>


                        </tr>

                      );

                    })}

                  </tbody>

                </table>

              </div>

            </div>

            {/* Mobile Card List View */}
            <div className="md:hidden space-y-3">

              {filteredData.map((row) => {

                const net =
                  row.modalPrice -
                  row.transportCost -
                  row.storageCost;

                return (

                  <Card
                    key={row.id}
                    className="p-4 border-gray-200"
                  >

                    <div className="flex items-start gap-3">
                      <CropImage
                        crop={row.commodity}
                        size="card"
                        className="rounded-xl shadow-xs shrink-0"
                      />
                      <div className="flex-1 min-w-0">
                        <div className="flex items-start justify-between gap-2">
                          <h4 className="font-bold text-gray-900 text-base leading-tight">
                            {translateMarket(row.market, t)}
                          </h4>
                          <Badge variant="emerald" className="shrink-0 text-[11px]">
                            {row.trend}
                          </Badge>
                        </div>
                        <p className="text-xs text-gray-600 font-medium mt-1">
                          <strong className="text-gray-900">{translateCrop(row.commodity, t)}</strong> • {translateState(row.state, t)} • {row.distance} km away
                        </p>
                      </div>
                    </div>


                    <div className="grid grid-cols-2 gap-2 mt-3 pt-3 border-t border-gray-100 text-xs">

                      <div>

                        <span className="text-gray-400 block">
                          Modal Price
                        </span>

                        <span className="font-bold text-gray-900 text-sm">
                          ₹{row.modalPrice} / quintal
                        </span>

                      </div>


                      <div>

                        <span className="text-gray-400 block">
                          Net Realization
                        </span>

                        <span className="font-bold text-emerald-700 text-sm">
                          ₹{net} / quintal
                        </span>

                      </div>


                      <div>

                        <span className="text-gray-400 block">
                          Range (Min - Max)
                        </span>

                        <span className="font-medium text-gray-700">
                          ₹{row.minPrice} - ₹{row.maxPrice}
                        </span>

                      </div>


                      <div>

                        <span className="text-gray-400 block">
                          Arrival Volume
                        </span>

                        <span className="font-medium text-gray-700">
                          {row.arrival}
                        </span>

                      </div>

                    </div>

                  </Card>

                );

              })}

            </div>

          </>

        )}

      </div>


      {/* Top Benchmark Card */}
      <div className="stagger-box grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5">

        <Card className="hover:border-emerald-300">
          <div className="flex items-start justify-between">
            <div className="flex items-center gap-3">
              <CropImage crop="Tomato" size="card" className="rounded-xl shadow-xs shrink-0" />
              <div>
                <span className="text-xs font-semibold text-gray-400 uppercase">
                  {translateMarket("Nashik APMC", t)} • {translateState("Maharashtra", t)}
                </span>

                <h3 className="text-base sm:text-lg font-bold text-gray-900 mt-0.5">
                  Tomato Modal Rate
                </h3>
              </div>
            </div>

            <Badge variant="emerald" dot>
              ↑ 8%
            </Badge>
          </div>

          <div className="mt-3 flex items-baseline gap-1.5">
            <span className="text-2xl sm:text-3xl font-extrabold text-gray-900">
              ₹2,700
            </span>

            <span className="text-xs text-gray-500">
              / quintal
            </span>
          </div>

          <p className="text-xs text-emerald-700 font-medium mt-2">
            Net Realization: ₹2,530/q (Short haul 18 km)
          </p>
        </Card>

      </div>


      {/* 7-Day Local Market Trend Chart */}
      <Card className="stagger-box border-gray-200/90">

        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 pb-4 mb-4 border-b border-gray-100">

          <div>
            <h3 className="text-base sm:text-lg font-bold text-gray-900">
              7-Day Price Movement & Volume Velocity
            </h3>

            <p className="text-xs sm:text-sm text-gray-500">
              Tomato (Grade A) modal price movement in Indore & Nashik mandi corridor
            </p>
          </div>

          <div className="flex items-center gap-3 text-xs text-gray-500">

            <span className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded bg-emerald-600" />
              Modal Price Trend
            </span>

            <span className="font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded">
              High Market Momentum
            </span>

          </div>
        </div>


        {/* Responsive Bar Chart Visualization */}
        <div className="pt-2">

          <div className="grid grid-cols-7 gap-2 sm:gap-4 items-end h-44 sm:h-52 px-2">

            {[
              {
                day: "Today",
                price: "₹2,750",
                height: "94%",
                color: "bg-emerald-700",
                active: true,
              },
            ].map((bar, idx) => (

              <div
                key={idx}
                className="flex flex-col items-center h-full justify-end group"
              >

                <span className="text-[10px] sm:text-xs font-bold text-gray-600 mb-1.5 opacity-80 group-hover:opacity-100 group-hover:text-emerald-700 transition-colors">
                  {bar.price}
                </span>

                <div
                  style={{ height: bar.height }}
                  className={`w-full max-w-[48px] ${bar.color} rounded-t-lg transition-all duration-300 group-hover:brightness-110 shadow-2xs ${bar.active
                    ? "ring-2 ring-emerald-500 ring-offset-1"
                    : ""
                    }`}
                />

                <span
                  className={`text-[11px] sm:text-xs mt-2 font-medium ${bar.active
                    ? "font-bold text-emerald-800"
                    : "text-gray-500"
                    }`}
                >
                  {bar.day}
                </span>

              </div>

            ))}

          </div>

        </div>

      </Card>

      {/* Net Realization Interactive Calculator */}
      <Card className="stagger-box border-gray-200/90">

        <CardHeader
          title="Net Realization Formula Calculator"
          subtitle="Net Realization = Mandi Modal Price − (Transport Overhead + Cold Storage / Handling)"
        />


        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-center">

          <div className="space-y-4">

            <div>

              <label className="block text-xs sm:text-sm font-medium text-gray-700 mb-1.5">
                Your Produce Quantity to Liquidate (Quintals)
              </label>

              <div className="flex items-center gap-3">

                <input
                  type="range"
                  min="1"
                  max="100"
                  value={quantity}
                  onChange={(e) =>
                    setQuantity(Number(e.target.value))
                  }
                  className="w-full accent-emerald-600 h-2 bg-gray-200 rounded-lg cursor-pointer"
                />

                <span className="w-16 text-center font-bold text-emerald-700 text-base bg-emerald-50 py-1 rounded-lg border border-emerald-200">
                  {quantity} q
                </span>

              </div>

              <p className="text-xs text-gray-400 mt-1">
                Drag slider or adjust volume to project total pocket realization.
              </p>

            </div>


            <div className="grid grid-cols-3 gap-2 text-xs bg-gray-50 p-3 rounded-xl border border-gray-200">

              <div>

                <span className="text-gray-400 block">
                  Selected Mandi
                </span>

                <span className="font-bold text-gray-800">
                  {translateMarket(refMandi.market, t)}
                </span>

              </div>


              <div>

                <span className="text-gray-400 block">
                  Transport
                </span>

                <span className="font-bold text-gray-800">
                  ₹{refMandi.transportCost}/q
                </span>

              </div>


              <div>

                <span className="text-gray-400 block">
                  Storage
                </span>

                <span className="font-bold text-gray-800">
                  ₹{refMandi.storageCost}/q
                </span>

              </div>

            </div>

          </div>


          <div className="bg-gradient-to-br from-emerald-50 to-white p-5 rounded-2xl border border-emerald-200">

            <span className="text-xs font-semibold text-emerald-800 uppercase tracking-wider">
              Projected Net Earnings (Pocket Value)
            </span>

            <div className="mt-2 flex items-baseline gap-2">

              <span className="text-3xl sm:text-4xl font-extrabold text-emerald-700">
                ₹{estTotalNet.toLocaleString()}
              </span>

              <span className="text-xs text-gray-500 font-medium">
                ({quantity} quintals)
              </span>

            </div>


            <p className="text-xs text-emerald-800 mt-2">
              Effective Net Rate:{" "}
              <strong>
                ₹{estNetPerQuintal.toLocaleString()} / quintal
              </strong>
            </p>


            <p className="text-[11px] text-gray-400 mt-3 pt-3 border-t border-emerald-100 flex items-center gap-1">

              <Info
                size={13}
                className="text-emerald-600 flex-shrink-0"
              />

              Formula eliminates false high-mandi illusions by deducting real transit fuel & APMC cess.

            </p>

          </div>

        </div>

      </Card>
      {/* Recommended Option Card */}
      <div className="stagger-box bg-gradient-to-r from-emerald-700 to-emerald-800 text-white rounded-2xl p-5 sm:p-7 shadow-sm">

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">

          <div className="space-y-1.5">

            <span className="text-xs uppercase tracking-wider font-bold px-2.5 py-0.5 rounded-full bg-emerald-500/30 text-emerald-100 border border-emerald-400/40 inline-flex items-center gap-1">

              <CheckCircle2 size={13} />

              Algorithm Top Recommendation

            </span>


            <h3 className="text-xl sm:text-2xl font-bold">
              {translateMarket("Nashik APMC Corridor", t)}
            </h3>


            <p className="text-xs sm:text-sm text-emerald-100/90 max-w-xl">
              Despite Mumbai's nominal ₹2,950/q, Nashik APMC yields ₹2,530/q net due to minimal ₹120/q transport cost (saving ₹430/q in diesel).
            </p>

          </div>


          <div className="flex items-center gap-4 bg-emerald-900/50 p-4 rounded-xl border border-emerald-600/50 flex-shrink-0">

            <div>

              <span className="text-[11px] text-emerald-200 block">
                Net Realization
              </span>

              <span className="text-2xl font-black text-white">
                ₹2,530/q
              </span>

            </div>


            <div className="h-8 w-px bg-emerald-600/60" />


            <div>

              <span className="text-[11px] text-emerald-200 block">
                Distance
              </span>

              <span className="text-base font-bold text-white">
                18 km
              </span>

            </div>

          </div>

        </div>

      </div>


      {/* Price Trend Modal */}
      {selectedTrendRow && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-4"
          onClick={() => setSelectedTrendRow(null)}
        >
          <div
            className="relative w-full max-w-2xl max-h-[90vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >

            <button
              onClick={() => setSelectedTrendRow(null)}
              className="absolute right-4 top-4 z-10 w-9 h-9 rounded-full bg-white shadow-md text-gray-600 hover:bg-gray-100"
            >
              ✕
            </button>

            <PriceTrend
              state={selectedTrendRow.state}
              district={selectedTrendRow.district}
              market={selectedTrendRow.market}
              commodity={selectedTrendRow.commodity}
              variety={selectedTrendRow.variety}
              grade={selectedTrendRow.grade}
            />

          </div>
        </div>
      )}

    </div>
  );

}



export default MarketIntelligence;