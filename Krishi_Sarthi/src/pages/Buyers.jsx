import { useState, useMemo, useRef, useEffect, useContext } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import {
  Search,
  CheckCircle2,
  AlertTriangle,
  MapPin,
  Calendar,
  Package,
  ArrowRight,
  Send,
  Users,
  Truck,
  ShieldCheck,
} from "lucide-react";
import { Card } from "../components/ui/Card";
import { Button } from "../components/ui/Button";
import { Input } from "../components/ui/Input";
import { Select } from "../components/ui/Select";
import { Modal } from "../components/ui/Modal";
import { Badge } from "../components/ui/Badge";
import { EmptyState } from "../components/ui/EmptyState";
import { LoadingState } from "../components/ui/LoadingState";
import { Avatar } from "../components/ui/Avatar";
import { CropImage } from "../components/ui/CropImage";
import { animateStagger } from "../utils/animations";
import { api } from "../services/api";
import { AuthContext } from "../context/AuthContext";
import { BuyerProfileModal, resolveBuyerProfile } from "../components/BuyerProfileModal";
import { BuyerOfferDetailsModal } from "../components/BuyerOfferDetailsModal";
import { MspAlertModal } from "../components/MspAlertModal";
import { checkMspThreshold } from "../utils/mspClient";
import {
  translateCrop,
  translateUnit,
  translateGrade,
  translateDistrict,
  translateState,
  translateLocation,
} from "../utils/translationHelpers";

