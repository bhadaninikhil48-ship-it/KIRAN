import { useEffect, useRef } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

gsap.registerPlugin(ScrollTrigger);

/**
 * Smooth rolling number counter powered by GSAP + ScrollTrigger.
 * Mutates textContent directly via ref for zero React re-renders.
 */
export function CountUp({
  end = 0,
  duration = 1.6,
  prefix = "",
  suffix = "",
  decimals = 0,
  locale = "en-IN",
  className = "",
}) {
  const spanRef = useRef(null);

  const formatValue = (val) => {
    const formatted = Number(val).toLocaleString(locale, {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    });
    return `${prefix}${formatted}${suffix}`;
  };

  useEffect(() => {
    const el = spanRef.current;
    if (!el) return;

    const prefersReducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    if (prefersReducedMotion) {
      el.textContent = formatValue(end);
      return;
    }

    const counter = { value: 0 };
    el.textContent = formatValue(0);

    const ctx = gsap.context(() => {
      gsap.to(counter, {
        value: end,
        duration,
        ease: "power2.out",
        scrollTrigger: {
          trigger: el,
          start: "top 92%",
          once: true,
        },
        onUpdate: () => {
          if (spanRef.current) {
            spanRef.current.textContent = formatValue(counter.value);
          }
        },
      });
    }, el);

    return () => ctx.revert();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [end, duration, prefix, suffix, decimals, locale]);

  return (
    <span ref={spanRef} className={`tabular-nums ${className}`}>
      {formatValue(end)}
    </span>
  );
}

export default CountUp;
