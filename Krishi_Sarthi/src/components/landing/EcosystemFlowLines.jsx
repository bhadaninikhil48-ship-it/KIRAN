import { useEffect, useState } from "react";

/**
 * Interactive SVG data flow connecting Farmer -> FPO Aggregation -> Institutional Buyer.
 * Uses native SVG <animateMotion> packets with soft glow filters.
 * Strictly pointer-events-none and honors prefers-reduced-motion.
 */
export function EcosystemFlowLines({ activeNode = null }) {
  const [reducedMotion, setReducedMotion] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReducedMotion(mq.matches);
    const handler = (e) => setReducedMotion(e.matches);
    mq.addEventListener?.("change", handler);
    return () => mq.removeEventListener?.("change", handler);
  }, []);

  // Segment highlighting: hovering Farmer highlights left leg; Buyer highlights right leg; FPO highlights both
  const leftActive = activeNode === "farmer" || activeNode === "fpo";
  const rightActive = activeNode === "fpo" || activeNode === "buyer";

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 z-0 flex items-center justify-center"
    >
      {/* Desktop Horizontal Flow SVG */}
      <svg
        viewBox="0 0 1200 120"
        preserveAspectRatio="none"
        className="hidden md:block w-full h-24 overflow-visible"
      >
        <defs>
          <filter id="eco-glow" x="-30%" y="-80%" width="160%" height="260%">
            <feGaussianBlur stdDeviation="3.5" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>

          <linearGradient id="eco-grad-left" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#10b981" />
            <stop offset="100%" stopColor="#14b8a6" />
          </linearGradient>

          <linearGradient id="eco-grad-right" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#14b8a6" />
            <stop offset="100%" stopColor="#f59e0b" />
          </linearGradient>

          <path id="eco-path-left" d="M 200 60 C 310 60, 410 60, 600 60" />
          <path id="eco-path-right" d="M 600 60 C 790 60, 890 60, 1000 60" />
        </defs>

        {/* Subtle base dashed tracks */}
        <use
          href="#eco-path-left"
          fill="none"
          stroke={leftActive ? "url(#eco-grad-left)" : "#a7f3d0"}
          strokeWidth={leftActive ? "3.5" : "2"}
          strokeDasharray="8 7"
          opacity={leftActive ? 1 : 0.7}
          filter={leftActive ? "url(#eco-glow)" : undefined}
          style={{ transition: "all 260ms ease" }}
        />
        <use
          href="#eco-path-right"
          fill="none"
          stroke={rightActive ? "url(#eco-grad-right)" : "#fde68a"}
          strokeWidth={rightActive ? "3.5" : "2"}
          strokeDasharray="8 7"
          opacity={rightActive ? 1 : 0.7}
          filter={rightActive ? "url(#eco-glow)" : undefined}
          style={{ transition: "all 260ms ease" }}
        />

        {/* Animated glowing data packets (disabled when reduced motion is preferred) */}
        {!reducedMotion && (
          <>
            <circle r={leftActive ? 6 : 4.5} fill="#10b981" filter="url(#eco-glow)">
              <animateMotion dur="2.6s" repeatCount="indefinite">
                <mpath href="#eco-path-left" />
              </animateMotion>
            </circle>
            <circle r={leftActive ? 4.5 : 3.5} fill="#f59e0b" filter="url(#eco-glow)">
              <animateMotion dur="2.6s" begin="-1.3s" repeatCount="indefinite">
                <mpath href="#eco-path-left" />
              </animateMotion>
            </circle>

            <circle r={rightActive ? 6 : 4.5} fill="#f59e0b" filter="url(#eco-glow)">
              <animateMotion dur="2.6s" begin="-0.5s" repeatCount="indefinite">
                <mpath href="#eco-path-right" />
              </animateMotion>
            </circle>
            <circle r={rightActive ? 4.5 : 3.5} fill="#14b8a6" filter="url(#eco-glow)">
              <animateMotion dur="2.6s" begin="-1.8s" repeatCount="indefinite">
                <mpath href="#eco-path-right" />
              </animateMotion>
            </circle>
          </>
        )}
      </svg>

      {/* Mobile / Tablet Vertical Flow SVG */}
      <svg
        viewBox="0 0 60 600"
        preserveAspectRatio="none"
        className="block md:hidden w-12 h-full overflow-visible"
      >
        <defs>
          <path id="eco-path-vertical" d="M 30 30 L 30 570" />
          <linearGradient id="eco-grad-vert" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#10b981" />
            <stop offset="50%" stopColor="#14b8a6" />
            <stop offset="100%" stopColor="#f59e0b" />
          </linearGradient>
        </defs>
        <use
          href="#eco-path-vertical"
          fill="none"
          stroke="url(#eco-grad-vert)"
          strokeWidth="2.5"
          strokeDasharray="7 7"
          opacity="0.7"
        />
        {!reducedMotion && (
          <circle r="4.5" fill="#10b981">
            <animateMotion dur="3.4s" repeatCount="indefinite">
              <mpath href="#eco-path-vertical" />
            </animateMotion>
          </circle>
        )}
      </svg>
    </div>
  );
}

export default EcosystemFlowLines;
