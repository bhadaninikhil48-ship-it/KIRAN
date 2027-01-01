import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { playClick } from "../../utils/soundEngine";

const CHAPTERS = [
  { id: "hero", num: "01", en: "Hero", hi: "मुख्य", mr: "मुख्य", dark: true },
  { id: "ecosystem", num: "02", en: "Ecosystem", hi: "पारिस्थितिकी", mr: "परिसंस्था", dark: false },
  { id: "participants", num: "03", en: "Roles", hi: "भूमिकाएँ", mr: "भूमिका", dark: false },
  { id: "how-it-works", num: "04", en: "Workflow", hi: "प्रक्रिया", mr: "कार्यपद्धती", dark: false },
  { id: "benefits", num: "05", en: "Benefits", hi: "लाभ", mr: "फायदे", dark: false },
  { id: "trust", num: "06", en: "Trust", hi: "विश्वास", mr: "विश्वास", dark: true },
  { id: "cta", num: "07", en: "Start", hi: "शुरू करें", mr: "सुरुवात", dark: false },
];

/**
 * Ultra-minimal vertical chapter progress rail on the left edge (desktop lg+ only).
 * Automatically adapts contrast over dark/light sections and drives smooth Lenis scrolling.
 */
export function SectionProgressRail({ onNavigate }) {
  const { i18n } = useTranslation();
  const lang = i18n.language?.startsWith("hi")
    ? "hi"
    : i18n.language?.startsWith("mr")
      ? "mr"
      : "en";

  const [activeIndex, setActiveIndex] = useState(0);
  const [fillPct, setFillPct] = useState(0);
  const [isDarkBg, setIsDarkBg] = useState(true);

  useEffect(() => {
    const computeState = () => {
      const vh = window.innerHeight || 800;
      const midY = vh * 0.45;
      const scrollY = window.scrollY || document.documentElement.scrollTop || 0;
      const maxScroll = Math.max(
        document.documentElement.scrollHeight - vh,
        1
      );
      setFillPct(Math.min(Math.max((scrollY / maxScroll) * 100, 0), 100));

      let currentIdx = 0;
      let darkHit = false;

      CHAPTERS.forEach((ch, idx) => {
        const el = document.getElementById(ch.id);
        if (!el) return;
        const rect = el.getBoundingClientRect();
        if (rect.top <= midY) {
          currentIdx = idx;
        }
        // Adaptive contrast: check if the vertical midpoint overlaps a dark section
        if (ch.dark && rect.top <= midY && rect.bottom >= midY) {
          darkHit = true;
        }
      });

      setActiveIndex(currentIdx);
      setIsDarkBg(darkHit);
    };

    computeState();
    window.addEventListener("scroll", computeState, { passive: true });
    window.addEventListener("resize", computeState);
    return () => {
      window.removeEventListener("scroll", computeState);
      window.removeEventListener("resize", computeState);
    };
  }, []);

  const handleClick = (id) => {
    playClick();
    if (typeof onNavigate === "function") {
      onNavigate(id);
      return;
    }
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: "smooth" });
    }
  };

  return (
    <nav
      aria-label="Page section progress"
      className="hidden min-[1420px]:flex fixed left-5 top-1/2 -translate-y-1/2 z-40 flex-col items-start gap-3 pointer-events-none select-none"
    >
      <div className="relative flex flex-col gap-3.5 pl-[4.5px]">
        {/* Thin hairline background track */}
        <div
          aria-hidden="true"
          className={`absolute left-[8px] top-1.5 bottom-1.5 w-[1.5px] rounded-full transition-colors duration-300 ${
            isDarkBg ? "bg-white/15" : "bg-emerald-950/15"
          }`}
        />
        {/* Smooth continuous scroll fill line */}
        <div
          aria-hidden="true"
          className="absolute left-[8px] top-1.5 bottom-1.5 w-[1.5px] rounded-full overflow-hidden"
        >
          <div
            className="w-full h-full origin-top bg-gradient-to-b from-emerald-400 via-emerald-500 to-amber-400 transition-transform duration-100"
            style={{ transform: `scaleY(${fillPct / 100})` }}
          />
        </div>

        {CHAPTERS.map((ch, idx) => {
          const active = idx === activeIndex;
          return (
            <button
              key={ch.id}
              type="button"
              onClick={() => handleClick(ch.id)}
              aria-current={active ? "true" : undefined}
              aria-label={`Jump to ${ch.en}`}
              className="group pointer-events-auto relative flex items-center gap-2.5 cursor-pointer py-0.5 focus:outline-none"
            >
              {/* Chapter dot */}
              <span
                className={`relative z-10 block rounded-full transition-all duration-300 ${
                  active
                    ? "w-2.5 h-2.5 -ml-[1px] bg-amber-400 shadow-[0_0_12px_rgba(245,158,11,0.8)] ring-2 ring-emerald-400/50"
                    : isDarkBg
                      ? "w-2 h-2 bg-emerald-200/45 group-hover:bg-emerald-300 group-hover:scale-125"
                      : "w-2 h-2 bg-emerald-900/35 group-hover:bg-emerald-600 group-hover:scale-125"
                }`}
              />

              {/* Number + Label (visible when active or hovered) */}
              <span
                className={`flex items-center gap-1.5 text-[10px] font-semibold tracking-wider uppercase whitespace-nowrap px-2 py-0.5 rounded-full transition-all duration-250 ${
                  active
                    ? "opacity-100 translate-x-0"
                    : "opacity-0 -translate-x-1.5 group-hover:opacity-100 group-hover:translate-x-0"
                } ${
                  isDarkBg
                    ? "text-amber-200 bg-[#031812]/80 border border-emerald-400/25 backdrop-blur-md"
                    : "text-emerald-950 bg-white/85 border border-emerald-900/12 shadow-xs backdrop-blur-md"
                }`}
              >
                <span className="tabular-nums opacity-70">{ch.num}</span>
                <span className="normal-case tracking-normal font-medium leading-normal">
                  {ch[lang]}
                </span>
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}

export default SectionProgressRail;
