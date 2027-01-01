import { useEffect, useRef, useState } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

gsap.registerPlugin(ScrollTrigger);

/**
 * Dynamically computes and scroll-scrubs a multi-layered Red Neon + Mirror-Shiny
 * SVG flow path connecting all 7 `.workflow-step` cards sequentially (01 -> 07).
 *
 * Strictly pointer-events-none and z-0 behind cards.
 * Keeps every card at opacity: 1 at all times.
 */
export function WorkflowNeonPath({ containerRef }) {
  const svgRef = useRef(null);
  const pathMeasureRef = useRef(null);
  const haloRef = useRef(null);
  const neonRef = useRef(null);
  const mirrorRef = useRef(null);
  const headOuterRef = useRef(null);
  const headCoreRef = useRef(null);

  const [geom, setGeom] = useState({ width: 0, height: 0, d: "" });

  // Measure card centers relative to containerRef and build smooth rounded SVG path
  useEffect(() => {
    const container = containerRef?.current;
    if (!container) return;

    const buildPath = () => {
      const cRect = container.getBoundingClientRect();
      if (cRect.width < 10 || cRect.height < 10) return;

      const cards = Array.from(container.querySelectorAll(".workflow-step"));
      if (cards.length < 2) return;

      const pts = cards.map((card) => {
        const r = card.getBoundingClientRect();
        return {
          cx: r.left - cRect.left + r.width / 2,
          cy: r.top - cRect.top + r.height / 2,
          top: r.top - cRect.top,
          bottom: r.bottom - cRect.top,
          left: r.left - cRect.left,
          right: r.right - cRect.left,
        };
      });

      let d = "";
      const isDesktopTwoRow = window.innerWidth >= 1024 && pts.length >= 7;

      if (isDesktopTwoRow) {
        const p0 = pts[0];
        const p3 = pts[3];
        const p4 = pts[4];
        const p6 = pts[6];

        // Exact vertical centers of Row 1 and Row 2
        const r1Y = (p0.cy + p3.cy) / 2;
        const r2Y = (p4.cy + p6.cy) / 2;
        const row1Bottom = Math.max(pts[0].bottom, pts[1].bottom, pts[2].bottom, pts[3].bottom);
        const row2Top = Math.min(pts[4].top, pts[5].top, pts[6].top);
        const gapMidY = (row1Bottom + row2Top) / 2;

        // Clean outer turn rails just outside card 04 right edge and card 05 left edge
        const outX = Math.min(p3.right + 28, cRect.width + 24);
        const inX = Math.max(p4.left - 28, -24);
        const r = Math.min(22, Math.abs(gapMidY - r1Y) * 0.42, Math.abs(r2Y - gapMidY) * 0.42);

        d = [
          // Row 1 straight across 01 -> 02 -> 03 -> 04
          `M ${p0.cx.toFixed(1)} ${r1Y.toFixed(1)}`,
          `L ${p3.right.toFixed(1)} ${r1Y.toFixed(1)}`,
          `L ${(outX - r).toFixed(1)} ${r1Y.toFixed(1)}`,
          // Rounded corner down into Row 1/Row 2 gap
          `Q ${outX.toFixed(1)} ${r1Y.toFixed(1)} ${outX.toFixed(1)} ${(r1Y + r).toFixed(1)}`,
          `L ${outX.toFixed(1)} ${(gapMidY - r).toFixed(1)}`,
          // Rounded corner left into the exact center of the gap
          `Q ${outX.toFixed(1)} ${gapMidY.toFixed(1)} ${(outX - r).toFixed(1)} ${gapMidY.toFixed(1)}`,
          `L ${(inX + r).toFixed(1)} ${gapMidY.toFixed(1)}`,
          // Rounded corner down from gap into Row 2 entry
          `Q ${inX.toFixed(1)} ${gapMidY.toFixed(1)} ${inX.toFixed(1)} ${(gapMidY + r).toFixed(1)}`,
          `L ${inX.toFixed(1)} ${(r2Y - r).toFixed(1)}`,
          // Rounded corner right into card 05
          `Q ${inX.toFixed(1)} ${r2Y.toFixed(1)} ${(inX + r).toFixed(1)} ${r2Y.toFixed(1)}`,
          // Row 2 straight across 05 -> 06 -> 07
          `L ${p6.cx.toFixed(1)} ${r2Y.toFixed(1)}`,
        ].join(" ");
      } else {
        // Mobile / Tablet: smooth vertical flow through card centers across generous gaps
        const segs = [`M ${pts[0].cx.toFixed(1)} ${pts[0].cy.toFixed(1)}`];
        for (let i = 1; i < pts.length; i++) {
          const prev = pts[i - 1];
          const curr = pts[i];
          const midY = (prev.bottom + curr.top) / 2;
          segs.push(
            `C ${prev.cx.toFixed(1)} ${midY.toFixed(1)}, ${curr.cx.toFixed(1)} ${midY.toFixed(1)}, ${curr.cx.toFixed(1)} ${curr.cy.toFixed(1)}`
          );
        }
        d = segs.join(" ");
      }

      setGeom({ width: cRect.width, height: cRect.height, d });
    };

    buildPath();
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(buildPath) : null;
    if (ro) ro.observe(container);
    window.addEventListener("resize", buildPath);
    const tId = window.setTimeout(buildPath, 150);

    return () => {
      window.clearTimeout(tId);
      window.removeEventListener("resize", buildPath);
      if (ro) ro.disconnect();
    };
  }, [containerRef]);

  // Scrub strokeDashoffset, traveling head dot, and sequential .is-neon-active card states
  useEffect(() => {
    const container = containerRef?.current;
    const measurePath = pathMeasureRef.current;
    if (!container || !measurePath || !geom.d) return;

    const totalLen = measurePath.getTotalLength();
    if (!totalLen) return;

    const strokes = [haloRef.current, neonRef.current, mirrorRef.current].filter(Boolean);
    const cards = Array.from(container.querySelectorAll(".workflow-step"));
    const prefersReducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    if (prefersReducedMotion) {
      strokes.forEach((s) => {
        s.style.strokeDasharray = `${totalLen}`;
        s.style.strokeDashoffset = "0";
      });
      if (headOuterRef.current) headOuterRef.current.style.opacity = "0";
      if (headCoreRef.current) headCoreRef.current.style.opacity = "0";
      return;
    }

    strokes.forEach((s) => {
      s.style.strokeDasharray = `${totalLen}`;
      s.style.strokeDashoffset = `${totalLen}`;
    });

    const updateHeadAndCards = (progress) => {
      const clamped = Math.min(Math.max(progress, 0), 1);
      const offset = totalLen * (1 - clamped);
      strokes.forEach((s) => {
        s.style.strokeDashoffset = `${offset}`;
      });

      const pt = measurePath.getPointAtLength(clamped * totalLen);
      const showHead = clamped > 0.01 && clamped < 0.995;
      if (headOuterRef.current) {
        headOuterRef.current.setAttribute("cx", `${pt.x}`);
        headOuterRef.current.setAttribute("cy", `${pt.y}`);
        headOuterRef.current.style.opacity = showHead ? "0.95" : "0";
      }
      if (headCoreRef.current) {
        headCoreRef.current.setAttribute("cx", `${pt.x}`);
        headCoreRef.current.setAttribute("cy", `${pt.y}`);
        headCoreRef.current.style.opacity = showHead ? "1" : "0";
      }

      // Sequentially light up each workflow card as the beam arrives
      cards.forEach((card, idx) => {
        const threshold = cards.length > 1 ? idx / cards.length + 0.04 : 0.1;
        if (clamped >= threshold) {
          if (!card.classList.contains("is-neon-active")) {
            card.classList.add("is-neon-active");
          }
        } else {
          card.classList.remove("is-neon-active");
        }
      });
    };

    const st = ScrollTrigger.create({
      trigger: container,
      start: "top 78%",
      end: "bottom 68%",
      scrub: 0.6,
      onUpdate: (self) => updateHeadAndCards(self.progress),
    });

    updateHeadAndCards(st.progress || 0);
    ScrollTrigger.refresh();

    return () => {
      st.kill();
    };
  }, [containerRef, geom]);

  if (!geom.d) return null;

  const pad = 48;

  return (
    <svg
      ref={svgRef}
      aria-hidden="true"
      width={geom.width + pad * 2}
      height={geom.height + pad * 2}
      viewBox={`${-pad} ${-pad} ${geom.width + pad * 2} ${geom.height + pad * 2}`}
      style={{ top: -pad, left: -pad, width: geom.width + pad * 2, height: geom.height + pad * 2 }}
      className="pointer-events-none absolute z-0 overflow-visible"
    >
      <defs>
        {/* Wide soft neon ambient halo blur */}
        <filter id="neon-red-halo" x="-35%" y="-35%" width="170%" height="170%">
          <feGaussianBlur stdDeviation="8" result="blur" />
        </filter>
        {/* Crisp tube neon glow */}
        <filter id="neon-red-glow" x="-30%" y="-30%" width="160%" height="160%">
          <feGaussianBlur stdDeviation="2.8" result="blur" />
          <feMerge>
            <feMergeNode in="blur" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>

      {/* Hidden exact length measurer */}
      <path ref={pathMeasureRef} d={geom.d} fill="none" stroke="none" />

      {/* Subtle muted base track */}
      <path
        d={geom.d}
        fill="none"
        stroke="#fda4af"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeDasharray="6 8"
        opacity="0.38"
      />

      {/* Wide soft ambient red halo */}
      <path
        ref={haloRef}
        d={geom.d}
        fill="none"
        stroke="#ff2e4c"
        strokeWidth="12"
        strokeLinecap="round"
        opacity="0.32"
        filter="url(#neon-red-halo)"
      />

      {/* Glowing Red Neon tube */}
      <path
        ref={neonRef}
        d={geom.d}
        fill="none"
        stroke="#ff2e4c"
        strokeWidth="4.5"
        strokeLinecap="round"
        filter="url(#neon-red-glow)"
      />

      {/* Mirror-shiny white specular inner core */}
      <path
        ref={mirrorRef}
        d={geom.d}
        fill="none"
        stroke="#fff1f2"
        strokeWidth="1.6"
        strokeLinecap="round"
        opacity="0.95"
      />

      {/* Traveling leading neon head dot */}
      <circle
        ref={headOuterRef}
        r="10"
        fill="#ff2e4c"
        opacity="0"
        filter="url(#neon-red-halo)"
      />
      <circle
        ref={headCoreRef}
        r="4"
        fill="#ffffff"
        opacity="0"
        filter="url(#neon-red-glow)"
      />
    </svg>
  );
}

export default WorkflowNeonPath;
