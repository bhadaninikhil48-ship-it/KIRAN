import { useState, useEffect } from "react";
import { useTranslation } from "react-i18next";
import { Sparkles, Leaf } from "lucide-react";
import farmerImg from "../../assets/landing/farmer.jpg";
import buyerImg from "../../assets/landing/buyer.jpg";
import fpoImg from "../../assets/landing/fpo.jpg";
import heroImg from "../../assets/landing/hero.jpg";

const BASE_SLIDES = [
  {
    image: farmerImg,
    alt: "Indian farmer in agricultural field with modern equipment",
    tagKey: "auth_visual.slide1_tag",
    defaultTag: "Direct Farmgate Linkage",
    titleKey: "auth_visual.slide1_title",
    defaultTitle: "From Farmgate to Enterprise",
    descKey: "auth_visual.slide1_desc",
    defaultDesc: "Empowering growers with transparent mandi rate intelligence, direct buyer bids, and fair price discovery.",
  },
  {
    image: buyerImg,
    alt: "Wholesale fresh produce crates in commercial agricultural market",
    tagKey: "auth_visual.slide2_tag",
    defaultTag: "Quality & Verification",
    titleKey: "auth_visual.slide2_title",
    defaultTitle: "Quality Harvests, Verified Lots",
    descKey: "auth_visual.slide2_desc",
    defaultDesc: "Connecting institutional buyers with standardized quality produce directly from verified regional growers.",
  },
  {
    image: fpoImg,
    alt: "Group of Indian farmers working together in agricultural paddy field",
    tagKey: "auth_visual.slide3_tag",
    defaultTag: "Collective Agriculture",
    titleKey: "auth_visual.slide3_title",
    defaultTitle: "Stronger Together as FPOs",
    descKey: "auth_visual.slide3_desc",
    defaultDesc: "Aggregating produce across member farms to unlock bulk industrial procurement demand and higher collective margins.",
  },
  {
    image: heroImg,
    alt: "Agricultural partners agreeing on trade in a golden wheat field",
    tagKey: "auth_visual.slide4_tag",
    defaultTag: "Contract Enforcement",
    titleKey: "auth_visual.slide4_title",
    defaultTitle: "Binding Digital Trade Contracts",
    descKey: "auth_visual.slide4_desc",
    defaultDesc: "Negotiate counter-proposals with confidence and execute legally binding deeds with 5-stage fulfillment tracking.",
  },
];

export function AuthVisualPanel({ className = "" }) {
  const { t } = useTranslation();
  const [currentSlide, setCurrentSlide] = useState(0);

  // Auto-advance slideshow every 5 seconds
  useEffect(() => {
    const timer = setInterval(() => {
      setCurrentSlide((prev) => (prev + 1) % BASE_SLIDES.length);
    }, 5000);

    return () => clearInterval(timer);
  }, []);

  const slide = BASE_SLIDES[currentSlide];

  return (
    <div
      className={`relative overflow-hidden rounded-3xl bg-emerald-950 text-white shadow-xl ${className}`}
    >
      {/* Background Images with Crossfade */}
      {BASE_SLIDES.map((s, index) => {
        const isActive = index === currentSlide;
        return (
          <div
            key={index}
            className={`absolute inset-0 transition-opacity duration-1000 ease-in-out pointer-events-none ${
              isActive ? "opacity-100" : "opacity-0"
            }`}
          >
            <img
              src={s.image}
              alt={s.alt}
              className={`w-full h-full object-cover transition-transform duration-7000 ease-out ${
                isActive ? "scale-105" : "scale-100"
              }`}
            />
          </div>
        );
      })}

      {/* Multi-Stop Gradient Overlays for Readability & Depth */}
      <div className="absolute inset-0 bg-gradient-to-t from-gray-950/95 via-gray-950/40 to-emerald-950/40 pointer-events-none" />
      <div className="absolute inset-0 bg-emerald-950/15 mix-blend-multiply pointer-events-none" />

      {/* Top Brand Capsule */}
      <div className="relative z-10 p-6 sm:p-8 flex items-center justify-between">
        <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-black/40 backdrop-blur-md border border-white/15 text-emerald-300 text-xs font-bold tracking-wide">
          <Leaf size={14} className="text-emerald-400 shrink-0" />
          <span>{t("auth_visual.brand_network", "KIRAN Agricultural Network")}</span>
        </div>
        <div className="hidden sm:flex items-center gap-1.5 text-xs text-emerald-200/80 font-medium">
          <Sparkles size={14} className="text-amber-400" />
          <span>{t("auth_visual.realtime_trade", "Real-time Agri-Trade")}</span>
        </div>
      </div>

      {/* Bottom Content Area */}
      <div className="relative z-10 p-6 sm:p-8 mt-auto flex flex-col justify-end space-y-4">
        {/* Animated Slide Copy */}
        <div className="min-h-[100px] flex flex-col justify-end">
          <span className="text-[11px] font-extrabold uppercase tracking-wider text-emerald-300 bg-emerald-900/60 px-2.5 py-0.5 rounded-full w-fit border border-emerald-400/30 mb-2">
            {t(slide.tagKey, slide.defaultTag)}
          </span>
          <h3 className="text-xl sm:text-2xl font-black text-white tracking-tight leading-snug">
            {t(slide.titleKey, slide.defaultTitle)}
          </h3>
          <p className="text-xs sm:text-sm text-gray-200/90 mt-1.5 leading-relaxed max-w-md">
            {t(slide.descKey, slide.defaultDesc)}
          </p>
        </div>

        {/* Carousel Indicator Dots */}
        <div className="flex items-center gap-2 pt-2">
          {BASE_SLIDES.map((_, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => setCurrentSlide(idx)}
              aria-label={`Go to slide ${idx + 1}`}
              className={`h-1.5 rounded-full transition-all duration-300 cursor-pointer ${
                idx === currentSlide
                  ? "w-8 bg-emerald-400"
                  : "w-2 bg-white/40 hover:bg-white/70"
              }`}
            />
          ))}
        </div>
      </div>
    </div>
  );
}

export default AuthVisualPanel;
