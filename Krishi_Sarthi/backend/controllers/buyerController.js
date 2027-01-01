import db from "../config/db.js";
import {
    calculateHaversineDistance,
    formatDistanceText,
    geocodeAddress,
    resolveUserCoordinates,
    resolveRequirementCoordinates,
} from "../services/locationService.js";

import {
    getTodayIST,
    isValidIsoDate,
    toIstDateString,
    isRequirementExpired,
} from "../jobs/requirementExpiryJob.js";

/**
 * Returns the YYYY-MM-DD IST cutoff date (todayIST minus maxAgeDays).
 * Uses pure UTC calendar arithmetic on the IST YYYY-MM-DD string to avoid timezone drift.
 */
export function getHarvestCutoffDateIST(todayIST = getTodayIST(), maxAgeDays = 30) {
    const match = String(todayIST || "").match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!match) return null;
    const [, y, m, d] = match;
    return new Date(Date.UTC(Number(y), Number(m) - 1, Number(d) - maxAgeDays))
        .toISOString()
        .slice(0, 10);
}

export const createBuyerRequirement = async (req, res) => {
    try {
        const buyerId = req.user.id;

        const {
            crop_name,
            quantity,
            unit,
            quality_grade,
            max_price,
            required_by,
            location,
            notes,
            buyer_notes,
            latitude,
            longitude
        } = req.body;

        const cleanCropName = typeof crop_name === "string" ? crop_name.trim() : "";
        const cleanLocation = typeof location === "string" && location.trim() ? location.trim() : null;

        if (!cleanCropName || !quantity) {
            return res.status(400).json({
                message: "Crop name and quantity are required"
            });
        }

        // Mandatory Required Until (expiry date) validation in IST
        if (!required_by || typeof required_by !== "string" || !required_by.trim()) {
            return res.status(400).json({
                message: "Required Until date is mandatory"
            });
        }

        const requiredByDate = required_by.trim();
        if (!isValidIsoDate(requiredByDate)) {
            return res.status(400).json({
                message: "Required Until must be a valid date in YYYY-MM-DD format"
            });
        }

        const todayIST = getTodayIST();
        if (requiredByDate < todayIST) {
            return res.status(400).json({
                message: `Required Until date cannot be earlier than today (${todayIST})`
            });
        }

        let finalLat = latitude != null && !isNaN(Number(latitude)) ? Number(latitude) : null;
        let finalLng = longitude != null && !isNaN(Number(longitude)) ? Number(longitude) : null;

        // Automatically geocode location via MapTiler if coordinates not directly supplied
        if ((finalLat == null || finalLng == null) && cleanLocation) {
            const geocoded = await geocodeAddress(cleanLocation);
            if (geocoded) {
                finalLat = geocoded.lat;
                finalLng = geocoded.lng;
            }
        }

        // Fallback to buyer's profile / default address coordinates if location wasn't geocodable
        if (finalLat == null || finalLng == null) {
            const buyerCoords = await resolveUserCoordinates(buyerId, "buyer");
            if (buyerCoords) {
                finalLat = buyerCoords.lat;
                finalLng = buyerCoords.lng;
            }
        }

        const noteText = notes || buyer_notes || null;

        const [result] = await db.query(
            `INSERT INTO buyer_requirements
            (
                buyer_id,
                crop_name,
                quantity,
                unit,
                quality_grade,
                max_price,
                required_by,
                location,
                notes,
                status,
                latitude,
                longitude
            )
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'open', ?, ?)`,
            [
                buyerId,
                cleanCropName,
                quantity,
                unit || "kg",
                quality_grade || null,
                max_price || null,
                requiredByDate,
                cleanLocation,
                noteText,
                finalLat,
                finalLng
            ]
        );

        res.status(201).json({
            message: "Buyer requirement created successfully",
            requirementId: result.insertId,
            requirement: {
                id: result.insertId,
                buyer_id: buyerId,
                crop_name: cleanCropName,
                quantity,
                unit: unit || "kg",
                quality_grade: quality_grade || null,
                max_price: max_price || null,
                required_by: requiredByDate,
                location: cleanLocation,
                notes: noteText,
                status: "open",
                latitude: finalLat,
                longitude: finalLng,
                created_at: new Date()
            },
            latitude: finalLat,
            longitude: finalLng
        });

    } catch (error) {
        console.error("Error creating buyer requirement:", error);
        res.status(500).json({
            message: "Server error"
        });
    }
};

