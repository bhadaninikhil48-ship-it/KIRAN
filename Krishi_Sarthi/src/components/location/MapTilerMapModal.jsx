import { useState, useEffect, useRef, useCallback } from "react";
import { useTranslation } from "react-i18next";
import {
  MapPin,
  CheckCircle2,
  X,
  Navigation,
  Loader2,
  AlertCircle,
} from "lucide-react";
import * as maptilersdk from "@maptiler/sdk";
import "@maptiler/sdk/dist/maptiler-sdk.css";
import {
  getMapTilerKey,
  isValidCoordinates,
  normalizeCoordinate,
  getZoomForAccuracy,
  createAccuracyCircleGeoJSON,
  acquireAccuratePosition,
  reverseGeocode,
} from "../../utils/maptiler";
import { Button } from "../ui/Button";

const POOR_ACCURACY_METERS = 100;
const ACCURACY_SOURCE_ID = "kiran-gps-accuracy-source";
const ACCURACY_FILL_LAYER_ID = "kiran-gps-accuracy-fill";
const ACCURACY_LINE_LAYER_ID = "kiran-gps-accuracy-line";

function formatAccuracy(meters) {
  if (!Number.isFinite(meters) || meters <= 0) return null;
  if (meters >= 1000) {
    return `${(meters / 1000).toFixed(1)} km`;
  }
  return `${Math.round(meters)} m`;
}

function getGeolocationErrorMessage(err, t) {
  if (err?.code === 1) {
    return t(
      "location.permission_denied",
      "Location permission was denied. Please allow location access in your browser settings."
    );
  }
  if (err?.code === 2) {
    return t(
      "location.position_unavailable",
      "GPS location is currently unavailable on your device. Please try again or enter your address manually."
    );
  }
  if (err?.code === 3) {
    return t(
      "location.request_timeout",
      "Location request timed out. Please try again in an area with better signal."
    );
  }
  return t(
    "location.position_unavailable",
    "Unable to fetch your current GPS location."
  );
}

