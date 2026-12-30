import db from "../config/db.js";
import { lookupMsp, convertMspToUnit } from "../services/mspService.js";
import { getTodayIST, isRequirementExpired } from "../jobs/requirementExpiryJob.js";

export const createOffer = async (req, res) => {
    try {

        const userId = req.user.id;

        const {
            requirement_id,
            offer_price,
            quantity,
            message
        } = req.body;

        if (!requirement_id || !offer_price || !quantity) {
            return res.status(400).json({
                message: "Requirement, offer price and quantity are required"
            });
        }

        // Get farmer profile
        const [farmerRows] = await db.query(
            `SELECT id
             FROM farmer_profiles
             WHERE user_id = ?`,
            [userId]
        );

        if (farmerRows.length === 0) {
            return res.status(404).json({
                message: "Farmer profile not found"
            });
        }

        const farmerId = farmerRows[0].id;

        // Check buyer requirement
        const [requirements] = await db.query(
            `SELECT id, status, crop_name, quality_grade, unit,
                    DATE_FORMAT(required_by, '%Y-%m-%d') AS required_by
             FROM buyer_requirements
             WHERE id = ?`,
            [requirement_id]
        );

        if (requirements.length === 0) {
            return res.status(404).json({
                message: "Buyer requirement not found"
            });
        }

        if (requirements[0].status !== "open") {
            return res.status(400).json({
                message: "This buyer requirement is no longer open"
            });
        }

        const todayIST = getTodayIST();
        if (isRequirementExpired(requirements[0].required_by, todayIST)) {
            return res.status(400).json({
                message: `This buyer requirement has expired (Required Until: ${requirements[0].required_by}). New offers cannot be submitted.`
            });
        }

        const reqCrop = requirements[0].crop_name;
        const reqGrade = requirements[0].quality_grade;
        const reqUnit = requirements[0].unit || "quintal";

        // MSP Protection Check when Farmer makes initial offer to buyer requirement
        if (offer_price != null && !isNaN(Number(offer_price))) {
            const numOfferPrice = Number(offer_price);
            const mspRes = await lookupMsp({ crop: reqCrop, gradeVariant: reqGrade });
            if (mspRes.found && mspRes.mspPerQuintal != null) {
                const mspQtl = Number(mspRes.mspPerQuintal);
                const isPerKg = (reqUnit === "kg" && numOfferPrice < 100);
                const threshold = isPerKg ? parseFloat((mspQtl / 100).toFixed(2)) : mspQtl;
                const effectiveUnit = isPerKg ? "kg" : "quintal";
                if (numOfferPrice < threshold && req.body.confirm_below_msp !== true) {
                    return res.status(409).json({
                        message: `Your offer price (₹${numOfferPrice}/${effectiveUnit}) is below the official MSP of ₹${threshold}/${effectiveUnit}. Confirmation required to proceed.`,
                        mspWarning: true,
                        mspData: {
                            crop: reqCrop,
                            farmerPrice: numOfferPrice,
                            officialMsp: threshold,
                            officialMspPerQuintal: mspQtl,
                            unit: effectiveUnit,
                            difference: parseFloat((threshold - numOfferPrice).toFixed(2)),
                            officialCropName: mspRes.officialCropName,
                            gradeVariant: mspRes.gradeVariant,
                            season: mspRes.season,
                            marketingYear: mspRes.marketingYear
                        }
                    });
                }
            }
        }

        // Create offer
        const [result] = await db.query(
            `INSERT INTO offers
            (
                requirement_id,
                farmer_id,
                offer_price,
                quantity,
                message
            )
            VALUES (?, ?, ?, ?, ?)`,
            [
                requirement_id,
                farmerId,
                offer_price,
                quantity,
                message || null
            ]
        );

        res.status(201).json({
            message: "Offer created successfully",
            offerId: result.insertId
        });

    } catch (error) {

        console.error(error);

        res.status(500).json({
            message: "Server error"
        });
    }
};

