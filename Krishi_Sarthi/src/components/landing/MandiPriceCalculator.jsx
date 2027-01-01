import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { ArrowRight, Calculator, Sparkles, TrendingUp, MapPin } from "lucide-react";
import { playClick } from "../../utils/soundEngine";

// Clearly labeled illustrative benchmark dataset (₹ per quintal) for zero-latency demo estimates
const ILLUSTRATIVE_CROPS = [
  { id: "wheat", en: "Wheat", hi: "गेहूँ", mr: "गहू", msp: 2425, mandiAvg: 2290, kiranDirect: 2580 },
  { id: "paddy", en: "Paddy (Rice)", hi: "धान (चावल)", mr: "भात (तांदूळ)", msp: 2300, mandiAvg: 2145, kiranDirect: 2460 },
  { id: "soybean", en: "Soybean", hi: "सोयाबीन", mr: "सोयाबीन", msp: 4892, mandiAvg: 4520, kiranDirect: 5110 },
  { id: "chana", en: "Chana (Gram)", hi: "चना", mr: "हरभरा", msp: 5650, mandiAvg: 5340, kiranDirect: 5920 },
  { id: "mustard", en: "Mustard", hi: "सरसों", mr: "मोहरी", msp: 5950, mandiAvg: 5610, kiranDirect: 6220 },
  { id: "maize", en: "Maize", hi: "मक्का", mr: "मका", msp: 2225, mandiAvg: 2070, kiranDirect: 2390 },
  { id: "cotton", en: "Cotton", hi: "कपास", mr: "कापूस", msp: 7121, mandiAvg: 6780, kiranDirect: 7490 },
];

// Subtle regional basis adjustments (illustrative)
const STATES = [
  { id: "CG", en: "Chhattisgarh", hi: "छत्तीसगढ़", mr: "छत्तीसगड", factor: 1.0 },
  { id: "MP", en: "Madhya Pradesh", hi: "मध्य प्रदेश", mr: "मध्य प्रदेश", factor: 1.02 },
  { id: "MH", en: "Maharashtra", hi: "महाराष्ट्र", mr: "महाराष्ट्र", factor: 1.03 },
  { id: "PB", en: "Punjab", hi: "पंजाब", mr: "पंजाब", factor: 1.04 },
  { id: "RJ", en: "Rajasthan", hi: "राजस्थान", mr: "राजस्थान", factor: 1.01 },
  { id: "BR", en: "Bihar", hi: "बिहार", mr: "बिहार", factor: 0.98 },
  { id: "AP", en: "Andhra Pradesh", hi: "आंध्र प्रदेश", mr: "आंध्र प्रदेश", factor: 1.015 },
];

