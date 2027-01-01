import {
  ShoppingBasket,
  TrendingUp,
  FileText,
  Scale,
  ShieldCheck,
  Truck,
  ReceiptText,
  Users,
  Clock,
  CheckCircle2,
  HelpCircle,
} from "lucide-react";
import farmerImg from "../../assets/landing/farmer.jpg";
import fpoImg from "../../assets/landing/fpo.jpg";
import buyerImg from "../../assets/landing/buyer.jpg";

export function getLandingParticipants(t) {
  return [
    {
      id: "farmer",
      title: t("landing.role_farmer_title", "Farmers & Producers"),
      roleLabel: t("landing.role_farmer_label", "Agricultural Producers"),
      badgeColor: "bg-emerald-500/20 text-emerald-100 border-emerald-400/40",
      accentBorder: "hover:border-emerald-400/70",
      accentGlow: "from-emerald-500/10",
      image: farmerImg,
      imageAlt: "Indian farmer working in an agricultural field with modern equipment",
      headline: t(
        "landing.role_farmer_headline",
        "List harvest produce, discover mandi price trends & receive verified buyer bids directly."
      ),
      features: [
        t("landing.role_farmer_f1", "Direct produce listings with custom volume and quality grades"),
        t("landing.role_farmer_f2", "Real-time mandi rate discovery and regional price intelligence"),
        t("landing.role_farmer_f3", "Direct buyer bids and counter-proposal negotiations"),
        t("landing.role_farmer_f4", "Legally binding digital contracts with agreed price guarantees"),
      ],
      ctaText: t("landing.role_farmer_cta", "Get Started as Farmer"),
      ctaRole: "farmer",
    },
    {
      id: "fpo",
      title: t("landing.role_fpo_title", "Farmer Producer Organizations"),
      roleLabel: t("landing.role_fpo_label", "Cooperatives & Collectives"),
      badgeColor: "bg-teal-500/20 text-teal-100 border-teal-400/40",
      accentBorder: "hover:border-teal-400/70",
      accentGlow: "from-teal-500/10",
      image: fpoImg,
      imageAlt: "Indian farmers working together as an agricultural cooperative in the field",
      headline: t(
        "landing.role_fpo_headline",
        "Aggregate member harvest supply and connect collective volume directly to institutional buyers."
      ),
      features: [
        t("landing.role_fpo_f1", "Produce aggregation across member farmers for higher lot volumes"),
        t("landing.role_fpo_f2", "Strengthened collective bargaining power for premium prices"),
        t("landing.role_fpo_f3", "Direct access to enterprise & institutional buyer requirements"),
        t("landing.role_fpo_f4", "Single-window fulfillment and dispatched consignment tracking"),
      ],
      ctaText: t("landing.role_fpo_cta", "Get Started as FPO"),
      ctaRole: "fpo",
    },
    {
      id: "buyer",
      title: t("landing.role_buyer_title", "Institutional Buyers"),
      roleLabel: t("landing.role_buyer_label", "Agri-Business & Processors"),
      badgeColor: "bg-amber-500/20 text-amber-100 border-amber-400/40",
      accentBorder: "hover:border-amber-400/70",
      accentGlow: "from-amber-500/10",
      image: buyerImg,
      imageAlt: "Agricultural procurement professional and wholesale fresh produce crates",
      headline: t(
        "landing.role_buyer_headline",
        "Publish crop procurement demand, review farmer bids, and enforce transparent digital supply contracts."
      ),
      features: [
        t("landing.role_buyer_f1", "Post specific crop demand with grade, required volume, and price ceiling"),
        t("landing.role_buyer_f2", "Receive direct lot proposals from regional farmers and FPOs"),
        t("landing.role_buyer_f3", "Multi-round interactive counter-offer price negotiations"),
        t("landing.role_buyer_f4", "5-stage contract and delivery tracking from farmgate to warehouse"),
      ],
      ctaText: t("landing.role_buyer_cta", "Get Started as Buyer"),
      ctaRole: "buyer",
    },
  ];
}

