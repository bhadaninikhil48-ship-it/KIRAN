import { forwardRef } from "react";

/**
 * Ultra-thin top scroll progress bar. Accepts either a `progress` prop (0..1)
 * or a forwarded ref to the inner bar for zero-rerender scroll updates.
 */
export const ScrollProgressBar = forwardRef(function ScrollProgressBar(
  { progress = 0 },
  ref
) {
  const clamped = Math.min(Math.max(progress, 0), 1);
  return (
    <div
      aria-hidden="true"
      className="fixed top-0 left-0 right-0 h-[3px] z-[60] pointer-events-none bg-transparent"
    >
      <div
        ref={ref}
        className="h-full origin-left bg-gradient-to-r from-emerald-500 via-emerald-400 to-amber-400 shadow-[0_0_10px_rgba(16,185,129,0.65)]"
        style={{ transform: `scaleX(${clamped})`, willChange: "transform" }}
      />
    </div>
  );
});

export default ScrollProgressBar;