export const getBuyerOffers = async (req, res) => {
    try {
        const buyerId = req.user.id;

        const [offers] = await db.query(
            `SELECT
                offers.id,
                offers.requirement_id,
                offers.seller_type,
                offers.farmer_id,
                offers.fpo_id,
                offers.fpo_lot_id,
                offers.offer_price,
                offers.quantity,
                offers.message,
                offers.status,
                offers.created_at,
                buyer_requirements.crop_name,
                buyer_requirements.unit,
                buyer_requirements.quality_grade,
                buyer_requirements.max_price,
                buyer_requirements.location,
                buyer_requirements.required_by,
                COALESCE(farmer_users.name, fpo_profiles.fpo_name, 'Unknown Seller') AS farmer_name,
                COALESCE(farmer_users.name, fpo_profiles.fpo_name, 'Unknown Seller') AS seller_name,
                farmer_profiles.phone AS farmer_phone,
                farmer_profiles.user_id AS farmer_user_id,
                fpo_profiles.fpo_name,
                fpo_lots.lot_number,

                contracts.id AS contract_id,
                contracts.stage AS contract_stage,
                contracts.status AS contract_status,
                contracts.total_amount AS contract_total_amount,

                (SELECT COUNT(*) FROM offer_negotiations WHERE offer_id = offers.id) AS negotiation_count,
                (SELECT sender_role FROM offer_negotiations WHERE offer_id = offers.id ORDER BY created_at DESC, id DESC LIMIT 1) AS latest_sender_role,
                (SELECT price FROM offer_negotiations WHERE offer_id = offers.id ORDER BY created_at DESC, id DESC LIMIT 1) AS latest_counter_price,
                (SELECT quantity FROM offer_negotiations WHERE offer_id = offers.id ORDER BY created_at DESC, id DESC LIMIT 1) AS latest_counter_quantity,
                (SELECT message FROM offer_negotiations WHERE offer_id = offers.id ORDER BY created_at DESC, id DESC LIMIT 1) AS latest_counter_message,
                (SELECT created_at FROM offer_negotiations WHERE offer_id = offers.id ORDER BY created_at DESC, id DESC LIMIT 1) AS latest_counter_date

             FROM offers
             INNER JOIN buyer_requirements
                ON offers.requirement_id = buyer_requirements.id
             LEFT JOIN farmer_profiles
                ON offers.farmer_id = farmer_profiles.id
             LEFT JOIN users farmer_users
                ON farmer_profiles.user_id = farmer_users.id
             LEFT JOIN fpo_profiles
                ON offers.fpo_id = fpo_profiles.id
             LEFT JOIN fpo_lots
                ON offers.fpo_lot_id = fpo_lots.id
             LEFT JOIN contracts
                ON contracts.offer_id = offers.id
             WHERE buyer_requirements.buyer_id = ?
             ORDER BY offers.created_at DESC`,
            [buyerId]
        );

        res.status(200).json({
            offers
        });

    } catch (error) {
        console.error("Error in getBuyerOffers:", error);
        res.status(500).json({
            message: "Server error"
        });
    }
};