export function getWorkflowSteps(t) {
  return [
    {
      step: "01",
      title: t("landing.step1_title", "Publish Demand or Crop Lots"),
      desc: t(
        "landing.step1_desc",
        "Buyers post specific procurement requirements (crop, grade, volume, ceiling rate), or farmers list ready harvest produce lots."
      ),
      icon: ShoppingBasket,
      tag: t("landing.step1_tag", "Exchange Entry"),
    },
    {
      step: "02",
      title: t("landing.step2_title", "Market Intelligence & Rate Discovery"),
      desc: t(
        "landing.step2_desc",
        "Farmers explore prevailing mandi price benchmarks and open buyer demand to discover competitive market rates."
      ),
      icon: TrendingUp,
      tag: t("landing.step2_tag", "Price Discovery"),
    },
    {
      step: "03",
      title: t("landing.step3_title", "Direct Offer Submission"),
      desc: t(
        "landing.step3_desc",
        "Growers submit structured lot bids against buyer requirements with stated rates, volumes, quality grade, and dispatch notes."
      ),
      icon: FileText,
      tag: t("landing.step3_tag", "Direct Bidding"),
    },
    {
      step: "04",
      title: t("landing.step4_title", "Multi-Round Digital Negotiation"),
      desc: t(
        "landing.step4_desc",
        "Buyers and farmers engage in real-time counter-proposals to mutually agree on final price per quintal and delivery terms."
      ),
      icon: Scale,
      tag: t("landing.step4_tag", "Transparent Terms"),
    },
    {
      step: "05",
      title: t("landing.step5_title", "Digital Contract Execution"),
      desc: t(
        "landing.step5_desc",
        "Once an offer is accepted, the platform instantly generates a binding digital contract with fixed rates and specs."
      ),
      icon: ShieldCheck,
      tag: t("landing.step5_tag", "Legal Security"),
    },
    {
      step: "06",
      title: t("landing.step6_title", "5-Stage Fulfillment Tracker"),
      desc: t(
        "landing.step6_desc",
        "Both parties monitor fulfillment across 5 clear milestones: Accepted, Confirmed, Fulfillment, Delivery, and Settlement."
      ),
      icon: Truck,
      tag: t("landing.step6_tag", "Full Visibility"),
    },
    {
      step: "07",
      title: t("landing.step7_title", "Delivery & Payment Settlement"),
      desc: t(
        "landing.step7_desc",
        "Consignment delivery verification is recorded, facilitating transparent payment settlement without hidden fees."
      ),
      icon: ReceiptText,
      tag: t("landing.step7_tag", "Completed Deal"),
    },
  ];
}

export function getKeyBenefits(t) {
  return [
    {
      title: t("landing.benefit1_title", "Fair Price Discovery"),
      desc: t(
        "landing.benefit1_desc",
        "Empowers growers with real-time mandi rate intelligence to eliminate distress selling and ensure competitive farmgate rates."
      ),
      icon: TrendingUp,
      accent: "emerald",
      span: "lg:col-span-2",
    },
    {
      title: t("landing.benefit2_title", "Direct Trade Linkage"),
      desc: t(
        "landing.benefit2_desc",
        "Bypasses unnecessary intermediaries to connect independent farmers and FPOs directly with verified commercial buyers."
      ),
      icon: Users,
      accent: "teal",
      span: "lg:col-span-1",
    },
    {
      title: t("landing.benefit3_title", "Binding Digital Contracts"),
      desc: t(
        "landing.benefit3_desc",
        "Every accepted agreement is formalized with agreed price, volume, and quality grade parameters locked into a digital deed."
      ),
      icon: ShieldCheck,
      accent: "emerald",
      span: "lg:col-span-1",
    },
    {
      title: t("landing.benefit4_title", "5-Stage Milestone Tracking"),
      desc: t(
        "landing.benefit4_desc",
        "End-to-end milestone visibility from initial bid acceptance and dispatch to arrival verification and final payment."
      ),
      icon: Clock,
      accent: "amber",
      span: "lg:col-span-2",
    },
    {
      title: t("landing.benefit5_title", "Quality Grade Transparency"),
      desc: t(
        "landing.benefit5_desc",
        "Standardized quality classifications (Grade A, Grade B) prevent arbitrary post-harvest rejections at the delivery hub."
      ),
      icon: CheckCircle2,
      accent: "teal",
      span: "lg:col-span-1",
    },
    {
      title: t("landing.benefit6_title", "Dedicated Dispute Support"),
      desc: t(
        "landing.benefit6_desc",
        "Integrated platform support and dispute mediation mechanisms provide confidence and security for all trading parties."
      ),
      icon: HelpCircle,
      accent: "emerald",
      span: "lg:col-span-2",
    },
  ];
}

export const SAMPLE_CROPS = [
  { name: "Wheat", categoryKey: "landing.cat_cereals", defaultCategory: "Cereals" },
  { name: "Potato", categoryKey: "landing.cat_vegetables", defaultCategory: "Vegetables" },
  { name: "Onion", categoryKey: "landing.cat_vegetables", defaultCategory: "Vegetables" },
  { name: "Tomato", categoryKey: "landing.cat_vegetables", defaultCategory: "Vegetables" },
  { name: "Soybean", categoryKey: "landing.cat_oilseeds", defaultCategory: "Oilseeds" },
  { name: "Garlic", categoryKey: "landing.cat_spices", defaultCategory: "Spices" },
  { name: "Carrot", categoryKey: "landing.cat_vegetables", defaultCategory: "Vegetables" },
  { name: "Banana", categoryKey: "landing.cat_fruits", defaultCategory: "Fruits" },
];