export const getMyRequirements = async (req, res) => {
    try {
        const buyerId = req.user.id;
        const todayIST = getTodayIST();

        const [rows] = await db.query(
            `SELECT
                id,
                buyer_id,
                crop_name,
                quantity,
                unit,
                quality_grade,
                max_price,
                DATE_FORMAT(required_by, '%Y-%m-%d') AS required_by,
                location,
                notes,
                status,
                created_at,
                latitude,
                longitude
             FROM buyer_requirements
             WHERE buyer_id = ?
             ORDER BY created_at DESC`,
            [buyerId]
        );

        const requirements = rows.map((r) => {
            const expired = r.status !== "fulfilled" && isRequirementExpired(r.required_by, todayIST);
            return {
                ...r,
                is_expired: expired,
                effective_status: r.status === "open" && expired ? "expired" : r.status,
            };
        });

        res.status(200).json({
            requirements
        });

    } catch (error) {
        console.error("Error in getMyRequirements:", error);
        res.status(500).json({
            message: "Server error"
        });
    }
};

export const updateBuyerRequirement = async (req, res) => {
    try {
        const buyerId = req.user.id;
        const reqId = req.params.id;
        const { crop_name, quantity, unit, quality_grade, max_price, required_by, location, notes, status } = req.body;

        const [existing] = await db.query(
            "SELECT * FROM buyer_requirements WHERE id = ? AND buyer_id = ?",
            [reqId, buyerId]
        );

        if (existing.length === 0) {
            return res.status(404).json({ message: "Requirement not found or unauthorized" });
        }

        let validatedRequiredBy = undefined;
        if (required_by !== undefined && required_by !== null && required_by !== "") {
            const normalizedDate = toIstDateString(required_by);
            if (!normalizedDate || !isValidIsoDate(normalizedDate)) {
                return res.status(400).json({ message: "Required Until must be a valid date in YYYY-MM-DD format" });
            }
            const todayIST = getTodayIST();
            if (normalizedDate < todayIST) {
                return res.status(400).json({ message: `Required Until date cannot be earlier than today (${todayIST})` });
            }
            validatedRequiredBy = normalizedDate;
        }

        await db.query(
            `UPDATE buyer_requirements
             SET crop_name = COALESCE(?, crop_name),
                 quantity = COALESCE(?, quantity),
                 unit = COALESCE(?, unit),
                 quality_grade = COALESCE(?, quality_grade),
                 max_price = COALESCE(?, max_price),
                 required_by = COALESCE(?, required_by),
                 location = COALESCE(?, location),
                 notes = COALESCE(?, notes),
                 status = COALESCE(?, status)
             WHERE id = ? AND buyer_id = ?`,
            [
                crop_name ?? null,
                quantity ?? null,
                unit ?? null,
                quality_grade ?? null,
                max_price ?? null,
                validatedRequiredBy ?? null,
                location ?? null,
                notes ?? null,
                status ?? null,
                reqId,
                buyerId
            ]
        );

        res.status(200).json({ message: "Requirement updated successfully", requirementId: reqId });
    } catch (error) {
        console.error("Error in updateBuyerRequirement:", error);
        res.status(500).json({ message: "Server error" });
    }
};

export const deleteBuyerRequirement = async (req, res) => {
    try {
        const buyerId = req.user.id;
        const reqId = req.params.id;

        const [existing] = await db.query(
            "SELECT * FROM buyer_requirements WHERE id = ? AND buyer_id = ?",
            [reqId, buyerId]
        );

        if (existing.length === 0) {
            return res.status(404).json({ message: "Requirement not found or unauthorized" });
        }

        await db.query(
            "UPDATE buyer_requirements SET status = 'cancelled' WHERE id = ? AND buyer_id = ?",
            [reqId, buyerId]
        );

        res.status(200).json({ message: "Requirement cancelled successfully", requirementId: reqId });
    } catch (error) {
        console.error("Error in deleteBuyerRequirement:", error);
        res.status(500).json({ message: "Server error" });
    }
};