export const updateOfferStatus = async (req, res) => {
    const connection = await db.getConnection();

    try {
        const userId = req.user.id;
        const userRole = req.user.role;
        const { id } = req.params;
        const { status } = req.body;

        if (!["accepted", "rejected", "cancelled"].includes(status)) {
            return res.status(400).json({
                message: "Invalid offer status. Allowed: accepted, rejected, cancelled"
            });
        }

        await connection.beginTransaction();

        // 1. Lock the offer, buyer requirement, and seller details
        const [offers] = await connection.query(
            `SELECT
                offers.id,
                offers.status,
                offers.offer_price,
                offers.quantity,
                offers.farmer_id,
                offers.fpo_id,
                offers.fpo_lot_id,
                offers.seller_type,
                buyer_requirements.id AS requirement_id,
                buyer_requirements.buyer_id,
                buyer_requirements.crop_name,
                buyer_requirements.unit,
                buyer_requirements.quality_grade,
                buyer_requirements.location,
                DATE_FORMAT(buyer_requirements.required_by, '%Y-%m-%d') AS required_by,
                buyer_requirements.status AS requirement_status,
                farmer_profiles.user_id AS farmer_user_id,
                fpo_profiles.user_id AS fpo_user_id
             FROM offers
             INNER JOIN buyer_requirements
                ON offers.requirement_id = buyer_requirements.id
             LEFT JOIN farmer_profiles
                ON offers.farmer_id = farmer_profiles.id
             LEFT JOIN fpo_profiles
                ON offers.fpo_id = fpo_profiles.id
             WHERE offers.id = ?
             FOR UPDATE`,
            [id]
        );

        if (offers.length === 0) {
            await connection.rollback();
            return res.status(404).json({
                message: "Offer not found"
            });
        }

        const offer = offers[0];

        // 2. Verify caller ownership (must be buyer or seller)
        const isBuyer = offer.buyer_id === userId;
        const isFarmer = offer.seller_type === "farmer" && offer.farmer_user_id === userId;
        const isFpo = offer.seller_type === "fpo" && offer.fpo_user_id === userId;

        if (!isBuyer && !isFarmer && !isFpo) {
            await connection.rollback();
            return res.status(403).json({
                message: "Unauthorized: You do not have permission to modify this offer"
            });
        }

        // 3. Verify offer is still pending
        if (offer.status !== "pending") {
            await connection.rollback();
            return res.status(400).json({
                message: `This offer is already ${offer.status}`
            });
        }

        // 4. Retrieve latest negotiation to inspect turn-taking and final terms
        const [negotiations] = await connection.query(
            `SELECT sender_role, price, quantity, message
             FROM offer_negotiations
             WHERE offer_id = ?
             ORDER BY created_at DESC, id DESC
             LIMIT 1`,
            [offer.id]
        );

        // If no negotiations, initial sender was seller ('farmer')
        const latestSender = negotiations.length > 0 ? negotiations[0].sender_role : "farmer";

        // Handle CANCELLATION
        if (status === "cancelled") {
            await connection.query(
                `UPDATE offers
                 SET status = 'cancelled'
                 WHERE id = ?`,
                [id]
            );

            await connection.commit();
            return res.status(200).json({
                message: "Offer cancelled successfully",
                contractCreated: false
            });
        }

        // Handle REJECTION
        if (status === "rejected") {
            await connection.query(
                `UPDATE offers
                 SET status = 'rejected'
                 WHERE id = ?`,
                [id]
            );

            await connection.commit();
            return res.status(200).json({
                message: "Offer rejected successfully",
                contractCreated: false
            });
        }

        // Handle ACCEPTANCE / CONFIRM DEAL
        if (offer.requirement_status === "cancelled") {
            await connection.rollback();
            return res.status(400).json({
                message: "Cannot accept offer: associated buyer requirement is cancelled or expired."
            });
        }

        if (isRequirementExpired(offer.required_by, getTodayIST())) {
            await connection.rollback();
            return res.status(400).json({
                message: `Cannot accept offer: buyer requirement expired on ${offer.required_by}.`
            });
        }

        // Turn-taking check: Caller must NOT be the one who submitted the latest counter/offer
        if (isBuyer && latestSender === "buyer") {
            await connection.rollback();
            return res.status(400).json({
                message: "Cannot accept your own counter-offer. Awaiting seller's response."
            });
        }

        if ((isFarmer || isFpo) && (latestSender === "farmer" || latestSender === "fpo")) {
            await connection.rollback();
            return res.status(400).json({
                message: "Cannot accept your own offer. Awaiting buyer's response."
            });
        }

        // Duplicate contract protection: Check if contract already exists
        const [existingContracts] = await connection.query(
            `SELECT id FROM contracts WHERE offer_id = ? FOR UPDATE`,
            [offer.id]
        );
        if (existingContracts.length > 0) {
            await connection.rollback();
            return res.status(400).json({
                message: "Contract already exists for this offer"
            });
        }

        // Final negotiated terms
        let finalPrice = Number(offer.offer_price);
        let finalQuantity = Number(offer.quantity);

        if (negotiations.length > 0) {
            finalPrice = Number(negotiations[0].price);
            finalQuantity = Number(negotiations[0].quantity);
        }

        // Validate final terms
        if (isNaN(finalPrice) || finalPrice <= 0 || isNaN(finalQuantity) || finalQuantity <= 0) {
            await connection.rollback();
            return res.status(400).json({
                message: "Invalid contract price or quantity"
            });
        }

        const totalAmount = Number((finalQuantity * finalPrice).toFixed(2));

        // MSP Protection Check when Farmer / FPO accepts deal (Actions #1 & #3)
        if (isFarmer || isFpo) {
            const mspRes = await lookupMsp({ crop: offer.crop_name, gradeVariant: offer.quality_grade });
            if (mspRes.found && mspRes.mspPerQuintal != null) {
                const targetUnit = offer.unit || "quintal";
                const mspQtl = Number(mspRes.mspPerQuintal);
                const isPerKg = (targetUnit === "kg" && finalPrice < 100);
                const threshold = isPerKg ? parseFloat((mspQtl / 100).toFixed(2)) : mspQtl;
                const effectiveUnit = isPerKg ? "kg" : "quintal";
                if (finalPrice < threshold && req.body.confirm_below_msp !== true) {
                    await connection.rollback();
                    return res.status(409).json({
                        message: `The agreed deal price (₹${finalPrice}/${effectiveUnit}) is below the official MSP of ₹${threshold}/${effectiveUnit}. Farmer confirmation required to proceed.`,
                        mspWarning: true,
                        mspData: {
                            crop: offer.crop_name,
                            farmerPrice: finalPrice,
                            officialMsp: threshold,
                            officialMspPerQuintal: mspQtl,
                            unit: effectiveUnit,
                            difference: parseFloat((threshold - finalPrice).toFixed(2)),
                            officialCropName: mspRes.officialCropName,
                            gradeVariant: mspRes.gradeVariant,
                            season: mspRes.season,
                            marketingYear: mspRes.marketingYear
                        }
                    });
                }
            }
        }

        // Polymorphic contract creation (FPO vs Farmer)
        if (offer.seller_type === "fpo") {
            if (!offer.fpo_id || !offer.fpo_lot_id) {
                await connection.rollback();
                return res.status(400).json({
                    message: "Invalid FPO offer: Missing FPO or lot information"
                });
            }

            // Lock and inspect the linked FPO lot
            const [lots] = await connection.query(
                `SELECT id, fpo_id, status, total_quantity
                 FROM fpo_lots
                 WHERE id = ? AND fpo_id = ?
                 FOR UPDATE`,
                [offer.fpo_lot_id, offer.fpo_id]
            );

            if (lots.length === 0) {
                await connection.rollback();
                return res.status(400).json({
                    message: "Linked FPO lot not found or does not belong to this FPO"
                });
            }

            const lot = lots[0];

            if (lot.status !== "offered" && lot.status !== "aggregated") {
                await connection.rollback();
                return res.status(400).json({
                    message: `Cannot contract lot: Lot status is '${lot.status}', expected 'offered' or 'aggregated'`
                });
            }

            if (finalQuantity > Number(lot.total_quantity)) {
                await connection.rollback();
                return res.status(400).json({
                    message: `Agreed quantity (${finalQuantity}) exceeds lot total quantity (${lot.total_quantity})`
                });
            }

            // Insert FPO contract
            const [contractResult] = await connection.query(
                `INSERT INTO contracts (
                    offer_id,
                    requirement_id,
                    farmer_id,
                    fpo_id,
                    fpo_lot_id,
                    seller_type,
                    buyer_id,
                    crop_name,
                    quantity,
                    unit,
                    agreed_price,
                    total_amount,
                    quality_grade,
                    delivery_location,
                    required_by,
                    status,
                    stage
                )
                VALUES (?, ?, NULL, ?, ?, 'fpo', ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', 'order_confirmed')`,
                [
                    offer.id,
                    offer.requirement_id,
                    offer.fpo_id,
                    offer.fpo_lot_id,
                    offer.buyer_id,
                    offer.crop_name,
                    finalQuantity,
                    offer.unit,
                    finalPrice,
                    totalAmount,
                    offer.quality_grade,
                    offer.location,
                    offer.required_by
                ]
            );

            // Update FPO lot status atomically
            await connection.query(
                `UPDATE fpo_lots
                 SET status = 'contracted'
                 WHERE id = ?`,
                [lot.id]
            );

            // Update offer status
            await connection.query(
                `UPDATE offers
                 SET status = 'accepted'
                 WHERE id = ?`,
                [id]
            );

            await connection.commit();

            return res.status(200).json({
                message: "Deal confirmed and contract created successfully",
                contractCreated: true,
                contractId: contractResult.insertId
            });

        } else {
            // Farmer contract (fpo_id and fpo_lot_id are NULL)
            const [contractResult] = await connection.query(
                `INSERT INTO contracts (
                    offer_id,
                    requirement_id,
                    farmer_id,
                    fpo_id,
                    fpo_lot_id,
                    seller_type,
                    buyer_id,
                    crop_name,
                    quantity,
                    unit,
                    agreed_price,
                    total_amount,
                    quality_grade,
                    delivery_location,
                    required_by,
                    status,
                    stage
                )
                VALUES (?, ?, ?, NULL, NULL, 'farmer', ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', 'order_confirmed')`,
                [
                    offer.id,
                    offer.requirement_id,
                    offer.farmer_id,
                    offer.buyer_id,
                    offer.crop_name,
                    finalQuantity,
                    offer.unit,
                    finalPrice,
                    totalAmount,
                    offer.quality_grade,
                    offer.location,
                    offer.required_by
                ]
            );

            // Update offer status
            await connection.query(
                `UPDATE offers
                 SET status = 'accepted'
                 WHERE id = ?`,
                [id]
            );

            await connection.commit();

            return res.status(200).json({
                message: "Deal confirmed and contract created successfully",
                contractCreated: true,
                contractId: contractResult.insertId
            });
        }
    } catch (error) {
        try {
            await connection.rollback();
        } catch (rbErr) {
            // connection already closed or rolled back
        }
        console.error("Error in updateOfferStatus:", error);
        res.status(500).json({
            message: "Server error"
        });
    } finally {
        connection.release();
    }
};

