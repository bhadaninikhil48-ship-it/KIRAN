import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from "recharts";
import "./PriceTrend.css";
import { CropImage } from "./ui/CropImage";
import {
  translateCrop,
  translateUnit,
  translateDistrict,
  translateState,
  translateMarket,
} from "../utils/translationHelpers";

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || "http://localhost:5000";

export function PriceTrend({
  state = "Gujarat",
  district = "Rajkot",
  market = "Rajkot APMC",
  commodity = "Ground Nut Seed",
  variety = "",
  grade = "",
}) {
  const { t } = useTranslation();
  const [data, setData] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let isCancelled = false;

    const fetchPriceHistory = async () => {
      try {
        setLoading((prev) => prev || data.length === 0);

        const url =
          `${API_BASE_URL}/price/history` +
          `?state=${encodeURIComponent(state)}` +
          `&district=${encodeURIComponent(district)}` +
          `&market=${encodeURIComponent(market)}` +
          `&commodity=${encodeURIComponent(commodity)}` +
          `&variety=${encodeURIComponent(variety)}` +
          `&grade=${encodeURIComponent(grade)}`;

        const response = await fetch(url);

        if (!response.ok) {
          throw new Error("Failed to fetch price history");
        }

        const result = await response.json();
        if (isCancelled) return;

        const formattedData = (result.records || []).map((record) => ({
          day: new Date(record.arrival_date).toLocaleDateString("en-IN", {
            day: "numeric",
            month: "short",
          }),
          price: Number(record.modal_price),
        }));

        setData(formattedData);
      } catch (error) {
        if (!isCancelled) {
          console.error("Price history error =", error);
          setData([]);
        }
      } finally {
        if (!isCancelled) {
          setLoading(false);
        }
      }
    };

    fetchPriceHistory();
    return () => {
      isCancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state, district, market, commodity, variety, grade]);

  if (loading) {
    return (
      <div className="price-trend">
        <p>{t("common.loading", "Loading...")}</p>
      </div>
    );
  }

  if (data.length === 0) {
    return (
      <div className="price-trend">
        <div className="price-trend-header flex items-center gap-3">
          <CropImage crop={commodity} size="md" className="rounded-xl shadow-xs shrink-0" />
          <div>
            <h2>{translateCrop(commodity, t)}</h2>
            <p className="market-name">{translateMarket(market, t)}</p>
          </div>
        </div>

        <div className="seedhi-baat">
          <h3>📢 {t("price_trend.seedhi_baat", "Direct Insight")}</h3>
          <p>
            {t("price_trend.no_price_history", "Price history for the last 7 days is currently unavailable.")}
          </p>
        </div>
      </div>
    );
  }

  const currentPrice = data[data.length - 1].price;
  const highestPrice = Math.max(...data.map((item) => item.price));
  const lowestPrice = Math.min(...data.map((item) => item.price));
  const priceChange = currentPrice - data[0].price;

  return (
    <div className="price-trend">
      <div className="price-trend-header flex items-center gap-3.5">
        <CropImage crop={commodity} size="lg" className="rounded-xl shadow-xs shrink-0" />
        <div>
          <h2>{translateCrop(commodity, t)}</h2>
          <p className="market-name">{translateMarket(market, t)}</p>
        </div>
      </div>

      <div className="current-price">
        <p>{t("price_trend.today_price", "Today's Rate")}</p>
        <h1>
          ₹{currentPrice.toLocaleString("en-IN")}
          <span> / {translateUnit("quintal", t)}</span>
        </h1>
      </div>

      <div className="trend-section">
        <h3>📈 {t("price_trend.seven_day_trend", "7 Day Price Trend")}</h3>
        <div className="chart-container">
          <ResponsiveContainer width="100%" height={280}>
            <LineChart data={data}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="day" />
              <YAxis domain={["dataMin - 100", "dataMax + 100"]} />
              <Tooltip
                formatter={(value) => [
                  `₹${Number(value).toLocaleString("en-IN")}`,
                  t("common.price", "Price"),
                ]}
              />
              <Line
                type="monotone"
                dataKey="price"
                stroke="#16a34a"
                strokeWidth={3}
                dot={{ r: 5 }}
                activeDot={{ r: 7 }}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="seedhi-baat">
        <h3>📢 {t("price_trend.seedhi_baat", "Direct Insight")}</h3>
        {priceChange > 0 && (
          <strong>
            ↗ {t("price_trend.price_increased", { amount: priceChange.toLocaleString("en-IN"), defaultValue: `Rate increased by ₹${priceChange.toLocaleString("en-IN")} / quintal in last 7 days.` })}
          </strong>
        )}
        {priceChange < 0 && (
          <strong>
            ↘ {t("price_trend.price_decreased", { amount: Math.abs(priceChange).toLocaleString("en-IN"), defaultValue: `Rate decreased by ₹${Math.abs(priceChange).toLocaleString("en-IN")} / quintal in last 7 days.` })}
          </strong>
        )}
        {priceChange === 0 && (
          <strong>
            → {t("price_trend.price_stable", "Rate has remained mostly stable over the last 7 days.")}
          </strong>
        )}
      </div>

      <div className="price-summary">
        <div className="price-box">
          <span>🔝 {t("price_trend.highest_price", "Highest Price")}</span>
          <strong>₹{highestPrice.toLocaleString("en-IN")}</strong>
        </div>

        <div className="price-box">
          <span>🔻 {t("price_trend.lowest_price", "Lowest Price")}</span>
          <strong>₹{lowestPrice.toLocaleString("en-IN")}</strong>
        </div>
      </div>
    </div>
  );
}

export default PriceTrend;
