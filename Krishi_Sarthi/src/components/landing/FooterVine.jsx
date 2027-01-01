import { useEffect, useRef } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { playBloomChime } from "../../utils/soundEngine";

gsap.registerPlugin(ScrollTrigger);

// Delicate botanical leaf + gold bud anchors along the primary right-to-left vine
const RIGHT_LEAVES = [
  { x: 1380, y: 31, angle: -135, scale: 1.0, color: "#10b981", t: 0.05 },
  { x: 1300, y: 40, angle: 120, scale: 0.9, color: "#34d399", t: 0.12 },
  { x: 1215, y: 27, angle: -125, scale: 1.1, color: "#6ee7b7", t: 0.2 },
  { x: 1125, y: 41, angle: 135, scale: 0.95, color: "#059669", t: 0.28 },
  { x: 1035, y: 28, angle: -140, scale: 1.05, color: "#34d399", t: 0.36 },
  { x: 940, y: 39, angle: 125, scale: 0.85, color: "#6ee7b7", t: 0.44 },
  { x: 845, y: 26, angle: -130, scale: 1.0, color: "#10b981", t: 0.52 },
  { x: 750, y: 40, angle: 118, scale: 0.92, color: "#34d399", t: 0.6 },
  { x: 655, y: 29, angle: -132, scale: 0.96, color: "#6ee7b7", t: 0.68 },
  { x: 560, y: 38, angle: 130, scale: 0.82, color: "#10b981", t: 0.76 },
  { x: 470, y: 30, angle: -128, scale: 0.88, color: "#34d399", t: 0.84 },
  { x: 385, y: 36, angle: 135, scale: 0.72, color: "#6ee7b7", t: 0.91 },
];

const LEFT_LEAVES = [
  { x: 55, y: 30, angle: -42, scale: 0.95, color: "#10b981", t: 0.1 },
  { x: 135, y: 41, angle: 48, scale: 0.85, color: "#34d399", t: 0.24 },
  { x: 220, y: 27, angle: -38, scale: 1.0, color: "#6ee7b7", t: 0.38 },
  { x: 305, y: 39, angle: 50, scale: 0.82, color: "#059669", t: 0.54 },
  { x: 385, y: 31, angle: -35, scale: 0.78, color: "#34d399", t: 0.7 },
];

const BUDS = [
  { x: 1335, y: 25, r: 4.2, color: "#fcd34d", t: 0.1 },
  { x: 1170, y: 44, r: 3.8, color: "#f59e0b", t: 0.24 },
  { x: 985, y: 22, r: 4.4, color: "#fcd34d", t: 0.4 },
  { x: 800, y: 44, r: 3.6, color: "#f59e0b", t: 0.56 },
  { x: 605, y: 24, r: 4.0, color: "#fcd34d", t: 0.72 },
  { x: 430, y: 40, r: 3.2, color: "#f59e0b", t: 0.86 },
  { x: 175, y: 23, r: 3.8, color: "#fcd34d", t: 0.3 },
  { x: 345, y: 43, r: 3.2, color: "#f59e0b", t: 0.62 },
];

function LeafShape({ x, y, angle, scale, color, idx }) {
  return (
    <g
      className={`vine-bloom ${idx % 3 === 0 ? "vine-sway" : ""}`}
      style={{
        transformOrigin: `${x}px ${y}px`,
        animationDelay: `${(idx % 5) * 0.4}s`,
      }}
    >
      <g transform={`translate(${x} ${y}) rotate(${angle}) scale(${scale})`}>
        <path
          d="M 0 0 C 8 -8, 18 -6, 24 0 C 18 6, 8 8, 0 0 Z"
          fill={color}
          fillOpacity="0.92"
        />
        <path
          d="M 1 0 Q 12 -0.5 21 0"
          fill="none"
          stroke="#022c22"
          strokeWidth="0.8"
          strokeOpacity="0.45"
        />
      </g>
    </g>
  );
}

/**
 * Scroll-driven climber vine (Lata) weaving seamlessly along the exact top border
 * of the dark footer, connecting visually to the right-margin GrowthJourneyCanvas tree.
 */