export const getMyOffers = async (req, res) => {
    try {
        const userId = req.user.id;

        // Get farmer profile
        const [farmerRows] = await db.query(
            `SELECT id
             FROM farmer_profiles
             WHERE user_id = ?`,
            [userId]
        );

        if (farmerRows.length === 0) {
            return res.status(404).json({
                message: "Farmer profile not found"
            });
        }

        const farmerId = farmerRows[0].id;

        // Get farmer's offers
        const [offers] = await db.query(
            `SELECT
                offers.id,
                offers.requirement_id,
                offers.offer_price,
                offers.quantity,
                offers.message,
                offers.status,
                offers.created_at,

                buyer_requirements.crop_name,
                buyer_requirements.unit,
                buyer_requirements.quality_grade,
                buyer_requirements.max_price,
                buyer_requirements.location,
                buyer_requirements.required_by,
                buyer_requirements.buyer_id,

                users.name AS buyer_name,

                contracts.id AS contract_id,
                contracts.stage AS contract_stage,
                contracts.status AS contract_status,
                contracts.total_amount AS contract_total_amount,

                (SELECT COUNT(*) FROM offer_negotiations WHERE offer_id = offers.id) AS negotiation_count,
                (SELECT sender_role FROM offer_negotiations WHERE offer_id = offers.id ORDER BY created_at DESC, id DESC LIMIT 1) AS latest_sender_role,
                (SELECT price FROM offer_negotiations WHERE offer_id = offers.id ORDER BY created_at DESC, id DESC LIMIT 1) AS latest_counter_price,
                (SELECT quantity FROM offer_negotiations WHERE offer_id = offers.id ORDER BY created_at DESC, id DESC LIMIT 1) AS latest_counter_quantity,
                (SELECT message FROM offer_negotiations WHERE offer_id = offers.id ORDER BY created_at DESC, id DESC LIMIT 1) AS latest_counter_message,
                (SELECT created_at FROM offer_negotiations WHERE offer_id = offers.id ORDER BY created_at DESC, id DESC LIMIT 1) AS latest_counter_date

             FROM offers

             INNER JOIN buyer_requirements
                ON offers.requirement_id = buyer_requirements.id

             INNER JOIN users
                ON buyer_requirements.buyer_id = users.id

             LEFT JOIN contracts
                ON contracts.offer_id = offers.id

             WHERE offers.farmer_id = ?

             ORDER BY offers.created_at DESC`,
            [farmerId]
        );

        res.status(200).json({
            offers
        });

    } catch (error) {
        console.error(error);

        res.status(500).json({
            message: "Server error"
        });
    }
};