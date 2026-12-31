import { useState, useEffect, useRef, useContext, useMemo } from "react";
import { Link, useLocation } from "react-router-dom";
import { useTranslation } from "react-i18next";
import {
  CheckCircle2,
  Sparkles,
  MapPin,
  Calendar,
  ArrowRight,
  Trash2,
  Pencil,
  AlertCircle,
  Plus,
  Package,
  Clock,
  Truck,
  ChevronRight,
  ShieldCheck,
  Star,
  ChevronDown,
  Check,
  Send,
  Calculator,
} from "lucide-react";
import { Card, CardHeader } from "../components/ui/Card";
import { Button } from "../components/ui/Button";
import { Badge } from "../components/ui/Badge";
import { Input } from "../components/ui/Input";
import { Select } from "../components/ui/Select";
import { Modal } from "../components/ui/Modal";
import { MspAlertModal } from "../components/MspAlertModal";
import { checkMspThreshold } from "../utils/mspClient";
import { StatusBadge } from "../components/ui/StatusBadge";
import { EmptyState } from "../components/ui/EmptyState";
import { LoadingState } from "../components/ui/LoadingState";
import { Avatar } from "../components/ui/Avatar";
import { CropImage } from "../components/ui/CropImage";
import {
  ProduceDetailModal,
  getProduceStage,
  LIFECYCLE_STAGES,
} from "../components/ProduceDetailModal";
import {
  BuyerProfileModal,
  resolveBuyerProfile,
} from "../components/BuyerProfileModal";
import { BuyerOfferDetailsModal } from "../components/BuyerOfferDetailsModal";
import { calculateTransitDistance } from "../utils/distanceCalculator";
import { AuthContext } from "../context/AuthContext";
import { useAddresses } from "../context/AddressContext";
import { animateStagger } from "../utils/animations";
import { api } from "../services/api";
import {
  translateCrop,
  translateGrade,
  translateUnit,
  translateStatus,
  translateDistrict,
  translateLocation,
} from "../utils/translationHelpers";

