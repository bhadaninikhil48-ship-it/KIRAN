import db from "../config/db.js";
import {
    geocodeAddress,
    resolveUserCoordinates,
} from "../services/locationService.js";
import { lookupMsp, convertMspToUnit } from "../services/mspService.js";

export const addProduce = async (req, res) => {
    try {
        const farmerId = req.user.id;

        const {
            crop_name,
            quantity,
            unit,
            expected_price,
            price,
            quality_grade,
            expected_harvest_date,
            available_from,
            location,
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

        const [farmer] = await db.query(
            "SELECT id FROM farmer_profiles WHERE user_id = ?",
            [farmerId]
        );

        if (farmer.length === 0) {
            return res.status(404).json({
                message: "Farmer profile not found"
            });
        }

        const farmerProfileId = farmer[0].id;

        let finalLat = latitude != null && !isNaN(Number(latitude)) ? Number(latitude) : null;
        let finalLng = longitude != null && !isNaN(Number(longitude)) ? Number(longitude) : null;

        // Auto-geocode location if not directly provided
        if ((finalLat == null || finalLng == null) && cleanLocation) {
            const geocoded = await geocodeAddress(cleanLocation);
            if (geocoded) {
                finalLat = geocoded.lat;
                finalLng = geocoded.lng;
            }
        }

        // Fallback to farmer's profile or default address coordinates
        if (finalLat == null || finalLng == null) {
            const farmerCoords = await resolveUserCoordinates(farmerId, "farmer");
            if (farmerCoords) {
                finalLat = farmerCoords.lat;
                finalLng = farmerCoords.lng;
            }
        }

        const priceVal = expected_price != null ? expected_price : (price != null ? price : null);

        // MSP Protection Check
        if (priceVal != null && !isNaN(Number(priceVal))) {
            const numPrice = Number(priceVal);
            const targetUnit = unit || "kg";
            const mspRes = await lookupMsp({ crop: cleanCropName, gradeVariant: quality_grade });
            if (mspRes.found && mspRes.mspPerQuintal != null) {
                const mspQtl = Number(mspRes.mspPerQuintal);
                const isPerKg = (targetUnit === "kg" && numPrice < 100);
                const threshold = isPerKg ? parseFloat((mspQtl / 100).toFixed(2)) : mspQtl;
                const effectiveUnit = isPerKg ? "kg" : "quintal";
                if (numPrice < threshold && req.body.confirm_below_msp !== true) {
                    return res.status(409).json({
                        message: `Your listing price (₹${numPrice}/${effectiveUnit}) is below the official MSP of ₹${threshold}/${effectiveUnit}. Confirmation required to proceed.`,
                        mspWarning: true,
                        mspData: {
                            crop: cleanCropName,
                            farmerPrice: numPrice,
                            officialMsp: threshold,
                            officialMspPerQuintal: mspQtl,
                            unit: effectiveUnit,
                            difference: parseFloat((threshold - numPrice).toFixed(2)),
                            officialCropName: mspRes.officialCropName,
                            gradeVariant: mspRes.gradeVariant,
                            season: mspRes.season,
                            marketingYear: mspRes.marketingYear
                        }
                    });
                }
            }
        }

        const [result] = await db.query(
            `INSERT INTO produce
            (farmer_id, crop_name, quantity, unit, expected_price, quality_grade,
             expected_harvest_date, available_from, location, latitude, longitude)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
                farmerProfileId,
                cleanCropName,
                quantity,
                unit || "kg",
                priceVal,
                quality_grade || null,
                expected_harvest_date || null,
                available_from || null,
                cleanLocation,
                finalLat,
                finalLng
            ]
        );

        res.status(201).json({
            message: "Produce added successfully",
            produceId: result.insertId,
            latitude: finalLat,
            longitude: finalLng
        });

    } catch (error) {
        console.error(error);

        res.status(500).json({
            message: "Server error"
        });
    }
};

export const getMyProduce = async (req, res) => {
    try {
        const userId = req.user.id;

        const [farmer] = await db.query(
            "SELECT id FROM farmer_profiles WHERE user_id = ?",
            [userId]
        );

        if (farmer.length === 0) {
            return res.status(404).json({
                message: "Farmer profile not found"
            });
        }

        const farmerProfileId = farmer[0].id;

        const [produce] = await db.query(
            "SELECT * FROM produce WHERE farmer_id = ? ORDER BY created_at DESC",
            [farmerProfileId]
        );

        res.status(200).json({
            produce
        });

    } catch (error) {
        console.error(error);

        res.status(500).json({
            message: "Server error"
        });
    }
};

export const updateProduce = async (req, res) => {
    try {
        const userId = req.user.id;
        const produceId = req.params.id;

        const {
            crop_name,
            quantity,
            unit,
            expected_price,
            price,
            quality_grade,
            expected_harvest_date,
            available_from,
            location
        } = req.body;

        const [farmer] = await db.query(
            "SELECT id FROM farmer_profiles WHERE user_id = ?",
            [userId]
        );

        if (farmer.length === 0) {
            return res.status(404).json({
                message: "Farmer profile not found"
            });
        }

        const farmerProfileId = farmer[0].id;

        let finalLat = req.body.latitude != null && !isNaN(Number(req.body.latitude)) ? Number(req.body.latitude) : null;
        let finalLng = req.body.longitude != null && !isNaN(Number(req.body.longitude)) ? Number(req.body.longitude) : null;

        if ((finalLat == null || finalLng == null) && location && typeof location === "string" && location.trim()) {
            const geocoded = await geocodeAddress(location.trim());
            if (geocoded) {
                finalLat = geocoded.lat;
                finalLng = geocoded.lng;
            }
        }

        const priceVal = expected_price !== undefined ? expected_price : (price !== undefined ? price : null);

        // Fetch existing produce to compare price change and validate MSP
        const [existingListings] = await db.query(
            "SELECT crop_name, quality_grade, unit, expected_price FROM produce WHERE id = ? AND farmer_id = ?",
            [produceId, farmerProfileId]
        );

        if (existingListings.length === 0) {
            return res.status(404).json({
                message: "Produce not found or access denied"
            });
        }

        const existingProduce = existingListings[0];

        // MSP Protection Check
        if (priceVal != null && !isNaN(Number(priceVal))) {
            const numPrice = Number(priceVal);
            const targetCrop = crop_name || existingProduce.crop_name;
            const targetGrade = quality_grade !== undefined ? quality_grade : existingProduce.quality_grade;
            const targetUnit = unit || existingProduce.unit || "kg";

            const mspRes = await lookupMsp({ crop: targetCrop, gradeVariant: targetGrade });
            if (mspRes.found && mspRes.mspPerQuintal != null) {
                const mspQtl = Number(mspRes.mspPerQuintal);
                const isPerKg = (targetUnit === "kg" && numPrice < 100);
                const threshold = isPerKg ? parseFloat((mspQtl / 100).toFixed(2)) : mspQtl;
                const effectiveUnit = isPerKg ? "kg" : "quintal";
                if (numPrice < threshold && req.body.confirm_below_msp !== true) {
                    return res.status(409).json({
                        message: `Your updated price (₹${numPrice}/${effectiveUnit}) is below the official MSP of ₹${threshold}/${effectiveUnit}. Confirmation required to proceed.`,
                        mspWarning: true,
                        mspData: {
                            crop: targetCrop,
                            farmerPrice: numPrice,
                            officialMsp: threshold,
                            officialMspPerQuintal: mspQtl,
                            unit: effectiveUnit,
                            difference: parseFloat((threshold - numPrice).toFixed(2)),
                            officialCropName: mspRes.officialCropName,
                            gradeVariant: mspRes.gradeVariant,
                            season: mspRes.season,
                            marketingYear: mspRes.marketingYear
                        }
                    });
                }
            }
        }

        const [result] = await db.query(
            `UPDATE produce
             SET crop_name = COALESCE(?, crop_name),
                 quantity = COALESCE(?, quantity),
                 unit = COALESCE(?, unit),
                 expected_price = COALESCE(?, expected_price),
                 quality_grade = ?,
                 expected_harvest_date = ?,
                 available_from = ?,
                 location = ?,
                 latitude = COALESCE(?, latitude),
                 longitude = COALESCE(?, longitude)
             WHERE id = ? AND farmer_id = ?`,
            [
                crop_name,
                quantity,
                unit,
                priceVal,
                quality_grade || null,
                expected_harvest_date || null,
                available_from || null,
                location || null,
                finalLat,
                finalLng,
                produceId,
                farmerProfileId
            ]
        );

        if (result.affectedRows === 0) {
            return res.status(404).json({
                message: "Produce not found or access denied"
            });
        }

        res.status(200).json({
            message: "Produce updated successfully"
        });

    } catch (error) {
        console.error(error);

        res.status(500).json({
            message: "Server error"
        });
    }
};

export const deleteProduce = async (req, res) => {
    try {
        const userId = req.user.id;
        const produceId = req.params.id;

        const [farmer] = await db.query(
            "SELECT id FROM farmer_profiles WHERE user_id = ?",
            [userId]
        );

        if (farmer.length === 0) {
            return res.status(404).json({
                message: "Farmer profile not found"
            });
        }

        const farmerProfileId = farmer[0].id;

        const [result] = await db.query(
            "DELETE FROM produce WHERE id = ? AND farmer_id = ?",
            [produceId, farmerProfileId]
        );

        if (result.affectedRows === 0) {
            return res.status(404).json({
                message: "Produce not found or access denied"
            });
        }

        res.status(200).json({
            message: "Produce deleted successfully"
        });

    } catch (error) {
        console.error(error);

        res.status(500).json({
            message: "Server error"
        });
    }
};

export const getProduceStats = async (req, res) => {
    try {
        const userId = req.user.id;

        const [farmer] = await db.query(
            "SELECT id FROM farmer_profiles WHERE user_id = ?",
            [userId]
        );

        if (farmer.length === 0) {
            return res.status(404).json({
                message: "Farmer profile not found"
            });
        }

        const farmerProfileId = farmer[0].id;

        const [stats] = await db.query(
            `SELECT
                COUNT(*) AS total,
                SUM(status = 'available') AS available,
                SUM(status = 'sold') AS sold
             FROM produce
             WHERE farmer_id = ?`,
            [farmerProfileId]
        );

        res.status(200).json({
            total: stats[0].total,
            available: stats[0].available || 0,
            sold: stats[0].sold || 0
        });

    } catch (error) {
        console.error(error);

        res.status(500).json({
            message: "Server error"
        });
    }
};