export const getNearbySellers = async (req, res) => {
    try {
        const buyerId = req.user.id;
        const { crop, state, search, sortBy, lat, lng } = req.query;

        // Resolve buyer coordinates (custom query coordinates take priority, else saved user coords)
        let buyerCoords = null;
        if (lat != null && lng != null && !isNaN(Number(lat)) && !isNaN(Number(lng))) {
            buyerCoords = { lat: Number(lat), lng: Number(lng) };
        } else {
            buyerCoords = await resolveUserCoordinates(buyerId, "buyer");
        }

        const todayIST = getTodayIST();
        const harvestCutoffIST = getHarvestCutoffDateIST(todayIST, 30);

        // Fetch available produce joined with farmer profiles, user accounts, and default address fallback.
        // Eligibility rule: status='available', non-null harvest date >= (todayIST - 30 days).
        let query = `
            SELECT 
                p.id,
                p.farmer_id,
                p.crop_name,
                p.quantity,
                p.unit,
                p.expected_price,
                p.quality_grade,
                DATE_FORMAT(p.expected_harvest_date, '%Y-%m-%d') AS expected_harvest_date,
                DATE_FORMAT(p.available_from, '%Y-%m-%d') AS available_from,
                p.location AS produce_location,
                p.latitude AS produce_lat,
                p.longitude AS produce_lng,
                p.created_at,
                u.id AS user_id,
                u.name AS farmer_name,
                u.email AS farmer_email,
                u.avatar AS farmer_avatar,
                f.phone AS farmer_phone,
                COALESCE(NULLIF(TRIM(f.village), ''), addr.village_locality) AS farmer_village,
                COALESCE(NULLIF(TRIM(f.district), ''), addr.district) AS farmer_district,
                COALESCE(NULLIF(TRIM(f.state), ''), addr.state) AS farmer_state,
                COALESCE(f.latitude, addr.latitude) AS farmer_lat,
                COALESCE(f.longitude, addr.longitude) AS farmer_lng
            FROM produce p
            JOIN farmer_profiles f ON p.farmer_id = f.id
            JOIN users u ON f.user_id = u.id
            LEFT JOIN addresses addr
              ON addr.id = (
                SELECT a2.id
                FROM addresses a2
                WHERE a2.user_id = u.id
                ORDER BY a2.is_default DESC, a2.id DESC
                LIMIT 1
              )
            WHERE p.status = 'available'
              AND p.expected_harvest_date IS NOT NULL
              AND p.expected_harvest_date >= ?
        `;
        const params = [harvestCutoffIST];

        if (crop && crop !== "all") {
            query += " AND LOWER(TRIM(p.crop_name)) = LOWER(TRIM(?))";
            params.push(crop.trim());
        }

        if (state && state !== "all") {
            query += " AND LOWER(TRIM(COALESCE(NULLIF(TRIM(f.state), ''), addr.state, ''))) = LOWER(TRIM(?))";
            params.push(state.trim());
        }

        if (search && search.trim()) {
            const searchTerm = `%${search.trim().toLowerCase()}%`;
            query += ` AND (
                LOWER(p.crop_name) LIKE ? OR
                LOWER(u.name) LIKE ? OR
                LOWER(COALESCE(NULLIF(TRIM(f.district), ''), addr.district, '')) LIKE ? OR
                LOWER(COALESCE(NULLIF(TRIM(f.state), ''), addr.state, '')) LIKE ? OR
                LOWER(COALESCE(NULLIF(TRIM(f.village), ''), addr.village_locality, '')) LIKE ? OR
                LOWER(COALESCE(p.quality_grade, '')) LIKE ?
            )`;
            params.push(searchTerm, searchTerm, searchTerm, searchTerm, searchTerm, searchTerm);
        }

        const [rows] = await db.query(query, params);

        // Enrich with distance and format
        const sellers = rows.map((r) => {
            const finalLat = r.produce_lat != null ? Number(r.produce_lat) : (r.farmer_lat != null ? Number(r.farmer_lat) : null);
            const finalLng = r.produce_lng != null ? Number(r.produce_lng) : (r.farmer_lng != null ? Number(r.farmer_lng) : null);

            let distance_km = null;
            let distance_text = "Distance unavailable";

            if (buyerCoords && finalLat != null && finalLng != null) {
                const dist = calculateHaversineDistance(buyerCoords.lat, buyerCoords.lng, finalLat, finalLng);
                if (dist != null && !isNaN(dist) && dist >= 0) {
                    distance_km = dist;
                    distance_text = formatDistanceText(dist);
                }
            }

            return {
                id: r.id, // produce id
                produceId: r.id,
                farmerId: r.farmer_id,
                sellerUserId: r.user_id,
                sellerName: r.farmer_name,
                sellerAvatar: r.farmer_avatar || null,
                avatar: r.farmer_avatar || null,
                sellerEmail: r.farmer_email,
                phone: r.farmer_phone,
                sellerType: "Farmer",
                crop: r.crop_name,
                variety: r.crop_name,
                quality: r.quality_grade || "Grade A",
                quantity: Number(r.quantity),
                unit: r.unit,
                price: r.expected_price != null ? Number(r.expected_price) : 0,
                location: r.produce_location || `${r.farmer_village ? r.farmer_village + ", " : ""}${r.farmer_district || ""}`,
                village: r.farmer_village,
                district: r.farmer_district,
                state: r.farmer_state,
                availableFrom: r.available_from,
                expectedHarvestDate: r.expected_harvest_date,
                createdAt: r.created_at,
                latitude: finalLat,
                longitude: finalLng,
                distance_km,
                distance_text,
                rating: 4.8,
                verified: true
            };
        });

        // Apply sorting
        if (sortBy === "lowest_price") {
            sellers.sort((a, b) => (a.price || 0) - (b.price || 0));
        } else if (sortBy === "highest_price") {
            sellers.sort((a, b) => (b.price || 0) - (a.price || 0));
        } else if (sortBy === "newest") {
            sellers.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
        } else {
            // Default: Nearest first (if distance available), then newest
            sellers.sort((a, b) => {
                if (a.distance_km != null && b.distance_km != null) {
                    return a.distance_km - b.distance_km;
                }
                if (a.distance_km != null) return -1;
                if (b.distance_km != null) return 1;
                return new Date(b.createdAt) - new Date(a.createdAt);
            });
        }

        res.status(200).json({
            sellers,
            harvest_cutoff_date: harvestCutoffIST,
            total: sellers.length,
            buyer_location_configured: Boolean(buyerCoords)
        });
    } catch (error) {
        console.error("Error in getNearbySellers:", error);
        res.status(500).json({ message: "Server error fetching nearby sellers" });
    }
};