export function SellProduce() {
  const { t } = useTranslation();
  const { user } = useContext(AuthContext) || {};
  const {
    addresses,
    defaultAddress,
    openAddAddress,
    openAddressManager,
    selectAddress,
    preservedSellForm,
    preserveSellFormData,
  } = useAddresses();

  const [crop, setCrop] = useState(() => preservedSellForm?.crop || "");
  const [quantity, setQuantity] = useState(() => preservedSellForm?.quantity || "");
  const [unit, setUnit] = useState(() => preservedSellForm?.unit || "kg");
  const [grade, setGrade] = useState(() => preservedSellForm?.grade || "Grade A");
  const [expectedPrice, setExpectedPrice] = useState(() => preservedSellForm?.expectedPrice || "");
  const [deliveryDate, setDeliveryDate] = useState(() => preservedSellForm?.deliveryDate || "");
  const [selectedLocationId, setSelectedLocationId] = useState(() => preservedSellForm?.selectedLocationId || defaultAddress?.id || null);
  const [isAddressDropdownOpen, setIsAddressDropdownOpen] = useState(false);
  const addressDropdownRef = useRef(null);

  // Dynamic official grade options for multi-grade crops (Cotton, Paddy) vs standard produce
  const availableGrades = useMemo(() => {
    const c = (crop || "").toLowerCase().trim();
    if (c === "cotton") {
      return ["Medium Staple", "Long Staple"];
    }
    if (c === "paddy") {
      return ["Common", "Grade A"];
    }
    return ["Grade A", "Grade B", "Grade C"];
  }, [crop]);

  useEffect(() => {
    if (!availableGrades.includes(grade)) {
      setGrade(availableGrades[0]);
    }
  }, [crop, availableGrades]);

  const [location, setLocation] = useState(() => {
    if (preservedSellForm?.location) return preservedSellForm.location;
    if (defaultAddress) {
      return [defaultAddress.village_locality, defaultAddress.district, defaultAddress.state].filter(Boolean).join(", ");
    }
    return "";
  });

  // Sync location with defaultAddress if empty
  useEffect(() => {
    if (!location && defaultAddress) {
      const formatted = [defaultAddress.village_locality, defaultAddress.district, defaultAddress.state].filter(Boolean).join(", ");
      setLocation(formatted);
      setSelectedLocationId((prev) => prev || defaultAddress.id);
    }
  }, [defaultAddress, location]);

  // Edit Produce Modal State (Action #5)
  const [editingProduce, setEditingProduce] = useState(null);
  const [editPriceVal, setEditPriceVal] = useState("");
  const [savingEdit, setSavingEdit] = useState(false);

  // MSP Advisory Alert Modal State
  const [mspAlertModal, setMspAlertModal] = useState({
    isOpen: false,
    mspData: null,
    actionType: "default",
    onProceed: null,
  });

  // Click outside listener for dropdown
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (addressDropdownRef.current && !addressDropdownRef.current.contains(e.target)) {
        setIsAddressDropdownOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  // Handler to initiate Add Address from Sell New Crop
  const handleAddNewAddressFromSellForm = () => {
    setIsAddressDropdownOpen(false);
    // 1. Preserve current form data
    preserveSellFormData({
      crop,
      quantity,
      unit,
      grade,
      expectedPrice,
      deliveryDate,
      location,
      selectedLocationId,
    });

    // 2. Open Add Address modal with Sell New Crop return context
    openAddAddress({
      flowContext: "sell-new-crop",
      onSuccess: (newAddr) => {
        const formatted = [newAddr.village_locality, newAddr.district, newAddr.state].filter(Boolean).join(", ");
        setLocation(formatted);
        setSelectedLocationId(newAddr.id);
        selectAddress(newAddr.id);
        setShowSellForm(true);
      },
    });
  };
  // Data states
  const [myProduce, setMyProduce] = useState([]);
  const [loadingProduce, setLoadingProduce] = useState(true);
  const [listingProduce, setListingProduce] = useState(false);
  const [openRequirements, setOpenRequirements] = useState([]);
  const [loadingReqs, setLoadingReqs] = useState(false);
  const [liveBenchmarkPrice, setLiveBenchmarkPrice] = useState(null);
  const [selectedProduceItem, setSelectedProduceItem] = useState(null);
  const [stageRefresh, setStageRefresh] = useState(0);

  // Modals for Buyer Profile & Offer Details
  const [selectedBuyerForProfile, setSelectedBuyerForProfile] = useState(null);
  const [selectedOfferForDetails, setSelectedOfferForDetails] = useState(null);

  // Dynamic farmer profile location (District + State)
  const farmerProfileLocation =
    (user?.district && user?.state ? `${user.district}, ${user.state}` : null) ||
    (user?.village && user?.state ? `${user.village}, ${user.state}` : null) ||
    user?.location?.replace(" • ", ", ") ||
    (user?.id && localStorage.getItem(`kiran_location_${user.id}`)?.replace(" • ", ", ")) ||
    "Nashik, Maharashtra";

  // Dynamic origin location: Farmgate input if entered, else farmer profile location
  const originLocation = location.trim() ? location : farmerProfileLocation;

  const locationHook = useLocation();
  const [showSellForm, setShowSellForm] = useState(() => {
    try {
      const searchParams = new URLSearchParams(window.location.search);
      return (
        searchParams.get("action") === "new" ||
        searchParams.get("new") === "true" ||
        Boolean(locationHook?.state?.newCrop)
      );
    } catch {
      return false;
    }
  });

  useEffect(() => {
    const searchParams = new URLSearchParams(locationHook.search);
    if (
      searchParams.get("action") === "new" ||
      searchParams.get("new") === "true" ||
      Boolean(locationHook?.state?.newCrop)
    ) {
      setShowSellForm(true);
    }
  }, [locationHook.search, locationHook.state]);

  // Same 250 crop options used in the marketplace crop filter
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

  // Status messages
  const [listingSuccess, setListingSuccess] = useState("");
  const [listingError, setListingError] = useState("");

  // Offer submission modal state
  const [selectedReq, setSelectedReq] = useState(null);
  const [offerPrice, setOfferPrice] = useState("");
  const [offerQty, setOfferQty] = useState("");
  const [offerMsg, setOfferMsg] = useState("");
  const [submittingOffer, setSubmittingOffer] = useState(false);
  const [offerSuccessModal, setOfferSuccessModal] = useState(false);
  const [offerSuccessData, setOfferSuccessData] = useState(null);
  const [offerError, setOfferError] = useState("");

  const containerRef = useRef(null);

  useEffect(() => {
    if (containerRef.current) {
      animateStagger(containerRef.current.querySelectorAll(".stagger-block"), {
        delay: 0.05,
      });
    }
  }, []);

  // Fetch farmer's produce list (silent avoids unmounting lots grid on edit/create/delete)
  const fetchMyProduce = async ({ silent = false } = {}) => {
    try {
      if (!silent) setLoadingProduce(true);
      const data = await api.get("/api/produce/my");
      setMyProduce(data?.produce || []);
    } catch (err) {
      console.error("Failed to load my produce:", err);
    } finally {
      if (!silent) setLoadingProduce(false);
    }
  };

  // Fetch open buyer requirements & live market benchmark
  const fetchMarketContext = async () => {
    try {
      setLoadingReqs(true);
      // Fetch open buyer requirements
      const reqData = await api.get(`/api/buyer/requirements/open${crop ? `?crop=${encodeURIComponent(crop)}` : ""}`);
      let requirements = reqData?.requirements || [];

      // Fetch benchmark market price for this crop
      if (crop) {
        try {
          const priceData = await api.get("/api/market/prices");
          if (priceData?.prices?.length > 0) {
            const matchingPrices = priceData.prices.filter(
              (p) => p.crop_name?.toLowerCase() === crop.toLowerCase()
            );
            if (matchingPrices.length > 0) {
              setLiveBenchmarkPrice(Number(matchingPrices[0].modal_price));
            } else {
              setLiveBenchmarkPrice(null);
            }
          } else {
            setLiveBenchmarkPrice(null);
          }
        } catch {
          setLiveBenchmarkPrice(null);
        }
      } else {
        setLiveBenchmarkPrice(null);
      }

      setOpenRequirements(requirements);
    } catch (err) {
      console.error("Failed to fetch market context:", err);
    } finally {
      setLoadingReqs(false);
    }
  };

  useEffect(() => {
    fetchMyProduce();
  }, []);

  useEffect(() => {
    fetchMarketContext();
  }, [crop]);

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

  const formatCardDistance = (b, fallbackTransit) => {
    if (b.distance_text) {
      return b.distance_text.includes("📍")
        ? b.distance_text
        : `📍 ${b.distance_text}`;
    }
    if (b.distance_km != null && !isNaN(b.distance_km)) {
      return `📍 ~${Math.round(b.distance_km)} km away`;
    }
    return fallbackTransit || "📍 Distance unavailable";
  };

  const sortedRequirements = useMemo(() => {
    return [...openRequirements]
      .map((req) => {
        const requiredVolume = Number(req.quantity || 0);
        const offerPrice = Number(req.max_price || 0);
        const grossValue = Math.round(requiredVolume * offerPrice);
        const distanceKm =
          req.distance_km != null && !isNaN(req.distance_km) ? Number(req.distance_km) : null;
        const logisticsCost = distanceKm != null ? Math.round(distanceKm * 30) : 0;
        const netRealization = grossValue - logisticsCost;

        return {
          ...req,
          grossValue,
          logisticsCost,
          netRealization,
        };
      })
      .sort((a, b) => {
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
      });
  }, [openRequirements]);

  // --- Action #4: Handle Produce Creation with MSP Protection ---
  const executeListProduce = async (confirmBelowMsp = false) => {
    setListingSuccess("");
    setListingError("");
    setListingProduce(true);

    try {
      const payload = {
        crop_name: crop,
        quantity: Number(quantity),
        unit: unit,
        expected_price: Number(expectedPrice),
        quality_grade: grade,
        expected_harvest_date: deliveryDate,
        available_from: deliveryDate,
        location: location.trim() || farmerProfileLocation,
        confirm_below_msp: confirmBelowMsp,
      };

      const res = await api.post("/api/produce", payload);
      setListingSuccess(res.message || t("produce.listing_success_msg", "Produce successfully listed on KIRAN marketplace!"));
      setMspAlertModal((prev) => ({ ...prev, isOpen: false }));
      await fetchMyProduce({ silent: true });
      setShowSellForm(false);
      preserveSellFormData(null);

      // Reset the form for the next listing.
      setCrop("");
      setQuantity("");
      setUnit("kg");
      setGrade("Grade A");
      setExpectedPrice("");
      setLocation("");
      setDeliveryDate("");
    } catch (err) {
      const mspWarning = err?.data?.mspWarning || err?.response?.data?.mspWarning;
      const mspData = err?.data?.mspData || err?.response?.data?.mspData;
      if (mspWarning && mspData) {
        setMspAlertModal({
          isOpen: true,
          mspData: mspData,
          actionType: "create_listing",
          onProceed: () => executeListProduce(true),
        });
      } else {
        setListingError(err.message || t("produce.failed_list_produce", "Failed to list produce"));
      }
    } finally {
      setListingProduce(false);
    }
  };

  const handleListProduce = async (e) => {
    if (e) e.preventDefault();
    setListingError("");

    const rawQty = String(quantity ?? "").trim();
    const rawPrice = String(expectedPrice ?? "").trim();
    const numQty = Number(rawQty);
    const numPrice = Number(rawPrice);

    if (rawQty === "" || !Number.isFinite(numQty) || numQty < 1) {
      setListingError(t("produce.invalid_quantity", "Please enter a valid quantity (at least 1)."));
      return;
    }

    if (rawPrice === "" || !Number.isFinite(numPrice) || numPrice < 100) {
      setListingError(t("produce.invalid_price", "Please enter a valid target quoted rate (at least ₹100 / quintal)."));
      return;
    }

    // Pre-action MSP Check for New Listing (Action #4)
    const check = await checkMspThreshold({
      crop,
      price: numPrice,
      unit: "quintal", // Target Quoted Rate is in ₹/quintal
      grade,
    });

    if (check.isBelowMsp) {
      setMspAlertModal({
        isOpen: true,
        mspData: check.mspData,
        actionType: "create_listing",
        onProceed: () => executeListProduce(true),
      });
      return;
    }

    await executeListProduce(false);
  };

  // --- Action #5: Edit Listing Price with MSP Protection ---
  const handleOpenEditProduce = (item) => {
    setEditingProduce(item);
    setEditPriceVal(item.expected_price != null ? String(item.expected_price) : "");
  };

  const executeUpdateProduce = async (produceId, newPrice, confirmBelowMsp = false) => {
    setSavingEdit(true);
    try {
      await api.put(`/api/produce/${produceId}`, {
        expected_price: newPrice,
        confirm_below_msp: confirmBelowMsp,
      });
      setMspAlertModal((prev) => ({ ...prev, isOpen: false }));
      setEditingProduce(null);
      await fetchMyProduce({ silent: true });
    } catch (err) {
      const mspWarning = err?.data?.mspWarning || err?.response?.data?.mspWarning;
      const mspData = err?.data?.mspData || err?.response?.data?.mspData;
      if (mspWarning && mspData) {
        setMspAlertModal({
          isOpen: true,
          mspData: mspData,
          actionType: "edit_listing",
          onProceed: () => executeUpdateProduce(produceId, newPrice, true),
        });
      } else {
        alert(err.message || "Failed to update listing price");
      }
    } finally {
      setSavingEdit(false);
    }
  };

  const handleSaveEditPrice = async (e) => {
    if (e) e.preventDefault();
    if (!editingProduce) return;

    const rawNewPrice = String(editPriceVal ?? "").trim();
    const numNewPrice = Number(rawNewPrice);
    if (rawNewPrice === "" || !Number.isFinite(numNewPrice) || numNewPrice < 100) {
      alert(t("produce.invalid_price", "Please enter a valid price (at least ₹100 / quintal)."));
      return;
    }

    // Pre-action MSP Check for Listing Price Edit (Action #5)
    const check = await checkMspThreshold({
      crop: editingProduce.crop_name,
      price: numNewPrice,
      unit: "quintal",
      grade: editingProduce.quality_grade,
    });

    if (check.isBelowMsp) {
      setMspAlertModal({
        isOpen: true,
        mspData: check.mspData,
        actionType: "edit_listing",
        onProceed: () => executeUpdateProduce(editingProduce.id, numNewPrice, true),
      });
      return;
    }

    await executeUpdateProduce(editingProduce.id, numNewPrice, false);
  };

  // Handle Delete Produce
  const handleDeleteProduce = async (produceId) => {
    if (!window.confirm(t("produce.confirm_delete", "Are you sure you want to remove this produce listing?"))) return;
    try {
      await api.delete(`/api/produce/${produceId}`);
      fetchMyProduce();
    } catch (err) {
      alert(t("produce.failed_delete", "Failed to delete produce: ") + err.message);
    }
  };

  // Open Offer Modal for a requirement
  const handleOpenOfferModal = (req) => {
    setSelectedReq(req);
    const defaultPrice =
      req.max_price != null
        ? String(req.max_price)
        : liveBenchmarkPrice != null
        ? String(liveBenchmarkPrice)
        : expectedPrice !== "" && expectedPrice != null
        ? String(expectedPrice)
        : "";
    setOfferPrice(defaultPrice);
    setOfferQty(req.quantity != null ? String(req.quantity) : "");
    setOfferMsg(`I can supply ${grade} fresh ${translateCrop(req.crop_name, t)} from ${location || farmerProfileLocation}.`);
    setOfferError("");
  };

  // Open Buyer Profile / Details modal
  const handleOpenBuyerProfile = (req) => {
    setSelectedBuyerForProfile(req);
  };

  // Open Offer Details & Transit distance modal
  const handleOpenOfferDetails = (req) => {
    setSelectedOfferForDetails(req);
  };

  // Submit Offer to Buyer Requirement with MSP Protection
  const executeSendOfferSubmit = async (confirmBelowMsp = false) => {
    if (!selectedReq) return;

    setSubmittingOffer(true);
    setOfferError("");

    try {
      const payload = {
        requirement_id: selectedReq.id,
        offer_price: Number(offerPrice),
        quantity: Number(offerQty),
        message: offerMsg,
        confirm_below_msp: confirmBelowMsp,
      };

      const res = await api.post("/api/offers", payload);
      setOfferSuccessData({
        offerId: res.offerId,
        buyer: selectedReq.buyer_name || "Institutional Buyer",
        crop: selectedReq.crop_name,
        quantity: offerQty,
        unit: selectedReq.unit,
        price: offerPrice,
        total: Number(offerPrice) * (selectedReq.unit === "quintal" ? Number(offerQty) : Number(offerQty) / 100),
      });
      setMspAlertModal((prev) => ({ ...prev, isOpen: false }));
      setSelectedReq(null);
      setOfferSuccessModal(true);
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
        setOfferError(err.message || "Failed to submit offer to buyer");
      }
    } finally {
      setSubmittingOffer(false);
    }
  };

  const handleSendOfferSubmit = async (e) => {
    if (e) e.preventDefault();
    if (!selectedReq) return;

    // Check MSP before submitting offer to requirement
    const check = await checkMspThreshold({
      crop: selectedReq.crop_name,
      price: Number(offerPrice),
      unit: selectedReq.unit || "quintal",
      grade: selectedReq.quality_grade,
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

  const estimatedTotalValue = Math.round(
    ((Number(quantity) || 0) / (unit === "quintal" ? 1 : 100)) * (Number(expectedPrice) || 0)
  );

  return (
    <div ref={containerRef} className="space-y-6 sm:space-y-8">
      {/* Page Header */}
      <div className="stagger-block">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold text-gray-900 tracking-tight">
              {showSellForm ? t("produce.sell_new_crop", "Sell New Crop") : t("produce.title", "List & Sell Your Produce")}
            </h1>
            <p className="mt-1 text-xs sm:text-sm text-gray-500">
              {t("produce.subtitle", "List your harvest to match with open institutional buyer procurement requirements.")}
            </p>
          </div>
          <div className="flex items-center gap-2">
            {showSellForm && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setShowSellForm(false)}
              >
                {t("produce.back_to_listings", "Back to Listings")}
              </Button>
            )}

            {liveBenchmarkPrice ? (
              <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                {t("produce.live_benchmark", {
                  crop: translateCrop(crop, t),
                  price: liveBenchmarkPrice.toLocaleString(),
                  defaultValue: `Live ${translateCrop(crop, t)} Benchmark: ₹${liveBenchmarkPrice.toLocaleString()}/q`,
                })}
              </span>
            ) : (
              <span className="text-xs font-medium px-2.5 py-1 rounded-full bg-gray-100 text-gray-600">
                {t("produce.mandi_benchmark_available", "Live Mandi Benchmark")}
              </span>
            )}
          </div>
        </div>
      </div>

      {listingSuccess && (
        <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center gap-3 text-sm text-emerald-800 animate-fadeIn">
          <CheckCircle2 size={18} className="shrink-0 text-emerald-600" />
          <span>{listingSuccess}</span>
        </div>
      )}

      {listingError && (
        <div className="p-4 rounded-xl bg-red-50 border border-red-200 flex items-center gap-3 text-sm text-red-700 animate-fadeIn">
          <AlertCircle size={18} className="shrink-0 text-red-600" />
          <span>{listingError}</span>
        </div>
      )}

      {!showSellForm ? (
        <Card className="stagger-block border-gray-200/90">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-4 mb-3 border-b border-gray-100">
            <div>
              <div className="flex items-center gap-2.5">
                <h2 className="text-lg font-bold text-gray-900">
                  {t("produce.active_listings_heading", "List New Harvest Lot")}
                </h2>
                <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-800 border border-emerald-200">
                  {t("produce.lots_count", { count: myProduce.length, defaultValue: `${myProduce.length} Lots` })}
                </span>
              </div>
              <p className="text-xs text-gray-500 mt-1">
                {t("produce.lots_subtitle", "Click any lot to view complete specs, agreement, live delivery tracking & payment lifecycle.")}
              </p>
            </div>

            <Button
              type="button"
              variant="primary"
              icon={Plus}
              onClick={() => {
                setListingSuccess("");
                setListingError("");
                setShowSellForm(true);
              }}
            >
              {t("produce.sell_new_crop", "Sell New Crop")}
            </Button>
          </div>

          {loadingProduce ? (
            <LoadingState message={t("produce.loading_listings", "Loading your produce listings...")} />
          ) : myProduce.length === 0 ? (
            <EmptyState
              title={t("produce.no_produce_title", "No Produce Listed Yet")}
              description={t("produce.no_produce_desc", "Click 'Sell New Crop' to publish your first agricultural lot on KIRAN.")}
              icon={Package}
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {myProduce.map((item) => {
                const stageNum = getProduceStage(item);
                const stageObj = LIFECYCLE_STAGES.find((s) => s.id === stageNum) || LIFECYCLE_STAGES[0];
                const StageIcon = stageObj.icon;
                const isCompleted = stageNum === 7;
                const isInDelivery = stageNum === 4;

                return (
                  <div
                    key={item.id}
                    onClick={() => setSelectedProduceItem(item)}
                    className="group relative bg-white border border-gray-200 hover:border-emerald-500 rounded-2xl p-5 shadow-xs hover:shadow-md transition-all duration-200 cursor-pointer flex flex-col justify-between"
                  >
                    <div>
                      {/* Top Row: Crop Photo, Name, Grade, Status, Delete */}
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-3.5 min-w-0">
                          <CropImage
                            crop={item.crop_name}
                            size="lot"
                            className="rounded-2xl shadow-xs shrink-0"
                          />
                            <div className="space-y-1 min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <h3 className="text-xl font-bold text-gray-900 group-hover:text-emerald-700 transition-colors">
                                {translateCrop(item.crop_name, t)}
                              </h3>
                              {item.quality_grade && (
                                <span className="text-[11px] font-bold text-emerald-800 bg-emerald-50 border border-emerald-200/80 px-2 py-0.5 rounded-md">
                                  {translateGrade(item.quality_grade, t)}
                                </span>
                              )}
                            </div>
                            <p className="text-xs text-gray-400">
                              {t("produce.lot_prefix", {
                                id: item.id ? String(item.id).padStart(4, "0") : "0001",
                                defaultValue: `Lot #${item.id ? String(item.id).padStart(4, "0") : "0001"} • KIRAN Exchange`,
                              })}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          {isCompleted ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
                              <CheckCircle2 size={12} className="text-emerald-600" /> {t("produce.sold_and_settled", "Sold & Settled")}
                            </span>
                          ) : isInDelivery ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold bg-blue-100 text-blue-800 border border-blue-200 animate-pulse">
                              <Truck size={12} className="text-blue-600" /> {t("produce.in_delivery", "In Delivery")}
                            </span>
                          ) : (
                            <StatusBadge status={item.status} />
                          )}

                          {!isCompleted && !isInDelivery && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleOpenEditProduce(item);
                              }}
                              title={t("produce.edit_price", "Edit Price")}
                              className="p-1.5 text-gray-400 hover:text-emerald-600 hover:bg-emerald-50 rounded-lg transition-colors cursor-pointer ml-1"
                            >
                              <Pencil size={16} />
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleDeleteProduce(item.id);
                            }}
                            title={t("produce.delete_listing", "Delete Listing")}
                            className="p-1.5 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors cursor-pointer ml-1"
                          >
                            <Trash2 size={16} />
                          </button>
                        </div>
                      </div>

                      {/* Specs Row: Quantity, Location, Ready Date */}
                      <div className="mt-3.5 grid grid-cols-2 gap-2 bg-gray-50/75 rounded-xl p-3 border border-gray-100 text-xs">
                        <div className="flex items-center gap-2">
                          <Package size={14} className="text-emerald-600 shrink-0" />
                          <div>
                            <span className="text-gray-400 block text-[10px] uppercase font-medium">
                              {t("produce.quantity_label", "Quantity")}
                            </span>
                            <span className="font-bold text-gray-900 text-xs sm:text-sm">
                              {item.quantity} {translateUnit(item.unit, t)}
                            </span>
                          </div>
                        </div>

                        <div className="flex items-center gap-2">
                          <MapPin size={14} className="text-emerald-600 shrink-0" />
                          <div className="truncate">
                            <span className="text-gray-400 block text-[10px] uppercase font-medium">
                              {t("produce.location_label", "Location")}
                            </span>
                            <span className="font-semibold text-gray-800 truncate block">
                              {translateLocation(item.location, t) || "Farmgate, MP"}
                            </span>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 pt-1 border-t border-gray-200/60 col-span-2 sm:col-span-1">
                          <Calendar size={13} className="text-gray-400 shrink-0" />
                          <span className="text-gray-600 truncate">
                            {t("produce.ready_label", "Ready:")}{" "}
                            <span className="font-medium text-gray-900">
                              {item.available_from ? item.available_from.split("T")[0] : t("produce.ready_now", "Ready Now")}
                            </span>
                          </span>
                        </div>

                        <div className="flex items-center gap-2 pt-1 border-t border-gray-200/60 col-span-2 sm:col-span-1">
                          <Clock size={13} className="text-gray-400 shrink-0" />
                          <span className="text-gray-600 truncate">
                            {t("produce.listed_label", "Listed:")}{" "}
                            <span className="font-medium text-gray-900">
                              {item.created_at ? new Date(item.created_at).toLocaleDateString("en-GB", { day: "numeric", month: "short" }) : t("produce.today", "Today")}
                            </span>
                          </span>
                        </div>
                      </div>

                      {/* Mini-stepper / Current transaction stage indicator */}
                      <div className="mt-3.5 pt-3 border-t border-gray-100">
                        <div className="flex items-center justify-between text-xs mb-2">
                          <div className="flex items-center gap-1.5 font-semibold text-gray-800 truncate">
                            <span className={`w-2 h-2 rounded-full shrink-0 ${isCompleted ? "bg-emerald-600" : "bg-emerald-500 animate-pulse"}`} />
                            <span className="truncate">
                              {t("produce.stage_x_of_y", { current: stageNum, total: 7, defaultValue: `Stage ${stageNum} of 7:` })}{" "}
                              <span className="text-emerald-700 font-bold">{t(`modals.${stageObj.key}`, stageObj.defaultLabel)}</span>
                            </span>
                          </div>
                          <span className="text-[11px] text-gray-400 font-medium shrink-0 ml-1">
                            {isCompleted ? t("produce.completed_pct", "100% Done") : `${Math.round((stageNum / 7) * 100)}%`}
                          </span>
                        </div>

                        {/* 7-step segment mini progress bar */}
                        <div className="grid grid-cols-7 gap-1 h-1.5 w-full bg-gray-100 rounded-full overflow-hidden">
                          {LIFECYCLE_STAGES.map((s) => (
                            <div
                              key={s.id}
                              className={`h-full rounded-xs transition-all ${
                                s.id <= stageNum
                                  ? isCompleted
                                    ? "bg-emerald-600"
                                    : "bg-emerald-500"
                                  : "bg-gray-200"
                              }`}
                            />
                          ))}
                        </div>
                      </div>
                    </div>

                    {/* Action Bar */}
                    <div className="mt-4 pt-3 border-t border-gray-100 flex items-center justify-between text-xs font-semibold text-emerald-700 group-hover:text-emerald-800">
                      <span className="flex items-center gap-1.5">
                        <StageIcon size={14} className="text-emerald-600" />
                        {isInDelivery
                          ? t("produce.live_transit_tracking", "Live In-Transit Tracking")
                          : isCompleted
                          ? t("produce.settlement_milestones", "Settlement Receipt & Milestones")
                          : t("produce.lifecycle_tracking", "Lifecycle Tracking")}
                      </span>
                      <div className="flex items-center gap-0.5 group-hover:translate-x-1 transition-transform">
                        <span>{t("produce.view_details", "View Details")}</span>
                        <ChevronRight size={14} />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </Card>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Column: Form & Inventory (7 cols on lg) */}
          <div className="lg:col-span-7 space-y-6">
            <Card className="stagger-block border-gray-200/90">
              <CardHeader
                title={t("produce.specification_title", "Produce & Lot Specification")}
                subtitle={t("produce.specification_subtitle", "Specify harvest specifications to publish your lot on the KIRAN exchange.")}
              />

              <form onSubmit={handleListProduce} className="space-y-5">
                {/* 1. Crop & Quality */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <Select
                    label={t("produce.crop_name_label", "Crop Name")}
                    value={crop}
                    onChange={(e) => setCrop(e.target.value)}
                    required
                  >
                    <option value="">{t("produce.select_crop_placeholder", "Select crop")}</option>

                    {cropOptions.map((cropItem) => {
                      const localizedName = translateCrop(cropItem.value, t);
                      const displayLabel =
                        localizedName && localizedName !== cropItem.value
                          ? `${localizedName} (${cropItem.value})`
                          : cropItem.value;
                      return (
                        <option key={cropItem.value} value={cropItem.value}>
                          {displayLabel}
                        </option>
                      );
                    })}
                  </Select>

                  <Select
                    label={t("produce.quality_grade_label", "Quality / Grade")}
                    value={grade}
                    onChange={(e) => setGrade(e.target.value)}
                    required
                  >
                    {availableGrades.map((g) => (
                      <option key={g} value={g}>
                        {translateGrade(g, t) || g}
                      </option>
                    ))}
                  </Select>
                </div>

                {/* Visual Crop Confirmation Card for Farmer Accessibility */}
                {crop && (
                  <div className="flex items-center gap-4 p-4 rounded-2xl bg-emerald-50/80 border border-emerald-200/90 shadow-2xs">
                    <CropImage
                      crop={crop}
                      size="preview"
                      className="rounded-2xl shadow-xs shrink-0"
                    />
                    <div>
                      <span className="text-[11px] font-bold text-emerald-800 uppercase tracking-wider block">
                        {t("produce.visual_crop_confirmation", "Visual Crop Confirmation")}
                      </span>
                      <h4 className="text-xl sm:text-2xl font-bold text-gray-900 mt-0.5">
                        {translateCrop(crop, t)} ({crop})
                      </h4>
                      <p className="text-xs text-gray-600 mt-1">
                        {t("produce.visual_crop_confirmed_desc", "Natural agricultural produce photograph confirmed for your lot listing")}
                      </p>
                    </div>
                  </div>
                )}

                {/* 2. Quantity & Target Rate */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="mb-2 block text-sm font-medium text-gray-700">
                      {t("produce.quantity_label", "Quantity")} <span className="text-red-500">*</span>
                    </label>

                    <div className="flex w-full overflow-hidden rounded-lg border border-gray-300 bg-white">
                      <input
                        type="number"
                        min="1"
                        step="1"
                        value={quantity}
                        onChange={(e) => setQuantity(e.target.value)}
                        placeholder="2700"
                        required
                        className="min-w-0 flex-1 px-3 py-2.5 text-sm outline-none"
                      />

                      <select
                        value={unit}
                        onChange={(e) => setUnit(e.target.value)}
                        className="w-24 shrink-0 border-l border-gray-200 bg-white px-2 py-2.5 text-sm outline-none"
                      >
                        <option value="kg">{translateUnit("kg", t)}</option>
                        <option value="quintal">{translateUnit("quintal", t)}</option>
                      </select>
                    </div>
                  </div>

                  <Input
                    label={t("produce.target_rate_label", "Target Quoted Rate (₹ / quintal)")}
                    placeholder="5000"
                    type="number"
                    min="100"
                    value={expectedPrice}
                    onChange={(e) => setExpectedPrice(e.target.value)}
                    suffix={t("produce.rate_suffix", "₹/q")}
                    required
                  />
                </div>

                {/* 3. Farm Location & Harvest Date */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {/* Farmgate Location Dropdown with Add Address Option */}
                  <div className="relative" ref={addressDropdownRef}>
                    <div className="flex items-center justify-between mb-2">
                      <label className="block text-sm font-medium text-gray-700">
                        {t("produce.farmgate_location_label", "Farmgate Location / Cluster")} <span className="text-red-500">*</span>
                      </label>
                      {addresses.length > 0 && (
                        <button
                          type="button"
                          onClick={() => openAddressManager({ flowContext: "sell-new-crop" })}
                          className="text-xs text-emerald-700 hover:text-emerald-800 font-semibold cursor-pointer"
                        >
                          {t("produce.manage_addresses", "Manage")}
                        </button>
                      )}
                    </div>

                    {/* Dropdown trigger button */}
                    <button
                      type="button"
                      onClick={() => setIsAddressDropdownOpen((prev) => !prev)}
                      className={`w-full flex items-center justify-between px-3.5 py-2.5 text-left rounded-xl border transition-all cursor-pointer bg-white ${
                        isAddressDropdownOpen
                          ? "border-emerald-500 ring-2 ring-emerald-500/20 shadow-xs"
                          : "border-gray-300 hover:border-gray-400"
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <MapPin size={18} className="text-emerald-600 shrink-0" />
                        <div className="min-w-0">
                          {location ? (
                            <span className="text-sm font-semibold text-gray-900 block truncate">
                              {translateLocation(location, t)}
                            </span>
                          ) : (
                            <span className="text-sm text-gray-400 block truncate">
                              {t("produce.select_farmgate_placeholder", "Select Farmgate Address")}
                            </span>
                          )}
                        </div>
                      </div>
                      <ChevronDown
                        size={17}
                        className={`text-gray-400 transition-transform shrink-0 ${
                          isAddressDropdownOpen ? "rotate-180 text-emerald-600" : ""
                        }`}
                      />
                    </button>

                    {/* Dropdown Menu */}
                    {isAddressDropdownOpen && (
                      <div className="absolute left-0 right-0 top-full mt-1.5 z-30 bg-white rounded-2xl shadow-xl border border-gray-200 overflow-hidden divide-y divide-gray-100 animate-in fade-in-50 zoom-in-95 duration-150">
                        <div className="p-2 max-h-60 overflow-y-auto space-y-1">
                          {addresses.length === 0 ? (
                            <div className="p-3 text-center text-xs text-gray-500">
                              {t("produce.no_saved_addresses", "No saved farmgate addresses")}
                            </div>
                          ) : (
                            addresses.map((addr) => {
                              const formatted = [addr.village_locality, addr.district, addr.state]
                                .filter(Boolean)
                                .join(", ");
                              const isSelected =
                                location === formatted ||
                                (selectedLocationId && String(selectedLocationId) === String(addr.id));

                              return (
                                <button
                                  key={addr.id}
                                  type="button"
                                  onClick={() => {
                                    setLocation(formatted);
                                    setSelectedLocationId(addr.id);
                                    selectAddress(addr.id);
                                    setIsAddressDropdownOpen(false);
                                  }}
                                  className={`w-full text-left p-2.5 rounded-xl text-xs flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                                    isSelected
                                      ? "bg-emerald-50 text-emerald-900 font-semibold"
                                      : "hover:bg-gray-50 text-gray-700"
                                  }`}
                                >
                                  <div className="min-w-0">
                                    <div className="flex items-center gap-1.5">
                                      <span className="font-bold text-gray-900">
                                        {addr.tag || "Farm"}
                                      </span>
                                      {Boolean(addr.is_default) && (
                                        <span className="text-[9px] bg-emerald-100 text-emerald-800 px-1.5 py-0.2 rounded font-bold">
                                          {t("produce.default_badge", "Default")}
                                        </span>
                                      )}
                                    </div>
                                    <p className="text-gray-500 truncate mt-0.5">{translateLocation(formatted, t)}</p>
                                  </div>

                                  {isSelected && (
                                    <Check size={16} className="text-emerald-600 shrink-0" />
                                  )}
                                </button>
                              );
                            })
                          )}
                        </div>

                        {/* Action: + Add New Address */}
                        <div className="p-2 bg-gray-50/80">
                          <button
                            type="button"
                            onClick={handleAddNewAddressFromSellForm}
                            className="w-full py-2 px-3 rounded-xl bg-white hover:bg-emerald-50 border border-dashed border-emerald-300 text-xs font-bold text-emerald-700 flex items-center justify-center gap-1.5 transition-colors cursor-pointer shadow-2xs"
                          >
                            <Plus size={15} />
                            <span>{t("produce.add_new_address", "+ Add New Address")}</span>
                          </button>
                        </div>
                      </div>
                    )}
                  </div>

                  <Input
                    label={t("produce.ready_harvest_date_label", "Available / Ready Harvest Date")}
                    type="date"
                    value={deliveryDate}
                    onChange={(e) => setDeliveryDate(e.target.value)}
                    icon={Calendar}
                    required
                  />
                </div>

                <Button
                  type="submit"
                  variant="primary"
                  size="md"
                  loading={listingProduce}
                  className="w-full font-semibold shadow-xs"
                  icon={Plus}
                >
                  {t("produce.list_produce_submit", "List Produce on KIRAN")}
                </Button>
              </form>
            </Card>

          </div>

          {/* Right Column: Real-time Lot Valuation & Open Buyer Requirements (5 cols on lg) */}
          <div className="lg:col-span-5 space-y-6 lg:sticky lg:top-20">
            {/* Real-time Lot Valuation Card */}
            <Card className="stagger-block bg-gradient-to-br from-emerald-50/60 to-white border-emerald-200">
              <div className="flex items-center justify-between pb-3 border-b border-emerald-100">
                <div className="flex items-center gap-2.5">
                  <div className="h-8 w-8 rounded-xl bg-emerald-600 text-white flex items-center justify-center shadow-xs">
                    <Sparkles size={16} />
                  </div>
                  <div>
                    <h3 className="font-bold text-sm sm:text-base text-gray-900 leading-tight">
                      {t("produce.live_lot_valuation", "Live Lot Valuation")}
                    </h3>
                    <p className="text-xs text-gray-500 mt-0.5">
                      {crop ? translateCrop(crop, t) : t("produce.valuation_overview", "Harvest Lot Overview")}
                    </p>
                  </div>
                </div>
                <Badge variant={crop ? "emerald" : "gray"}>
                  {crop
                    ? t("produce.auto_calculating", "Auto Calculating")
                    : t("produce.awaiting_crop", "Awaiting Crop")}
                </Badge>
              </div>

              {!crop ? (
                /* Neutral Empty State: No crop selected (Issue 1) */
                <div className="py-7 px-4 text-center flex flex-col items-center justify-center">
                  <div className="h-12 w-12 rounded-2xl bg-gray-100 border border-gray-200/80 flex items-center justify-center text-gray-400 mb-3 shadow-2xs">
                    <Calculator size={22} className="text-gray-400" />
                  </div>
                  <h4 className="text-sm sm:text-base font-semibold text-gray-800">
                    {t("produce.select_crop_valuation_title", "Select a crop to view lot valuation")}
                  </h4>
                  <p className="text-xs text-gray-500 max-w-xs mt-1.5 leading-relaxed">
                    {t(
                      "produce.select_crop_valuation_desc",
                      "Choose a crop in Produce & Lot Specification to calculate valuation, benchmark mandi rate, and view matching buyers."
                    )}
                  </p>
                  {originLocation && (
                    <div className="mt-3.5 inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-gray-50 border border-gray-200 text-gray-600 text-[11px] font-medium">
                      <MapPin size={12} className="text-emerald-600" />
                      <span>{t("produce.origin_location_label", "Origin")}: {translateLocation(originLocation, t)}</span>
                    </div>
                  )}
                </div>
              ) : (
                /* Active State: Crop is selected */
                <div className="py-4 space-y-3">
                  <div className="flex items-center gap-3 p-2.5 rounded-xl bg-white/80 border border-emerald-100 shadow-2xs">
                    <CropImage crop={crop} size="sm" className="rounded-lg shadow-xs shrink-0" />
                    <div className="min-w-0">
                      <span className="text-[10px] font-bold text-emerald-800 uppercase tracking-wider block">
                        {t("produce.selected_crop", "Selected Crop")}
                      </span>
                      <h4 className="font-bold text-sm text-gray-900 truncate">
                        {translateCrop(crop, t)} ({crop})
                      </h4>
                    </div>
                    <span className="ml-auto text-xs font-semibold px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200">
                      {translateGrade(grade, t) || grade}
                    </span>
                  </div>

                  <div className="flex items-center justify-between text-xs sm:text-sm">
                    <span className="text-gray-500">{t("produce.valuation_produce_lot", "Produce Lot:")}</span>
                    <span className="font-bold text-gray-900">
                      {quantity || 0} {translateUnit(unit, t)} ({translateGrade(grade, t)})
                    </span>
                  </div>

                  <div className="flex items-center justify-between text-xs sm:text-sm">
                    <span className="text-gray-500">{t("produce.valuation_origin_location", "Origin / Location:")}</span>
                    <span className="font-medium text-gray-700">
                      {translateLocation(originLocation, t)}
                    </span>
                  </div>

                  <div className="flex items-center justify-between text-xs sm:text-sm">
                    <span className="text-gray-500">{t("produce.valuation_target_rate", "Target Rate:")}</span>
                    <span className="font-semibold text-gray-800">
                      ₹{expectedPrice ? Number(expectedPrice).toLocaleString() : 0} {t("produce.per_quintal", "/ quintal")}
                    </span>
                  </div>

                  <div className="pt-3 border-t border-emerald-100 flex flex-col gap-1">
                    <div className="flex items-baseline justify-between">
                      <div>
                        <span className="text-xs font-semibold text-gray-700 block">
                          {t("produce.valuation_estimated_gross", "Estimated Gross Realization (Before Charges)")}
                        </span>
                        <span className="text-2xl sm:text-3xl font-extrabold text-emerald-700">
                          ₹{estimatedTotalValue.toLocaleString()}
                        </span>
                      </div>
                    </div>
                    <p className="text-[11px] text-gray-500 leading-tight">
                      {t("produce.valuation_disclaimer", "Excludes delivery, storage and other applicable charges.")}
                    </p>
                  </div>
                </div>
              )}
            </Card>

            {/* Available Buyer Requirements for Selected Crop */}
            <Card className="stagger-block border-gray-200/90">
              <div className="flex items-center justify-between pb-3 mb-4 border-b border-gray-100">
                <div>
                  <h3 className="text-base font-bold text-gray-900">
                    {t("produce.available_buyers", "Available Buyers")}{crop ? ` (${translateCrop(crop, t)})` : ""}
                  </h3>
                  <p className="text-xs text-gray-500 mt-1">
                    {t("produce.available_buyers_subtitle", "Buyer requirements matching the crop you selected")}
                  </p>
                </div>
                <Badge variant="emerald">
                  {crop
                    ? t("produce.active_count", { count: openRequirements.length, defaultValue: `${openRequirements.length} Active` })
                    : t("produce.select_crop_badge", "Select Crop")}
                </Badge>
              </div>

              {!crop ? (
                <EmptyState
                  title={t("produce.buyers_select_crop_title", "Select a Crop")}
                  description={t("produce.buyers_select_crop_desc", "Choose a crop above to see active buyer requirements for that crop.")}
                  icon={Package}
                />
              ) : loadingReqs ? (
                <LoadingState
                  message={t("produce.finding_buyers", {
                    crop: translateCrop(crop, t),
                    defaultValue: `Finding buyers for ${translateCrop(crop, t)}...`
                  })}
                />
              ) : openRequirements.length === 0 ? (
                <EmptyState
                  title={t("produce.no_buyers_title", {
                    crop: translateCrop(crop, t),
                    defaultValue: `No Active Buyers for ${translateCrop(crop, t)}`
                  })}
                  description={t("produce.no_buyers_desc", "No open buyer requirement is currently available for this crop.")}
                  icon={Package}
                />
              ) : (
                <div className="space-y-3.5 max-h-[calc(100vh-25rem)] min-h-[260px] overflow-y-auto overscroll-contain pr-1.5 focus:outline-none">
                  {sortedRequirements.map((req) => {
                    const buyerProfile = resolveBuyerProfile(req);
                    const buyerLocation = req.location || buyerProfile.location || "Bilaspur";
                    const transit = calculateTransitDistance(originLocation, buyerLocation);

                    return (
                      <div
                        key={req.id}
                        className="p-4 rounded-2xl border border-gray-200 bg-white hover:border-emerald-400 hover:shadow-xs transition-all space-y-3.5"
                      >
                        {/* 1. Top: Clickable Buyer Identity (Left) & Clickable Offered Rate (Right) */}
                        <div className="flex items-start justify-between gap-3">
                          {/* Click Buyer Photo or Name -> opens Buyer Profile */}
                          <div
                            onClick={(e) => {
                              e.stopPropagation();
                              handleOpenBuyerProfile(req);
                            }}
                            className="flex items-center gap-3 cursor-pointer group/buyer min-w-0 max-w-[65%]"
                            title="Click to view Buyer Profile & verification history"
                          >
                            <div className="relative shrink-0">
                              <Avatar
                                name={buyerProfile.name}
                                src={buyerProfile.avatar}
                                role="buyer"
                                size="md"
                                ring
                                className="ring-emerald-500/20 group-hover/buyer:ring-emerald-500 transition-all shadow-2xs"
                              />
                            </div>

                            <div className="min-w-0 space-y-0.5">
                              <h4 className="font-bold text-gray-900 text-sm group-hover/buyer:text-emerald-700 transition-colors truncate">
                                {buyerProfile.name}
                              </h4>
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                                  ✓ {t("roles.verified_buyer", "Verified Buyer")}
                                </span>
                                {buyerProfile.rating && (
                                  <span className="text-[11px] text-amber-600 font-bold flex items-center gap-0.5">
                                    ★ {buyerProfile.rating}
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>

                          {/* Click Offered Rate -> opens Offer Details Modal */}
                          <div
                            onClick={(e) => {
                              e.stopPropagation();
                              handleOpenOfferDetails(req);
                            }}
                            className="text-right cursor-pointer group/offer bg-emerald-50/90 hover:bg-emerald-100/90 border border-emerald-200/90 hover:border-emerald-300 rounded-xl px-2.5 py-1.5 transition-all shrink-0"
                            title="Click to view Offer Details & Transit breakdown"
                          >
                            <span className="text-[10px] uppercase font-bold text-emerald-800 block">
                              {t("produce.buyer_offer_prefix", "OFFER:")}
                            </span>
                            <span className="text-base sm:text-lg font-extrabold text-emerald-700 group-hover/offer:text-emerald-800 block leading-tight">
                              ₹{req.max_price ? Number(req.max_price).toLocaleString("en-IN") : "2,500"}
                            </span>
                            <span className="text-[10px] font-medium text-emerald-900 block">
                              /{req.unit === "quintal" || !req.unit ? "q" : translateUnit(req.unit, t)}
                            </span>
                          </div>
                        </div>

                        {/* 2. Specs Matrix: Location, Need by, Required Qty, Grade */}
                        <div className="bg-gray-50/80 rounded-xl p-2.5 grid grid-cols-2 gap-2 text-xs border border-gray-100">
                          <div className="flex items-center gap-1.5 truncate">
                            <MapPin size={13} className="text-emerald-600 shrink-0" />
                            <span className="text-gray-600 truncate">
                              Location:{" "}
                              <strong className="text-gray-800 font-semibold">{translateLocation(buyerLocation, t)}</strong>
                            </span>
                          </div>

                          <div className="flex items-center gap-1.5 truncate">
                            <Calendar size={13} className="text-gray-400 shrink-0" />
                            <span className="text-gray-600 truncate">
                              Need by:{" "}
                              <strong className="text-gray-800 font-semibold">{formatNeedByDate(req.required_by)}</strong>
                            </span>
                          </div>

                          <div className="flex items-center gap-1.5 truncate">
                            <CropImage crop={req.crop_name || crop} size="xs" className="rounded-md shrink-0" />
                            <span className="text-gray-600 truncate">
                              Required:{" "}
                              <strong className="text-gray-800 font-semibold">
                                {translateCrop(req.crop_name || crop, t)} • {req.quantity} {translateUnit(req.unit || "quintal", t)}
                              </strong>
                            </span>
                          </div>

                          <div className="flex items-center gap-1.5 truncate">
                            <ShieldCheck size={13} className="text-gray-400 shrink-0" />
                            <span className="text-gray-600 truncate">
                              Grade:{" "}
                              <strong className="text-emerald-700 font-semibold">{translateGrade(req.quality_grade || "Grade A", t)}</strong>
                            </span>
                          </div>
                        </div>

                        {/* 3. NET REALIZATION BREAKDOWN */}
                        <div className="pt-2 border-t border-gray-100 space-y-2">
                          <div className="text-[10px] sm:text-[11px] font-bold text-gray-500 uppercase tracking-wider">
                            {t("buyers.netRealizationSection", "NET REALIZATION")}
                          </div>

                          <div className="grid grid-cols-2 gap-4 text-left">
                            <div>
                              <span className="text-xs text-gray-500 font-medium block">
                                {t("buyers.grossValue", "Gross Value")}
                              </span>
                              <span className="text-sm sm:text-base font-bold text-gray-900 block mt-0.5">
                                ₹{(req.grossValue ?? 0).toLocaleString("en-IN")}
                              </span>
                            </div>
                            <div>
                              <span className="text-xs text-gray-500 font-medium block">
                                {t("buyers.logisticsCost", "Logistics Cost")}
                              </span>
                              <span className="text-sm sm:text-base font-bold text-rose-600 block mt-0.5">
                                − ₹{(req.logisticsCost ?? 0).toLocaleString("en-IN")}
                              </span>
                            </div>
                          </div>

                          {/* Net Realization Highlight */}
                          <div className="pt-2 border-t-2 border-dashed border-gray-200 flex items-baseline justify-between bg-emerald-50/80 px-3 py-2 rounded-xl border border-emerald-100">
                            <span className="text-xs sm:text-sm font-bold text-emerald-900">
                              {t("buyers.netRealizationLabel", "Net Realization:")}
                            </span>
                            <span className="text-base sm:text-lg font-black text-emerald-800">
                              ₹{(req.netRealization ?? 0).toLocaleString("en-IN")}
                            </span>
                          </div>
                        </div>

                        {/* 4. Bottom Row: Distance & Send Offer Button */}
                        <div className="pt-2 border-t border-gray-100 flex items-center justify-between gap-3">
                          <div className="flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-gray-700 min-w-0">
                            <Truck size={16} className="text-emerald-700 shrink-0" />
                            <span className="truncate">
                              {formatCardDistance(req, transit?.formatted)}
                            </span>
                          </div>

                          <Button
                            size="sm"
                            variant="primary"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleOpenOfferModal(req);
                            }}
                            icon={Send}
                            className="font-bold shadow-xs hover:shadow-sm shrink-0 ml-auto"
                          >
                            {t("produce.buyer_card_send_offer", "Send Offer")}
                          </Button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </Card>

          </div>
        </div>
      )}

      {/* Offer Submission Modal */}
      {selectedReq && (
        <Modal
          isOpen={!!selectedReq}
          onClose={() => setSelectedReq(null)}
          title={t("produce.modal_submit_offer_title", {
            buyer: selectedReq.buyer_name || t("roles.buyer", "Buyer"),
            defaultValue: `Submit Offer to ${selectedReq.buyer_name || "Buyer"}`,
          })}
          subtitle={t("produce.modal_submit_offer_subtitle", {
            qty: selectedReq.quantity,
            unit: translateUnit(selectedReq.unit, t),
            crop: translateCrop(selectedReq.crop_name, t),
            defaultValue: `Requirement: ${selectedReq.quantity} ${selectedReq.unit} of ${selectedReq.crop_name}`,
          })}
        >
          <form onSubmit={handleSendOfferSubmit} className="space-y-4">
            <div className="flex items-center gap-3 p-3 bg-gray-50 rounded-xl border border-gray-200">
              <CropImage crop={selectedReq.crop_name} size="card" className="rounded-xl shadow-xs shrink-0" />
              <div>
                <h4 className="font-bold text-gray-900 text-base">{translateCrop(selectedReq.crop_name, t)}</h4>
                <p className="text-xs text-gray-500">
                  {t("produce.target_label", "Target:")} <strong>{selectedReq.quantity} {translateUnit(selectedReq.unit, t)}</strong> • {t("produce.max_budget_label", "Max Budget:")} <strong>₹{selectedReq.max_price ? Number(selectedReq.max_price).toLocaleString() : t("produce.open_budget", "Open")}</strong>
                </p>
              </div>
            </div>

            {offerError && (
              <div className="p-3 rounded-lg bg-red-50 text-xs text-red-700 flex items-center gap-2">
                <AlertCircle size={16} />
                <span>{offerError}</span>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Input
                label={t("produce.offer_price_label", "Offer Price (₹)")}
                type="number"
                required
                value={offerPrice}
                onChange={(e) => setOfferPrice(e.target.value)}
                helperText={t("produce.buyers_ceiling", {
                  price: selectedReq.max_price ? Number(selectedReq.max_price).toLocaleString() : t("produce.open_budget", "Open"),
                  defaultValue: `Buyer's ceiling: ₹${selectedReq.max_price || "Open"}`,
                })}
              />

              <Input
                label={t("produce.supply_quantity_label", "Supply Quantity")}
                type="number"
                required
                value={offerQty}
                onChange={(e) => setOfferQty(e.target.value)}
                helperText={t("produce.requested_quantity", {
                  qty: selectedReq.quantity,
                  unit: translateUnit(selectedReq.unit, t),
                  defaultValue: `Requested: ${selectedReq.quantity} ${selectedReq.unit}`,
                })}
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">
                {t("produce.proposal_msg_label", "Proposal Message / Note to Buyer")}
              </label>
              <textarea
                value={offerMsg}
                onChange={(e) => setOfferMsg(e.target.value)}
                rows={3}
                className="w-full text-xs sm:text-sm border border-gray-200 rounded-xl p-3 focus:outline-none focus:ring-2 focus:ring-emerald-500 bg-gray-50/50"
                placeholder={t("produce.proposal_msg_placeholder", "Describe crop quality, harvest date, logistics availability, etc.")}
              />
            </div>

            <div className="flex justify-end gap-3 pt-2 border-t border-gray-100">
              <Button
                variant="outline"
                type="button"
                onClick={() => setSelectedReq(null)}
              >
                {t("produce.cancel_btn", "Cancel")}
              </Button>
              <Button
                type="submit"
                variant="primary"
                loading={submittingOffer}
                icon={ArrowRight}
              >
                {t("produce.confirm_submit_offer", "Confirm & Submit Offer")}
              </Button>
            </div>
          </form>
        </Modal>
      )}

      {/* Offer Submitted Success Modal */}
      <Modal
        isOpen={offerSuccessModal}
        onClose={() => setOfferSuccessModal(false)}
        title={t("produce.modal_offer_success_title", "Offer Submitted to Buyer")}
        subtitle={t("produce.modal_offer_success_subtitle", "Your commercial proposal has been recorded in the KIRAN database.")}
      >
        <div className="space-y-4">
          <div className="flex items-center gap-3">
            <div className="h-12 w-12 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center shrink-0">
              <CheckCircle2 size={28} />
            </div>
            {offerSuccessData && (
              <CropImage crop={offerSuccessData.crop} size="card" className="rounded-xl shadow-xs shrink-0" />
            )}
          </div>

          {offerSuccessData && (
            <div className="bg-gray-50 rounded-xl p-4 space-y-2 text-xs sm:text-sm text-gray-700">
              <div className="flex justify-between">
                <span className="text-gray-500">{t("produce.offer_id_label", "Offer ID:")}</span>
                <span className="font-bold text-gray-900">#KS-OFFER-{offerSuccessData.offerId}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-500">{t("produce.target_buyer_label", "Target Buyer:")}</span>
                <span className="font-semibold text-gray-900">{offerSuccessData.buyer}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-500">{t("produce.proposed_crop_label", "Proposed Crop:")}</span>
                <span className="font-semibold">{translateCrop(offerSuccessData.crop, t)} ({offerSuccessData.quantity} {translateUnit(offerSuccessData.unit, t)})</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-500">{t("produce.offered_rate_label", "Offered Rate:")}</span>
                <span className="font-bold text-emerald-700">₹{offerSuccessData.price}</span>
              </div>
            </div>
          )}

          <p className="text-xs text-gray-500">
            {t("produce.offer_followup_note", "The buyer can accept, counter-offer, or reject this proposal. You can monitor and respond to counter-proposals in My Offers.")}
          </p>

          <div className="flex gap-3 pt-2">
            <Button
              className="flex-1"
              onClick={() => setOfferSuccessModal(false)}
            >
              {t("produce.done_btn", "Done")}
            </Button>
            <Link to="/offers" className="flex-1">
              <Button variant="outline" className="w-full">
                {t("produce.view_my_offers", "View in My Offers")}
              </Button>
            </Link>
          </div>
        </div>
      </Modal>

      {/* Produce Listing Detail & 7-Stage Lifecycle Modal (read-only for farmer) */}
      <ProduceDetailModal
        isOpen={Boolean(selectedProduceItem)}
        onClose={() => setSelectedProduceItem(null)}
        item={selectedProduceItem}
        allowSimulation={false}
        onStageChange={(itemId, newStage) => {
          setStageRefresh((k) => k + 1);
          if (selectedProduceItem && selectedProduceItem.id === itemId) {
            setSelectedProduceItem({ ...selectedProduceItem });
          }
        }}
      />

      {/* Buyer Profile & Verification Modal (4C) */}
      <BuyerProfileModal
        isOpen={Boolean(selectedBuyerForProfile)}
        onClose={() => setSelectedBuyerForProfile(null)}
        requirement={selectedBuyerForProfile}
        onSendOffer={(req) => {
          setSelectedBuyerForProfile(null);
          handleOpenOfferModal(req);
        }}
      />

      {/* Buyer Offer Details & Transit Distance Modal (4B) */}
      <BuyerOfferDetailsModal
        isOpen={Boolean(selectedOfferForDetails)}
        onClose={() => setSelectedOfferForDetails(null)}
        requirement={selectedOfferForDetails}
        farmerOrigin={originLocation}
        onSendOffer={(req) => {
          setSelectedOfferForDetails(null);
          handleOpenOfferModal(req);
        }}
      />

      {/* Edit Listing Price Modal (Action #5) */}
      {editingProduce && (
        <Modal
          isOpen={Boolean(editingProduce)}
          onClose={() => setEditingProduce(null)}
          title={t("produce.edit_listing_title", "Update Listing Price")}
          subtitle={`${translateCrop(editingProduce.crop_name, t)} • Lot #${String(editingProduce.id).padStart(4, "0")}`}
          maxWidth="max-w-md"
        >
          <form onSubmit={handleSaveEditPrice} className="space-y-4">
            <div className="bg-gray-50 rounded-xl p-3.5 border border-gray-100 text-xs space-y-2">
              <div className="flex justify-between">
                <span className="text-gray-500">{t("produce.current_price_label", "Current Quoted Price:")}</span>
                <span className="font-semibold text-gray-800">
                  ₹{Number(editingProduce.expected_price).toLocaleString()} / {t("produce.per_quintal", "quintal")}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-500">{t("produce.quantity_label", "Quantity:")}</span>
                <span className="font-semibold text-gray-800">
                  {editingProduce.quantity} {translateUnit(editingProduce.unit, t)}
                </span>
              </div>
              {editingProduce.quality_grade && (
                <div className="flex justify-between">
                  <span className="text-gray-500">{t("produce.grade_label", "Grade:")}</span>
                  <span className="font-semibold text-gray-800">
                    {translateGrade(editingProduce.quality_grade, t)}
                  </span>
                </div>
              )}
            </div>

            <Input
              label={t("produce.new_price_label", "New Expected Price (₹ / quintal)")}
              type="number"
              min="100"
              value={editPriceVal}
              onChange={(e) => setEditPriceVal(e.target.value)}
              suffix="₹/q"
              required
              autoFocus
            />

            <div className="flex justify-end gap-2 pt-2 border-t border-gray-100">
              <Button
                type="button"
                variant="outline"
                onClick={() => setEditingProduce(null)}
                disabled={savingEdit}
              >
                {t("common.cancel", "Cancel")}
              </Button>
              <Button
                type="submit"
                variant="primary"
                loading={savingEdit}
                className="bg-emerald-600 hover:bg-emerald-700 text-white"
              >
                {t("common.save", "Save Changes")}
              </Button>
            </div>
          </form>
        </Modal>
      )}

      {/* MSP Protection Alert Modal */}
      <MspAlertModal
        isOpen={mspAlertModal.isOpen}
        onClose={() => setMspAlertModal((prev) => ({ ...prev, isOpen: false }))}
        onProceed={mspAlertModal.onProceed}
        mspData={mspAlertModal.mspData}
        actionType={mspAlertModal.actionType}
        isSubmitting={listingProduce || savingEdit || submittingOffer}
      />
    </div>
  );
}

export default SellProduce;