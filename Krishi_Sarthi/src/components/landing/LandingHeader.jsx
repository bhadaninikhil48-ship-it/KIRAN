import { useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, Menu, X, Volume2, VolumeX } from "lucide-react";
import kiranLogo from "../../assets/Kiran.png";
import LanguageSwitcher from "../LanguageSwitcher";
import { isSoundEnabled, setSoundEnabled } from "../../utils/soundEngine";

export function LandingHeader({
  t,
  scrolled,
  mobileMenuOpen,
  setMobileMenuOpen,
  scrollToSection,
}) {
  const [soundOn, setSoundOn] = useState(() => isSoundEnabled());
  const toggleSound = () => {
    const next = setSoundEnabled(!soundOn);
    setSoundOn(next);
  };

  const navItems = [
    { id: "ecosystem", label: t("landing.nav_ecosystem", "Ecosystem") },
    { id: "participants", label: t("landing.nav_who_uses", "Who Uses KIRAN") },
    { id: "how-it-works", label: t("landing.nav_how_it_works", "How It Works") },
    { id: "benefits", label: t("landing.nav_benefits", "Benefits") },
    { id: "produce", label: t("landing.nav_produce", "Produce") },
  ];

  return (
    <header
      className={`fixed top-0 left-0 right-0 z-50 transition-all duration-300 ${
        scrolled
          ? "bg-white/92 backdrop-blur-xl shadow-sm border-b border-emerald-950/10 py-3"
          : "bg-[#031812]/35 backdrop-blur-md border-b border-white/10 py-4"
      }`}
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex items-center justify-between">
        {/* Logo & Platform Name */}
        <Link to="/" className="flex items-center gap-3 group">
          <div
            className={`w-10 h-10 sm:w-11 sm:h-11 rounded-xl p-1 flex items-center justify-center transition-all duration-300 group-hover:scale-105 ${
              scrolled
                ? "bg-emerald-50 border border-emerald-200/80 shadow-2xs"
                : "bg-white/10 border border-white/20 backdrop-blur-md"
            }`}
          >
            <img
              src={kiranLogo}
              alt="KIRAN Platform Logo"
              className="w-full h-full object-contain"
            />
          </div>
          <div>
            <div className="flex items-center gap-1.5">
              <span
                className={`text-xl sm:text-2xl font-bold tracking-tight transition-colors ${
                  scrolled ? "text-emerald-950" : "text-white"
                }`}
              >
                KIRAN
              </span>
              <span
                className={`text-[10px] uppercase font-bold tracking-wider px-1.5 py-0.5 rounded border whitespace-nowrap hidden lg:inline-block transition-colors ${
                  scrolled
                    ? "bg-emerald-100/80 text-emerald-800 border-emerald-200/70"
                    : "bg-emerald-500/20 text-emerald-200 border-emerald-400/30"
                }`}
              >
                {t("landing.nav_agri_exchange", "Agri Exchange")}
              </span>
            </div>
            <p
              className={`text-[10px] font-medium tracking-tight whitespace-nowrap hidden lg:block transition-colors ${
                scrolled ? "text-gray-500" : "text-emerald-100/70"
              }`}
            >
              {t("landing.nav_kiran_full", "Kishan Intelligent Rate Analytics Network")}
            </p>
          </div>
        </Link>

        {/* Desktop Navigation Links */}
        <nav
          className={`hidden md:flex items-center gap-6 lg:gap-8 text-sm font-medium transition-colors ${
            scrolled ? "text-gray-600" : "text-emerald-100/85"
          }`}
        >
          {navItems.map((item) => (
            <button
              key={item.id}
              onClick={() => scrollToSection(item.id)}
              className={`cursor-pointer transition-colors relative py-1 after:content-[''] after:absolute after:left-0 after:bottom-0 after:w-0 after:h-[2px] after:transition-all hover:after:w-full ${
                scrolled
                  ? "hover:text-emerald-700 after:bg-emerald-600"
                  : "hover:text-white after:bg-amber-400"
              }`}
            >
              {item.label}
            </button>
          ))}
        </nav>

        {/* Desktop Direct Auth Links */}
        <div className="hidden sm:flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={toggleSound}
            title={soundOn ? "Sound On" : "Sound Off"}
            aria-label={soundOn ? "Mute interface sounds" : "Enable interface sounds"}
            aria-pressed={soundOn}
            className={`p-2 rounded-xl border transition-all cursor-pointer shrink-0 ${
              scrolled
                ? soundOn
                  ? "bg-emerald-50 border-emerald-300 text-emerald-700"
                  : "bg-gray-100/90 border-gray-200/80 text-gray-500 hover:text-gray-900"
                : soundOn
                  ? "bg-emerald-500/25 border-emerald-400/40 text-amber-300"
                  : "bg-white/10 border-white/20 text-emerald-100/80 hover:bg-white/20 hover:text-white"
            }`}
          >
            {soundOn ? <Volume2 size={16} /> : <VolumeX size={16} />}
          </button>
          <LanguageSwitcher
            variant="navbar"
            className={
              scrolled
                ? ""
                : "!bg-white/10 !border-white/20 [&_button]:!text-emerald-50 [&_button.bg-white]:!text-emerald-950 [&_button:hover]:!bg-white/20 [&_button.bg-white:hover]:!bg-white"
            }
          />
          <Link
            to="/login"
            className={`px-3.5 py-2 text-sm font-semibold rounded-xl whitespace-nowrap shrink-0 transition-all ${
              scrolled
                ? "text-gray-700 hover:text-emerald-800 hover:bg-emerald-50"
                : "text-white/90 hover:text-white hover:bg-white/10"
            }`}
          >
            {t("auth.sign_in", "Sign In")}
          </Link>
          <Link
            to="/register"
            className={`kiran-btn-shimmer px-4 py-2 text-sm font-bold rounded-xl whitespace-nowrap shrink-0 transition-all flex items-center gap-1.5 active:scale-95 ${
              scrolled
                ? "text-white bg-emerald-700 hover:bg-emerald-800 shadow-sm"
                : "text-emerald-950 bg-amber-400 hover:bg-amber-300 shadow-[0_0_24px_rgba(245,158,11,0.35)]"
            }`}
          >
            <span>{t("landing.get_started_free", "Get Started Free")}</span>
            <ArrowRight size={15} />
          </Link>
        </div>

        {/* Mobile Menu Button */}
        <button
          onClick={() => setMobileMenuOpen((prev) => !prev)}
          aria-label="Toggle Navigation Menu"
          className={`sm:hidden p-2 rounded-lg transition-colors ${
            scrolled
              ? "text-gray-700 hover:bg-gray-100"
              : "text-white hover:bg-white/10"
          }`}
        >
          {mobileMenuOpen ? <X size={22} /> : <Menu size={22} />}
        </button>
      </div>

      {/* Mobile Dropdown Menu */}
      {mobileMenuOpen && (
        <div className="sm:hidden px-4 pt-3 pb-5 bg-white/98 backdrop-blur-xl border-b border-gray-200 space-y-3 shadow-xl">
          <div className="flex justify-center pb-2">
            <LanguageSwitcher variant="navbar" />
          </div>
          <div className="flex flex-col space-y-1.5 text-sm font-semibold text-gray-700">
            <button
              onClick={() => scrollToSection("ecosystem")}
              className="text-left py-2 px-3 rounded-lg hover:bg-emerald-50 hover:text-emerald-800 transition-colors"
            >
              {t("landing.nav_ecosystem", "Ecosystem")}
            </button>
            <button
              onClick={() => scrollToSection("participants")}
              className="text-left py-2 px-3 rounded-lg hover:bg-emerald-50 hover:text-emerald-800 transition-colors"
            >
              {t("landing.nav_who_uses", "Who Uses KIRAN")}
            </button>
            <button
              onClick={() => scrollToSection("how-it-works")}
              className="text-left py-2 px-3 rounded-lg hover:bg-emerald-50 hover:text-emerald-800 transition-colors"
            >
              {t("landing.nav_how_it_works", "How It Works")}
            </button>
            <button
              onClick={() => scrollToSection("benefits")}
              className="text-left py-2 px-3 rounded-lg hover:bg-emerald-50 hover:text-emerald-800 transition-colors"
            >
              {t("landing.nav_benefits_trust", "Benefits & Trust")}
            </button>
            <button
              onClick={() => scrollToSection("produce")}
              className="text-left py-2 px-3 rounded-lg hover:bg-emerald-50 hover:text-emerald-800 transition-colors"
            >
              {t("landing.nav_commodities_supported", "Commodities Supported")}
            </button>
          </div>
          <div className="pt-3 border-t border-gray-100 flex flex-col gap-2">
            <Link
              to="/login"
              className="w-full text-center py-2.5 text-sm font-bold text-gray-700 bg-gray-100 rounded-xl hover:bg-gray-200 transition-colors"
            >
              {t("auth.sign_in", "Sign In")}
            </Link>
            <Link
              to="/register"
              className="w-full text-center py-2.5 text-sm font-bold text-white bg-emerald-700 rounded-xl hover:bg-emerald-800 transition-colors flex items-center justify-center gap-1.5"
            >
              <span>{t("landing.get_started_free", "Get Started Free")}</span>
              <ArrowRight size={15} />
            </Link>
          </div>
        </div>
      )}
    </header>
  );
}

export default LandingHeader;
