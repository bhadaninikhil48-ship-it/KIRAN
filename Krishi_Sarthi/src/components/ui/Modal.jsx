import { useEffect, useRef } from "react";
import { X } from "lucide-react";
import gsap from "gsap";
import { isReducedMotion } from "../../utils/animations";

export function Modal({
  isOpen,
  onClose,
  title,
  subtitle,
  children,
  maxWidth = "max-w-lg",
}) {
  const overlayRef = useRef(null);
  const contentRef = useRef(null);
  const onCloseRef = useRef(onClose);

  // Keep latest onClose reference without re-running open/close animation effect
  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e) => {
      if (e.key === "Escape") onCloseRef.current?.();
    };
    document.addEventListener("keydown", handleKeyDown);

    const overlayEl = overlayRef.current;
    const contentEl = contentRef.current;

    // GSAP entrance animation runs ONLY when modal transitions from closed -> open
    if (!isReducedMotion()) {
      if (overlayEl) {
        gsap.killTweensOf(overlayEl);
        gsap.fromTo(
          overlayEl,
          { opacity: 0 },
          { opacity: 1, duration: 0.2, ease: "power2.out", clearProps: "opacity" }
        );
      }
      if (contentEl) {
        gsap.killTweensOf(contentEl);
        gsap.fromTo(
          contentEl,
          { opacity: 0, scale: 0.96, y: 12 },
          { opacity: 1, scale: 1, y: 0, duration: 0.24, ease: "power2.out", clearProps: "transform,opacity" }
        );
      }
    }

    // Prevent body scroll while open
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      if (overlayEl) gsap.killTweensOf(overlayEl);
      if (contentEl) gsap.killTweensOf(contentEl);
      document.body.style.overflow = "";
    };
  }, [isOpen]);

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 md:p-6 overflow-y-auto"
    >
      {/* Backdrop */}
      <div
        ref={overlayRef}
        onClick={onClose}
        className="fixed inset-0 bg-gray-900/50 backdrop-blur-xs"
      />

      {/* Modal Dialog Content */}
      <div
        ref={contentRef}
        className={`relative w-full ${maxWidth} bg-white rounded-2xl shadow-xl border border-gray-200 z-10 overflow-hidden my-auto`}
      >
        {/* Header */}
        <div className="flex items-start justify-between p-4 sm:p-6 border-b border-gray-100">
          <div>
            <h3 className="text-lg sm:text-xl font-bold text-gray-900">
              {title}
            </h3>
            {subtitle && (
              <p className="text-xs sm:text-sm text-gray-500 mt-1">
                {subtitle}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="text-gray-400 hover:text-gray-600 hover:bg-gray-100 p-1.5 rounded-lg transition-colors"
          >
            <X size={20} />
          </button>
        </div>

        {/* Body */}
        <div className="p-4 sm:p-6 max-h-[calc(85vh-120px)] overflow-y-auto">
          {children}
        </div>
      </div>
    </div>
  );
}

export default Modal;
