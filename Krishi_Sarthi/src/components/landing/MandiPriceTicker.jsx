import { useTranslation } from "react-i18next";
import { translateCrop } from "../../utils/translationHelpers";

const SAMPLE_BENCHMARKS = [
  { crop: "Wheat", mandi: "Indore", price: "2,425", delta: "+2.4%", up: true },
  { crop: "Potato", mandi: "Agra", price: "1,380", delta: "-1.1%", up: false },
  { crop: "Onion", mandi: "Lasalgaon", price: "2,150", delta: "+3.8%", up: true },
  { crop: "Tomato", mandi: "Nashik", price: "1,890", delta: "+5.2%", up: true },
  { crop: "Soybean", mandi: "Ujjain", price: "4,620", delta: "+1.6%", up: true },
  { crop: "Garlic", mandi: "Mandsaur", price: "11,400", delta: "+4.1%", up: true },
  { crop: "Carrot", mandi: "Jaipur", price: "1,740", delta: "-0.8%", up: false },
  { crop: "Banana", mandi: "Jalgaon", price: "1,560", delta: "+1.9%", up: true },
];

function TickerItems({ t, keyPrefix }) {
  return (
    <div className="flex items-center shrink-0">
      {SAMPLE_BENCHMARKS.map((item, idx) => (
        <div
          key={`${keyPrefix}-${idx}`}
          className="inline-flex items-center gap-2.5 px-5 sm:px-6 whitespace-nowrap border-r border-emerald-500/15"
        >
          <span className="text-xs sm:text-[13px] font-semibold text-white">
            {translateCrop(item.crop, t)}
          </span>
          <span className="text-[11px] text-emerald-200/50 hidden sm:inline">
            {item.mandi}
          </span>
          <span className="text-xs sm:text-[13px] font-bold text-amber-300 tabular-nums">
            ₹{item.price}
            <span className="text-[10px] font-medium text-emerald-100/50 ml-0.5">
              /qtl
            </span>
          </span>
          <span
            className={`inline-flex items-center gap-0.5 text-[11px] font-semibold tabular-nums px-1.5 py-0.5 rounded-md ${
              item.up
                ? "text-emerald-300 bg-emerald-500/15"
                : "text-amber-300 bg-amber-500/15"
            }`}
          >
            <span aria-hidden="true" className="text-[9px]">
              {item.up ? "▲" : "▼"}
            </span>
            {item.delta}
          </span>
        </div>
      ))}
    </div>
  );
}

/**
 * Infinite GPU-accelerated horizontal marquee ribbon showcasing sample Indian
 * mandi benchmark prices right beneath the Hero section.
 */
export function MandiPriceTicker() {
  const { t } = useTranslation();

  return (
    <div
      role="region"
      aria-label={t("landing.ticker_aria", "Sample Mandi Price Benchmarks")}
      className="relative w-full bg-[#031812] border-y border-emerald-500/20 overflow-hidden z-20 group"
    >
      <div className="flex items-center h-12 sm:h-13">
        {/* Left pinned live-style indicator pill */}
        <div className="relative z-20 shrink-0 h-full flex items-center gap-2 pl-4 sm:pl-6 pr-4 bg-[#031812] border-r border-emerald-500/25 shadow-[12px_0_24px_rgba(3,24,18,0.95)]">
          <span className="relative flex h-2 w-2 shrink-0">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
            <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-400" />
          </span>
          <span className="text-[10px] sm:text-[11px] font-bold tracking-[0.14em] uppercase text-emerald-200 whitespace-nowrap">
            {t("landing.ticker_label", "Mandi Benchmarks")}
          </span>
        </div>

        {/* Scrolling Marquee Viewport */}
        <div className="relative flex-1 overflow-x-auto sm:overflow-hidden no-scrollbar">
          {/* Left & Right fade edge masks */}
          <div
            aria-hidden="true"
            className="hidden sm:block pointer-events-none absolute left-0 top-0 bottom-0 w-10 bg-gradient-to-r from-[#031812] to-transparent z-10"
          />
          <div
            aria-hidden="true"
            className="hidden sm:block pointer-events-none absolute right-0 top-0 bottom-0 w-16 bg-gradient-to-l from-[#031812] to-transparent z-10"
          />

          {/* Duplicated track for seamless infinite loop */}
          <div className="mandi-marquee-track flex w-max group-hover:[animation-play-state:paused]">
            <TickerItems t={t} keyPrefix="a" />
            <TickerItems t={t} keyPrefix="b" />
          </div>
        </div>
      </div>
    </div>
  );
}

export default MandiPriceTicker;
