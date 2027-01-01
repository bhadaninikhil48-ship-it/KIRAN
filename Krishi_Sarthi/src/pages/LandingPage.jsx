import { useState, useEffect, useRef } from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import Lenis from "lenis";
import {
  ArrowRight,
  ShieldCheck,
  CheckCircle2,
  Users,
  ShoppingBasket,
  ChevronRight,
  Sparkles,
  Leaf,
  Scale,
} from "lucide-react";
import heroImg from "../assets/landing/hero.jpg";
import { CropImage } from "../components/ui/CropImage";
import { translateCrop } from "../utils/translationHelpers";
import { KiranShaderCanvas } from "../components/landing/KiranShaderCanvas";
import { ScrollProgressBar } from "../components/landing/ScrollProgressBar";
import { LandingHeader } from "../components/landing/LandingHeader";
import { LandingFooter } from "../components/landing/LandingFooter";
import { CustomCursor } from "../components/landing/CustomCursor";
import { MandiPriceTicker } from "../components/landing/MandiPriceTicker";
import { SplitText } from "../components/landing/SplitText";
import { CountUp } from "../components/landing/CountUp";
import { EcosystemFlowLines } from "../components/landing/EcosystemFlowLines";
import { LandingPreloader } from "../components/landing/LandingPreloader";
import { WorkflowNeonPath } from "../components/landing/WorkflowNeonPath";
import { KiranGlobe } from "../components/landing/KiranGlobe";
import { GrowthJourneyCanvas } from "../components/landing/GrowthJourneyCanvas";
import { MandiPriceCalculator } from "../components/landing/MandiPriceCalculator";
import { SectionProgressRail } from "../components/landing/SectionProgressRail";
import {
  getLandingParticipants,
  getWorkflowSteps,
  getKeyBenefits,
  SAMPLE_CROPS,
} from "../components/landing/landingData";

gsap.registerPlugin(ScrollTrigger);