const COPY = {
  en: {
    badge: "Interactive Estimate",
    title: "Live Mandi vs. KIRAN Direct Calculator",
    subtitle: "Compare estimated traditional mandi realizations against direct verified buyer rates with zero hidden commissions.",
    cropLabel: "Select Crop",
    stateLabel: "State / Region",
    qtyLabel: "Harvest Quantity",
    qtl: "QTL",
    perQtl: "/qtl",
    mspTitle: "MSP Benchmark",
    mandiTitle: "Traditional Mandi Avg",
    mandiHint: "After intermediary deductions",
    kiranTitle: "KIRAN Direct Est.",
    kiranHint: "Zero hidden commission",
    netAdvantage: "Estimated Extra Profit on This Lot",
    perQtlAdvantage: "extra per quintal",
    disclaimer: "Illustrative estimates based on MSP & mandi benchmark trends. Sign in for live regional rates.",
    cta: (crop) => `Check Live Rates for ${crop}`,
  },
  hi: {
    badge: "इंटरैक्टिव अनुमान",
    title: "मंडी बनाम KIRAN डायरेक्ट कैलकुलेटर",
    subtitle: "बिना किसी छिपे कमीशन के पारंपरिक मंडी दरों और सीधे सत्यापित खरीदार दरों की तुलना करें।",
    cropLabel: "फसल चुनें",
    stateLabel: "राज्य / क्षेत्र",
    qtyLabel: "फसल मात्रा",
    qtl: "क्विंटल",
    perQtl: "/क्विंटल",
    mspTitle: "MSP बेंचमार्क",
    mandiTitle: "पारंपरिक मंडी औसत",
    mandiHint: "मध्यस्थ कटौती के बाद",
    kiranTitle: "KIRAN डायरेक्ट अनुमान",
    kiranHint: "शून्य छिपा कमीशन",
    netAdvantage: "इस लॉट पर अनुमानित अतिरिक्त लाभ",
    perQtlAdvantage: "प्रति क्विंटल अधिक",
    disclaimer: "MSP और मंडी बेंचमार्क रुझानों पर आधारित सांकेतिक अनुमान। लाइव क्षेत्रीय दरों के लिए साइन इन करें।",
    cta: (crop) => `${crop} की लाइव दरें देखें`,
  },
  mr: {
    badge: "परस्परसंवादी अंदाज",
    title: "मंडी विरुद्ध KIRAN डायरेक्ट कॅल्क्युलेटर",
    subtitle: "कोणत्याही लपलेल्या कमिशनशिवाय पारंपरिक मंडी दर आणि थेट सत्यापित खरेदीदार दरांची तुलना करा.",
    cropLabel: "पीक निवडा",
    stateLabel: "राज्य / प्रदेश",
    qtyLabel: "पीक प्रमाण",
    qtl: "क्विंटल",
    perQtl: "/क्विंटल",
    mspTitle: "MSP बेंचमार्क",
    mandiTitle: "पारंपरिक मंडी सरासरी",
    mandiHint: "मध्यस्थ कपातीनंतर",
    kiranTitle: "KIRAN डायरेक्ट अंदाज",
    kiranHint: "शून्य लपलेले कमिशन",
    netAdvantage: "या लॉटवर अंदाजित अतिरिक्त नफा",
    perQtlAdvantage: "प्रति क्विंटल जास्त",
    disclaimer: "MSP आणि मंडी बेंचमार्क ट्रेंडवर आधारित प्रातिनिधिक अंदाज. थेट प्रादेशिक दरांसाठी साइन इन करा.",
    cta: (crop) => `${crop} चे थेट दर पहा`,
  },
};

function formatINR(value) {
  return `₹${Math.round(value).toLocaleString("en-IN")}`;
}

/**
 * Interactive glassmorphic Live Mandi vs. KIRAN Direct Exchange price calculator.
 * Uses clearly labeled illustrative estimates for instant zero-latency comparison.
 */
