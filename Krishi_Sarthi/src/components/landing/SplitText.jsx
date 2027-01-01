import { useEffect, useRef } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

gsap.registerPlugin(ScrollTrigger);

/**
 * Kinetic masked word-by-word heading reveal.
 * Splits strictly on whitespace so Devanagari (Hindi/Marathi) ligatures remain intact.
 * Uses transform-only (yPercent: 105 -> 0) with NO opacity: 0 so text is never stuck hidden.
 */
export function SplitText({
  text = "",
  className = "",
  immediate = false,
  delay = 0,
  stagger = 0.045,
  duration = 0.65,
}) {
  const containerRef = useRef(null);
  const words = String(text || "").trim().split(/\s+/).filter(Boolean);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const prefersReducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    if (prefersReducedMotion) return;

    const ctx = gsap.context(() => {
      const targets = el.querySelectorAll(".split-word-inner");
      if (!targets.length) return;

      const tweenVars = {
        yPercent: 0,
        duration,
        delay,
        stagger,
        ease: "power3.out",
        clearProps: "transform",
      };

      if (immediate) {
        gsap.fromTo(targets, { yPercent: 105 }, tweenVars);
      } else {
        gsap.fromTo(targets, { yPercent: 105 }, {
          ...tweenVars,
          immediateRender: false,
          scrollTrigger: {
            trigger: el,
            start: "top 92%",
            once: true,
          },
        });
      }
    }, el);

    return () => ctx.revert();
  }, [text, immediate, delay, stagger, duration]);

  return (
    <span ref={containerRef} className={className}>
      {words.map((word, idx) => (
        <span
          key={`${word}-${idx}`}
          className="inline-block overflow-hidden align-bottom py-[0.22em] -my-[0.22em] px-[0.02em] -mx-[0.02em]"
        >
          <span className="split-word-inner inline-block pt-[0.12em] pb-[0.12em] will-change-transform">
            {word}
          </span>
          {idx < words.length - 1 ? "\u00A0" : ""}
        </span>
      ))}
    </span>
  );
}

export default SplitText;