export const getOpenRequirements = async (req, res) => {
    try {
        const { crop, excludeBuyerId } = req.query;
        const todayIST = getTodayIST();

        let query = `
            SELECT
                br.id,
                br.buyer_id,
                br.crop_name,
                br.quantity,
                br.unit,
                br.quality_grade,
                br.max_price,
                DATE_FORMAT(br.required_by, '%Y-%m-%d') AS required_by,
                br.location,
                br.notes,
                br.latitude,
                br.longitude,
                br.status,
                br.created_at,
                u.name AS buyer_name,
                u.email AS buyer_email,
                u.created_at AS buyer_since,
                u.avatar AS buyer_avatar
            FROM buyer_requirements br
            LEFT JOIN users u ON br.buyer_id = u.id
            WHERE br.status = 'open'
              AND br.required_by IS NOT NULL
              AND br.required_by >= ?
        `;

        const params = [todayIST];

        if (crop && crop !== "all") {
            query += ` AND LOWER(TRIM(br.crop_name)) = LOWER(TRIM(?))`;
            params.push(crop.trim());
        }

        if (excludeBuyerId) {
            query += ` AND br.buyer_id != ?`;
            params.push(Number(excludeBuyerId));
        }

        query += ` ORDER BY br.created_at DESC`;

        const [requirements] = await db.query(
            query,
            params
        );

        // Fetch caller's (farmer/FPO) actual saved origin address (default address first, then profile)
        let callerOrigin = null;
        if (req.user?.id) {
            const [callerAddrs] = await db.query(
                `SELECT id, tag, village_locality, district, state, pincode, full_address, latitude, longitude
                 FROM addresses
                 WHERE user_id = ?
                 ORDER BY is_default DESC, id DESC
                 LIMIT 1`,
                [req.user.id]
            );
            if (callerAddrs.length > 0) {
                const a = callerAddrs[0];
                callerOrigin = {
                    address_id: a.id,
                    tag: a.tag || null,
                    village_locality: a.village_locality || null,
                    district: a.district || null,
                    state: a.state || null,
                    pincode: a.pincode || null,
                    full_address:
                        a.full_address ||
                        [a.village_locality, a.district, a.state, a.pincode ? `PIN: ${a.pincode}` : null]
                            .filter(Boolean)
                            .join(", ") ||
                        null,
                    latitude: a.latitude != null && !isNaN(a.latitude) ? Number(a.latitude) : null,
                    longitude: a.longitude != null && !isNaN(a.longitude) ? Number(a.longitude) : null,
                };
            } else if ((req.user?.role || "farmer") === "farmer") {
                const [fProfs] = await db.query(
                    `SELECT village, district, state, latitude, longitude
                     FROM farmer_profiles
                     WHERE user_id = ?
                     LIMIT 1`,
                    [req.user.id]
                );
                if (fProfs.length > 0) {
                    const fp = fProfs[0];
                    const parts = [fp.village, fp.district, fp.state].filter((v) => v && String(v).trim());
                    if (parts.length > 0) {
                        callerOrigin = {
                            address_id: null,
                            tag: null,
                            village_locality: fp.village || null,
                            district: fp.district || null,
                            state: fp.state || null,
                            pincode: null,
                            full_address: parts.join(", "),
                            latitude: fp.latitude != null && !isNaN(fp.latitude) ? Number(fp.latitude) : null,
                            longitude: fp.longitude != null && !isNaN(fp.longitude) ? Number(fp.longitude) : null,
                        };
                    }
                }
            }
        }

        // Batch-fetch each buyer's saved default delivery/warehouse address from addresses table
        const buyerIds = [...new Set(requirements.map((r) => r.buyer_id).filter(Boolean))];
        const buyerAddressMap = new Map();
        if (buyerIds.length > 0) {
            const [buyerAddrs] = await db.query(
                `SELECT id, user_id, name, tag, village_locality, landmark, district, state, pincode, full_address, latitude, longitude, is_default
                 FROM addresses
                 WHERE user_id IN (?) AND user_role = 'buyer'
                 ORDER BY is_default DESC, id DESC`,
                [buyerIds]
            );
            for (const addr of buyerAddrs) {
                // Keep the first row per buyer (highest priority: is_default DESC, newest id DESC)
                if (!buyerAddressMap.has(addr.user_id)) {
                    buyerAddressMap.set(addr.user_id, addr);
                }
            }
        }

        // Resolve caller (farmer or FPO) geographic coordinates
        const callerCoords =
            callerOrigin?.latitude != null && callerOrigin?.longitude != null
                ? { lat: callerOrigin.latitude, lng: callerOrigin.longitude }
                : await resolveUserCoordinates(req.user?.id, req.user?.role || "farmer");

        // Compute straight-line Haversine distance & attach saved buyer delivery address
        const enrichedRequirements = await Promise.all(
            requirements.map(async (reqItem) => {
                const savedBuyerAddr = buyerAddressMap.get(reqItem.buyer_id) || null;
                const buyerFullAddress = savedBuyerAddr
                    ? (savedBuyerAddr.full_address ||
                        [
                            savedBuyerAddr.village_locality,
                            savedBuyerAddr.landmark,
                            savedBuyerAddr.district,
                            savedBuyerAddr.state,
                            savedBuyerAddr.pincode ? `PIN: ${savedBuyerAddr.pincode}` : null,
                        ]
                            .filter(Boolean)
                            .join(", "))
                    : null;

                let reqCoords = null;
                if (
                    savedBuyerAddr &&
                    savedBuyerAddr.latitude != null &&
                    savedBuyerAddr.longitude != null &&
                    !isNaN(savedBuyerAddr.latitude) &&
                    !isNaN(savedBuyerAddr.longitude)
                ) {
                    reqCoords = {
                        lat: Number(savedBuyerAddr.latitude),
                        lng: Number(savedBuyerAddr.longitude),
                    };
                } else if (
                    reqItem.latitude != null &&
                    reqItem.longitude != null &&
                    !isNaN(reqItem.latitude) &&
                    !isNaN(reqItem.longitude)
                ) {
                    reqCoords = { lat: Number(reqItem.latitude), lng: Number(reqItem.longitude) };
                } else {
                    reqCoords = await resolveRequirementCoordinates(reqItem);
                }

                let distance_km = null;
                let distance_text = formatDistanceText(null);

                if (callerCoords && reqCoords) {
                    const calculatedDist = calculateHaversineDistance(
                        callerCoords.lat,
                        callerCoords.lng,
                        reqCoords.lat,
                        reqCoords.lng
                    );
                    if (calculatedDist != null && !isNaN(calculatedDist) && calculatedDist >= 0) {
                        distance_km = calculatedDist;
                        distance_text = formatDistanceText(calculatedDist);
                    }
                }

                return {
                    ...reqItem,
                    buyer_delivery_address: buyerFullAddress || reqItem.location || null,
                    buyer_address_tag: savedBuyerAddr?.tag || null,
                    buyer_village: savedBuyerAddr?.village_locality || null,
                    buyer_district: savedBuyerAddr?.district || null,
                    buyer_state: savedBuyerAddr?.state || null,
                    buyer_pincode: savedBuyerAddr?.pincode || null,
                    latitude: reqCoords ? reqCoords.lat : (reqItem.latitude ? Number(reqItem.latitude) : null),
                    longitude: reqCoords ? reqCoords.lng : (reqItem.longitude ? Number(reqItem.longitude) : null),
                    distance_km,
                    distance_text
                };
            })
        );

        res.status(200).json({
            requirements: enrichedRequirements,
            caller_location_configured: Boolean(callerCoords),
            caller_origin: callerOrigin
        });

    } catch (error) {
        console.error("Error in getOpenRequirements:", error);
        res.status(500).json({
            message: "Server error"
        });
    }
};