export function MapTilerMapModal({
  isOpen,
  onClose,
  initialCoordinates,
  gpsCoordinates = null,
  gpsAccuracy = null,
  onSelectLocation,
}) {
  const { t } = useTranslation();
  const tRef = useRef(t);
  useEffect(() => {
    tRef.current = t;
  }, [t]);

  const mapContainerRef = useRef(null);
  const mapInstanceRef = useRef(null);
  const markerRef = useRef(null);
  const gpsMarkerRef = useRef(null);
  const resizeObserverRef = useRef(null);
  const requestIdRef = useRef(0);
  const abortControllerRef = useRef(null);
  const gpsJobRef = useRef(null);

  const hasValidInitial = isValidCoordinates(
    initialCoordinates?.latitude,
    initialCoordinates?.longitude
  );

  // Only store real coordinates (never substitute a hardcoded fallback location)
  const [mapStartCoords, setMapStartCoords] = useState(() =>
    hasValidInitial
      ? {
          latitude: normalizeCoordinate(initialCoordinates.latitude),
          longitude: normalizeCoordinate(initialCoordinates.longitude),
        }
      : null
  );

  const [currentCoords, setCurrentCoords] = useState(() =>
    hasValidInitial
      ? {
          latitude: normalizeCoordinate(initialCoordinates.latitude),
          longitude: normalizeCoordinate(initialCoordinates.longitude),
        }
      : null
  );

  const [activeGpsCoords, setActiveGpsCoords] = useState(() =>
    isValidCoordinates(gpsCoordinates?.latitude, gpsCoordinates?.longitude)
      ? {
          latitude: normalizeCoordinate(gpsCoordinates.latitude),
          longitude: normalizeCoordinate(gpsCoordinates.longitude),
        }
      : null
  );
  const [activeGpsAccuracy, setActiveGpsAccuracy] = useState(
    Number.isFinite(gpsAccuracy) ? Number(gpsAccuracy) : null
  );

  const [geocodedData, setGeocodedData] = useState(null);
  const [geocodingLoading, setGeocodingLoading] = useState(false);
  const [geocodingError, setGeocodingError] = useState(null);
  const [mapError, setMapError] = useState(null);
  const [gpsNotice, setGpsNotice] = useState(null);
  const [locatingCurrent, setLocatingCurrent] = useState(false);
  const [gpsProgressText, setGpsProgressText] = useState(null);

  // Track whether user manually moved the pin away from the initial GPS reading
  const [pinManuallyMoved, setPinManuallyMoved] = useState(false);

  // Cancel any in-flight reverse-geocode request and discard stale responses
  const handlePositionChange = useCallback(async (lng, lat, { isManual = false } = {}) => {
    if (!isValidCoordinates(lat, lng)) return;

    const exactLat = Number(lat);
    const exactLng = Number(lng);

    if (isManual) {
      setPinManuallyMoved(true);
    }

    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
    const controller = new AbortController();
    abortControllerRef.current = controller;

    const requestId = ++requestIdRef.current;

    setCurrentCoords({ longitude: exactLng, latitude: exactLat });
    setGeocodedData(null);
    setGeocodingError(null);
    setGeocodingLoading(true);

    try {
      const res = await reverseGeocode(exactLng, exactLat, {
        signal: controller.signal,
      });
      if (requestId !== requestIdRef.current) return;

      if (res?.success) {
        setGeocodedData(res);
        setGeocodingError(null);
      } else {
        setGeocodedData(res || null);
        setGeocodingError(
          res?.error ||
            "Could not resolve an address for this point. You can still confirm the exact coordinates and enter details manually."
        );
      }
    } catch (err) {
      if (err?.name === "AbortError") return;
      if (requestId !== requestIdRef.current) return;
      console.warn("Geocoding failed:", err);
      setGeocodedData(null);
      setGeocodingError(
        "Reverse geocoding failed. Please check your connection or confirm these coordinates to enter the address manually."
      );
    } finally {
      if (requestId === requestIdRef.current) {
        setGeocodingLoading(false);
      }
    }
  }, []);

  // Draw or update the subtle blue GPS reference marker + translucent uncertainty circle
  const syncGpsOverlay = useCallback((map, coords, accuracyMeters) => {
    if (!map) return;

    if (gpsMarkerRef.current) {
      gpsMarkerRef.current.remove();
      gpsMarkerRef.current = null;
    }

    if (isValidCoordinates(coords?.latitude, coords?.longitude)) {
      const dot = document.createElement("div");
      dot.title = "Detected device GPS location";
      dot.style.width = "14px";
      dot.style.height = "14px";
      dot.style.borderRadius = "9999px";
      dot.style.backgroundColor = "#2563eb";
      dot.style.border = "2.5px solid #ffffff";
      dot.style.boxShadow = "0 0 0 4px rgba(37, 99, 235, 0.25)";
      dot.style.pointerEvents = "none";

      gpsMarkerRef.current = new maptilersdk.Marker({
        element: dot,
        anchor: "center",
      })
        .setLngLat([coords.longitude, coords.latitude])
        .addTo(map);
    }

    const circleData = createAccuracyCircleGeoJSON(
      coords?.longitude,
      coords?.latitude,
      accuracyMeters
    );

    const applyCircleLayer = () => {
      if (!map.isStyleLoaded || !map.isStyleLoaded()) return;
      try {
        const existingSource = map.getSource(ACCURACY_SOURCE_ID);
        if (existingSource) {
          existingSource.setData(circleData);
        } else {
          map.addSource(ACCURACY_SOURCE_ID, {
            type: "geojson",
            data: circleData,
          });
          map.addLayer({
            id: ACCURACY_FILL_LAYER_ID,
            type: "fill",
            source: ACCURACY_SOURCE_ID,
            paint: {
              "fill-color": "#2563eb",
              "fill-opacity": 0.1,
            },
          });
          map.addLayer({
            id: ACCURACY_LINE_LAYER_ID,
            type: "line",
            source: ACCURACY_SOURCE_ID,
            paint: {
              "line-color": "#2563eb",
              "line-width": 1.5,
              "line-opacity": 0.45,
            },
          });
        }
      } catch (e) {
        console.warn("Could not draw GPS accuracy ring:", e.message);
      }
    };

    if (map.isStyleLoaded && map.isStyleLoaded()) {
      applyCircleLayer();
    } else {
      map.once("load", applyCircleLayer);
    }
  }, []);

  const activeGpsRef = useRef(activeGpsCoords);
  const activeGpsAccRef = useRef(activeGpsAccuracy);
  useEffect(() => {
    activeGpsRef.current = activeGpsCoords;
    activeGpsAccRef.current = activeGpsAccuracy;
    if (mapInstanceRef.current) {
      syncGpsOverlay(mapInstanceRef.current, activeGpsCoords, activeGpsAccuracy);
    }
  }, [activeGpsCoords, activeGpsAccuracy, syncGpsOverlay]);

  // Initialize Map and Marker ONCE per valid opening coordinates (never destroy/recreate on drag, click, or language change)
  useEffect(() => {
    if (!isOpen) {
      if (gpsJobRef.current) {
        gpsJobRef.current.cancel();
        gpsJobRef.current = null;
      }
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
        abortControllerRef.current = null;
      }
      if (resizeObserverRef.current) {
        resizeObserverRef.current.disconnect();
        resizeObserverRef.current = null;
      }
      if (gpsMarkerRef.current) {
        gpsMarkerRef.current.remove();
        gpsMarkerRef.current = null;
      }
      if (mapInstanceRef.current) {
        mapInstanceRef.current.remove();
        mapInstanceRef.current = null;
        markerRef.current = null;
      }
      return;
    }

    if (!mapStartCoords) {
      setMapError(
        tRef.current(
          "location.gps_required_map",
          "No GPS coordinates available yet. Click 'Recenter to Device GPS' to detect your location."
        )
      );
      return;
    }

    const apiKey = getMapTilerKey();
    setMapError(null);

    // Give DOM a tick to paint modal container before creating WebGL canvas
    const timer = setTimeout(() => {
      if (!mapContainerRef.current) return;

      if (!apiKey) {
        setMapError(
          "MapTiler API key not found in environment. Coordinates are preserved, and you can enter address details manually."
        );
        handlePositionChange(mapStartCoords.longitude, mapStartCoords.latitude);
        return;
      }

      try {
        maptilersdk.config.apiKey = apiKey;

        const initialLng = mapStartCoords.longitude;
        const initialLat = mapStartCoords.latitude;
        const initialZoom = getZoomForAccuracy(activeGpsAccRef.current);

        const map = new maptilersdk.Map({
          container: mapContainerRef.current,
          style: maptilersdk.MapStyle.STREETS,
          center: [initialLng, initialLat],
          zoom: initialZoom,
          navigationControl: "top-right",
        });

        // Ensure canvas dimensions match container after modal entrance finishes
        map.on("load", () => {
          map.resize();
          syncGpsOverlay(map, activeGpsRef.current, activeGpsAccRef.current);
        });

        if (typeof ResizeObserver !== "undefined" && mapContainerRef.current) {
          const ro = new ResizeObserver(() => {
            if (mapInstanceRef.current) {
              mapInstanceRef.current.resize();
            }
          });
          ro.observe(mapContainerRef.current);
          resizeObserverRef.current = ro;
        }

        // Draggable emerald marker for exact selected pin
        const marker = new maptilersdk.Marker({
          draggable: true,
          color: "#059669",
        })
          .setLngLat([initialLng, initialLat])
          .addTo(map);

        // Marker drag handler updates exact selected coordinate
        marker.on("dragend", () => {
          const lngLat = marker.getLngLat();
          handlePositionChange(lngLat.lng, lngLat.lat, { isManual: true });
        });

        // Map click handler moves marker strictly to the exact clicked coordinate
        map.on("click", (e) => {
          if (!e?.lngLat) return;
          marker.setLngLat(e.lngLat);
          handlePositionChange(e.lngLat.lng, e.lngLat.lat, { isManual: true });
        });

        mapInstanceRef.current = map;
        markerRef.current = marker;

        // Trigger initial reverse geocode for exact opening pin coordinates
        handlePositionChange(initialLng, initialLat, { isManual: false });
      } catch (err) {
        console.warn("Map initialization error:", err);
        setMapError("Interactive map preview unavailable. Your selected coordinates are preserved.");
        handlePositionChange(mapStartCoords.longitude, mapStartCoords.latitude);
      }
    }, 100);

    return () => {
      clearTimeout(timer);
      if (gpsJobRef.current) {
        gpsJobRef.current.cancel();
        gpsJobRef.current = null;
      }
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
        abortControllerRef.current = null;
      }
      if (resizeObserverRef.current) {
        resizeObserverRef.current.disconnect();
        resizeObserverRef.current = null;
      }
      if (gpsMarkerRef.current) {
        gpsMarkerRef.current.remove();
        gpsMarkerRef.current = null;
      }
      if (mapInstanceRef.current) {
        mapInstanceRef.current.remove();
        mapInstanceRef.current = null;
        markerRef.current = null;
      }
    };
  }, [isOpen, mapStartCoords, handlePositionChange, syncGpsOverlay]);

  // Re-center on user's refined live device GPS location (bounded watchPosition)
  const handleLocateMe = () => {
    setGpsNotice(null);
    setGpsProgressText(null);
    if (!navigator.geolocation) {
      setGpsNotice(
        tRef.current(
          "location.gps_unsupported",
          "Geolocation is not supported by your browser."
        )
      );
      return;
    }

    if (gpsJobRef.current) {
      gpsJobRef.current.cancel();
    }

    setLocatingCurrent(true);
    const job = acquireAccuratePosition({
      targetAccuracyMeters: 50,
      poorAccuracyThreshold: POOR_ACCURACY_METERS,
      maxWaitMs: 15000,
      onProgress: (reading) => {
        if (Number.isFinite(reading.accuracy)) {
          setGpsProgressText(`Refining GPS (±${formatAccuracy(reading.accuracy)})...`);
        }
      },
    });
    gpsJobRef.current = job;

    job.promise
      .then((reading) => {
        if (gpsJobRef.current !== job) return;
        gpsJobRef.current = null;
        setLocatingCurrent(false);
        setGpsProgressText(null);

        const exactLat = reading.latitude;
        const exactLng = reading.longitude;
        const accuracy = Number.isFinite(reading.accuracy) ? reading.accuracy : null;

        setActiveGpsCoords({ latitude: exactLat, longitude: exactLng });
        setActiveGpsAccuracy(accuracy);
        setPinManuallyMoved(false);
        setGpsNotice(null);

        const targetZoom = getZoomForAccuracy(accuracy);

        if (mapInstanceRef.current && markerRef.current) {
          syncGpsOverlay(
            mapInstanceRef.current,
            { latitude: exactLat, longitude: exactLng },
            accuracy
          );
          mapInstanceRef.current.flyTo({
            center: [exactLng, exactLat],
            zoom: targetZoom,
          });
          markerRef.current.setLngLat([exactLng, exactLat]);
          handlePositionChange(exactLng, exactLat, { isManual: false });
        } else {
          setMapStartCoords({ latitude: exactLat, longitude: exactLng });
          setCurrentCoords({ latitude: exactLat, longitude: exactLng });
        }
      })
      .catch((err) => {
        if (err?.cancelled) return;
        if (gpsJobRef.current !== job) return;
        gpsJobRef.current = null;
        setLocatingCurrent(false);
        setGpsProgressText(null);
        console.warn("Geolocation error:", err);
        setGpsNotice(getGeolocationErrorMessage(err, tRef.current));
      });
  };

  // User confirms the exact selected pin (preserves full precision; never reverts to original GPS)
  const handleConfirmPin = () => {
    if (!isValidCoordinates(currentCoords?.latitude, currentCoords?.longitude)) {
      return;
    }
    if (geocodingLoading) {
      return;
    }

    const lat = Number(currentCoords.latitude);
    const lng = Number(currentCoords.longitude);
    const isApproximate =
      !pinManuallyMoved &&
      Number.isFinite(activeGpsAccuracy) &&
      activeGpsAccuracy > POOR_ACCURACY_METERS;

    const payload = {
      latitude: lat,
      longitude: lng,
      gps_latitude: activeGpsCoords?.latitude ?? null,
      gps_longitude: activeGpsCoords?.longitude ?? null,
      gps_accuracy: activeGpsAccuracy,
      is_approximate_gps: isApproximate,
      pin_manually_selected: pinManuallyMoved,
      village_locality: geocodedData?.village_locality || "",
      subdistrict: geocodedData?.subdistrict || "",
      district: geocodedData?.district || "",
      state: geocodedData?.state || "",
      country: geocodedData?.country || "",
      pincode: geocodedData?.pincode || "",
      landmark: geocodedData?.landmark || "",
      full_address:
        geocodedData?.full_address || `${lat.toFixed(6)}, ${lng.toFixed(6)}`,
      reverse_geocode_failed: Boolean(geocodingError || geocodedData?.success === false),
      reverse_geocode_error: geocodingError || geocodedData?.error || null,
    };

    onSelectLocation(payload);
  };

  if (!isOpen) return null;

  const hasValidSelection = isValidCoordinates(
    currentCoords?.latitude,
    currentCoords?.longitude
  );

  const accuracyLabel = formatAccuracy(activeGpsAccuracy);
  const isPoorAccuracy =
    Number.isFinite(activeGpsAccuracy) && activeGpsAccuracy > POOR_ACCURACY_METERS;

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4">
      <div className="relative w-full max-w-3xl bg-white rounded-3xl shadow-2xl border border-gray-100 overflow-hidden flex flex-col max-h-[92vh] animate-in fade-in zoom-in-95 duration-200">
        {/* Header */}
        <div className="px-5 py-4 bg-white border-b border-gray-100 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center border border-emerald-100">
              <MapPin size={20} />
            </div>
            <div>
              <h3 className="text-base sm:text-lg font-bold text-gray-900 leading-tight">
                {t("location.select_location_map", "Select Exact Pin on Map")}
              </h3>
              <p className="text-xs text-gray-500">
                {t("location.map_subtitle", "Drag the green marker or click anywhere on the map to pinpoint your farmgate/warehouse")}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-2 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-xl transition-colors cursor-pointer"
            title={t("common.close", "Close")}
          >
            <X size={20} />
          </button>
        </div>

        {/* Map Container & Error/Accuracy Warnings */}
        <div className="relative flex-1 min-h-[350px] sm:min-h-[420px] bg-gray-100">
          {(mapError || gpsNotice || (isPoorAccuracy && !pinManuallyMoved)) && (
            <div className="absolute top-3 left-3 right-3 z-10 space-y-2 pointer-events-none">
              {mapError && (
                <div className="p-3 bg-amber-50/95 border border-amber-200 rounded-xl text-xs text-amber-800 flex items-center gap-2 backdrop-blur-xs">
                  <AlertCircle size={16} className="shrink-0 text-amber-600" />
                  <span>{mapError}</span>
                </div>
              )}
              {gpsNotice && (
                <div className="p-3 bg-red-50/95 border border-red-200 rounded-xl text-xs text-red-800 flex items-center gap-2 backdrop-blur-xs">
                  <AlertCircle size={16} className="shrink-0 text-red-600" />
                  <span>{gpsNotice}</span>
                </div>
              )}
              {!mapError && !gpsNotice && isPoorAccuracy && !pinManuallyMoved && (
                <div className="p-3 bg-amber-50/95 border border-amber-300 rounded-xl text-xs text-amber-900 flex items-start gap-2 backdrop-blur-xs">
                  <AlertCircle size={16} className="shrink-0 text-amber-600 mt-0.5" />
                  <span>
                    Your current location may be inaccurate. Please adjust the map pin manually.
                    {accuracyLabel ? ` (Reported accuracy: ±${accuracyLabel}. Desktop/Wi-Fi positioning lacks dedicated GPS hardware.)` : ""}
                  </span>
                </div>
              )}
            </div>
          )}

          <div ref={mapContainerRef} className="w-full h-full min-h-[350px] sm:min-h-[420px]" />

          {/* Quick "My GPS Location" Floating Button */}
          <button
            type="button"
            onClick={handleLocateMe}
            disabled={locatingCurrent}
            className="absolute bottom-4 right-4 z-10 px-3 py-2 bg-white/95 hover:bg-white text-emerald-800 border border-gray-200/90 rounded-xl shadow-md text-xs font-semibold flex items-center gap-2 transition-all cursor-pointer hover:shadow-lg disabled:opacity-70"
          >
            {locatingCurrent ? (
              <Loader2 size={15} className="animate-spin text-emerald-600" />
            ) : (
              <Navigation size={15} className="text-emerald-600" />
            )}
            <span>
              {gpsProgressText || t("location.recenter_gps", "Recenter to Device GPS")}
            </span>
          </button>
        </div>

        {/* Live Reverse-Geocoded Location Display */}
        <div className="p-4 sm:p-5 bg-gray-50/90 border-t border-gray-100 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-700 bg-emerald-100/70 px-2 py-0.5 rounded border border-emerald-200">
                {pinManuallyMoved
                  ? "Manually Selected Pin"
                  : t("common.selected", "Selected Point")}
              </span>
              {geocodingLoading && (
                <span className="flex items-center gap-1 text-[11px] text-gray-500">
                  <Loader2 size={12} className="animate-spin text-emerald-600" />
                  {t("common.loading", "Resolving address...")}
                </span>
              )}
              {accuracyLabel && (
                <span
                  className={`text-[11px] px-2 py-0.5 rounded border font-medium ${
                    isPoorAccuracy
                      ? "text-amber-800 bg-amber-50 border-amber-200"
                      : "text-blue-700 bg-blue-50 border-blue-200"
                  }`}
                >
                  GPS ±{accuracyLabel}
                  {isPoorAccuracy ? " (Approx.)" : ""}
                </span>
              )}
            </div>

            <h4 className="text-sm sm:text-base font-bold text-gray-900 truncate mt-1">
              {geocodingLoading
                ? t("common.loading", "Resolving address...")
                : geocodedData?.village_locality ||
                  (hasValidSelection
                    ? t("location.operational_location", "Pinpointed Location")
                    : t("location.no_location_selected", "No location selected"))}
            </h4>

            <p className="text-xs text-gray-600 truncate mt-0.5">
              {geocodingError
                ? geocodingError
                : geocodingLoading
                ? "Fetching address for the selected coordinates..."
                : geocodedData?.full_address ||
                  (hasValidSelection
                    ? `${currentCoords.latitude.toFixed(6)}, ${currentCoords.longitude.toFixed(6)}`
                    : "Click 'Recenter to Device GPS' to detect your position.")}
            </p>

            {hasValidSelection && (
              <div className="flex items-center gap-3 text-[11px] text-gray-500 font-mono mt-1">
                <span>Lat: {currentCoords.latitude.toFixed(6)}</span>
                <span>Lon: {currentCoords.longitude.toFixed(6)}</span>
              </div>
            )}
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onClose}
              className="text-xs font-medium"
            >
              {t("common.cancel", "Cancel")}
            </Button>

            <Button
              type="button"
              size="sm"
              onClick={handleConfirmPin}
              disabled={!hasValidSelection || geocodingLoading}
              icon={CheckCircle2}
              className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-sm"
            >
              {t("common.select_address", "Select This Address")}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}

export default MapTilerMapModal;
