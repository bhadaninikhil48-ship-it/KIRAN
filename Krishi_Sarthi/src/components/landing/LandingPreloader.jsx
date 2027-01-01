import { useEffect, useRef, useState } from "react";
import gsap from "gsap";
import kiranLogo from "../../assets/Kiran.png";

const STORAGE_KEY = "kiran_preloader_seen";

function shouldSkipPreloader() {
  if (typeof window === "undefined") return true;
  if (
    window.matchMedia &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  ) {
    return true;
  }
  try {
    return window.sessionStorage.getItem(STORAGE_KEY) === "1";
  } catch {
    return false;
  }
}

/**
 * Fast (~1.2s) once-per-session brand curtain intro revealing the live GLSL hero.
 * Completely unmounts on completion so pointer events and CustomCursor are never blocked.
 */
export function LandingPreloader() {
  const [done, setDone] = useState(() => shouldSkipPreloader());
  const overlayRef = useRef(null);
  const barRef = useRef(null);
  const percentRef = useRef(null);
  const brandRef = useRef(null);

  useEffect(() => {
    if (done) return;

    const overlay = overlayRef.current;
    const bar = barRef.current;
    const percentEl = percentRef.current;
    const brand = brandRef.current;
    if (!overlay || !bar || !percentEl) {
      setDone(true);
      return;
    }

    try {
      window.sessionStorage.setItem(STORAGE_KEY, "1");
    } catch {
      // ignore storage errors
    }

    const progress = { value: 0 };

    const tl = gsap.timeline({
      onComplete: () => {
        setDone(true);
      },
    });

    tl.fromTo(
      brand,
      { y: 12, opacity: 0.9 },
      { y: 0, opacity: 1, duration: 0.35, ease: "power2.out" },
      0
    )
      .to(
        progress,
        {
          value: 100,
          duration: 0.8,
          ease: "power2.inOut",
          onUpdate: () => {
            const rounded = Math.round(progress.value);
            if (percentRef.current) {
              percentRef.current.textContent = `${rounded}%`;
            }
          },
        },
        0.05
      )
      .fromTo(
        bar,
        { scaleX: 0 },
        { scaleX: 1, duration: 0.8, ease: "power2.inOut" },
        0.05
      )
      .to(
        overlay,
        {
          yPercent: -100,
          duration: 0.45,
          ease: "power4.inOut",
        },
        0.82
      );

    return () => {
      tl.kill();
    };
  }, [done]);

  if (done) return null;

  return (
    <div
      ref={overlayRef}
      aria-hidden="true"
      className="fixed inset-0 z-[100] bg-[#02140f] flex flex-col items-center justify-center px-6"
      style={{ willChange: "transform" }}
    >
      {/* Subtle ambient radial emerald/gold glow */}
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_45%,rgba(16,185,129,0.16),rgba(245,158,11,0.05)_40%,transparent_70%)] pointer-events-none" />

      <div ref={brandRef} className="relative z-10 flex flex-col items-center gap-5 w-full max-w-xs">
        <div className="w-16 h-16 rounded-2xl bg-white/10 border border-emerald-400/25 p-2 shadow-[0_0_40px_rgba(16,185,129,0.22)] flex items-center justify-center">
          <img
            src={kiranLogo}
            alt=""
            className="w-full h-full object-contain"
          />
        </div>

        <div className="text-center">
          <span className="font-display text-2xl font-bold tracking-[0.22em] text-white block">
            KIRAN
          </span>
          <span className="text-[10px] uppercase tracking-[0.28em] text-emerald-300/70 font-medium mt-1 block">
            Agri Exchange
          </span>
        </div>

        {/* Hairline emerald-to-gold progress bar */}
        <div className="w-full h-[2px] bg-emerald-900/70 rounded-full overflow-hidden">
          <div
            ref={barRef}
            className="h-full w-full origin-left bg-gradient-to-r from-emerald-500 via-emerald-300 to-amber-400 shadow-[0_0_10px_rgba(16,185,129,0.65)]"
            style={{ transform: "scaleX(0)", willChange: "transform" }}
          />
        </div>

        <span
          ref={percentRef}
          className="font-display text-xs font-semibold tracking-[0.2em] text-amber-300 tabular-nums"
        >
          0%
        </span>
      </div>
    </div>
  );
}

export default LandingPreloader;