export function Buyers() {
  const { t } = useTranslation();
  const { user } = useContext(AuthContext);

  const farmerOrigin =
    (user?.district && user?.state ? `${user.district}, ${user.state}` : null) ||
    (user?.village && user?.state ? `${user.village}, ${user.state}` : null) ||
    user?.location?.replace(" • ", ", ") ||
    (user?.id && localStorage.getItem(`kiran_location_${user.id}`)?.replace(" • ", ", ")) ||
    "Indore, Madhya Pradesh";

  const [buyers, setBuyers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [cropFilter, setCropFilter] = useState("All");
  const [sortBy, setSortBy] = useState("netRealizationDesc");

  // Offer modal states
  const [selectedBuyer, setSelectedBuyer] = useState(null);
  const [offerModalOpen, setOfferModalOpen] = useState(false);
  const [offerQuantity, setOfferQuantity] = useState("");
  const [offerPrice, setOfferPrice] = useState("");
  const [offerMessage, setOfferMessage] = useState("");
  const [submittingOffer, setSubmittingOffer] = useState(false);
  const [offerError, setOfferError] = useState("");
  const [successModalOpen, setSuccessModalOpen] = useState(false);
  const [createdOfferData, setCreatedOfferData] = useState(null);

  // Buyer Profile Modal state
  const [selectedBuyerForProfile, setSelectedBuyerForProfile] = useState(null);
  const [profileModalOpen, setProfileModalOpen] = useState(false);

  // Buyer Offer Details Modal state
  const [selectedOfferForDetails, setSelectedOfferForDetails] = useState(null);
  const [offerDetailsModalOpen, setOfferDetailsModalOpen] = useState(false);

  // MSP Advisory Alert Modal State
  const [mspAlertModal, setMspAlertModal] = useState({
    isOpen: false,
    mspData: null,
    actionType: "default",
    onProceed: null,
  });

  const containerRef = useRef(null);
  const hasAnimatedRef = useRef(false);

  // Fetch real open buyer requirements
  const fetchBuyerRequirements = async () => {
    try {
      setLoading(true);
      setError("");
      const data = await api.get("/api/buyer/requirements/open");
      setBuyers(Array.isArray(data?.requirements) ? data.requirements : []);
    } catch (err) {
      console.error("Failed to load buyer requirements:", err);
      setError(err?.message || "Failed to load buyer requirements.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchBuyerRequirements();
  }, []);

  useEffect(() => {
    if (containerRef.current && !loading && !hasAnimatedRef.current) {
      hasAnimatedRef.current = true;
      animateStagger(containerRef.current.querySelectorAll(".buyer-card-anim"), {
        delay: 0.05,
      });
    }
  }, [loading]);

  // Common crops first for better UX.
  // All 250 options are hardcoded for now; this can be made API/DB driven later.
  const cropOptions = [
    { value: "Rice", label: "Rice (चावल)" },
    { value: "Wheat", label: "Wheat (गेहूँ)" },
    { value: "Potato", label: "Potato (आलू)" },
    { value: "Onion", label: "Onion (प्याज़)" },
    { value: "Tomato", label: "Tomato (टमाटर)" },
    { value: "Soybean", label: "Soybean (सोयाबीन)" },
    { value: "Maize", label: "Maize (मक्का)" },
    { value: "Cotton", label: "Cotton (कपास)" },
    { value: "Sugarcane", label: "Sugarcane (गन्ना)" },
    { value: "Gram", label: "Gram (चना)" },
    { value: "Tur", label: "Tur (अरहर)" },
    { value: "Jowar", label: "Jowar (ज्वार)" },
    { value: "Bajra", label: "Bajra (बाजरा)" },
    { value: "Groundnut", label: "Groundnut (मूंगफली)" },
    { value: "Chilli", label: "Chilli (मिर्च)" },
    { value: "Banana", label: "Banana (केला)" },
    { value: "Garlic", label: "Garlic (लहसुन)" },
    { value: "Grapes", label: "Grapes (अंगूर)" },
    { value: "Pomegranate", label: "Pomegranate (अनार)" },
    { value: "Peas", label: "Peas (मटर)" },
    { value: "Cabbage", label: "Cabbage (पत्तागोभी)" },
    { value: "Cauliflower", label: "Cauliflower (फूलगोभी)" },
    { value: "Carrot", label: "Carrot (गाजर)" },
    { value: "Okra", label: "Okra (भिंडी)" },
    { value: "Brinjal", label: "Brinjal (बैंगन)" },
    { value: "Cucumber", label: "Cucumber (खीरा)" },
    { value: "Pumpkin", label: "Pumpkin (कद्दू)" },
    { value: "Bitter Gourd", label: "Bitter Gourd (करेला)" },
    { value: "Bottle Gourd", label: "Bottle Gourd (लौकी)" },
    { value: "Ridge Gourd", label: "Ridge Gourd (तुरई)" },
    { value: "Green Chilli", label: "Green Chilli (हरी मिर्च)" },
    { value: "Lady Finger", label: "Lady Finger (भिंडी)" },
    { value: "Mango", label: "Mango (आम)" },
    { value: "Papaya", label: "Papaya (पपीता)" },
    { value: "Guava", label: "Guava (अमरूद)" },
    { value: "Apple", label: "Apple (सेब)" },
    { value: "Orange", label: "Orange (संतरा)" },
    { value: "Lemon", label: "Lemon (नींबू)" },
    { value: "Pineapple", label: "Pineapple (अनानास)" },
    { value: "Watermelon", label: "Watermelon (तरबूज)" },
    { value: "Muskmelon", label: "Muskmelon (खरबूजा)" },
    { value: "Coconut", label: "Coconut (नारियल)" },
    { value: "Cashew", label: "Cashew (काजू)" },
    { value: "Almond", label: "Almond (बादाम)" },
    { value: "Walnut", label: "Walnut (अखरोट)" },
    { value: "Mustard", label: "Mustard (सरसों)" },
    { value: "Sesame", label: "Sesame (तिल)" },
    { value: "Sunflower", label: "Sunflower (सूरजमुखी)" },
    { value: "Linseed", label: "Linseed (अलसी)" },
    { value: "Castor", label: "Castor (अरंडी)" },
    { value: "Safflower", label: "Safflower (कुसुम)" },
    { value: "Tobacco", label: "Tobacco (तंबाकू)" },
    { value: "Jute", label: "Jute (जूट)" },
    { value: "Tea", label: "Tea (चाय)" },
    { value: "Coffee", label: "Coffee (कॉफी)" },
    { value: "Rubber", label: "Rubber (रबर)" },
    { value: "Coriander", label: "Coriander (धनिया)" },
    { value: "Cumin", label: "Cumin (जीरा)" },
    { value: "Fennel", label: "Fennel (सौंफ)" },
    { value: "Fenugreek", label: "Fenugreek (मेथी)" },
    { value: "Ajwain", label: "Ajwain (अजवाइन)" },
    { value: "Isabgol", label: "Isabgol (ईसबगोल)" },
    { value: "Black Pepper", label: "Black Pepper (काली मिर्च)" },
    { value: "Cardamom", label: "Cardamom (इलायची)" },
    { value: "Turmeric", label: "Turmeric (हल्दी)" },
    { value: "Ginger", label: "Ginger (अदरक)" },
    { value: "Clove", label: "Clove (लौंग)" },
    { value: "Cinnamon", label: "Cinnamon (दालचीनी)" },
    { value: "Nutmeg", label: "Nutmeg (जायफल)" },
    { value: "Tamarind", label: "Tamarind (इमली)" },
    { value: "Drumstick", label: "Drumstick (सहजन)" },
    { value: "Spinach", label: "Spinach (पालक)" },
    { value: "Amaranthus", label: "Amaranthus (चौलाई)" },
    { value: "Mint", label: "Mint (पुदीना)" },
    { value: "Curry Leaves", label: "Curry Leaves (करी पत्ता)" },
    { value: "Fenugreek Leaves", label: "Fenugreek Leaves (मेथी पत्ता)" },
    { value: "Beetroot", label: "Beetroot (चुकंदर)" },
    { value: "Radish", label: "Radish (मूली)" },
    { value: "Turnip", label: "Turnip (शलजम)" },
    { value: "Sweet Potato", label: "Sweet Potato (शकरकंद)" },
    { value: "Yam", label: "Yam (जिमीकंद)" },
    { value: "Elephant Yam", label: "Elephant Yam (सूरन)" },
    { value: "Colocasia", label: "Colocasia (अरबी)" },
    { value: "Tapioca", label: "Tapioca (कसावा)" },
    { value: "Green Peas", label: "Green Peas (हरी मटर)" },
    { value: "French Beans", label: "French Beans (फ्रेंच बीन्स)" },
    { value: "Cluster Beans", label: "Cluster Beans (ग्वार फली)" },
    { value: "Broad Beans", label: "Broad Beans (सेम)" },
    { value: "Cowpea", label: "Cowpea (लोबिया)" },
    { value: "Indian Beans", label: "Indian Beans (सेम)" },
    { value: "Chickpea", label: "Chickpea (काबुली चना)" },
    { value: "Black Gram", label: "Black Gram (उड़द)" },
    { value: "Green Gram", label: "Green Gram (मूंग)" },
    { value: "Lentil", label: "Lentil (मसूर)" },
    { value: "Peanut", label: "Peanut (मूंगफली)" },
    { value: "Pigeon Pea", label: "Pigeon Pea (अरहर)" },
    { value: "Horse Gram", label: "Horse Gram (कुल्थी)" },
    { value: "Moth Bean", label: "Moth Bean (मोठ)" },
    { value: "Field Pea", label: "Field Pea (मटर)" },
    { value: "Barley", label: "Barley (जौ)" },
    { value: "Oats", label: "Oats (जई)" },
    { value: "Ragi", label: "Ragi (रागी)" },
    { value: "Kodo Millet", label: "Kodo Millet (कोदो)" },
    { value: "Little Millet", label: "Little Millet (कुटकी)" },
    { value: "Foxtail Millet", label: "Foxtail Millet (कंगनी)" },
    { value: "Barnyard Millet", label: "Barnyard Millet (सांवा)" },
    { value: "Proso Millet", label: "Proso Millet (चेना)" },
    { value: "Pearl Millet", label: "Pearl Millet (बाजरा)" },
    { value: "Finger Millet", label: "Finger Millet (रागी)" },
    { value: "Sorghum", label: "Sorghum (ज्वार)" },
    { value: "Maize Fodder", label: "Maize Fodder (मक्का चारा)" },
    { value: "Berseem", label: "Berseem (बरसीम)" },
    { value: "Lucerne", label: "Lucerne (लूसर्न)" },
    { value: "Fodder", label: "Fodder (चारा)" },
    { value: "Green Fodder", label: "Green Fodder (हरा चारा)" },
    { value: "Ber", label: "Ber (बेर)" },
    { value: "Custard Apple", label: "Custard Apple (सीताफल)" },
    { value: "Sapota", label: "Sapota (चीकू)" },
    { value: "Litchi", label: "Litchi (लीची)" },
    { value: "Jackfruit", label: "Jackfruit (कटहल)" },
    { value: "Pears", label: "Pears (नाशपाती)" },
    { value: "Peach", label: "Peach (आड़ू)" },
    { value: "Plum", label: "Plum (आलूबुखारा)" },
    { value: "Apricot", label: "Apricot (खुबानी)" },
    { value: "Papaya Raw", label: "Papaya Raw (कच्चा पपीता)" },
    { value: "Amla", label: "Amla (आंवला)" },
    { value: "Jamun", label: "Jamun (जामुन)" },
    { value: "Karonda", label: "Karonda (करौंदा)" },
    { value: "Fig", label: "Fig (अंजीर)" },
    { value: "Dates", label: "Dates (खजूर)" },
    { value: "Dragon Fruit", label: "Dragon Fruit (ड्रैगन फ्रूट)" },
    { value: "Kiwi", label: "Kiwi (कीवी)" },
    { value: "Strawberry", label: "Strawberry (स्ट्रॉबेरी)" },
    { value: "Mosambi", label: "Mosambi (मौसंबी)" },
    { value: "Sweet Orange", label: "Sweet Orange (मीठा संतरा)" },
    { value: "Tinda", label: "Tinda (टिंडा)" },
    { value: "Chow Chow", label: "Chow Chow (चायोटे)" },
    { value: "Ash Gourd", label: "Ash Gourd (पेठा)" },
    { value: "Snake Gourd", label: "Snake Gourd (चिचिंडा)" },
    { value: "Pointed Gourd", label: "Pointed Gourd (परवल)" },
    { value: "Ivy Gourd", label: "Ivy Gourd (कुंदरू)" },
    { value: "Capsicum", label: "Capsicum (शिमला मिर्च)" },
    { value: "Green Beans", label: "Green Beans (हरी बीन्स)" },
    { value: "Broccoli", label: "Broccoli (ब्रोकोली)" },
    { value: "Celery", label: "Celery (अजमोद)" },
    { value: "Leek", label: "Leek (लीक)" },
    { value: "Kohlrabi", label: "Kohlrabi (गांठगोभी)" },
    { value: "Knol Khol", label: "Knol Khol (गांठगोभी)" },
    { value: "Spring Onion", label: "Spring Onion (हरा प्याज़)" },
    { value: "Raw Banana", label: "Raw Banana (कच्चा केला)" },
    { value: "Raw Mango", label: "Raw Mango (कच्चा आम)" },
    { value: "Green Papaya", label: "Green Papaya (हरा पपीता)" },
    { value: "Mushroom", label: "Mushroom (मशरूम)" },
    { value: "Button Mushroom", label: "Button Mushroom (बटन मशरूम)" },
    { value: "Dried Peas", label: "Dried Peas (सूखी मटर)" },
    { value: "Dried Chillies", label: "Dried Chillies (सूखी मिर्च)" },
    { value: "Dry Ginger", label: "Dry Ginger (सोंठ)" },
    { value: "Dry Coconut", label: "Dry Coconut (सूखा नारियल)" },
    { value: "Betel Leaves", label: "Betel Leaves (पान के पत्ते)" },
    { value: "Arecanut", label: "Arecanut (सुपारी)" },
    { value: "Betel Nut", label: "Betel Nut (सुपारी)" },
    { value: "Mahua", label: "Mahua (महुआ)" },
    { value: "Neem Seed", label: "Neem Seed (नीम बीज)" },
    { value: "Tendu Leaves", label: "Tendu Leaves (तेंदू पत्ता)" },
    { value: "Moringa", label: "Moringa (सहजन)" },
    { value: "Flaxseed", label: "Flaxseed (अलसी)" },
    { value: "Niger Seed", label: "Niger Seed (रामतिल)" },
    { value: "Quinoa", label: "Quinoa (क्विनोआ)" },
    { value: "Chia Seed", label: "Chia Seed (चिया बीज)" },
    { value: "Rajma", label: "Rajma (राजमा)" },
    { value: "Kabuli Chana", label: "Kabuli Chana (काबुली चना)" },
    { value: "Masoor", label: "Masoor (मसूर)" },
    { value: "Urad", label: "Urad (उड़द)" },
    { value: "Moong", label: "Moong (मूंग)" },
    { value: "Arhar", label: "Arhar (अरहर)" },
    { value: "Gram Dal", label: "Gram Dal (चना दाल)" },
    { value: "Mustard Seed", label: "Mustard Seed (सरसों बीज)" },
    { value: "Rapeseed", label: "Rapeseed (राई)" },
    { value: "Canola", label: "Canola (कैनोला)" },
    { value: "Soybean Seed", label: "Soybean Seed (सोयाबीन बीज)" },
    { value: "Cotton Seed", label: "Cotton Seed (कपास बीज)" },
    { value: "Castor Seed", label: "Castor Seed (अरंडी बीज)" },
    { value: "Sunflower Seed", label: "Sunflower Seed (सूरजमुखी बीज)" },
    { value: "Sesame Seed", label: "Sesame Seed (तिल बीज)" },
    { value: "Coriander Seed", label: "Coriander Seed (धनिया बीज)" },
    { value: "Cumin Seed", label: "Cumin Seed (जीरा बीज)" },
    { value: "Fennel Seed", label: "Fennel Seed (सौंफ बीज)" },
    { value: "Fenugreek Seed", label: "Fenugreek Seed (मेथी बीज)" },
    { value: "Ajwain Seed", label: "Ajwain Seed (अजवाइन बीज)" },
    { value: "Poppy Seed", label: "Poppy Seed (खसखस)" },
    { value: "Isabgol Seed", label: "Isabgol Seed (ईसबगोल बीज)" },
    { value: "Chironji", label: "Chironji (चिरौंजी)" },
    { value: "Makhana", label: "Makhana (मखाना)" },
    { value: "Lotus Seed", label: "Lotus Seed (कमल बीज)" },
    { value: "Sugar Beet", label: "Sugar Beet (चुकंदर)" },
    { value: "Sweet Corn", label: "Sweet Corn (मीठा मक्का)" },
    { value: "Baby Corn", label: "Baby Corn (बेबी कॉर्न)" },
    { value: "Popcorn", label: "Popcorn (पॉपकॉर्न)" },
    { value: "Bamboo", label: "Bamboo (बांस)" },
    { value: "Hemp", label: "Hemp (हेम्प)" },
    { value: "Stevia", label: "Stevia (स्टेविया)" },
    { value: "Aloe Vera", label: "Aloe Vera (एलोवेरा)" },
    { value: "Ashwagandha", label: "Ashwagandha (अश्वगंधा)" },
    { value: "Tulsi", label: "Tulsi (तुलसी)" },
    { value: "Mentha", label: "Mentha (पुदीना तेल फसल)" },
    { value: "Lemongrass", label: "Lemongrass (लेमनग्रास)" },
    { value: "Marigold", label: "Marigold (गेंदा)" },
    { value: "Rose", label: "Rose (गुलाब)" },
    { value: "Jasmine", label: "Jasmine (चमेली)" },
    { value: "Chrysanthemum", label: "Chrysanthemum (गुलदाउदी)" },
    { value: "Flowers", label: "Flowers (फूल)" },
    { value: "Other Vegetables", label: "Other Vegetables (अन्य सब्जियां)" },
    { value: "Other Fruits", label: "Other Fruits (अन्य फल)" },
    { value: "Other Pulses", label: "Other Pulses (अन्य दालें)" },
    { value: "Other Oilseeds", label: "Other Oilseeds (अन्य तिलहन)" },
    { value: "Other Cereals", label: "Other Cereals (अन्य अनाज)" },
    { value: "Other Spices", label: "Other Spices (अन्य मसाले)" },
    { value: "Other", label: "Other (अन्य)" },
    { value: "Kodo", label: "Kodo (कोदो)" },
    { value: "Kutki", label: "Kutki (कुटकी)" },
    { value: "Sama", label: "Sama (सांवा)" },
    { value: "Chana", label: "Chana (चना)" },
    { value: "Dill Seed", label: "Dill Seed (सोया/सुवा बीज)" },
    { value: "Methi", label: "Methi (मेथी)" },
    { value: "Tori", label: "Tori (तोरई)" },
    { value: "Ridgeguard", label: "Ridgeguard (तुरई)" },
    { value: "Coconut Copra", label: "Coconut Copra (नारियल गरी)" },
    { value: "Copra", label: "Copra (सूखा नारियल)" },
    { value: "Paddy", label: "Paddy (धान)" },
    { value: "Paddy Straw", label: "Paddy Straw (धान का भूसा)" },
    { value: "Wheat Straw", label: "Wheat Straw (गेहूँ का भूसा)" },
    { value: "Maize Stover", label: "Maize Stover (मक्का चारा)" },
    { value: "Sugarcane Tops", label: "Sugarcane Tops (गन्ने की पत्तियां)" },
    { value: "Cane", label: "Cane (गन्ना)" },
    { value: "Saffron", label: "Saffron (केसर)" },
    { value: "Vanilla", label: "Vanilla (वेनिला)" },
    { value: "Ginger Dry", label: "Ginger Dry (सूखी अदरक)" },
    { value: "Garlic Dry", label: "Garlic Dry (सूखा लहसुन)" },
    { value: "Onion Dry", label: "Onion Dry (सूखा प्याज़)" },
    { value: "Red Chilli", label: "Red Chilli (लाल मिर्च)" },
    { value: "Green Gram Whole", label: "Green Gram Whole (साबुत मूंग)" },
    { value: "Black Gram Whole", label: "Black Gram Whole (साबुत उड़द)" },
    { value: "Pigeon Pea Whole", label: "Pigeon Pea Whole (साबुत अरहर)" },
    { value: "Lentil Whole", label: "Lentil Whole (साबुत मसूर)" },
    { value: "Peas Dry", label: "Peas Dry (सूखी मटर)" },
    { value: "Corn", label: "Corn (मक्का)" },
    { value: "Millets", label: "Millets (मोटे अनाज)" },
    { value: "Cereal", label: "Cereal (अनाज)" },
    { value: "Suran", label: "Suran (सूरन)" },
    { value: "Kachri", label: "Kachri (कचरी)" }
  ];

  const uniqueCrops = ["All", ...cropOptions.map((crop) => crop.value)];

  const formatNeedByDate = (dateStr) => {
    if (!dateStr) return "Prompt Dispatch";
    try {
      const d = new Date(dateStr);
      if (isNaN(d.getTime())) return dateStr.split("T")[0];
      return d.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
    } catch {
      return dateStr.split("T")[0];
    }
  };

  const formatCardDistance = (b) => {
    if (b.distance_text) {
      return b.distance_text.includes("📍")
        ? b.distance_text
        : `📍 ${b.distance_text}`;
    }
    if (b.distance_km != null && !isNaN(b.distance_km)) {
      return `📍 ~${Math.round(b.distance_km)} km away`;
    }
    return "📍 Distance unavailable";
  };

  const availableCropOptions = useMemo(() => {
    const seen = new Set(cropOptions.map((c) => c.value.trim().toLowerCase()));
    const extras = [];
    for (const b of buyers) {
      const cleanName = typeof b.crop_name === "string" ? b.crop_name.trim() : "";
      if (cleanName && !seen.has(cleanName.toLowerCase())) {
        seen.add(cleanName.toLowerCase());
        extras.push({ value: cleanName, label: cleanName });
      }
    }
    return [...cropOptions, ...extras];
  }, [buyers]);

  const filteredBuyers = useMemo(() => {
    return buyers
      .filter((b) => {
        const query = searchQuery.trim().toLowerCase();
        const matchesSearch =
          !query ||
          b.buyer_name?.toLowerCase().includes(query) ||
          b.crop_name?.toLowerCase().includes(query) ||
          b.location?.toLowerCase().includes(query) ||
          b.buyer_delivery_address?.toLowerCase().includes(query) ||
          b.buyer_village?.toLowerCase().includes(query) ||
          b.buyer_district?.toLowerCase().includes(query) ||
          b.buyer_state?.toLowerCase().includes(query);

        const matchesCrop =
          cropFilter === "All" ||
          (b.crop_name || "").trim().toLowerCase() === cropFilter.trim().toLowerCase();

        return matchesSearch && matchesCrop;
      })
      .map((b) => {
        const requiredVolume = Number(b.quantity || 0);
        const offerPrice = Number(b.max_price || 0);
        const grossValue = Math.round(requiredVolume * offerPrice);
        const distanceKm =
          b.distance_km != null && !isNaN(b.distance_km) ? Number(b.distance_km) : null;
        const logisticsCost = distanceKm != null ? Math.round(distanceKm * 30) : 0;
        const netRealization = grossValue - logisticsCost;

        return {
          ...b,
          grossValue,
          logisticsCost,
          netRealization,
        };
      })
      .sort((a, b) => {
        if (sortBy === "netRealizationDesc") {
          if (b.netRealization !== a.netRealization) {
            return b.netRealization - a.netRealization;
          }
          // Tie-breaker 1: Shorter distance
          const distA = a.distance_km != null && !isNaN(a.distance_km) ? Number(a.distance_km) : Infinity;
          const distB = b.distance_km != null && !isNaN(b.distance_km) ? Number(b.distance_km) : Infinity;
          if (distA !== distB) {
            return distA - distB;
          }
          // Tie-breaker 2: Higher verified rating if exists
          const ratingA = Number(a.rating || a.buyer_rating || 0);
          const ratingB = Number(b.rating || b.buyer_rating || 0);
          return ratingB - ratingA;
        }
        if (sortBy === "priceDesc") {
          return Number(b.max_price || 0) - Number(a.max_price || 0);
        }
        if (sortBy === "priceAsc") {
          return Number(a.max_price || 0) - Number(b.max_price || 0);
        }
        if (sortBy === "qtyDesc") {
          return Number(b.quantity || 0) - Number(a.quantity || 0);
        }
        return 0;
      });
  }, [buyers, searchQuery, cropFilter, sortBy]);

  const handleOpenBuyerProfile = (buyerReq, e) => {
    if (e && e.stopPropagation) e.stopPropagation();
    setSelectedBuyerForProfile(buyerReq);
    setProfileModalOpen(true);
  };

  const handleOpenOfferDetails = (buyerReq, e) => {
    if (e && e.stopPropagation) e.stopPropagation();
    setSelectedOfferForDetails(buyerReq);
    setOfferDetailsModalOpen(true);
  };

  const handleOpenOffer = (buyerReq, e) => {
    if (e && e.stopPropagation) e.stopPropagation();
    setSelectedBuyer(buyerReq);
    setOfferPrice(buyerReq.max_price || "");
    setOfferQuantity(buyerReq.quantity || "");
    setOfferMessage(`I have Grade A ${translateCrop(buyerReq.crop_name, t)} ready for prompt dispatch.`);
    setOfferError("");
    setOfferModalOpen(true);
  };

  const executeSendOfferSubmit = async (confirmBelowMsp = false) => {
    if (!selectedBuyer) return;

    setSubmittingOffer(true);
    setOfferError("");

    try {
      const payload = {
        requirement_id: selectedBuyer.id,
        offer_price: Number(offerPrice),
        quantity: Number(offerQuantity),
        message: offerMessage,
        confirm_below_msp: confirmBelowMsp,
      };

      const res = await api.post("/api/offers", payload);
      setCreatedOfferData({
        offerId: res.offerId,
        buyerName: selectedBuyer.buyer_name || resolveBuyerProfile(selectedBuyer).name || "Institutional Buyer",
        crop: selectedBuyer.crop_name,
        price: offerPrice,
        quantity: offerQuantity,
        unit: selectedBuyer.unit,
      });

      setMspAlertModal((prev) => ({ ...prev, isOpen: false }));
      setOfferModalOpen(false);
      setSuccessModalOpen(true);
    } catch (err) {
      const mspWarning = err?.data?.mspWarning || err?.response?.data?.mspWarning;
      const mspData = err?.data?.mspData || err?.response?.data?.mspData;
      if (mspWarning && mspData) {
        setMspAlertModal({
          isOpen: true,
          mspData: mspData,
          actionType: "default",
          onProceed: () => executeSendOfferSubmit(true),
        });
      } else {
        setOfferError(err.message || "Failed to submit commercial offer to buyer");
      }
    } finally {
      setSubmittingOffer(false);
    }
  };

  const handleSendOfferSubmit = async (e) => {
    e.preventDefault();
    if (!selectedBuyer) return;

    // Check MSP before submitting offer to buyer
    const check = await checkMspThreshold({
      crop: selectedBuyer.crop_name,
      price: Number(offerPrice),
      unit: selectedBuyer.unit || "quintal",
      grade: selectedBuyer.quality_grade,
    });

    if (check.isBelowMsp) {
      setMspAlertModal({
        isOpen: true,
        mspData: check.mspData,
        actionType: "default",
        onProceed: () => executeSendOfferSubmit(true),
      });
      return;
    }

    await executeSendOfferSubmit(false);
  };

  return (
    <div ref={containerRef} className="space-y-6 sm:space-y-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-gray-900 tracking-tight">
            {t("buyers.title")}
          </h1>
          <p className="mt-1 text-xs sm:text-sm text-gray-500">
            {t("buyers.subtitle")}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Badge variant="emerald">
            {buyers.length} {t("buyers.activeRequirements")}
          </Badge>
        </div>
      </div>

      {/* Search & Filter Ribbon */}
      <Card className="p-3 sm:p-4 border-gray-200/90">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          <Input
            placeholder={t("buyers.searchPlaceholder")}
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            icon={Search}
          />

          <Select
            label=""
            value={cropFilter}
            onChange={(e) => setCropFilter(e.target.value)}
          >
            <option value="All">{t("buyers.filterAllCrops")}</option>

            {availableCropOptions.map((crop) => {
              const localizedName = translateCrop(crop.value, t);
              const displayLabel =
                localizedName && localizedName !== crop.value
                  ? `${localizedName} (${crop.value})`
                  : crop.value;
              return (
                <option key={crop.value} value={crop.value}>
                  {displayLabel}
                </option>
              );
            })}
          </Select>

          <Select
            label=""
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value)}
          >
            <option value="netRealizationDesc">{t("buyers.sortNetRealization", "Highest Net Realization (Recommended)")}</option>
            <option value="priceDesc">{t("buyers.sortHighestRate")}</option>
            <option value="priceAsc">{t("buyers.sortLowestRate")}</option>
            <option value="qtyDesc">{t("buyers.sortHighestVolume")}</option>
          </Select>
        </div>
      </Card>

      {/* Results Section */}
      {loading ? (
        <div className="min-h-[40vh] flex items-center justify-center">
          <LoadingState message={t("buyers.fetchingRequirements")} />
        </div>
      ) : error ? (
        <EmptyState
          title="Unable to load buyer requirements"
          description={error}
          icon={AlertTriangle}
          actionLabel="Retry"
          onAction={fetchBuyerRequirements}
        />
      ) : filteredBuyers.length === 0 ? (
        <EmptyState
          title={t("buyers.noRequirementsFound")}
          description={t("buyers.noRequirementsDesc")}
          icon={Users}
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-6">
          {filteredBuyers.map((b) => {
            const profile = resolveBuyerProfile(b);
            const buyerLoc = b.location || profile.location || "Delivery Point on Request";
            const ceilingRate = b.max_price ? `₹${Number(b.max_price).toLocaleString()}` : "Open";

            return (
              <Card
                key={b.id}
                className="buyer-card-anim border-gray-200/90 hover:border-emerald-400/80 p-5 sm:p-6 transition-all hover:shadow-md bg-white rounded-2xl flex flex-col justify-between space-y-4"
              >
                {/* 1. Top Section: Buyer Identity (Left) & Offer Rate (Right) */}
                <div className="flex items-start justify-between gap-3">
                  {/* Clickable Buyer Identity */}
                  <div
                    onClick={(e) => handleOpenBuyerProfile(b, e)}
                    className="group flex items-start gap-3.5 cursor-pointer select-none min-w-0"
                    title="Click to view verified buyer profile & track record"
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        handleOpenBuyerProfile(b, e);
                      }
                    }}
                  >
                    <div className="relative shrink-0">
                      <Avatar
                        name={profile.name}
                        src={profile.avatar}
                        role="buyer"
                        size="md"
                        ring
                        className="ring-blue-500/20 group-hover:ring-emerald-500/60 transition-all shadow-xs"
                      />
                    </div>

                    <div className="min-w-0 space-y-0.5">
                      <h3 className="font-bold text-gray-900 text-base sm:text-lg group-hover:text-emerald-700 transition-colors truncate">
                        {profile.name}
                      </h3>
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                          ✓ {t("roles.verified_buyer", "Verified Buyer")}
                        </span>
                        {profile.rating && (
                          <span className="text-[11px] text-amber-600 font-bold flex items-center gap-0.5">
                            ★ {profile.rating}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Clickable Offer Rate */}
                  <div
                    onClick={(e) => handleOpenOfferDetails(b, e)}
                    className="cursor-pointer text-right select-none p-2.5 rounded-xl bg-emerald-50/70 hover:bg-emerald-100/80 border border-emerald-200/90 hover:border-emerald-300 transition-all shrink-0 group/offer"
                    title="Click to view full offer breakdown & corridor specs"
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        handleOpenOfferDetails(b, e);
                      }
                    }}
                  >
                    <span className="text-[10px] sm:text-xs text-emerald-800 font-bold block uppercase tracking-wider">
                      {t("produce.buyer_offer_prefix", "OFFER:")}
                    </span>
                    <div className="flex items-baseline justify-end gap-1">
                      <span className="text-xl sm:text-2xl font-black text-emerald-700 group-hover/offer:text-emerald-800 transition-colors">
                        {ceilingRate}
                      </span>
                      <span className="text-xs text-gray-500 font-medium">
                        /{b.unit === "quintal" || !b.unit ? "q" : translateUnit(b.unit, t)}
                      </span>
                    </div>
                  </div>
                </div>

                {/* 2. Requirement Details Matrix: Location, Need by, Required, Grade */}
                <div className="bg-gray-50/80 rounded-xl p-3 border border-gray-100 space-y-2 text-xs sm:text-sm">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <div className="flex items-center gap-1.5 truncate text-gray-600">
                      <MapPin size={14} className="text-emerald-600 shrink-0" />
                      <span className="truncate">
                        Location: <strong className="text-gray-900 font-semibold">{translateLocation(buyerLoc, t)}</strong>
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5 truncate text-gray-600">
                      <Calendar size={14} className="text-blue-600 shrink-0" />
                      <span className="truncate">
                        Need by: <strong className="text-gray-900 font-semibold">{formatNeedByDate(b.required_by)}</strong>
                      </span>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2 border-t border-gray-200/70">
                    <div className="flex items-center gap-1.5 truncate text-gray-600">
                      <CropImage crop={b.crop_name} size="xs" className="rounded-md shrink-0" />
                      <span className="truncate">
                        Required: <strong className="text-gray-900 font-semibold">
                          {translateCrop(b.crop_name, t)} • {b.quantity} {translateUnit(b.unit || "quintal", t)}
                        </strong>
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5 truncate text-gray-600">
                      <ShieldCheck size={14} className="text-gray-400 shrink-0" />
                      <span className="truncate">
                        Grade: <strong className="text-emerald-700 font-semibold bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200/80">{translateGrade(b.quality_grade || "Grade A", t)}</strong>
                      </span>
                    </div>
                  </div>
                </div>

                {/* 3. NET REALIZATION BREAKDOWN */}
                <div className="pt-2 border-t border-gray-200 space-y-2">
                  <div className="text-[10px] sm:text-[11px] font-bold text-gray-500 uppercase tracking-wider">
                    {t("buyers.netRealizationSection", "NET REALIZATION")}
                  </div>

                  <div className="grid grid-cols-2 gap-4 text-left">
                    <div>
                      <span className="text-xs text-gray-500 font-medium block">
                        {t("buyers.grossValue", "Gross Value")}
                      </span>
                      <span className="text-sm sm:text-base font-bold text-gray-900 block mt-0.5">
                        ₹{b.grossValue.toLocaleString("en-IN")}
                      </span>
                    </div>
                    <div>
                      <span className="text-xs text-gray-500 font-medium block">
                        {t("buyers.logisticsCost", "Logistics Cost")}
                      </span>
                      <span className="text-sm sm:text-base font-bold text-rose-600 block mt-0.5">
                        − ₹{b.logisticsCost.toLocaleString("en-IN")}
                      </span>
                    </div>
                  </div>

                  {/* Net Realization Highlight */}
                  <div className="pt-2 border-t-2 border-dashed border-gray-200 flex items-baseline justify-between bg-emerald-50/80 px-3 py-2 rounded-xl border border-emerald-200/80">
                    <span className="text-xs sm:text-sm font-bold text-emerald-900">
                      {t("buyers.netRealizationLabel", "Net Realization:")}
                    </span>
                    <span className="text-base sm:text-lg font-black text-emerald-800">
                      ₹{b.netRealization.toLocaleString("en-IN")}
                    </span>
                  </div>
                </div>

                {/* 4. Bottom Row: Distance & Send Offer Button */}
                <div className="pt-2 border-t border-gray-100 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-gray-700 min-w-0">
                    <Truck size={16} className="text-emerald-700 shrink-0" />
                    <span className="truncate">
                      {formatCardDistance(b)}
                    </span>
                  </div>

                  <Button
                    size="md"
                    variant="primary"
                    onClick={(e) => handleOpenOffer(b, e)}
                    icon={Send}
                    className="font-bold shadow-xs hover:shadow-sm shrink-0 ml-auto"
                  >
                    {t("produce.buyer_card_send_offer", "Send Offer")}
                  </Button>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* Offer Submission Modal */}
      {selectedBuyer && (
        <Modal
          isOpen={offerModalOpen}
          onClose={() => setOfferModalOpen(false)}
          title={`${t("buyers.submitOfferTo")} ${selectedBuyer.buyer_name || resolveBuyerProfile(selectedBuyer).name || "Buyer"}`}
          subtitle={`${t("buyers.procurementDemand")}: ${selectedBuyer.quantity} ${translateUnit(selectedBuyer.unit, t)} of ${translateCrop(selectedBuyer.crop_name, t)}`}
        >
          <div className="flex items-center gap-3 p-3 rounded-xl bg-emerald-50/80 border border-emerald-200/80 mb-4">
            <CropImage crop={selectedBuyer.crop_name} size="card" className="rounded-xl shadow-xs shrink-0" />
            <div>
              <h4 className="font-bold text-gray-900 text-base">{translateCrop(selectedBuyer.crop_name, t)}</h4>
              <p className="text-xs text-gray-600">
                {t("buyers.procurementDemand")}: <strong>{selectedBuyer.quantity} {translateUnit(selectedBuyer.unit, t)}</strong> • {t("buyers.ceilingRate")}: <strong>₹{selectedBuyer.max_price || "Open"}</strong>
              </p>
            </div>
          </div>

          <form onSubmit={handleSendOfferSubmit} className="space-y-4">
            {offerError && (
              <div className="p-3 rounded-lg bg-red-50 text-xs text-red-700 flex items-center gap-2">
                <AlertTriangle size={16} />
                <span>{offerError}</span>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Input
                label={`${t("buyers.yourOfferRate")} (₹ / ${translateUnit(selectedBuyer.unit, t)})`}
                type="number"
                required
                value={offerPrice}
                onChange={(e) => setOfferPrice(e.target.value)}
                helperText={`${t("buyers.buyerMaximum")}: ₹${selectedBuyer.max_price || "Open"}`}
              />

              <Input
                label={`${t("buyers.supplyVolume")} (${translateUnit(selectedBuyer.unit, t)})`}
                type="number"
                required
                value={offerQuantity}
                onChange={(e) => setOfferQuantity(e.target.value)}
              />
            </div>

            <div>
              <label className="block text-xs sm:text-sm font-medium text-gray-700 mb-1.5">
                {t("buyers.noteToBuyer")}
              </label>
              <textarea
                rows={3}
                value={offerMessage}
                onChange={(e) => setOfferMessage(e.target.value)}
                className="w-full rounded-lg border border-gray-300 p-2.5 text-sm text-gray-900 outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-500/20"
                placeholder={t("buyers.notePlaceholder")}
              />
            </div>

            <div className="pt-2 flex justify-end gap-3">
              <Button
                variant="outline"
                type="button"
                onClick={() => setOfferModalOpen(false)}
              >
                {t("common.cancel")}
              </Button>
              <Button
                type="submit"
                variant="primary"
                loading={submittingOffer}
                icon={Send}
              >
                {t("buyers.sendProposal")}
              </Button>
            </div>
          </form>
        </Modal>
      )}

      {/* Success Confirmation Modal */}
      <Modal
        isOpen={successModalOpen}
        onClose={() => setSuccessModalOpen(false)}
        title={t("buyers.offerDispatched")}
        subtitle={t("buyers.offerDispatchedSubtitle")}
      >
        <div className="space-y-4">
          <div className="h-12 w-12 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center">
            <CheckCircle2 size={28} />
          </div>

          {createdOfferData && (
            <div className="bg-gray-50 rounded-xl p-4 space-y-3 text-xs sm:text-sm text-gray-700">
              <div className="flex items-center gap-3 pb-2.5 border-b border-gray-200">
                <CropImage crop={createdOfferData.crop} size="card" className="rounded-xl shadow-xs shrink-0" />
                <div>
                  <span className="text-[10px] font-bold text-gray-400 uppercase">{t("buyers.committedCrop")}</span>
                  <h4 className="font-bold text-gray-900 text-base">{translateCrop(createdOfferData.crop, t)}</h4>
                </div>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-500">{t("buyers.offerTrackingId")}</span>
                <span className="font-bold text-gray-900">#KS-OFFER-{createdOfferData.offerId}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-500">{t("buyers.recipientBuyer")}</span>
                <span className="font-semibold text-gray-900">{createdOfferData.buyerName}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-500">{t("buyers.offeredVolume")}</span>
                <span className="font-semibold text-gray-900">
                  {createdOfferData.quantity} {translateUnit(createdOfferData.unit, t)} {translateCrop(createdOfferData.crop, t)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-500">{t("buyers.offeredRate")}</span>
                <span className="font-bold text-emerald-700">₹{createdOfferData.price} / {translateUnit(createdOfferData.unit, t)}</span>
              </div>
            </div>
          )}

          <p className="text-xs text-gray-500">
            {t("buyers.negotiateHint")}
          </p>

          <div className="flex gap-3 pt-2">
            <Button
              className="flex-1"
              onClick={() => setSuccessModalOpen(false)}
            >
              {t("buyers.done")}
            </Button>
            <Link to="/offers" className="flex-1">
              <Button variant="outline" className="w-full">
                {t("buyers.goToMyOffers")}
              </Button>
            </Link>
          </div>
        </div>
      </Modal>

      {/* Buyer Profile & Trust History Modal */}
      <BuyerProfileModal
        isOpen={profileModalOpen}
        onClose={() => setProfileModalOpen(false)}
        requirement={selectedBuyerForProfile}
        onSendOffer={(req) => {
          setProfileModalOpen(false);
          handleOpenOffer(req);
        }}
      />

      {/* Buyer Requirement Offer Details Modal */}
      <BuyerOfferDetailsModal
        isOpen={offerDetailsModalOpen}
        onClose={() => setOfferDetailsModalOpen(false)}
        requirement={selectedOfferForDetails}
        farmerOrigin={farmerOrigin}
        onSendProposal={(req) => {
          setOfferDetailsModalOpen(false);
          handleOpenOffer(req);
        }}
        sendActionLabel="Send Proposal"
      />

      {/* MSP Advisory Alert Modal */}
      <MspAlertModal
        isOpen={mspAlertModal.isOpen}
        onClose={() => setMspAlertModal((prev) => ({ ...prev, isOpen: false }))}
        onProceed={mspAlertModal.onProceed}
        mspData={mspAlertModal.mspData}
        actionType={mspAlertModal.actionType}
        isSubmitting={submittingOffer}
      />
    </div>
  );
}

export default Buyers;