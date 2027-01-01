import React from "react";
import { useTranslation } from "react-i18next";
import { Globe } from "lucide-react";
import { playClick } from "../utils/soundEngine";

const languages = [
  { code: "en", label: "English", short: "EN" },
  { code: "hi", label: "हिंदी", short: "हिं" },
  { code: "mr", label: "मराठी", short: "मरा" },
];

export function LanguageSwitcher({ variant = "floating", className = "" }) {
  const { i18n } = useTranslation();
  const currentLang = i18n.language || "en";

  const handleLanguageChange = (code) => {
    playClick();
    i18n.changeLanguage(code);
  };

  if (variant === "navbar") {
    return (
      <div className={`flex items-center bg-gray-100/90 p-0.5 rounded-xl border border-gray-200/80 ${className}`}>
        <div className="pl-1.5 pr-1 text-gray-500">
          <Globe size={14} />
        </div>
        {languages.map((lang) => {
          const isActive = currentLang.startsWith(lang.code);
          return (
            <button
              key={lang.code}
              type="button"
              onClick={() => handleLanguageChange(lang.code)}
              aria-label={`Switch language to ${lang.label}`}
              className={`px-2 py-1 text-xs rounded-lg font-medium transition-all cursor-pointer ${
                isActive
                  ? "bg-white text-emerald-700 font-bold shadow-2xs border border-gray-200/60"
                  : "text-gray-600 hover:text-gray-900 hover:bg-gray-200/50"
              }`}
            >
              <span className="hidden sm:inline">{lang.label}</span>
              <span className="sm:hidden">{lang.short}</span>
            </button>
          );
        })}
      </div>
    );
  }

  // Floating variant (rendered globally across all pages)
  return (
    <div
      className={`fixed bottom-5 right-20 sm:bottom-6 sm:right-24 z-40 select-none print:hidden flex items-center bg-white/95 backdrop-blur-md border border-gray-200/90 rounded-full shadow-xl p-1 gap-0.5 transition-all duration-200 hover:shadow-2xl ${className}`}
      role="region"
      aria-label="Language Selector"
    >
      <div className="pl-2 pr-1 text-emerald-700 flex items-center justify-center">
        <Globe size={15} />
      </div>
      {languages.map((lang) => {
        const isActive = currentLang.startsWith(lang.code);
        return (
          <button
            key={lang.code}
            type="button"
            onClick={() => handleLanguageChange(lang.code)}
            aria-label={`Change language to ${lang.label}`}
            className={`px-2.5 py-1 text-xs rounded-full font-medium transition-all duration-150 cursor-pointer ${
              isActive
                ? "bg-emerald-600 text-white font-bold shadow-xs scale-102"
                : "text-gray-700 hover:text-emerald-700 hover:bg-gray-100"
            }`}
          >
            <span className="hidden md:inline">{lang.label}</span>
            <span className="md:hidden">{lang.short}</span>
          </button>
        );
      })}
    </div>
  );
}

export default LanguageSwitcher;