export function MandiPriceCalculator() {
  const { i18n } = useTranslation();
  const lang = i18n.language?.startsWith("hi")
    ? "hi"
    : i18n.language?.startsWith("mr")
      ? "mr"
      : "en";
  const c = COPY[lang];

  const [cropId, setCropId] = useState("wheat");
  const [stateId, setStateId] = useState("CG");
  const [quantity, setQuantity] = useState(120);

  const selectedCrop = useMemo(
    () => ILLUSTRATIVE_CROPS.find((item) => item.id === cropId) || ILLUSTRATIVE_CROPS[0],
    [cropId]
  );
  const selectedState = useMemo(
    () => STATES.find((item) => item.id === stateId) || STATES[0],
    [stateId]
  );

  const calc = useMemo(() => {
    const f = selectedState.factor;
    const mspRate = Math.round(selectedCrop.msp);
    const mandiRate = Math.round(selectedCrop.mandiAvg * f);
    const kiranRate = Math.round(selectedCrop.kiranDirect * f);

    const mspTotal = mspRate * quantity;
    const mandiTotal = mandiRate * quantity;
    const kiranTotal = kiranRate * quantity;
    const extraPerQtl = Math.max(0, kiranRate - mandiRate);
    const extraTotal = extraPerQtl * quantity;

    const maxRate = Math.max(kiranRate, mspRate, mandiRate, 1);
    return {
      mspRate,
      mandiRate,
      kiranRate,
      mspTotal,
      mandiTotal,
      kiranTotal,
      extraPerQtl,
      extraTotal,
      mspPct: Math.round((mspRate / maxRate) * 100),
      mandiPct: Math.round((mandiRate / maxRate) * 100),
      kiranPct: 100,
    };
  }, [selectedCrop, selectedState, quantity]);

  const cropLabel = selectedCrop[lang];

  return (
    <section
      id="calculator"
      className="relative z-10 py-16 sm:py-24 bg-[#fafbf9]/68"
    >
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Section Heading */}
        <div className="reveal-up text-center max-w-2xl mx-auto mb-10">
          <span className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-800 tracking-wider uppercase bg-emerald-100/80 px-3.5 py-1 rounded-full border border-emerald-200">
            <Calculator size={13} className="text-emerald-700" />
            <span>{c.badge}</span>
          </span>
          <h2 className="font-display text-2xl sm:text-4xl font-bold text-gray-950 mt-4 tracking-tight">
            {c.title}
          </h2>
          <p className="text-sm sm:text-base text-gray-600 mt-3 leading-relaxed">
            {c.subtitle}
          </p>
        </div>

        {/* Glassmorphic Calculator Card */}
        <div className="spotlight-card bg-white/85 backdrop-blur-md border border-emerald-500/20 rounded-3xl shadow-xl p-6 sm:p-8 lg:p-10">
          {/* Top Controls */}
          <div className="space-y-6">
            {/* Crop Pill Tabs */}
            <div>
              <label className="text-xs font-bold uppercase tracking-wider text-gray-500 block mb-2.5">
                {c.cropLabel}
              </label>
              <div className="flex flex-wrap gap-2">
                {ILLUSTRATIVE_CROPS.map((crop) => {
                  const active = crop.id === cropId;
                  return (
                    <button
                      key={crop.id}
                      type="button"
                      onClick={() => {
                        playClick();
                        setCropId(crop.id);
                      }}
                      className={`px-3.5 py-2 rounded-xl text-xs sm:text-sm font-semibold border transition-all cursor-pointer ${
                        active
                          ? "bg-emerald-950 text-amber-300 border-emerald-800 shadow-md scale-[1.02]"
                          : "bg-white/90 text-gray-700 border-gray-200 hover:border-emerald-400 hover:text-emerald-800"
                      }`}
                    >
                      {crop[lang]}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* State Dropdown + Quantity Slider */}
            <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-end pt-2">
              <div className="md:col-span-5">
                <label
                  htmlFor="calc-state-select"
                  className="text-xs font-bold uppercase tracking-wider text-gray-500 flex items-center gap-1.5 mb-2"
                >
                  <MapPin size={13} className="text-emerald-600" />
                  <span>{c.stateLabel}</span>
                </label>
                <select
                  id="calc-state-select"
                  value={stateId}
                  onChange={(e) => setStateId(e.target.value)}
                  className="w-full px-4 py-3 rounded-xl bg-white border border-gray-200 text-sm font-semibold text-gray-900 focus:outline-none focus:ring-2 focus:ring-emerald-500/40 focus:border-emerald-500 transition-all"
                >
                  {STATES.map((st) => (
                    <option key={st.id} value={st.id}>
                      {st[lang]}
                    </option>
                  ))}
                </select>
              </div>

              <div className="md:col-span-7">
                <div className="flex items-center justify-between mb-2">
                  <label
                    htmlFor="calc-qty-slider"
                    className="text-xs font-bold uppercase tracking-wider text-gray-500"
                  >
                    {c.qtyLabel}
                  </label>
                  <span className="font-display text-lg font-bold text-emerald-900 tabular-nums">
                    {quantity.toLocaleString("en-IN")}{" "}
                    <span className="text-xs font-semibold text-emerald-700/80">
                      {c.qtl}
                    </span>
                  </span>
                </div>
                <input
                  id="calc-qty-slider"
                  type="range"
                  min={10}
                  max={1000}
                  step={10}
                  value={quantity}
                  onChange={(e) => setQuantity(Number(e.target.value))}
                  className="w-full h-2.5 rounded-full appearance-none cursor-pointer accent-emerald-600 bg-gradient-to-r from-emerald-200 via-emerald-400 to-amber-300"
                />
                <div className="flex justify-between text-[10px] font-medium text-gray-400 mt-1 tabular-nums">
                  <span>10 {c.qtl}</span>
                  <span>500 {c.qtl}</span>
                  <span>1,000 {c.qtl}</span>
                </div>
              </div>
            </div>
          </div>

          {/* Divider */}
          <div className="my-7 border-t border-emerald-900/10" />

          {/* Comparison Output Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
            {/* Horizontal Bar Chart Comparison */}
            <div className="lg:col-span-7 space-y-4">
              {/* Traditional Mandi */}
              <div className="space-y-1.5">
                <div className="flex items-baseline justify-between gap-2 text-xs sm:text-sm">
                  <div>
                    <span className="font-bold text-gray-700">{c.mandiTitle}</span>
                    <span className="text-[11px] text-gray-400 ml-2 hidden sm:inline">
                      ({c.mandiHint})
                    </span>
                  </div>
                  <span className="font-display font-bold text-gray-700 tabular-nums whitespace-nowrap">
                    {formatINR(calc.mandiRate)}
                    <span className="text-[11px] font-normal text-gray-400">{c.perQtl}</span>
                  </span>
                </div>
                <div className="h-3.5 rounded-full bg-gray-100 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-gray-400/80 transition-all duration-500 ease-out"
                    style={{ width: `${calc.mandiPct}%` }}
                  />
                </div>
                <div className="text-[11px] text-gray-500 tabular-nums">
                  {formatINR(calc.mandiTotal)}
                </div>
              </div>

              {/* MSP Benchmark */}
              <div className="space-y-1.5">
                <div className="flex items-baseline justify-between gap-2 text-xs sm:text-sm">
                  <span className="font-bold text-emerald-900">{c.mspTitle}</span>
                  <span className="font-display font-bold text-emerald-900 tabular-nums whitespace-nowrap">
                    {formatINR(calc.mspRate)}
                    <span className="text-[11px] font-normal text-gray-500">{c.perQtl}</span>
                  </span>
                </div>
                <div className="h-3.5 rounded-full bg-emerald-50 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-emerald-500/85 transition-all duration-500 ease-out"
                    style={{ width: `${calc.mspPct}%` }}
                  />
                </div>
                <div className="text-[11px] text-emerald-800/80 tabular-nums">
                  {formatINR(calc.mspTotal)}
                </div>
              </div>

              {/* KIRAN Direct Exchange */}
              <div className="space-y-1.5">
                <div className="flex items-baseline justify-between gap-2 text-xs sm:text-sm">
                  <div>
                    <span className="font-bold text-emerald-950">{c.kiranTitle}</span>
                    <span className="text-[11px] text-emerald-700 font-medium ml-2 hidden sm:inline">
                      ({c.kiranHint})
                    </span>
                  </div>
                  <span className="font-display font-bold text-emerald-800 tabular-nums whitespace-nowrap">
                    {formatINR(calc.kiranRate)}
                    <span className="text-[11px] font-normal text-emerald-600">{c.perQtl}</span>
                  </span>
                </div>
                <div className="h-4 rounded-full bg-emerald-50 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-emerald-600 via-emerald-500 to-amber-400 shadow-[0_0_12px_rgba(16,185,129,0.45)] transition-all duration-500 ease-out"
                    style={{ width: `${calc.kiranPct}%` }}
                  />
                </div>
                <div className="text-[11px] font-semibold text-emerald-800 tabular-nums">
                  {formatINR(calc.kiranTotal)}
                </div>
              </div>
            </div>

            {/* Extra Profit Highlight Card */}
            <div className="lg:col-span-5 flex flex-col justify-between rounded-2xl bg-[#031812] text-white p-6 border border-emerald-500/30 shadow-[0_12px_36px_rgba(3,24,18,0.28)] relative overflow-hidden">
              <div
                aria-hidden="true"
                className="absolute -top-12 -right-12 w-36 h-36 rounded-full bg-amber-400/20 blur-2xl pointer-events-none"
              />
              <div className="relative z-10">
                <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-amber-300 mb-2">
                  <Sparkles size={13} />
                  <span>{c.netAdvantage}</span>
                </div>
                <div className="font-display text-3xl sm:text-4xl font-bold bg-gradient-to-r from-emerald-300 via-emerald-200 to-amber-300 bg-clip-text text-transparent tabular-nums transition-all duration-300">
                  +{formatINR(calc.extraTotal)}
                </div>
                <div className="mt-2 inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-200/85">
                  <TrendingUp size={14} className="text-emerald-400" />
                  <span className="tabular-nums">
                    +{formatINR(calc.extraPerQtl)} {c.perQtlAdvantage}
                  </span>
                </div>
              </div>

              <Link
                to="/register?role=farmer"
                state={{ role: "farmer" }}
                className="kiran-btn-shimmer relative z-10 mt-6 w-full py-3.5 px-5 rounded-xl bg-amber-400 hover:bg-amber-300 text-emerald-950 font-bold text-sm flex items-center justify-center gap-2 transition-all active:scale-95 shadow-[0_0_24px_rgba(245,158,11,0.3)]"
              >
                <span>{c.cta(cropLabel)}</span>
                <ArrowRight size={15} />
              </Link>
            </div>
          </div>

          {/* Disclaimer */}
          <p className="mt-5 text-[11px] text-gray-500 text-center">
            {c.disclaimer}
          </p>
        </div>
      </div>
    </section>
  );
}

export default MandiPriceCalculator;