export function LandingPage() {
  const { t } = useTranslation();
  const rootRef = useRef(null);
  const lenisRef = useRef(null);
  const heroVisualRef = useRef(null);
  const progressBarRef = useRef(null);
  const heroScrollRef = useRef(0);
  const workflowGridRef = useRef(null);

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [activeEcoNode, setActiveEcoNode] = useState(null);

  const participants = getLandingParticipants(t);
  const workflowSteps = getWorkflowSteps(t);
  const keyBenefits = getKeyBenefits(t);

  // Smooth scrolling (Lenis) synced with GSAP ScrollTrigger + reveal animations
  useEffect(() => {
    const prefersReducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    let lenis = null;
    let rafCallback = null;
    let lastScrolled = false;

    const onScroll = () => {
      const y = window.scrollY || document.documentElement.scrollTop || 0;
      const docHeight = Math.max(
        document.documentElement.scrollHeight - window.innerHeight,
        1
      );
      const nextScrolled = y > 32;
      if (nextScrolled !== lastScrolled) {
        lastScrolled = nextScrolled;
        setScrolled(nextScrolled);
      }
      const progress = Math.min(Math.max(y / docHeight, 0), 1);
      if (progressBarRef.current) {
        progressBarRef.current.style.transform = `scaleX(${progress})`;
      }
      heroScrollRef.current = Math.min(
        Math.max(y / Math.max(window.innerHeight, 1), 0),
        1
      );
    };

    if (!prefersReducedMotion) {
      lenis = new Lenis({
        duration: 1.05,
        easing: (x) => Math.min(1, 1.001 - Math.pow(2, -10 * x)),
        smoothWheel: true,
        touchMultiplier: 1.15,
      });
      lenisRef.current = lenis;

      lenis.on("scroll", () => {
        ScrollTrigger.update();
        onScroll();
      });
      rafCallback = (time) => {
        lenis.raf(time * 1000);
      };
      gsap.ticker.add(rafCallback);
      gsap.ticker.lagSmoothing(0);
    }

    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });

    // Delegated pointer tracker for Linear/Stripe-style .spotlight-card glow (zero React re-renders)
    const onSpotlightMove = (e) => {
      const target = e.target;
      if (!target || typeof target.closest !== "function") return;
      const card = target.closest(".spotlight-card");
      if (!card) return;
      const rect = card.getBoundingClientRect();
      card.style.setProperty("--spot-x", `${e.clientX - rect.left}px`);
      card.style.setProperty("--spot-y", `${e.clientY - rect.top}px`);
    };
    const rootEl = rootRef.current;
    if (rootEl && !prefersReducedMotion) {
      rootEl.addEventListener("pointermove", onSpotlightMove, { passive: true });
    }

    const refreshTriggers = () => {
      ScrollTrigger.refresh();
    };

    const ctx = gsap.context(() => {
      if (prefersReducedMotion) return;

      // Hero: always 100% visible immediately, subtle transform glide only
      gsap.fromTo(
        ".hero-reveal",
        { y: 14 },
        {
          y: 0,
          duration: 0.55,
          ease: "power2.out",
          stagger: 0.05,
          clearProps: "transform",
        }
      );

      gsap.fromTo(
        ".hero-visual-card",
        { y: 16, scale: 0.985 },
        {
          y: 0,
          scale: 1,
          duration: 0.6,
          ease: "power2.out",
          clearProps: "transform",
        }
      );

      // Ecosystem scrubbed progress line
      gsap.fromTo(
        ".eco-progress-line",
        { scaleX: 0 },
        {
          scaleX: 1,
          ease: "none",
          scrollTrigger: {
            trigger: "#ecosystem",
            start: "top 88%",
            end: "center 45%",
            scrub: 0.4,
          },
        }
      );

      // Safe transform-only card reveals: cards are ALWAYS at opacity: 1
      const safeReveal = (selector, trigger, extra = {}) => {
        const nodes = gsap.utils.toArray(selector);
        if (!nodes.length) return;
        gsap.fromTo(
          nodes,
          { y: 18 },
          {
            y: 0,
            duration: 0.55,
            stagger: extra.stagger ?? 0.06,
            ease: "power2.out",
            immediateRender: false,
            clearProps: "transform",
            scrollTrigger: {
              trigger,
              start: "top 96%",
              once: true,
            },
          }
        );
      };

      safeReveal(".eco-card", "#ecosystem", { stagger: 0.09 });
      safeReveal(".participant-card", "#participants", { stagger: 0.1 });
      safeReveal(".workflow-step", "#how-it-works", { stagger: 0.05 });
      safeReveal(".benefit-card", "#benefits", { stagger: 0.06 });
      safeReveal(".produce-card", "#produce", { stagger: 0.04 });

      // Workflow timeline scrubbed bar
      gsap.fromTo(
        ".workflow-progress-bar",
        { scaleX: 0 },
        {
          scaleX: 1,
          ease: "none",
          scrollTrigger: {
            trigger: "#how-it-works",
            start: "top 90%",
            end: "bottom 70%",
            scrub: 0.4,
          },
        }
      );

      // Generic section header & trust/CTA reveals (transform-only, always visible)
      gsap.utils.toArray(".reveal-up").forEach((el) => {
        gsap.fromTo(
          el,
          { y: 16 },
          {
            y: 0,
            duration: 0.5,
            ease: "power2.out",
            immediateRender: false,
            clearProps: "transform",
            scrollTrigger: {
              trigger: el,
              start: "top 96%",
              once: true,
            },
          }
        );
      });
    }, rootRef);

    // Refresh ScrollTrigger after Lenis, fonts, and images finish loading
    const refreshTimer = window.setTimeout(refreshTriggers, 120);
    window.addEventListener("load", refreshTriggers);
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(refreshTriggers).catch(() => {});
    }
    const imgs = rootRef.current ? Array.from(rootRef.current.querySelectorAll("img")) : [];
    const onImgLoad = () => ScrollTrigger.refresh();
    imgs.forEach((img) => {
      if (!img.complete) img.addEventListener("load", onImgLoad, { once: true });
    });

    return () => {
      window.clearTimeout(refreshTimer);
      window.removeEventListener("load", refreshTriggers);
      window.removeEventListener("scroll", onScroll);
      if (rootEl && !prefersReducedMotion) {
        rootEl.removeEventListener("pointermove", onSpotlightMove);
      }
      imgs.forEach((img) => img.removeEventListener("load", onImgLoad));
      ctx.revert();
      if (rafCallback) gsap.ticker.remove(rafCallback);
      if (lenis) {
        lenis.destroy();
        lenisRef.current = null;
      }
    };
  }, []);

  const scrollToSection = (id) => {
    setMobileMenuOpen(false);
    const element = document.getElementById(id);
    if (!element) return;
    if (lenisRef.current) {
      lenisRef.current.scrollTo(element, { offset: -72, duration: 1.1 });
    } else {
      element.scrollIntoView({ behavior: "smooth" });
    }
  };

  // Subtle 3D tilt on hero visual card
  const handleHeroTiltMove = (e) => {
    const card = heroVisualRef.current;
    if (!card) return;
    const rect = card.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width - 0.5;
    const py = (e.clientY - rect.top) / rect.height - 0.5;
    card.style.transform = `perspective(1000px) rotateY(${px * 8}deg) rotateX(${-py * 8}deg)`;
  };

  const handleHeroTiltLeave = () => {
    const card = heroVisualRef.current;
    if (!card) return;
    card.style.transform = "perspective(1000px) rotateY(0deg) rotateX(0deg)";
  };

  return (
    <div
      ref={rootRef}
      className="landing-page-root min-h-screen bg-[#fafbf9] text-gray-900 selection:bg-emerald-200 selection:text-emerald-950 font-sans"
    >
      {/* Once-per-session Brand Curtain Preloader (~1.2s) */}
      <LandingPreloader />

      {/* Interactive Custom Cursor (desktop fine-pointer only) */}
      <CustomCursor />

      {/* Top Scroll Progress Bar */}
      <ScrollProgressBar ref={progressBarRef} />

      {/* Left-edge Vertical Chapter Progress Rail (desktop lg+ only) */}
      <SectionProgressRail onNavigate={scrollToSection} />

      {/* 1. Sticky Glassmorphic Navigation Bar */}
      <LandingHeader
        t={t}
        scrolled={scrolled}
        mobileMenuOpen={mobileMenuOpen}
        setMobileMenuOpen={setMobileMenuOpen}
        scrollToSection={scrollToSection}
      />

      {/* 2. Hero Section with Custom GLSL WebGL Crop-Wave Canvas */}
      <section
        id="hero"
        className="grain-overlay relative min-h-[96vh] flex items-center pt-28 sm:pt-32 pb-20 sm:pb-28 bg-[#031812] text-white overflow-x-clip overflow-y-hidden"
      >
        <KiranShaderCanvas scrollProgressRef={heroScrollRef} />

        {/* Subtle gradient overlay for crisp text legibility */}
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-b from-[#031812]/55 via-[#031812]/25 to-[#031812]/90 pointer-events-none"
        />

        {/* Curved bottom mask into light editorial canvas */}
        <div
          aria-hidden="true"
          className="absolute bottom-0 left-0 right-0 h-20 bg-gradient-to-t from-[#fafbf9] to-transparent pointer-events-none"
        />

        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10 w-full">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-14 items-center">
            {/* Hero Left Column */}
            <div className="lg:col-span-7 text-center lg:text-left space-y-6">
              {/* Main Display Heading */}
              <h1 className="hero-reveal font-display text-4xl sm:text-5xl lg:text-[3.65rem] font-bold text-white tracking-[-0.025em] leading-[1.08]">
                <SplitText
                  text={t("landing.hero_title_1", "Connecting")}
                  immediate
                  delay={0.04}
                />{" "}
                <SplitText
                  text={t("landing.hero_farmers_fpos", "Farmers, FPOs")}
                  immediate
                  delay={0.12}
                  className="bg-gradient-to-r from-emerald-300 via-emerald-200 to-amber-300 bg-clip-text text-transparent [&_.split-word-inner]:pt-[0.12em] [&_.split-word-inner]:pb-[0.1em] [&_.split-word-inner]:bg-gradient-to-r [&_.split-word-inner]:from-emerald-300 [&_.split-word-inner]:via-emerald-200 [&_.split-word-inner]:to-amber-300 [&_.split-word-inner]:bg-clip-text [&_.split-word-inner]:text-transparent"
                />{" "}
                <SplitText
                  text={t("landing.hero_title_2", "& Direct Buyers for Smarter Agricultural Trade")}
                  immediate
                  delay={0.22}
                />
              </h1>

              {/* Supporting Value Proposition */}
              <p className="hero-reveal text-base sm:text-lg text-emerald-100/80 leading-relaxed max-w-2xl mx-auto lg:mx-0">
                {t(
                  "landing.hero_subtitle",
                  "KIRAN unites agricultural producers, collective FPOs, and verified institutional buyers on a transparent digital exchange."
                )}
              </p>

              {/* CTA Buttons */}
              <div className="hero-reveal flex flex-col sm:flex-row items-center justify-center lg:justify-start gap-4 pt-2">
                <Link
                  to="/register"
                  className="kiran-btn-shimmer w-full sm:w-auto px-7 py-4 rounded-2xl bg-amber-400 hover:bg-amber-300 text-emerald-950 font-bold text-base shadow-[0_10px_35px_rgba(245,158,11,0.32)] active:scale-95 transition-all flex items-center justify-center gap-2"
                >
                  <span>{t("landing.get_started_free", "Get Started Free")}</span>
                  <ArrowRight size={18} />
                </Link>

                <button
                  onClick={() => scrollToSection("how-it-works")}
                  className="w-full sm:w-auto px-6 py-4 rounded-2xl bg-white/10 hover:bg-white/18 border border-white/20 text-white font-semibold text-base backdrop-blur-md transition-all cursor-pointer flex items-center justify-center gap-2"
                >
                  <span>{t("landing.explore_workflow", "Explore Workflow")}</span>
                  <ChevronRight size={18} className="text-emerald-300" />
                </button>
              </div>

              {/* Verified Platform Anchors */}
              <div className="hero-reveal pt-5 flex flex-wrap items-center justify-center lg:justify-start gap-x-6 gap-y-2 text-xs text-emerald-100/75 font-medium">
                <div className="flex items-center gap-1.5">
                  <CheckCircle2 size={15} className="text-emerald-400 shrink-0" />
                  <span>{t("landing.verified_participants", "Verified Participants")}</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <CheckCircle2 size={15} className="text-emerald-400 shrink-0" />
                  <span>{t("landing.binding_contracts", "Binding Contracts")}</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <CheckCircle2 size={15} className="text-emerald-400 shrink-0" />
                  <span>{t("landing.five_stage_tracking", "5-Stage Tracking")}</span>
                </div>
              </div>
            </div>

            {/* Hero Right Column: 3D Tilt Photo Frame + Floating Glass Cards */}
            <div className="lg:col-span-5 relative hero-visual-card">
              <div
                ref={heroVisualRef}
                onMouseMove={handleHeroTiltMove}
                onMouseLeave={handleHeroTiltLeave}
                className="relative mx-auto max-w-md lg:max-w-none transition-transform duration-300 ease-out"
                style={{ willChange: "transform" }}
              >
                <div className="rounded-3xl overflow-hidden shadow-[0_30px_80px_rgba(0,0,0,0.45)] border border-white/20 bg-emerald-950 aspect-[4/3] relative group">
                  <img
                    src={heroImg}
                    alt="Indian agricultural partners agreeing on agricultural trade in a golden wheat field"
                    loading="eager"
                    decoding="sync"
                    fetchPriority="high"
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-700"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#031812]/95 via-[#031812]/45 to-transparent pointer-events-none" />

                  {/* Photo Caption Badge (positioned safely above floating bottom card) */}
                  <div className="absolute bottom-14 sm:bottom-12 left-4 right-4 text-white">
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-300">
                      <Sparkles size={14} />
                      <span>{t("landing.hero_caption_tag", "Direct Farmgate-to-Enterprise Linkage")}</span>
                    </div>
                    <p className="text-sm font-bold mt-1 leading-snug drop-shadow">
                      {t("landing.hero_caption_title", "Transparent agreements across the agricultural value chain")}
                    </p>
                  </div>
                </div>

                {/* Floating Trust Card Top-Right */}
                <div className="kiran-float-slow absolute -top-5 -right-2 sm:-right-4 z-20 bg-[#04241b]/92 backdrop-blur-xl rounded-2xl border border-emerald-400/25 p-3.5 shadow-2xl flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-emerald-500/20 border border-emerald-400/30 text-emerald-300 flex items-center justify-center shrink-0">
                    <ShieldCheck size={20} />
                  </div>
                  <div>
                    <span className="text-[10px] font-bold text-emerald-200/70 block uppercase tracking-wider whitespace-nowrap">
                      {t("landing.floating_protection_tag", "Trade Protection")}
                    </span>
                    <span className="text-xs font-bold text-white whitespace-nowrap">
                      {t("landing.floating_protection_title", "Digital Legal Contracts")}
                    </span>
                  </div>
                </div>

                {/* Floating Metrics Card Bottom-Left */}
                <div className="kiran-float-delayed absolute -bottom-7 left-2 sm:-left-4 z-20 bg-[#04241b]/92 backdrop-blur-xl rounded-2xl border border-amber-400/25 p-3.5 shadow-2xl flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-amber-400/15 border border-amber-400/30 text-amber-300 flex items-center justify-center shrink-0">
                    <Scale size={20} />
                  </div>
                  <div>
                    <span className="text-[10px] font-bold text-amber-200/75 block uppercase tracking-wider whitespace-nowrap">
                      {t("landing.floating_transparency_tag", "Price Transparency")}
                    </span>
                    <span className="text-xs font-bold text-white whitespace-nowrap">
                      {t("landing.floating_transparency_title", "Real Mandi Benchmarks")}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Live Mandi Price Benchmark Ticker */}
      <MandiPriceTicker />

      {/* Post-Hero Growth Journey Wrapper (Seed -> GLSL Water Ripple -> Light Tree) */}
      <div id="growth-journey-wrapper" className="relative">
        <GrowthJourneyCanvas triggerId="growth-journey-wrapper" />

        {/* 3. Interactive Ecosystem Relationship Section */}
        <section
          id="ecosystem"
          className="relative z-10 py-20 sm:py-28 bg-[#fafbf9]/68 overflow-x-clip"
        >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="reveal-up text-center max-w-3xl mx-auto mb-16">
            <span className="text-xs font-bold text-emerald-800 tracking-wider uppercase bg-emerald-100/80 px-3.5 py-1 rounded-full border border-emerald-200">
              {t("landing.ecosystem_badge", "The Trade Ecosystem")}
            </span>
            <h2 className="font-display text-3xl sm:text-4xl lg:text-5xl font-bold text-gray-950 mt-4 tracking-tight">
              <SplitText text={t("landing.ecosystem_title", "How Farmer, FPO & Buyer Connect")} />
            </h2>
            <p className="text-sm sm:text-base text-gray-600 mt-4 leading-relaxed">
              {t(
                "landing.ecosystem_subtitle",
                "KIRAN replaces fragmented middlemen with an open, direct exchange that empowers individual growers, enables collective aggregation, and fulfills enterprise procurement requirements."
              )}
            </p>
          </div>

          {/* Interactive Live Ecosystem SVG Data Flow */}
          <div className="relative">
            <EcosystemFlowLines activeNode={activeEcoNode} />

            {/* Scroll-Scrubbed Accent Track (Desktop) */}
            <div
              aria-hidden="true"
              className="hidden md:block absolute top-1/2 left-12 right-12 h-[2px] -translate-y-1/2 bg-emerald-100/70 rounded-full overflow-hidden z-0"
            >
              <div className="eco-progress-line h-full w-full origin-left bg-gradient-to-r from-emerald-500 via-teal-400 to-amber-400 shadow-[0_0_16px_rgba(16,185,129,0.5)]" />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6 lg:gap-8 relative z-10">
              {/* Step 1: Farmer */}
              <div
                onMouseEnter={() => setActiveEcoNode("farmer")}
                onMouseLeave={() => setActiveEcoNode(null)}
                className={`eco-card spotlight-card bg-white rounded-3xl border p-7 shadow-xs flex flex-col justify-between transition-all duration-300 group ${
                  activeEcoNode === "farmer" || activeEcoNode === "fpo"
                    ? "border-emerald-400 shadow-[0_18px_45px_rgba(16,185,129,0.16)] -translate-y-1"
                    : "border-gray-200/90 hover:border-emerald-400 hover:shadow-xl hover:-translate-y-1"
                }`}
              >
                <div>
                  <div className="flex items-center justify-between mb-5">
                    <div className="w-13 h-13 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-700 flex items-center justify-center group-hover:scale-110 transition-transform duration-300">
                      <Leaf size={24} />
                    </div>
                    <span className="text-[11px] font-bold text-emerald-700/70 uppercase tracking-widest">
                      {t("landing.eco_step1_tag", "Origin")}
                    </span>
                  </div>
                  <h3 className="font-display text-xl font-bold text-gray-950 tracking-tight">
                    {t("landing.eco_step1_title", "1. Individual Farmers")}
                  </h3>
                  <p className="text-sm text-gray-600 mt-2.5 leading-relaxed">
                    {t(
                      "landing.eco_step1_desc",
                      "Harvest produce is graded and listed with precise quantity, acceptable price benchmarks, and preferred delivery hubs."
                    )}
                  </p>
                  <div className="mt-5 pt-4 border-t border-gray-100 text-xs text-emerald-800 font-semibold flex items-center gap-2">
                    <CheckCircle2 size={15} className="text-emerald-600 shrink-0" />
                    <span>{t("landing.eco_step1_feature", "Produce Listing & Mandi Rates")}</span>
                  </div>
                </div>
                <div className="mt-6 pt-4 border-t border-gray-100 flex items-center justify-between text-xs font-semibold text-gray-400">
                  <span>{t("landing.eco_step1_flow", "Supply Generation")}</span>
                  <ArrowRight size={15} className="text-emerald-600 hidden md:block group-hover:translate-x-1 transition-transform" />
                </div>
              </div>

              {/* Step 2: FPO Aggregation */}
              <div
                onMouseEnter={() => setActiveEcoNode("fpo")}
                onMouseLeave={() => setActiveEcoNode(null)}
                className={`eco-card spotlight-card bg-white rounded-3xl border p-7 shadow-xs flex flex-col justify-between transition-all duration-300 group ${
                  activeEcoNode === "fpo"
                    ? "border-teal-400 shadow-[0_18px_45px_rgba(20,184,166,0.18)] -translate-y-1"
                    : "border-gray-200/90 hover:border-teal-400 hover:shadow-xl hover:-translate-y-1"
                }`}
              >
                <div>
                  <div className="flex items-center justify-between mb-5">
                    <div className="w-13 h-13 rounded-2xl bg-teal-50 border border-teal-200 text-teal-700 flex items-center justify-center group-hover:scale-110 transition-transform duration-300">
                      <Users size={24} />
                    </div>
                    <span className="text-[11px] font-bold text-teal-700/70 uppercase tracking-widest">
                      {t("landing.eco_step2_tag", "Aggregation")}
                    </span>
                  </div>
                  <h3 className="font-display text-xl font-bold text-gray-950 tracking-tight">
                    {t("landing.eco_step2_title", "2. FPO Collective Supply")}
                  </h3>
                  <p className="text-sm text-gray-600 mt-2.5 leading-relaxed">
                    {t(
                      "landing.eco_step2_desc",
                      "Farmer Producer Organizations aggregate produce across member farms to fulfill large industrial lots and gain superior bargaining."
                    )}
                  </p>
                  <div className="mt-5 pt-4 border-t border-gray-100 text-xs text-teal-800 font-semibold flex items-center gap-2">
                    <CheckCircle2 size={15} className="text-teal-600 shrink-0" />
                    <span>{t("landing.eco_step2_feature", "Bulk Aggregation & Better Margins")}</span>
                  </div>
                </div>
                <div className="mt-6 pt-4 border-t border-gray-100 flex items-center justify-between text-xs font-semibold text-gray-400">
                  <span>{t("landing.eco_step2_flow", "Consolidated Supply")}</span>
                  <ArrowRight size={15} className="text-teal-600 hidden md:block group-hover:translate-x-1 transition-transform" />
                </div>
              </div>

              {/* Step 3: Institutional Buyers */}
              <div
                onMouseEnter={() => setActiveEcoNode("buyer")}
                onMouseLeave={() => setActiveEcoNode(null)}
                className={`eco-card spotlight-card bg-white rounded-3xl border p-7 shadow-xs flex flex-col justify-between transition-all duration-300 group ${
                  activeEcoNode === "buyer" || activeEcoNode === "fpo"
                    ? "border-amber-400 shadow-[0_18px_45px_rgba(245,158,11,0.18)] -translate-y-1"
                    : "border-gray-200/90 hover:border-amber-400 hover:shadow-xl hover:-translate-y-1"
                }`}
              >
                <div>
                  <div className="flex items-center justify-between mb-5">
                    <div className="w-13 h-13 rounded-2xl bg-amber-50 border border-amber-200 text-amber-700 flex items-center justify-center group-hover:scale-110 transition-transform duration-300">
                      <ShoppingBasket size={24} />
                    </div>
                    <span className="text-[11px] font-bold text-amber-700/80 uppercase tracking-widest">
                      {t("landing.eco_step3_tag", "Procurement")}
                    </span>
                  </div>
                  <h3 className="font-display text-xl font-bold text-gray-950 tracking-tight">
                    {t("landing.eco_step3_title", "3. Institutional Buyers")}
                  </h3>
                  <p className="text-sm text-gray-600 mt-2.5 leading-relaxed">
                    {t(
                      "landing.eco_step3_desc",
                      "Food processors, retail buyers, and exporters post required quantities, negotiate rates with sellers, and confirm legal deeds."
                    )}
                  </p>
                  <div className="mt-5 pt-4 border-t border-gray-100 text-xs text-amber-800 font-semibold flex items-center gap-2">
                    <CheckCircle2 size={15} className="text-amber-600 shrink-0" />
                    <span>{t("landing.eco_step3_feature", "Transparent Bidding & Contract Enforcement")}</span>
                  </div>
                </div>
                <div className="mt-6 pt-4 border-t border-gray-100 flex items-center justify-between text-xs font-semibold text-gray-400">
                  <span>{t("landing.eco_step3_flow", "Contract & Settlement")}</span>
                  <CheckCircle2 size={15} className="text-amber-600" />
                </div>
              </div>
            </div>
          </div>

          {/* Core Engine Banner */}
          <div className="reveal-up mt-10 bg-gradient-to-r from-[#022c22] via-emerald-900 to-[#06382b] rounded-3xl p-7 sm:p-10 text-white shadow-xl border border-emerald-700/40 flex flex-col md:flex-row items-center justify-between gap-6 relative overflow-hidden">
            <div
              aria-hidden="true"
              className="absolute -right-20 -top-20 w-72 h-72 rounded-full bg-amber-400/15 blur-3xl pointer-events-none"
            />
            <div className="space-y-2 text-center md:text-left relative z-10">
              <span className="text-xs font-bold tracking-widest text-amber-300 uppercase">
                {t("landing.engine_tag", "The Core Engine")}
              </span>
              <h4 className="font-display text-xl sm:text-2xl lg:text-3xl font-bold tracking-tight">
                {t("landing.engine_title", "KIRAN Digital Contract & Fulfillment Engine")}
              </h4>
              <p className="text-sm text-emerald-100/80 max-w-xl leading-relaxed">
                {t(
                  "landing.engine_desc",
                  "Resolves negotiations into binding digital contracts, tracks transit stages, and ensures guaranteed clarity for every quintal traded."
                )}
              </p>
            </div>
            <Link
              to="/register"
              className="kiran-btn-shimmer relative z-10 px-6 py-3.5 bg-amber-400 hover:bg-amber-300 text-emerald-950 font-bold rounded-xl transition-all shrink-0 text-sm shadow-lg"
            >
              {t("landing.engine_cta", "Join the Exchange →")}
            </Link>
          </div>
        </div>
      </section>

      {/* 4. Who Uses KIRAN */}
      <section id="participants" className="relative z-10 py-20 sm:py-28 bg-white/70">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="reveal-up text-center max-w-3xl mx-auto mb-16">
            <span className="text-xs font-bold text-emerald-800 tracking-wider uppercase bg-emerald-100/80 px-3.5 py-1 rounded-full border border-emerald-200">
              {t("landing.roles_badge", "Platform Roles")}
            </span>
            <h2 className="font-display text-3xl sm:text-4xl lg:text-5xl font-bold text-gray-950 mt-4 tracking-tight">
              <SplitText text={t("landing.roles_title", "Designed for the Entire Agricultural Value Chain")} />
            </h2>
            <p className="text-sm sm:text-base text-gray-600 mt-4 leading-relaxed">
              {t(
                "landing.roles_subtitle",
                "Every participant enjoys a role-tailored dashboard equipped with real data, digital negotiation capabilities, and transparent contract execution."
              )}
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
            {participants.map((item) => (
              <div
                key={item.id}
                className={`participant-card spotlight-card bg-white rounded-3xl border border-gray-200 overflow-hidden shadow-xs hover:shadow-2xl hover:-translate-y-1.5 transition-all duration-400 flex flex-col justify-between ${item.accentBorder} group`}
              >
                <div>
                  <div className="relative h-60 sm:h-68 overflow-hidden bg-emerald-950">
                    <img
                      src={item.image}
                      alt={item.imageAlt}
                      loading="eager"
                      className="w-full h-full object-cover group-hover:scale-108 transition-transform duration-700"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-[#031812]/90 via-[#031812]/25 to-transparent" />
                    <div className="absolute bottom-5 left-5 right-5">
                      <span
                        className={`text-[11px] font-bold px-2.5 py-1 rounded-full border backdrop-blur-md ${item.badgeColor}`}
                      >
                        {item.roleLabel}
                      </span>
                      <h3 className="font-display text-xl sm:text-2xl font-bold text-white mt-2 tracking-tight">
                        {item.title}
                      </h3>
                    </div>
                  </div>

                  <div className="p-6 sm:p-7 space-y-4">
                    <p className="text-sm text-gray-700 font-medium leading-relaxed">
                      "{item.headline}"
                    </p>
                    <div className="space-y-2.5 pt-3 border-t border-gray-100 text-xs sm:text-[13px] text-gray-600">
                      {item.features.map((feat, idx) => (
                        <div key={idx} className="flex items-start gap-2.5">
                          <CheckCircle2
                            size={16}
                            className="text-emerald-600 shrink-0 mt-0.5"
                          />
                          <span className="leading-snug">{feat}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="p-6 sm:p-7 pt-0">
                  <Link
                    to={`/register?role=${item.ctaRole || "farmer"}`}
                    state={{ role: item.ctaRole || "farmer" }}
                    className="w-full py-3.5 rounded-xl bg-gray-50 border border-gray-200 hover:border-emerald-600 hover:bg-emerald-700 text-gray-900 hover:text-white font-bold text-sm transition-all duration-200 flex items-center justify-center gap-2"
                  >
                    <span>{item.ctaText}</span>
                    <ArrowRight size={15} />
                  </Link>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 5. How KIRAN Works (7-Step Scroll Timeline) */}
      <section
        id="how-it-works"
        className="relative z-10 py-20 sm:py-28 bg-[#f4f7f4]/68 border-t border-b border-emerald-900/10"
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="reveal-up text-center max-w-3xl mx-auto mb-12">
            <span className="text-xs font-bold text-emerald-800 tracking-wider uppercase bg-emerald-100/80 px-3.5 py-1 rounded-full border border-emerald-200">
              {t("landing.workflow_badge", "Clear & Transparent Flow")}
            </span>
            <h2 className="font-display text-3xl sm:text-4xl lg:text-5xl font-bold text-gray-950 mt-4 tracking-tight">
              <SplitText text={t("landing.workflow_title", "How KIRAN Works")} />
            </h2>
            <p className="text-sm sm:text-base text-gray-600 mt-4 leading-relaxed">
              {t(
                "landing.workflow_subtitle",
                "From first listing to final delivery settlement, our digital workflow eliminates confusion and guarantees accountability at each milestone."
              )}
            </p>
          </div>

          {/* Scroll-driven horizontal progress track */}
          <div className="w-full h-1.5 bg-emerald-900/10 rounded-full overflow-hidden mb-10">
            <div className="workflow-progress-bar h-full origin-left bg-gradient-to-r from-emerald-600 via-teal-500 to-amber-400" />
          </div>

          {/* Scroll-driven Red Neon + Mirror-Shiny SVG Flow Path across 01 -> 07 */}
          <div ref={workflowGridRef} className="relative">
            <WorkflowNeonPath containerRef={workflowGridRef} />

            <div className="relative z-10 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-x-10 lg:gap-x-14 gap-y-12">
              {workflowSteps.slice(0, 4).map((step, idx) => {
                const Icon = step.icon;
                return (
                  <div
                    key={idx}
                    className="workflow-step bg-white rounded-2xl border border-emerald-900/10 p-6 shadow-xs flex flex-col justify-between hover:border-rose-400/70 hover:shadow-lg hover:-translate-y-1 transition-all duration-300 group"
                  >
                    <div>
                      <div className="flex items-center justify-between mb-4">
                        <span className="font-display text-3xl font-bold text-emerald-600/80">
                          {step.step}
                        </span>
                        <span className="text-[10px] font-bold text-emerald-800 uppercase tracking-wider bg-emerald-50 px-2.5 py-1 rounded-full border border-emerald-200/70">
                          {step.tag}
                        </span>
                      </div>
                      <div className="workflow-icon-badge w-11 h-11 rounded-xl bg-emerald-950 text-emerald-300 flex items-center justify-center mb-4 group-hover:scale-105 transition-all duration-300">
                        <Icon size={20} />
                      </div>
                      <h4 className="font-display text-base font-bold text-gray-950 tracking-tight">
                        {step.title}
                      </h4>
                      <p className="text-xs sm:text-[13px] text-gray-600 mt-2 leading-relaxed">
                        {step.desc}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="relative z-10 grid grid-cols-1 md:grid-cols-3 gap-x-10 lg:gap-x-14 gap-y-12 mt-16 lg:mt-24">
              {workflowSteps.slice(4, 7).map((step, idx) => {
                const Icon = step.icon;
                return (
                  <div
                    key={idx}
                    className="workflow-step bg-white rounded-2xl border border-emerald-900/10 p-6 shadow-xs flex flex-col justify-between hover:border-rose-400/70 hover:shadow-lg hover:-translate-y-1 transition-all duration-300 group"
                  >
                    <div>
                      <div className="flex items-center justify-between mb-4">
                        <span className="font-display text-3xl font-bold text-emerald-600/80">
                          {step.step}
                        </span>
                        <span className="text-[10px] font-bold text-amber-800 uppercase tracking-wider bg-amber-50 px-2.5 py-1 rounded-full border border-amber-200/70">
                          {step.tag}
                        </span>
                      </div>
                      <div className="workflow-icon-badge w-11 h-11 rounded-xl bg-emerald-950 text-amber-300 flex items-center justify-center mb-4 group-hover:scale-105 transition-all duration-300">
                        <Icon size={20} />
                      </div>
                      <h4 className="font-display text-base font-bold text-gray-950 tracking-tight">
                        {step.title}
                      </h4>
                      <p className="text-xs sm:text-[13px] text-gray-600 mt-2 leading-relaxed">
                        {step.desc}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* 6. Key Benefits Bento Grid */}
      <section id="benefits" className="relative z-10 py-20 sm:py-28 bg-white/70">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="reveal-up text-center max-w-3xl mx-auto mb-16">
            <span className="text-xs font-bold text-emerald-800 tracking-wider uppercase bg-emerald-100/80 px-3.5 py-1 rounded-full border border-emerald-200">
              {t("landing.benefits_badge", "Why KIRAN")}
            </span>
            <h2 className="font-display text-3xl sm:text-4xl lg:text-5xl font-bold text-gray-950 mt-4 tracking-tight">
              <SplitText text={t("landing.benefits_title", "Built to Solve Real Agri-Trade Inefficiencies")} />
            </h2>
            <p className="text-sm sm:text-base text-gray-600 mt-4 leading-relaxed">
              {t(
                "landing.benefits_subtitle",
                "We focus on genuine marketplace mechanics—better price visibility, direct communication, and contract security."
              )}
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {keyBenefits.map((benefit, idx) => {
              const Icon = benefit.icon;
              const isAmber = benefit.accent === "amber";
              return (
                <div
                  key={idx}
                  className={`benefit-card spotlight-card ${benefit.span} rounded-3xl border border-gray-200/90 p-7 sm:p-8 bg-gradient-to-br from-white to-[#f6faf7] shadow-xs hover:shadow-xl hover:border-emerald-400/70 transition-all duration-300 group relative overflow-hidden`}
                >
                  <div
                    aria-hidden="true"
                    className={`absolute -right-12 -bottom-12 w-36 h-36 rounded-full blur-2xl opacity-0 group-hover:opacity-100 transition-opacity duration-500 pointer-events-none ${
                      isAmber ? "bg-amber-300/25" : "bg-emerald-300/25"
                    }`}
                  />
                  <div
                    className={`w-12 h-12 rounded-2xl border flex items-center justify-center mb-5 group-hover:scale-110 transition-transform ${
                      isAmber
                        ? "bg-amber-50 border-amber-200 text-amber-700"
                        : "bg-emerald-50 border-emerald-200 text-emerald-700"
                    }`}
                  >
                    <Icon size={22} />
                  </div>
                  <h3 className="font-display text-xl font-bold text-gray-950 tracking-tight">
                    {benefit.title}
                  </h3>
                  <p className="text-sm text-gray-600 mt-2.5 leading-relaxed max-w-xl">
                    {benefit.desc}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Live Mandi vs KIRAN Direct Price Calculator */}
      <MandiPriceCalculator />

      {/* 7. Strategic Agricultural Produce Showcase */}
      <section
        id="produce"
        className="relative z-10 py-20 sm:py-24 bg-[#f4f7f4]/68 border-t border-b border-emerald-900/10"
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="reveal-up text-center max-w-3xl mx-auto mb-12">
            <span className="text-xs font-bold text-emerald-800 tracking-wider uppercase bg-emerald-100/80 px-3.5 py-1 rounded-full border border-emerald-200">
              {t("landing.produce_badge", "Commodity Coverage")}
            </span>
            <h2 className="font-display text-2xl sm:text-4xl font-bold text-gray-950 mt-4 tracking-tight">
              <SplitText text={t("landing.produce_title", "Active Commodities Traded Across KIRAN")} />
            </h2>
            <p className="text-sm text-gray-600 mt-3">
              {t(
                "landing.produce_subtitle",
                "Our automated rate intelligence tracks grains, fruits, vegetables, and cash crops across regional mandis."
              )}
            </p>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-3.5 sm:gap-4">
            {SAMPLE_CROPS.map((crop, idx) => (
              <div
                key={idx}
                className="produce-card spotlight-card bg-white rounded-2xl border border-gray-200/90 p-2.5 pb-3.5 flex flex-col items-center text-center shadow-2xs hover:shadow-xl hover:-translate-y-1.5 hover:border-emerald-400 transition-all duration-300 group cursor-pointer"
              >
                <div className="w-full aspect-square rounded-xl overflow-hidden bg-gray-50 mb-2.5">
                  <CropImage
                    crop={crop.name}
                    size="full"
                    eager
                    className="w-full h-full rounded-xl border-0 shadow-none group-hover:scale-108 transition-transform duration-500"
                  />
                </div>
                <span className="text-xs sm:text-sm font-bold text-gray-900 truncate w-full">
                  {translateCrop(crop.name, t)}
                </span>
                <span className="text-[10px] sm:text-xs text-emerald-700/80 font-medium truncate w-full mt-0.5">
                  {t(crop.categoryKey, crop.defaultCategory)}
                </span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 8. Trust & Platform Security Section */}
      <section id="trust" className="relative z-10 py-20 sm:py-24 bg-white/70">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="reveal-up grain-overlay bg-[#031812] text-white rounded-[2rem] p-8 sm:p-14 shadow-2xl border border-emerald-700/40 relative overflow-hidden">
            {/* Ambient radial glow */}
            <div
              aria-hidden="true"
              className="absolute top-0 right-0 w-[460px] h-[460px] rounded-full bg-[radial-gradient(circle,rgba(16,185,129,0.28)_0%,rgba(245,158,11,0.08)_45%,transparent_70%)] pointer-events-none"
            />
            <div className="relative z-10 grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-8 items-center">
              <div className="lg:col-span-7">
                <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-emerald-500/15 border border-emerald-400/35 text-emerald-200 text-xs font-bold mb-5">
                  <ShieldCheck size={15} className="text-amber-400" />
                  <span>{t("landing.trust_badge", "Trade Safety & Verification")}</span>
                </div>
                <h2 className="font-display text-2xl sm:text-4xl lg:text-5xl font-bold tracking-tight leading-tight">
                  {t("landing.trust_title", "Authentic Verification & Transparent Trade Enforcement")}
                </h2>
                <p className="text-sm sm:text-base text-emerald-100/80 mt-4 leading-relaxed max-w-2xl">
                  {t(
                    "landing.trust_desc",
                    "KIRAN protects participants through authentic profile credentials, timestamped audit logs of all price proposals, and legally enforceable digital deeds that guarantee clear delivery specifications."
                  )}
                </p>

                {/* Rolling platform metrics */}
                <div className="mt-8 flex flex-wrap gap-x-8 gap-y-5 sm:grid sm:grid-cols-3 sm:gap-8 max-w-xl">
                  <div className="min-w-0">
                    <div className="font-display text-2xl sm:text-3xl lg:text-4xl font-bold text-emerald-300 whitespace-nowrap">
                      <CountUp end={35000} suffix="+" />
                    </div>
                    <div className="text-[11px] sm:text-xs font-medium text-emerald-100/70 mt-1">
                      {t("landing.stat_mandi_records", "Mandi Price Records")}
                    </div>
                  </div>
                  <div className="min-w-0">
                    <div className="font-display text-2xl sm:text-3xl lg:text-4xl font-bold text-amber-300 whitespace-nowrap">
                      <CountUp end={62} suffix="+" />
                    </div>
                    <div className="text-[11px] sm:text-xs font-medium text-emerald-100/70 mt-1">
                      {t("landing.stat_msp_rates", "MSP Benchmark Rates")}
                    </div>
                  </div>
                  <div className="min-w-0">
                    <div className="font-display text-2xl sm:text-3xl lg:text-4xl font-bold text-teal-300 whitespace-nowrap">
                      <CountUp end={100} suffix="%" />
                    </div>
                    <div className="text-[11px] sm:text-xs font-medium text-emerald-100/70 mt-1">
                      {t("landing.stat_audit_logged", "Audit-Logged Trades")}
                    </div>
                  </div>
                </div>

                <div className="mt-8 grid grid-cols-1 sm:grid-cols-3 gap-6 pt-8 border-t border-emerald-800/70">
                  <div className="space-y-1.5">
                    <div className="w-8 h-1 rounded-full bg-emerald-400 mb-3" />
                    <strong className="font-display block font-bold text-white text-base">
                      {t("landing.trust_col1_title", "Verified Sellers")}
                    </strong>
                    <span className="text-emerald-100/70 text-xs sm:text-sm leading-relaxed block">
                      {t("landing.trust_col1_desc", "Validated farmer and FPO credentials with verified farmgate locations.")}
                    </span>
                  </div>
                  <div className="space-y-1.5">
                    <div className="w-8 h-1 rounded-full bg-amber-400 mb-3" />
                    <strong className="font-display block font-bold text-white text-base">
                      {t("landing.trust_col2_title", "Audit-Logged Bids")}
                    </strong>
                    <span className="text-emerald-100/70 text-xs sm:text-sm leading-relaxed block">
                      {t("landing.trust_col2_desc", "Every counter-proposal and acceptance timestamped for full clarity.")}
                    </span>
                  </div>
                  <div className="space-y-1.5">
                    <div className="w-8 h-1 rounded-full bg-teal-400 mb-3" />
                    <strong className="font-display block font-bold text-white text-base">
                      {t("landing.trust_col3_title", "Dispute Mediation")}
                    </strong>
                    <span className="text-emerald-100/70 text-xs sm:text-sm leading-relaxed block">
                      {t("landing.trust_col3_desc", "Integrated support portal to review delivery specs and quality disputes.")}
                    </span>
                  </div>
                </div>
              </div>

              {/* Right Column: Interactive 3D India Supply-Chain Globe */}
              <div className="lg:col-span-5 flex flex-col items-center justify-center relative">
                <KiranGlobe />
                <span className="mt-3 text-[10px] font-semibold uppercase tracking-[0.22em] text-emerald-300/65">
                  {t("landing.globe_caption", "Pan-India Agricultural Trade Network")}
                </span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 9. Final Call to Action & Role Selection */}
      <section id="cta" className="relative z-10 py-20 sm:py-28 bg-gradient-to-b from-[#fafbf9]/80 to-emerald-50/88 border-t border-emerald-900/10">
        <div className="reveal-up max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 text-center space-y-6">
          <span className="text-xs font-bold text-emerald-800 tracking-wider uppercase bg-emerald-100 px-3.5 py-1 rounded-full border border-emerald-200">
            {t("landing.cta_badge", "Join the Network")}
          </span>

          <h2 className="font-display text-3xl sm:text-5xl font-bold text-gray-950 tracking-tight leading-tight">
            {t("landing.cta_title", "Ready to Make Agricultural Trade Smarter?")}
          </h2>

          <p className="text-base sm:text-lg text-gray-600 max-w-2xl mx-auto leading-relaxed">
            {t(
              "landing.cta_desc",
              "Create your account today. Whether you are selling harvests, aggregating collective supply, or procuring wholesale commodities, KIRAN provides the digital infrastructure to trade with confidence."
            )}
          </p>

          <div className="pt-5 flex flex-col sm:flex-row items-center justify-center gap-3.5">
            <Link
              to="/register?role=farmer"
              state={{ role: "farmer" }}
              className="kiran-btn-shimmer w-full sm:w-auto px-7 py-4 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-sm shadow-md hover:shadow-xl active:scale-95 transition-all flex items-center justify-center gap-2"
            >
              <span>{t("landing.cta_register_farmer", "Register as Farmer")}</span>
              <ArrowRight size={15} />
            </Link>

            <Link
              to="/register?role=fpo"
              state={{ role: "fpo" }}
              className="kiran-btn-shimmer w-full sm:w-auto px-7 py-4 rounded-xl bg-teal-700 hover:bg-teal-800 text-white font-bold text-sm shadow-md hover:shadow-xl active:scale-95 transition-all flex items-center justify-center gap-2"
            >
              <span>{t("landing.cta_register_fpo", "Register as FPO")}</span>
              <ArrowRight size={15} />
            </Link>

            <Link
              to="/register?role=buyer"
              state={{ role: "buyer" }}
              className="kiran-btn-shimmer w-full sm:w-auto px-7 py-4 rounded-xl bg-emerald-950 hover:bg-gray-900 text-amber-300 font-bold text-sm shadow-md hover:shadow-xl active:scale-95 transition-all flex items-center justify-center gap-2"
            >
              <span>{t("landing.cta_register_buyer", "Register as Buyer")}</span>
              <ArrowRight size={15} />
            </Link>
          </div>

          <div className="pt-4 text-xs sm:text-sm text-gray-500">
            <span>{t("landing.already_registered", "Already registered on KIRAN?")} </span>
            <Link
              to="/login"
              className="font-bold text-emerald-700 hover:text-emerald-900 underline underline-offset-4"
            >
              {t("landing.sign_in_dashboard", "Sign In to Your Dashboard →")}
            </Link>
          </div>
        </div>
      </section>

      </div>

      {/* 10. Public Footer */}
      <div className="relative z-10">
        <LandingFooter t={t} scrollToSection={scrollToSection} />
      </div>
    </div>
  );
}

export default LandingPage;
