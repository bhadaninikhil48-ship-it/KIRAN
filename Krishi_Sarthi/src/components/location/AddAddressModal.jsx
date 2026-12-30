import { useState, useEffect, useContext, useRef } from "react";
import { useTranslation } from "react-i18next";
import {
  MapPin,
  Navigation,
  Edit3,
  CheckCircle2,
  X,
  AlertCircle,
  Loader2,
  Compass,
  ArrowLeft,
} from "lucide-react";
import { AuthContext } from "../../context/AuthContext";
import { useAddresses } from "../../context/AddressContext";
import { MapTilerMapModal } from "./MapTilerMapModal";
import {
  isValidCoordinates,
  normalizeCoordinate,
  acquireAccuratePosition,
} from "../../utils/maptiler";
import { Button } from "../ui/Button";

export function AddAddressModal({
  isOpen,
  onClose,
  initialMode = null, // 'current' | 'manual' | null
  onSuccess = null,
}) {
  const { t } = useTranslation();
  const { user } = useContext(AuthContext) || {};
  const {
    addAddress,
    flowContext,
    onAddressCreatedCallback,
    selectAddress,
  } = useAddresses();

  // Steps: 'choose_method' | 'form'
  const [step, setStep] = useState(() => (initialMode === "manual" ? "form" : "choose_method"));
  const [isMapModalOpen, setIsMapModalOpen] = useState(false);
  const [locatingGPS, setLocatingGPS] = useState(false);
  const [gpsError, setGpsError] = useState(null);

  // Form Fields
  const [name, setName] = useState(user?.name || "");
  const [tag, setTag] = useState(
    user?.role === "buyer"
      ? "Central Warehouse"
      : user?.role === "fpo"
      ? "Aggregation Center"
      : "Farm 1"
  );
  const [villageLocality, setVillageLocality] = useState("");
  const [landmark, setLandmark] = useState("");
  const [district, setDistrict] = useState("");
  const [stateName, setStateName] = useState("");
  const [pincode, setPincode] = useState("");
  const [coordinates, setCoordinates] = useState({ latitude: null, longitude: null });
  const [gpsCoordinates, setGpsCoordinates] = useState(null);
  const [gpsAccuracy, setGpsAccuracy] = useState(null);
  const [isApproxGps, setIsApproxGps] = useState(false);
  const [gpsStatusText, setGpsStatusText] = useState(null);
  const [geocodeWarning, setGeocodeWarning] = useState(null);
  const [isDefault, setIsDefault] = useState(true);
  const gpsJobRef = useRef(null);

  // Cancel any in-progress GPS watch when modal closes/unmounts
  useEffect(() => {
    if (!isOpen && gpsJobRef.current) {
      gpsJobRef.current.cancel();
      gpsJobRef.current = null;
      setLocatingGPS(false);
      setGpsStatusText(null);
    }
    return () => {
      if (gpsJobRef.current) {
        gpsJobRef.current.cancel();
        gpsJobRef.current = null;
      }
    };
  }, [isOpen]);

  // Status states
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [successMsg, setSuccessMsg] = useState("");

  const clearAddressFields = () => {
    setVillageLocality("");
    setLandmark("");
    setDistrict("");
    setStateName("");
    setPincode("");
    setCoordinates({ latitude: null, longitude: null });
    setGpsCoordinates(null);
    setGpsAccuracy(null);
    setIsApproxGps(false);
    setGpsStatusText(null);
    setGeocodeWarning(null);
  };

  // Method 1: Use My Current Location (bounded watchPosition refinement, fresh only)
  const handleUseCurrentLocation = () => {
    setGpsError(null);
    setGeocodeWarning(null);
    setGpsStatusText(null);
    if (!navigator.geolocation) {
      setGpsError(t("location.gps_unsupported", "Geolocation is not supported by your browser. Please select 'Away From My Location'."));
      return;
    }

    if (gpsJobRef.current) {
      gpsJobRef.current.cancel();
    }

    setLocatingGPS(true);
    setCoordinates({ latitude: null, longitude: null });
    setGpsCoordinates(null);
    setGpsAccuracy(null);
    setIsApproxGps(false);

    const job = acquireAccuratePosition({
      targetAccuracyMeters: 50,
      poorAccuracyThreshold: 100,
      maxWaitMs: 15000,
      onProgress: (reading) => {
        if (Number.isFinite(reading.accuracy)) {
          const text =
            reading.accuracy >= 1000
              ? `${(reading.accuracy / 1000).toFixed(1)} km`
              : `${Math.round(reading.accuracy)} m`;
          setGpsStatusText(`Refining GPS accuracy (±${text})...`);
        }
      },
    });
    gpsJobRef.current = job;

    job.promise
      .then((reading) => {
        if (gpsJobRef.current !== job) return;
        gpsJobRef.current = null;
        setLocatingGPS(false);
        setGpsStatusText(null);

        const lat = Number(reading.latitude);
        const lng = Number(reading.longitude);
        const accuracy = Number.isFinite(reading.accuracy) ? reading.accuracy : null;

        if (!isValidCoordinates(lat, lng)) {
          setGpsError(t("location.position_unavailable", "Received invalid GPS coordinates from your device. Please try again or enter details manually."));
          return;
        }

        const freshGps = { latitude: lat, longitude: lng };
        setGpsCoordinates(freshGps);
        setGpsAccuracy(accuracy);
        setIsApproxGps(Boolean(reading.isApproximate));
        setCoordinates(freshGps);

        // Open MapTiler interactive map initialized at the exact best GPS reading
        setIsMapModalOpen(true);
      })
      .catch((err) => {
        if (err?.cancelled) return;
        if (gpsJobRef.current !== job) return;
        gpsJobRef.current = null;
        setLocatingGPS(false);
        setGpsStatusText(null);
        console.warn("Location permission/acquisition error:", err);
        if (err.code === 1) {
          setGpsError(t("location.permission_denied", "Location permission was denied. You can allow location access in your browser or choose 'Away From My Location' below."));
        } else if (err.code === 2) {
          setGpsError(t("location.position_unavailable", "Location is currently unavailable on your device. Please enter your address details manually."));
        } else {
          setGpsError(t("location.request_timeout", "Location request timed out. Please try again or enter details manually."));
        }
      });
  };

  // Trigger current location lookup if requested via initialMode
  useEffect(() => {
    if (isOpen && initialMode === "current") {
      const timer = setTimeout(() => {
        handleUseCurrentLocation();
      }, 0);
      return () => clearTimeout(timer);
    }
  }, [isOpen, initialMode]);

  // Callback when user confirms exact pinpoint on MapTiler map
  const handleMapLocationSelected = (locationData) => {
    setIsMapModalOpen(false);

    // Prefill form strictly from the confirmed reverse-geocoded data (no invented values)
    setVillageLocality(locationData.village_locality || "");
    setDistrict(locationData.district || "");
    setStateName(locationData.state || "");
    setPincode(locationData.pincode || "");
    setLandmark(locationData.landmark || "");

    const lat = normalizeCoordinate(locationData.latitude);
    const lng = normalizeCoordinate(locationData.longitude);
    setCoordinates({
      latitude: isValidCoordinates(lat, lng) ? lat : null,
      longitude: isValidCoordinates(lat, lng) ? lng : null,
    });

    if (isValidCoordinates(locationData.gps_latitude, locationData.gps_longitude)) {
      setGpsCoordinates({
        latitude: normalizeCoordinate(locationData.gps_latitude),
        longitude: normalizeCoordinate(locationData.gps_longitude),
      });
    }
    if (Number.isFinite(locationData.gps_accuracy)) {
      setGpsAccuracy(locationData.gps_accuracy);
    }
    setIsApproxGps(Boolean(locationData.is_approximate_gps));

    if (locationData.reverse_geocode_failed) {
      setGeocodeWarning(
        locationData.reverse_geocode_error ||
          "Address lookup could not be completed. Your exact coordinates are preserved — please verify or fill in the missing fields."
      );
    } else if (locationData.is_approximate_gps) {
      const acc = Number.isFinite(locationData.gps_accuracy)
        ? locationData.gps_accuracy >= 1000
          ? `${(locationData.gps_accuracy / 1000).toFixed(1)} km`
          : `${Math.round(locationData.gps_accuracy)} m`
        : "unknown";
      setGeocodeWarning(
        `Your current location may be inaccurate. Please adjust the map pin manually. (Reported accuracy: ±${acc}. Click "Adjust on Map" to place the green pin accurately before saving.)`
      );
    } else if (!locationData.district || !locationData.state) {
      setGeocodeWarning(
        "Some address fields (like district or state) were not returned for this pin. Please complete them manually."
      );
    } else {
      setGeocodeWarning(null);
    }

    // Advance to confirmation form
    setStep("form");
  };

  // Method 2: Away From My Location (Manual Form)
  const handleAwayFromLocation = () => {
    setGpsError(null);
    clearAddressFields();
    setStep("form");
  };

  // Form Submission
  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg("");

    if (!villageLocality.trim() || !district.trim() || !stateName.trim()) {
      setErrorMsg(t("location.fill_required_error", "Please fill in Village/Locality, District, and State."));
      return;
    }

    setSubmitting(true);

    try {
      const hasCoords = isValidCoordinates(coordinates.latitude, coordinates.longitude);
      const payload = {
        name: name.trim() || user?.name || "Authorized Contact",
        tag: tag.trim() || "Primary Location",
        village_locality: villageLocality.trim(),
        landmark: landmark.trim() || null,
        district: district.trim(),
        state: stateName.trim(),
        pincode: pincode.trim() || null,
        latitude: hasCoords ? normalizeCoordinate(coordinates.latitude) : null,
        longitude: hasCoords ? normalizeCoordinate(coordinates.longitude) : null,
        is_default: isDefault,
      };

      const createdAddress = await addAddress(payload);

      setSuccessMsg(t("location.address_saved", "Address added successfully"));

      // Auto-select the newly created address
      if (createdAddress) {
        selectAddress(createdAddress.id);
      }

      // Execute custom callback if passed
      const activeCallback = onSuccess || onAddressCreatedCallback;
      if (activeCallback && createdAddress) {
        activeCallback(createdAddress);
      }

      // Brief pause to show success message before closing modal
      setTimeout(() => {
        onClose();
      }, 700);
    } catch (err) {
      console.error("Address save failure:", err);
      setErrorMsg(err.message || t("location.address_save_fail", "Failed to save address. Please verify your connection."));
    } finally {
      setSubmitting(false);
    }
  };

  if (!isOpen) return null;

  return (
    <>
      <div className="fixed inset-0 z-50 overflow-y-auto bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4">
        <div className="relative w-full max-w-lg bg-white rounded-3xl shadow-2xl border border-gray-100 overflow-hidden animate-in fade-in zoom-in-95 duration-200">
          {/* Header */}
          <div className="px-6 py-4 bg-white border-b border-gray-100 flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              {step === "form" && (
                <button
                  type="button"
                  onClick={() => setStep("choose_method")}
                  className="p-1.5 text-gray-400 hover:text-gray-700 hover:bg-gray-100 rounded-lg transition-colors cursor-pointer mr-1"
                  title={t("common.back", "Back")}
                >
                  <ArrowLeft size={18} />
                </button>
              )}
              <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center border border-emerald-100">
                <MapPin size={18} />
              </div>
              <div>
                <h3 className="text-base font-bold text-gray-900 leading-tight">
                  {step === "choose_method" ? t("location.add_new", "Add New Address") : t("location.save_address", "Confirm Address Details")}
                </h3>
                <p className="text-xs text-gray-500">
                  {flowContext === "sell-new-crop"
                    ? t("location.farmgate_label", "Add farmgate pickup address for this crop lot")
                    : t("location.address_subtitle", "Add location for mandi intelligence & contracts")}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="p-2 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-xl transition-colors cursor-pointer"
            >
              <X size={18} />
            </button>
          </div>

          {/* Success Banner */}
          {successMsg && (
            <div className="p-4 mx-6 mt-4 bg-emerald-50 border border-emerald-200 rounded-2xl flex items-center gap-3 text-emerald-800 text-sm font-semibold animate-fadeIn">
              <CheckCircle2 size={20} className="text-emerald-600 shrink-0" />
              <span>{successMsg}</span>
            </div>
          )}

          {/* Error Banner */}
          {errorMsg && (
            <div className="p-4 mx-6 mt-4 bg-red-50 border border-red-200 rounded-2xl flex items-center gap-3 text-red-700 text-xs sm:text-sm animate-fadeIn">
              <AlertCircle size={18} className="text-red-600 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Step 1: Choose Method */}
          {step === "choose_method" && (
            <div className="p-6 space-y-4">
              {gpsError && (
                <div className="p-3.5 bg-amber-50 border border-amber-200 rounded-2xl flex items-start gap-2.5 text-xs text-amber-900 leading-relaxed">
                  <AlertCircle size={18} className="text-amber-600 shrink-0 mt-0.5" />
                  <span>{gpsError}</span>
                </div>
              )}

              <p className="text-xs sm:text-sm text-gray-600 font-medium">
                {t("location.address_subtitle", "How would you like to set your location?")}
              </p>

              <div className="space-y-3">
                {/* Option A: Use My Current Location */}
                <button
                  type="button"
                  onClick={handleUseCurrentLocation}
                  disabled={locatingGPS}
                  className="w-full text-left p-4 rounded-2xl border-2 border-emerald-200 bg-emerald-50/60 hover:bg-emerald-50 hover:border-emerald-500 transition-all flex items-start gap-3.5 group cursor-pointer shadow-2xs"
                >
                  <div className="w-10 h-10 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0 shadow-xs group-hover:scale-105 transition-transform">
                    {locatingGPS ? (
                      <Loader2 size={20} className="animate-spin" />
                    ) : (
                      <Navigation size={20} />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between">
                      <h4 className="text-sm font-bold text-gray-900 group-hover:text-emerald-900 transition-colors">
                        {t("location.use_current_location", "Use My Current Location")}
                      </h4>
                      <span className="text-[10px] font-bold text-emerald-700 bg-emerald-100 px-2 py-0.5 rounded-full border border-emerald-200">
                        GPS & MapTiler
                      </span>
                    </div>
                    <p className="text-xs text-gray-600 mt-1 leading-relaxed">
                      {locatingGPS && gpsStatusText
                        ? gpsStatusText
                        : t("location.use_gps_desc", "Detects your device location, shows your farmgate pin on MapTiler, and auto-fills village, district, and pincode.")}
                    </p>
                  </div>
                </button>

                {/* Option B: Away From My Location */}
                <button
                  type="button"
                  onClick={handleAwayFromLocation}
                  className="w-full text-left p-4 rounded-2xl border border-gray-200 bg-white hover:border-emerald-400 hover:bg-gray-50/60 transition-all flex items-start gap-3.5 group cursor-pointer shadow-2xs"
                >
                  <div className="w-10 h-10 rounded-xl bg-gray-100 text-gray-700 flex items-center justify-center shrink-0 shadow-xs group-hover:scale-105 group-hover:bg-emerald-50 group-hover:text-emerald-700 transition-all">
                    <Edit3 size={19} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <h4 className="text-sm font-bold text-gray-900 group-hover:text-emerald-900 transition-colors">
                      {t("location.manual_entry", "Away From My Location")}
                    </h4>
                    <p className="text-xs text-gray-500 mt-1 leading-relaxed">
                      {t("location.manual_entry_desc", "Enter village, district, state, and pincode manually for remote farmland, secondary plots, or buyer warehouses.")}
                    </p>
                  </div>
                </button>
              </div>

              <div className="pt-2 text-center">
                <button
                  type="button"
                  onClick={onClose}
                  className="text-xs text-gray-500 hover:text-gray-700 font-medium cursor-pointer"
                >
                  {t("common.cancel", "Cancel")}
                </button>
              </div>
            </div>
          )}

          {/* Step 2: Confirmation & Edit Form */}
          {step === "form" && (
            <form onSubmit={handleSubmit} className="p-6 space-y-4">
              {/* Coordinates Chip if present */}
              {isValidCoordinates(coordinates.latitude, coordinates.longitude) && (
                <div className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800">
                  <div className="flex items-center gap-1.5 font-medium min-w-0 flex-wrap">
                    <Compass size={15} className={`${isApproxGps ? "text-amber-600" : "text-emerald-600"} shrink-0`} />
                    <span>
                      {isApproxGps
                        ? "Approximate Location Linked (Verify Pin)"
                        : t("common.gps_linked", "GPS Coordinates Linked")}
                    </span>
                    <span className="font-mono text-[11px] text-emerald-700/90">
                      ({Number(coordinates.latitude).toFixed(6)}, {Number(coordinates.longitude).toFixed(6)})
                    </span>
                    {Number.isFinite(gpsAccuracy) && (
                      <span
                        className={`text-[10px] px-1.5 py-0.5 rounded border ${
                          isApproxGps
                            ? "text-amber-800 bg-amber-50 border-amber-200"
                            : "text-blue-700 bg-blue-50 border-blue-200"
                        }`}
                      >
                        ±{gpsAccuracy >= 1000 ? `${(gpsAccuracy / 1000).toFixed(1)} km` : `${Math.round(gpsAccuracy)} m`}
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => setIsMapModalOpen(true)}
                    className="text-[11px] font-bold text-emerald-700 hover:underline cursor-pointer shrink-0"
                  >
                    {t("location.select_location_map", "Adjust on Map")}
                  </button>
                </div>
              )}

              {geocodeWarning && (
                <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl flex items-start gap-2 text-xs text-amber-900 leading-relaxed">
                  <AlertCircle size={16} className="text-amber-600 shrink-0 mt-0.5" />
                  <span>{geocodeWarning}</span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                {/* Contact Name */}
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">
                    {t("profile.full_name", "Contact Person / Name")} <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. Ramesh Patil"
                    className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-gray-200 bg-gray-50 focus:bg-white focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 outline-none transition-all"
                  />
                </div>

                {/* Location Tag */}
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">
                    {t("location.address_name", "Location Label / Tag")}
                  </label>
                  <input
                    type="text"
                    value={tag}
                    onChange={(e) => setTag(e.target.value)}
                    placeholder="e.g. Farm 1, Main Plot, Central Hub"
                    className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-gray-200 bg-white focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 outline-none transition-all"
                  />
                </div>
              </div>

              {/* Village / Locality */}
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  {t("location.locality", "Village / Locality / Tehsil")} <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={villageLocality}
                  onChange={(e) => setVillageLocality(e.target.value)}
                  placeholder="e.g. Makhmalabad Village or Mandi Road"
                  className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-gray-200 bg-white focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 outline-none transition-all"
                />
              </div>

              {/* Landmark */}
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  {t("location.landmark", "Landmark (Optional)")}
                </label>
                <input
                  type="text"
                  value={landmark}
                  onChange={(e) => setLandmark(e.target.value)}
                  placeholder="e.g. Near Kisan Seva Kendra or Gram Panchayat"
                  className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-gray-200 bg-white focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 outline-none transition-all"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {/* District */}
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">
                    {t("common.district", "District")} <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={district}
                    onChange={(e) => setDistrict(e.target.value)}
                    placeholder="e.g. Nashik"
                    className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-gray-200 bg-white focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 outline-none transition-all"
                  />
                </div>

                {/* State */}
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">
                    {t("common.state", "State")} <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={stateName}
                    onChange={(e) => setStateName(e.target.value)}
                    placeholder="e.g. Maharashtra"
                    className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-gray-200 bg-white focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 outline-none transition-all"
                  />
                </div>

                {/* Pincode */}
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">
                    {t("common.pincode", "Pincode")}
                  </label>
                  <input
                    type="text"
                    value={pincode}
                    onChange={(e) => setPincode(e.target.value)}
                    placeholder="e.g. 422003"
                    className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-gray-200 bg-white focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 outline-none transition-all"
                  />
                </div>
              </div>

              {/* Default Address Checkbox */}
              <div className="flex items-center gap-2.5 pt-1">
                <input
                  type="checkbox"
                  id="isDefaultCheckbox"
                  checked={isDefault}
                  onChange={(e) => setIsDefault(e.target.checked)}
                  className="w-4 h-4 text-emerald-600 rounded border-gray-300 focus:ring-emerald-500 cursor-pointer"
                />
                <label
                  htmlFor="isDefaultCheckbox"
                  className="text-xs text-gray-700 font-medium cursor-pointer"
                >
                  {t("location.set_as_default", "Set as primary default address for mandi discovery & digital contracts")}
                </label>
              </div>

              {/* Action Buttons */}
              <div className="pt-3 flex items-center justify-end gap-3">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={onClose}
                  disabled={submitting}
                  className="text-xs font-medium"
                >
                  {t("common.cancel", "Cancel")}
                </Button>

                <Button
                  type="submit"
                  size="sm"
                  disabled={submitting}
                  className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-sm"
                >
                  {submitting ? (
                    <>
                      <Loader2 size={15} className="animate-spin mr-1.5" />
                      {t("profile.saving", "Saving Address...")}
                    </>
                  ) : (
                    t("location.save_address", "Confirm Address")
                  )}
                </Button>
              </div>
            </form>
          )}
        </div>
      </div>

      {/* MapTiler Pinpoint Modal */}
      {isMapModalOpen && (
        <MapTilerMapModal
          isOpen={isMapModalOpen}
          onClose={() => setIsMapModalOpen(false)}
          initialCoordinates={coordinates}
          gpsCoordinates={gpsCoordinates}
          gpsAccuracy={gpsAccuracy}
          onSelectLocation={handleMapLocationSelected}
        />
      )}
    </>
  );
}

export default AddAddressModal;
