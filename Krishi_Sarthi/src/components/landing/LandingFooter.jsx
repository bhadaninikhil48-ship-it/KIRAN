import { Link } from "react-router-dom";
import kiranLogo from "../../assets/Kiran.png";
import { FooterVine } from "./FooterVine";

export function LandingFooter({ t, scrollToSection }) {
  return (
    <footer className="grain-overlay bg-[#03120e] text-gray-400 py-14 sm:py-16 border-t border-emerald-900/50 relative overflow-x-clip">
      {/* Scroll-driven climber vine weaving along the footer top border */}
      <FooterVine />
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        <div
          aria-hidden="true"
          className="absolute -top-32 left-1/2 -translate-x-1/2 w-[700px] h-[220px] bg-emerald-500/10 blur-[120px] rounded-full pointer-events-none"
        />
      </div>
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10">
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-8 mb-10">
          {/* Col 1: Platform Overview */}
          <div className="space-y-3">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-white/10 border border-white/10 p-1 flex items-center justify-center">
                <img
                  src={kiranLogo}
                  alt="KIRAN Logo"
                  className="w-full h-full object-contain"
                />
              </div>
              <span className="text-xl font-bold text-white tracking-tight">
                KIRAN
              </span>
            </div>
            <p className="text-xs text-emerald-100/60 leading-relaxed">
              {t(
                "landing.footer_brand_desc",
                "Kishan Intelligent Rate Analytics Network. Empowering Indian agriculture through direct market linkages, digital negotiations, and transparent contracts."
              )}
            </p>
          </div>

          {/* Col 2: Navigation Links */}
          <div>
            <h5 className="text-xs font-bold text-white uppercase tracking-wider mb-3">
              {t("landing.footer_col_platform", "Platform")}
            </h5>
            <ul className="space-y-2.5 text-xs">
              <li>
                <button
                  onClick={() => scrollToSection("ecosystem")}
                  className="hover:text-emerald-300 transition-colors cursor-pointer"
                >
                  {t("landing.footer_link_ecosystem", "Trade Ecosystem")}
                </button>
              </li>
              <li>
                <button
                  onClick={() => scrollToSection("participants")}
                  className="hover:text-emerald-300 transition-colors cursor-pointer"
                >
                  {t("landing.footer_link_roles", "Participant Roles")}
                </button>
              </li>
              <li>
                <button
                  onClick={() => scrollToSection("how-it-works")}
                  className="hover:text-emerald-300 transition-colors cursor-pointer"
                >
                  {t("landing.footer_link_how", "How KIRAN Works")}
                </button>
              </li>
              <li>
                <button
                  onClick={() => scrollToSection("benefits")}
                  className="hover:text-emerald-300 transition-colors cursor-pointer"
                >
                  {t("landing.footer_link_benefits", "Benefits")}
                </button>
              </li>
            </ul>
          </div>

          {/* Col 3: Role Portals */}
          <div>
            <h5 className="text-xs font-bold text-white uppercase tracking-wider mb-3">
              {t("landing.footer_col_portals", "Portals")}
            </h5>
            <ul className="space-y-2.5 text-xs">
              <li>
                <Link to="/login" className="hover:text-emerald-300 transition-colors">
                  {t("landing.footer_link_farmer_portal", "Farmer Portal")}
                </Link>
              </li>
              <li>
                <Link to="/login" className="hover:text-emerald-300 transition-colors">
                  {t("landing.footer_link_fpo_portal", "FPO Collective Exchange")}
                </Link>
              </li>
              <li>
                <Link to="/login" className="hover:text-emerald-300 transition-colors">
                  {t("landing.footer_link_buyer_center", "Institutional Buyer Center")}
                </Link>
              </li>
              <li>
                <Link to="/login" className="hover:text-emerald-300 transition-colors">
                  {t("landing.footer_link_market_intel", "Market Intelligence")}
                </Link>
              </li>
            </ul>
          </div>

          {/* Col 4: Trust & Support */}
          <div>
            <h5 className="text-xs font-bold text-white uppercase tracking-wider mb-3">
              {t("landing.footer_col_trust", "Trust & Support")}
            </h5>
            <ul className="space-y-2.5 text-xs">
              <li>
                <Link to="/support" className="hover:text-emerald-300 transition-colors">
                  {t("landing.footer_link_support_desk", "Grievance & Support Desk")}
                </Link>
              </li>
              <li>
                <Link to="/login" className="hover:text-emerald-300 transition-colors">
                  {t("landing.footer_link_contracts", "Digital Contracts")}
                </Link>
              </li>
              <li>
                <Link to="/register" className="hover:text-emerald-300 transition-colors">
                  {t("landing.footer_link_create_account", "Create Free Account")}
                </Link>
              </li>
            </ul>
          </div>
        </div>

        {/* Bottom Copyright Bar */}
        <div className="pt-8 border-t border-emerald-900/50 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-emerald-100/45">
          <p>
            {t("landing.footer_copyright", {
              year: new Date().getFullYear(),
              defaultValue: `© ${new Date().getFullYear()} KIRAN (Kishan Intelligent Rate Analytics Network). All rights reserved.`,
            })}
          </p>
          <p className="flex items-center gap-1.5">
            <span>{t("landing.footer_platform_tagline", "Modern Agricultural Trade Platform")}</span>
            <span>•</span>
            <span className="text-amber-400 font-semibold">KrishiSarthi</span>
          </p>
        </div>
      </div>
    </footer>
  );
}

export default LandingFooter;