export const getBuyerProfileById = async (req, res) => {
    try {
        const buyerId = Number(req.params.id);
        if (!Number.isInteger(buyerId) || buyerId <= 0) {
            return res.status(400).json({ message: "Invalid buyer ID" });
        }

        // Strictly restrict lookup to accounts with role = 'buyer'
        const [users] = await db.query(
            `SELECT id, name, email, role, avatar, created_at
             FROM users
             WHERE id = ? AND role = 'buyer'`,
            [buyerId]
        );

        if (!users || users.length === 0) {
            return res.status(404).json({ message: "Buyer not found" });
        }

        const buyer = users[0];
        const isSelf = Number(req.user?.id) === Number(buyer.id) && req.user?.role === "buyer";

        // Fetch public non-sensitive summary of recent completed purchases only
        const [contracts] = await db.query(
            `SELECT crop_name, quantity, unit, created_at
             FROM contracts
             WHERE buyer_id = ? AND status = 'completed'
             ORDER BY created_at DESC
             LIMIT 5`,
            [buyerId]
        );

        const [countRes] = await db.query(
            `SELECT COUNT(*) AS completed_count
             FROM contracts
             WHERE buyer_id = ? AND status = 'completed'`,
            [buyerId]
        );

        const completedCount = Number(countRes[0]?.completed_count || 0);

        const profilePayload = {
            id: buyer.id,
            name: buyer.name,
            role: buyer.role,
            avatar: buyer.avatar || null,
            since: buyer.created_at,
            completedPurchases: completedCount,
            recentPurchases: contracts.map(c => ({
                crop: c.crop_name,
                qty: `${c.quantity} ${c.unit}`,
                date: c.created_at
                    ? new Date(c.created_at).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })
                    : null
            }))
        };

        // Include private email field only when the authenticated buyer requests their own profile
        if (isSelf) {
            profilePayload.email = buyer.email;
            profilePayload.isSelf = true;
        }

        res.status(200).json({ buyer: profilePayload });
    } catch (error) {
        console.error("Failed to fetch buyer profile:", error.message);
        res.status(500).json({ message: "Server error" });
    }
};