export function FooterVine() {
  const wrapRef = useRef(null);
  const rightStemRef = useRef(null);
  const leftStemRef = useRef(null);
  const tendril1Ref = useRef(null);
  const tendril2Ref = useRef(null);

  useEffect(() => {
    const wrap = wrapRef.current;
    if (!wrap) return;

    const stems = [
      rightStemRef.current,
      leftStemRef.current,
      tendril1Ref.current,
      tendril2Ref.current,
    ].filter(Boolean);
    const blooms = Array.from(wrap.querySelectorAll(".vine-bloom"));

    const prefersReducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    if (prefersReducedMotion) {
      stems.forEach((s) => {
        s.style.strokeDasharray = "none";
        s.style.strokeDashoffset = "0";
      });
      blooms.forEach((b) => {
        b.style.opacity = "1";
        b.style.transform = "scale(1)";
      });
      return;
    }

    const stemLengths = stems.map((s) => {
      const len = s.getTotalLength();
      s.style.strokeDasharray = `${len}`;
      s.style.strokeDashoffset = `${len}`;
      return { el: s, len };
    });

    // Initially tuck leaves/buds cleanly before scroll triggers bloom
    blooms.forEach((b) => {
      gsap.set(b, { scale: 0, opacity: 0 });
    });

    const ctx = gsap.context(() => {
      let chimePlayed = false;
      const tl = gsap.timeline({
        scrollTrigger: {
          trigger: wrap,
          start: "top 95%",
          end: "top 48%",
          scrub: 0.7,
          onUpdate: (self) => {
            if (!chimePlayed && self.progress >= 0.88) {
              chimePlayed = true;
              playBloomChime();
            } else if (self.progress < 0.2) {
              chimePlayed = false;
            }
          },
        },
      });

      stemLengths.forEach(({ el }, idx) => {
        tl.to(
          el,
          {
            strokeDashoffset: 0,
            duration: idx < 2 ? 1 : 0.45,
            ease: "none",
          },
          idx < 2 ? 0 : idx === 2 ? 0.35 : 0.55
        );
      });

      blooms.forEach((b, idx) => {
        const at = Math.min(0.85, 0.08 + (idx / blooms.length) * 0.78);
        tl.to(
          b,
          {
            scale: 1,
            opacity: 1,
            duration: 0.16,
            ease: "back.out(1.6)",
          },
          at
        );
      });
    }, wrap);

    return () => {
      ctx.revert();
    };
  }, []);

  return (
    <div
      ref={wrapRef}
      aria-hidden="true"
      className="absolute -top-[34px] left-0 w-full h-[68px] pointer-events-none overflow-visible z-20"
    >
      <svg
        viewBox="0 0 1440 68"
        preserveAspectRatio="xMidYMid slice"
        className="w-full h-full overflow-visible"
      >
        <defs>
          <linearGradient id="vine-grad-main" x1="100%" y1="0%" x2="0%" y2="0%">
            <stop offset="0%" stopColor="#059669" />
            <stop offset="50%" stopColor="#10b981" />
            <stop offset="100%" stopColor="#34d399" />
          </linearGradient>
          <linearGradient id="vine-grad-left" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#059669" />
            <stop offset="100%" stopColor="#34d399" />
          </linearGradient>
          <filter id="vine-bud-glow" x="-80%" y="-80%" width="260%" height="260%">
            <feGaussianBlur stdDeviation="2.2" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        {/* Primary organic vine sweeping from Right edge (tree connection) -> Left */}
        <path
          ref={rightStemRef}
          d="M 1445 34 C 1365 18, 1295 48, 1215 30 C 1135 12, 1065 50, 985 30 C 905 12, 835 48, 750 32 C 665 16, 595 48, 515 32 C 455 20, 415 38, 355 34"
          fill="none"
          stroke="url(#vine-grad-main)"
          strokeWidth="2.8"
          strokeLinecap="round"
        />

        {/* Balanced secondary vine emerging from Left corner */}
        <path
          ref={leftStemRef}
          d="M -5 34 C 65 20, 125 48, 195 30 C 265 14, 325 46, 410 34"
          fill="none"
          stroke="url(#vine-grad-left)"
          strokeWidth="2.4"
          strokeLinecap="round"
        />

        {/* Curling delicate tendrils */}
        <path
          ref={tendril1Ref}
          d="M 1075 34 C 1070 16, 1052 12, 1048 22 C 1046 27, 1054 28, 1056 24"
          fill="none"
          stroke="#34d399"
          strokeWidth="1.4"
          strokeLinecap="round"
          opacity="0.85"
        />
        <path
          ref={tendril2Ref}
          d="M 705 34 C 700 50, 684 54, 680 44 C 678 39, 686 38, 688 42"
          fill="none"
          stroke="#34d399"
          strokeWidth="1.4"
          strokeLinecap="round"
          opacity="0.85"
        />

        {/* Sage / Mint Leaves */}
        {RIGHT_LEAVES.map((lf, idx) => (
          <LeafShape key={`r-${idx}`} idx={idx} {...lf} />
        ))}
        {LEFT_LEAVES.map((lf, idx) => (
          <LeafShape key={`l-${idx}`} idx={idx + 12} {...lf} />
        ))}

        {/* Warm-gold tiny buds / blossoms */}
        {BUDS.map((b, idx) => (
          <g
            key={`b-${idx}`}
            className="vine-bloom"
            style={{ transformOrigin: `${b.x}px ${b.y}px` }}
            filter="url(#vine-bud-glow)"
          >
            <circle cx={b.x} cy={b.y} r={b.r} fill={b.color} />
            <circle cx={b.x - 1} cy={b.y - 1} r={b.r * 0.38} fill="#fffbeb" opacity="0.9" />
          </g>
        ))}
      </svg>
    </div>
  );
}

export default FooterVine;
