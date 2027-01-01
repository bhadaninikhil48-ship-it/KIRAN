import { useEffect, useRef, useState } from "react";
import gsap from "gsap";

/**
 * Custom interactive dual-element cursor (Smooth Ring + Magnetic + Morphing)
 * powered by GSAP quickTo for 60fps+ lag-free tracking on desktop landing pages.
 */
export function CustomCursor() {
  const dotRef = useRef(null);
  const ringRef = useRef(null);
  const [enabled, setEnabled] = useState(false);
  const [mode, setMode] = useState("default"); // "default" | "cta" | "participant" | "produce" | "text"
  const [label, setLabel] = useState("");
  const [visible, setVisible] = useState(false);

  // Enable only on desktop fine-pointer devices without reduced-motion preference
  useEffect(() => {
    const checkEnabled = () => {
      const isCoarse =
        window.matchMedia && window.matchMedia("(pointer: coarse)").matches;
      const isReduced =
        window.matchMedia &&
        window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      const isWide = window.innerWidth >= 1024;
      setEnabled(!isCoarse && !isReduced && isWide);
    };

    checkEnabled();
    window.addEventListener("resize", checkEnabled);
    return () => window.removeEventListener("resize", checkEnabled);
  }, []);

  useEffect(() => {
    if (!enabled) return;

    const dot = dotRef.current;
    const ring = ringRef.current;
    if (!dot || !ring) return;

    // Center both elements on pointer coordinates
    gsap.set([dot, ring], { xPercent: -50, yPercent: -50, x: -100, y: -100 });

    const dotX = gsap.quickTo(dot, "x", { duration: 0.1, ease: "power3.out" });
    const dotY = gsap.quickTo(dot, "y", { duration: 0.1, ease: "power3.out" });
    const ringX = gsap.quickTo(ring, "x", { duration: 0.34, ease: "power3.out" });
    const ringY = gsap.quickTo(ring, "y", { duration: 0.34, ease: "power3.out" });
    const ringW = gsap.quickTo(ring, "width", { duration: 0.28, ease: "power3.out" });
    const ringH = gsap.quickTo(ring, "height", { duration: 0.28, ease: "power3.out" });

    let activeMagneticEl = null;
    let activeMode = "default";

    const resetRingSize = () => {
      ringW(32);
      ringH(32);
    };

    const setCursorMode = (nextMode, nextLabel = "") => {
      if (activeMode !== nextMode) {
        activeMode = nextMode;
        setMode(nextMode);
        setLabel(nextLabel);
      }
    };

    const handleMouseMove = (e) => {
      const mx = e.clientX;
      const my = e.clientY;
      setVisible(true);

      // Dot tracks pointer tip accurately
      dotX(mx);
      dotY(my);

      // Magnetic pull toward hovered button / nav link
      if (activeMagneticEl && activeMode === "cta") {
        const rect = activeMagneticEl.getBoundingClientRect();
        const cx = rect.left + rect.width / 2;
        const cy = rect.top + rect.height / 2;
        const pullX = cx + (mx - cx) * 0.28;
        const pullY = cy + (my - cy) * 0.28;
        ringX(pullX);
        ringY(pullY);
      } else {
        ringX(mx);
        ringY(my);
      }
    };

    const handlePointerOver = (e) => {
      const target = e.target;
      if (!target || typeof target.closest !== "function") return;

      const ctaEl = target.closest("button, a, .interactive-cta");
      if (ctaEl) {
        activeMagneticEl = ctaEl;
        const rect = ctaEl.getBoundingClientRect();
        const targetW = Math.min(Math.max(rect.width + 12, 48), 160);
        const targetH = Math.min(Math.max(rect.height + 10, 44), 68);
        ringW(targetW);
        ringH(targetH);
        setCursorMode("cta", "");
        return;
      }

      const participantEl = target.closest(".participant-card");
      if (participantEl) {
        activeMagneticEl = null;
        ringW(82);
        ringH(82);
        setCursorMode("participant", "EXPLORE →");
        return;
      }

      const produceEl = target.closest(".produce-card");
      if (produceEl) {
        activeMagneticEl = null;
        ringW(76);
        ringH(76);
        setCursorMode("produce", "VIEW");
        return;
      }

      const textEl = target.closest("h1, h2, h3, h4, p, li, strong");
      if (textEl) {
        activeMagneticEl = null;
        ringW(48);
        ringH(48);
        setCursorMode("text", "");
        return;
      }

      activeMagneticEl = null;
      resetRingSize();
      setCursorMode("default", "");
    };

    const handleMouseLeave = () => {
      setVisible(false);
    };

    const handleMouseDown = () => {
      gsap.to(dot, { scale: 0.65, duration: 0.12, ease: "power2.out" });
      gsap.to(ring, { scale: 0.9, duration: 0.14, ease: "power2.out" });
    };

    const handleMouseUp = () => {
      gsap.to(dot, { scale: 1, duration: 0.18, ease: "power2.out" });
      gsap.to(ring, { scale: 1, duration: 0.22, ease: "power2.out" });
    };

    window.addEventListener("mousemove", handleMouseMove, { passive: true });
    document.addEventListener("pointerover", handlePointerOver, { passive: true });
    document.addEventListener("mouseleave", handleMouseLeave);
    window.addEventListener("mousedown", handleMouseDown);
    window.addEventListener("mouseup", handleMouseUp);

    return () => {
      window.removeEventListener("mousemove", handleMouseMove);
      document.removeEventListener("pointerover", handlePointerOver);
      document.removeEventListener("mouseleave", handleMouseLeave);
      window.removeEventListener("mousedown", handleMouseDown);
      window.removeEventListener("mouseup", handleMouseUp);
      gsap.killTweensOf([dot, ring]);
    };
  }, [enabled]);

  if (!enabled) return null;

  const isCardMode = mode === "participant" || mode === "produce";

  const ringClass = (() => {
    if (mode === "cta") {
      return "border-[#f59e0b] bg-[#f59e0b]/10 shadow-[0_0_20px_rgba(245,158,11,0.35)]";
    }
    if (isCardMode) {
      return "border-emerald-400/60 bg-emerald-950/60 backdrop-blur-[2px] shadow-[0_0_24px_rgba(16,185,129,0.35)]";
    }
    if (mode === "text") {
      return "border-emerald-400/65 bg-white/10 mix-blend-difference";
    }
    return "border-[#f59e0b]/70 bg-transparent shadow-[0_0_8px_rgba(16,185,129,0.2)]";
  })();

  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none transition-opacity duration-200 ${
        visible ? "opacity-100" : "opacity-0"
      }`}
    >
      {/* Smooth Tracking Outer Ring */}
      <div
        ref={ringRef}
        className={`fixed top-0 left-0 w-8 h-8 rounded-full border pointer-events-none z-[9998] flex items-center justify-center transition-[border-color,background-color,box-shadow,backdrop-filter] duration-250 ease-out ${ringClass}`}
        style={{ willChange: "transform, width, height" }}
      >
        {label && (
          <span className="text-[9px] font-bold tracking-[0.14em] uppercase text-amber-100 select-none whitespace-nowrap">
            {label}
          </span>
        )}
      </div>

      {/* Crisp Inner Emerald Dot */}
      <div
        ref={dotRef}
        className={`fixed top-0 left-0 w-1.5 h-1.5 bg-[#10b981] rounded-full pointer-events-none z-[9999] shadow-[0_0_8px_rgba(16,185,129,0.65)] transition-opacity duration-200 ${
          isCardMode ? "opacity-0" : "opacity-100"
        }`}
        style={{ willChange: "transform" }}
      />
    </div>
  );
}

export default CustomCursor;
