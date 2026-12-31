import db from "../config/db.js";
import { lookupMsp, convertMspToUnit } from "../services/mspService.js";
import { getTodayIST, isRequirementExpired } from "../jobs/requirementExpiryJob.js";

const UNIT_TO_KG = {
    kg: 1,
    quintal: 100,
    tonne: 1000,
    tonnes: 1000,
};

function toKg(qty, unit) {
    const factor = UNIT_TO_KG[String(unit || "kg").trim().toLowerCase()];
    if (!factor) return null;
    const num = Number(qty);
    return Number.isFinite(num) ? num * factor : null;
}

function fromKg(kg, unit) {
    const factor = UNIT_TO_KG[String(unit || "kg").trim().toLowerCase()];
    if (!factor) return null;
    const num = Number(kg);
    return Number.isFinite(num) ? num / factor : null;
}

export const createOffer = async (req, res) => {
    try {

        const userId = req.user.id;

        const {
            requirement_id,
            produce_id,
            offer_price,
            quantity,
            message
        } = req.body || {};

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

        // Optional explicit produce_id: validate ownership, availability, and crop match server-side
        let validatedProduceId = null;
        if (produce_id !== undefined && produce_id !== null && produce_id !== "") {
            const parsedProduceId = Number(produce_id);
            if (!Number.isInteger(parsedProduceId) || parsedProduceId <= 0) {
                return res.status(400).json({
                    message: "Invalid produce_id"
                });
            }

            const [produceRows] = await db.query(
                `SELECT id, farmer_id, crop_name, status
                 FROM produce
                 WHERE id = ?`,
                [parsedProduceId]
            );

            if (produceRows.length === 0) {
                return res.status(404).json({
                    message: "Produce listing not found"
                });
            }

            const prod = produceRows[0];
            if (Number(prod.farmer_id) !== Number(farmerId)) {
                return res.status(403).json({
                    message: "Unauthorized: Produce listing does not belong to you"
                });
            }

            if (prod.status !== "available") {
                return res.status(400).json({
                    message: `Produce listing is not available (current status: ${prod.status})`
                });
            }

            if (String(prod.crop_name || "").trim().toLowerCase() !== String(reqCrop || "").trim().toLowerCase()) {
                return res.status(400).json({
                    message: "Selected produce crop does not match the buyer requirement crop"
                });
            }

            validatedProduceId = prod.id;
        }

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
                produce_id,
                offer_price,
                quantity,
                message
            )
            VALUES (?, ?, ?, ?, ?, ?)`,
            [
                requirement_id,
                farmerId,
                validatedProduceId,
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

/**
 * Buyer-initiated offer on a farmer's available produce listing.
 * POST /api/offers/buyer
 * Never creates a binding contract; inserts a 'pending' offer with an initial
 * buyer negotiation entry so the farmer receives it and must accept/reject explicitly.
 */
export const createBuyerOffer = async (req, res) => {
    const connection = await db.getConnection();

    try {
        const buyerId = req.user.id;
        const {
            produce_id,
            listing_id,
            quantity,
            offer_price,
            price_per_quintal,
            delivery_location,
            delivery_destination,
            required_by,
            required_by_date,
            message,
        } = req.body || {};

        const rawProduceId = produce_id ?? listing_id;
        const parsedProduceId = Number(rawProduceId);
        if (!Number.isInteger(parsedProduceId) || parsedProduceId <= 0) {
            return res.status(400).json({
                message: "A valid produce listing ID (produce_id) is required."
            });
        }

        const rawPrice = offer_price ?? price_per_quintal;
        const offeredPrice = Number(rawPrice);
        const offeredQty = Number(quantity);

        if (!Number.isFinite(offeredQty) || offeredQty <= 0) {
            return res.status(400).json({
                message: "Please enter a valid positive offer quantity."
            });
        }

        if (!Number.isFinite(offeredPrice) || offeredPrice <= 0) {
            return res.status(400).json({
                message: "Please enter a valid positive offer price."
            });
        }

        const finalDeliveryLocation = String(
            delivery_destination || delivery_location || ""
        ).trim();
        if (!finalDeliveryLocation) {
            return res.status(400).json({
                message: "Delivery destination warehouse/facility is required."
            });
        }

        const todayIST = getTodayIST();
        const rawRequiredBy = required_by_date || required_by || null;
        let finalRequiredBy = null;
        if (rawRequiredBy) {
            const m = String(rawRequiredBy).trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
            if (!m) {
                return res.status(400).json({
                    message: "Invalid required_by date format. Use YYYY-MM-DD."
                });
            }
            finalRequiredBy = `${m[1]}-${m[2]}-${m[3]}`;
            if (finalRequiredBy < todayIST) {
                return res.status(400).json({
                    message: "Required By date cannot be earlier than today (IST)."
                });
            }
        } else {
            const [y, mo, d] = todayIST.split("-").map(Number);
            finalRequiredBy = new Date(Date.UTC(y, mo - 1, d + 7))
                .toISOString()
                .slice(0, 10);
        }

        await connection.beginTransaction();

        // 1. Lock & verify the farmer's produce listing
        const [produceRows] = await connection.query(
            `SELECT p.id, p.farmer_id, p.crop_name, p.quantity, p.unit, p.quality_grade, p.status,
                    DATE_FORMAT(p.expected_harvest_date, '%Y-%m-%d') AS expected_harvest_date,
                    fp.user_id AS farmer_user_id
             FROM produce p
             INNER JOIN farmer_profiles fp ON fp.id = p.farmer_id
             WHERE p.id = ?
             FOR UPDATE`,
            [parsedProduceId]
        );

        if (produceRows.length === 0) {
            await connection.rollback();
            return res.status(404).json({
                message: "Produce listing not found."
            });
        }

        const prod = produceRows[0];

        if (Number(prod.farmer_user_id) === Number(buyerId)) {
            await connection.rollback();
            return res.status(400).json({
                message: "You cannot send an offer to your own listing."
            });
        }

        if (prod.status !== "available") {
            await connection.rollback();
            return res.status(400).json({
                message: `This produce listing is no longer available (status: ${prod.status}).`
            });
        }

        // Enforce 30-day IST harvest-date eligibility rule
        const [ty, tm, td] = todayIST.split("-").map(Number);
        const harvestCutoff = new Date(Date.UTC(ty, tm - 1, td - 30))
            .toISOString()
            .slice(0, 10);
        if (!prod.expected_harvest_date || prod.expected_harvest_date < harvestCutoff) {
            await connection.rollback();
            return res.status(400).json({
                message: "This produce listing is no longer eligible (harvest date missing or older than 30 days)."
            });
        }

        // Check unallocated stock (subtract non-cancelled FPO lot allocations)
        const prodKg = toKg(prod.quantity, prod.unit);
        const reqKg = toKg(offeredQty, prod.unit);
        if (prodKg == null || reqKg == null) {
            await connection.rollback();
            return res.status(400).json({
                message: "Unsupported unit on produce listing."
            });
        }

        const [allocRows] = await connection.query(
            `SELECT fli.quantity_contributed, fli.unit
             FROM fpo_lot_items fli
             INNER JOIN fpo_lots fl ON fl.id = fli.lot_id
             WHERE fli.produce_id = ? AND fl.status != 'cancelled'`,
            [prod.id]
        );
        let allocatedKg = 0;
        for (const a of allocRows) {
            const aKg = toKg(a.quantity_contributed, a.unit);
            if (aKg != null) allocatedKg += aKg;
        }
        const availableKg = Math.max(0, prodKg - allocatedKg);
        if (reqKg > availableKg + 1e-6) {
            const availQty = fromKg(availableKg, prod.unit);
            await connection.rollback();
            return res.status(400).json({
                message: `Requested quantity (${offeredQty} ${prod.unit}) exceeds available stock (${Number(availQty.toFixed(2))} ${prod.unit}).`
            });
        }

        // 2. Prevent duplicate pending offer from same buyer on the same produce listing
        const [dupPending] = await connection.query(
            `SELECT o.id
             FROM offers o
             INNER JOIN buyer_requirements br ON br.id = o.requirement_id
             WHERE br.buyer_id = ?
               AND o.produce_id = ?
               AND o.status = 'pending'
             LIMIT 1`,
            [buyerId, prod.id]
        );
        if (dupPending.length > 0) {
            await connection.rollback();
            return res.status(409).json({
                message: "You already have a pending offer for this produce listing. Manage it from My Offers."
            });
        }

        // 3. Create a scoped buyer_requirement row so existing FK/lifecycle queries work cleanly
        const noteText =
            (message && String(message).trim()) ||
            `Direct buyer offer on Produce Lot #${prod.id}`;
        const [reqInsert] = await connection.query(
            `INSERT INTO buyer_requirements
             (buyer_id, crop_name, quantity, unit, quality_grade, max_price, required_by, location, notes, status)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'open')`,
            [
                buyerId,
                prod.crop_name,
                offeredQty,
                prod.unit || "quintal",
                prod.quality_grade || "Grade A",
                offeredPrice,
                finalRequiredBy,
                finalDeliveryLocation,
                noteText,
            ]
        );
        const requirementId = reqInsert.insertId;

        // 4. Insert pending offer linked directly to produce_id
        const [offerInsert] = await connection.query(
            `INSERT INTO offers
             (requirement_id, farmer_id, produce_id, seller_type, offer_price, quantity, message, status)
             VALUES (?, ?, ?, 'farmer', ?, ?, ?, 'pending')`,
            [
                requirementId,
                prod.farmer_id,
                prod.id,
                offeredPrice,
                offeredQty,
                noteText,
            ]
        );
        const offerId = offerInsert.insertId;

        // 5. Record initial buyer proposal in offer_negotiations so:
        //    - Farmer sees it under "Received from Buyer" and can Accept/Reject immediately
        //    - Buyer sees it under "Sent by You" (Pending Seller Approval) and cannot self-accept
        await connection.query(
            `INSERT INTO offer_negotiations
             (offer_id, sender_id, sender_role, price, quantity, message)
             VALUES (?, ?, 'buyer', ?, ?, ?)`,
            [offerId, buyerId, offeredPrice, offeredQty, noteText]
        );

        await connection.commit();

        return res.status(201).json({
            message: "Offer sent to farmer successfully",
            offerId,
            requirementId,
            produceId: prod.id,
            status: "pending",
            total_amount: Number((offeredQty * offeredPrice).toFixed(2)),
        });
    } catch (error) {
        try {
            await connection.rollback();
        } catch {
            // ignore rollback error
        }
        console.error("Error in createBuyerOffer:", error);
        return res.status(500).json({
            message: "Server error while sending offer"
        });
    } finally {
        connection.release();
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
                offers.produce_id,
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
                COALESCE(farmer_users.avatar, fpo_users.avatar) AS seller_avatar,
                farmer_users.avatar AS farmer_avatar,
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
             LEFT JOIN users fpo_users
                ON fpo_profiles.user_id = fpo_users.id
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
        const { status, produce_id: requestedProduceId } = req.body || {};

        const offerId = Number(id);
        if (!Number.isInteger(offerId) || offerId <= 0) {
            return res.status(400).json({
                message: "Invalid offer ID"
            });
        }

        if (!["accepted", "rejected", "cancelled"].includes(status)) {
            return res.status(400).json({
                message: "Invalid offer status. Allowed: accepted, rejected, cancelled"
            });
        }

        await connection.beginTransaction();

        // 1. Lock the offer row first (consistent ascending lock order prevents deadlocks)
        const [offerRows] = await connection.query(
            `SELECT id, status, offer_price, quantity, requirement_id, farmer_id, produce_id, fpo_id, fpo_lot_id, seller_type
             FROM offers
             WHERE id = ?
             FOR UPDATE`,
            [offerId]
        );

        if (offerRows.length === 0) {
            await connection.rollback();
            return res.status(404).json({
                message: "Offer not found"
            });
        }

        const rawOffer = offerRows[0];

        const [reqRows] = await connection.query(
            `SELECT id AS requirement_id, buyer_id, crop_name, unit, quality_grade, location,
                    DATE_FORMAT(required_by, '%Y-%m-%d') AS required_by,
                    status AS requirement_status
             FROM buyer_requirements
             WHERE id = ?
             FOR UPDATE`,
            [rawOffer.requirement_id]
        );

        if (reqRows.length === 0) {
            await connection.rollback();
            return res.status(404).json({
                message: "Associated buyer requirement not found"
            });
        }

        let farmerUserId = null;
        if (rawOffer.farmer_id) {
            const [fpRows] = await connection.query(
                `SELECT user_id FROM farmer_profiles WHERE id = ?`,
                [rawOffer.farmer_id]
            );
            farmerUserId = fpRows[0]?.user_id ?? null;
        }

        let fpoUserId = null;
        if (rawOffer.fpo_id) {
            const [fpoRows] = await connection.query(
                `SELECT user_id FROM fpo_profiles WHERE id = ?`,
                [rawOffer.fpo_id]
            );
            fpoUserId = fpoRows[0]?.user_id ?? null;
        }

        const offer = {
            ...rawOffer,
            ...reqRows[0],
            farmer_user_id: farmerUserId,
            fpo_user_id: fpoUserId,
        };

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

            // Update offer status conditionally
            const [offerUpdate] = await connection.query(
                `UPDATE offers
                 SET status = 'accepted'
                 WHERE id = ? AND status = 'pending'`,
                [offer.id]
            );
            if (offerUpdate.affectedRows !== 1) {
                throw new Error("Offer status changed concurrently during acceptance.");
            }

            await connection.commit();

            return res.status(200).json({
                message: "Deal confirmed and contract created successfully",
                contractCreated: true,
                contractId: contractResult.insertId
            });

        } else {
            // Farmer contract: MUST link to a valid, owned, available produce row and deduct stock atomically
            if (!offer.farmer_id) {
                await connection.rollback();
                return res.status(400).json({
                    message: "Invalid farmer offer: missing farmer identity"
                });
            }

            const requiredKg = toKg(finalQuantity, offer.unit);
            if (requiredKg == null || requiredKg <= 0) {
                await connection.rollback();
                return res.status(400).json({
                    message: `Invalid offer quantity or unsupported unit '${offer.unit}'`
                });
            }

            // Priority: trusted offer.produce_id -> validated req.body.produce_id -> deterministic locked match
            let targetProduceId = null;
            if (offer.produce_id != null) {
                if (requestedProduceId !== undefined && requestedProduceId !== null && requestedProduceId !== "") {
                    const reqProdIdNum = Number(requestedProduceId);
                    if (!Number.isInteger(reqProdIdNum) || reqProdIdNum !== Number(offer.produce_id)) {
                        await connection.rollback();
                        return res.status(400).json({
                            message: "Provided produce_id does not match the produce listing linked to this offer"
                        });
                    }
                }
                targetProduceId = Number(offer.produce_id);
            } else if (requestedProduceId !== undefined && requestedProduceId !== null && requestedProduceId !== "") {
                const reqProdIdNum = Number(requestedProduceId);
                if (!Number.isInteger(reqProdIdNum) || reqProdIdNum <= 0) {
                    await connection.rollback();
                    return res.status(400).json({
                        message: "Invalid produce_id"
                    });
                }
                targetProduceId = reqProdIdNum;
            }

            let candidateRows = [];
            if (targetProduceId != null) {
                const [rows] = await connection.query(
                    `SELECT id, farmer_id, crop_name, quantity, unit, quality_grade, status
                     FROM produce
                     WHERE id = ?
                     FOR UPDATE`,
                    [targetProduceId]
                );

                if (rows.length === 0) {
                    await connection.rollback();
                    return res.status(404).json({
                        message: "Linked produce listing not found or has been deleted"
                    });
                }

                const prod = rows[0];
                if (Number(prod.farmer_id) !== Number(offer.farmer_id)) {
                    await connection.rollback();
                    return res.status(403).json({
                        message: "Unauthorized: Produce listing belongs to another farmer"
                    });
                }

                if (prod.status !== "available") {
                    await connection.rollback();
                    return res.status(400).json({
                        message: `Produce listing is no longer available (current status: ${prod.status})`
                    });
                }

                if (String(prod.crop_name || "").trim().toLowerCase() !== String(offer.crop_name || "").trim().toLowerCase()) {
                    await connection.rollback();
                    return res.status(400).json({
                        message: "Produce crop does not match the offer crop"
                    });
                }

                candidateRows = rows;
            } else {
                // Legacy pending offer without offers.produce_id: lock all matching farmer produce rows in ascending id order
                const [rows] = await connection.query(
                    `SELECT id, farmer_id, crop_name, quantity, unit, quality_grade, status
                     FROM produce
                     WHERE farmer_id = ?
                       AND LOWER(TRIM(crop_name)) = LOWER(TRIM(?))
                       AND status = 'available'
                     ORDER BY id ASC
                     FOR UPDATE`,
                    [offer.farmer_id, offer.crop_name]
                );
                candidateRows = rows;
            }

            if (candidateRows.length === 0) {
                await connection.rollback();
                return res.status(400).json({
                    message: `No available '${offer.crop_name}' produce listing found for this farmer. Please list produce stock before accepting.`
                });
            }

            // Compute unallocated stock per candidate (subtract non-cancelled FPO lot allocations with unit conversion)
            const targetGradeNorm = String(offer.quality_grade || "").trim().toLowerCase();
            const scoredCandidates = [];

            for (const prod of candidateRows) {
                const prodTotalKg = toKg(prod.quantity, prod.unit);
                if (prodTotalKg == null || prodTotalKg <= 0) continue;

                const [allocRows] = await connection.query(
                    `SELECT fli.quantity_contributed, fli.unit
                     FROM fpo_lot_items fli
                     INNER JOIN fpo_lots fl ON fl.id = fli.lot_id
                     WHERE fli.produce_id = ? AND fl.status != 'cancelled'`,
                    [prod.id]
                );

                let allocatedKg = 0;
                for (const a of allocRows) {
                    const aKg = toKg(a.quantity_contributed, a.unit);
                    if (aKg != null) allocatedKg += aKg;
                }

                const availableKg = prodTotalKg - allocatedKg;
                const gradeMatch = targetGradeNorm && String(prod.quality_grade || "").trim().toLowerCase() === targetGradeNorm;
                scoredCandidates.push({
                    prod,
                    prodTotalKg,
                    availableKg,
                    gradeMatch,
                });
            }

            // Prefer exact grade match when multiple listings satisfy stock, then lowest id (deterministic)
            const eligible = scoredCandidates
                .filter((c) => c.availableKg + 1e-6 >= requiredKg)
                .sort((a, b) => {
                    if (a.gradeMatch !== b.gradeMatch) return a.gradeMatch ? -1 : 1;
                    return a.prod.id - b.prod.id;
                });

            if (eligible.length === 0) {
                const bestAvailable = scoredCandidates.reduce((m, c) => Math.max(m, c.availableKg), 0);
                const availInOfferUnit = fromKg(Math.max(0, bestAvailable), offer.unit);
                await connection.rollback();
                return res.status(400).json({
                    message: `Insufficient available stock for '${offer.crop_name}'. Required: ${finalQuantity} ${offer.unit}, maximum available in a listing: ${availInOfferUnit != null ? Number(availInOfferUnit.toFixed(2)) : 0} ${offer.unit}.`
                });
            }

            const chosen = eligible[0];
            const selectedProduce = chosen.prod;
            const deductInProduceUnit = fromKg(requiredKg, selectedProduce.unit);
            if (deductInProduceUnit == null || deductInProduceUnit <= 0) {
                await connection.rollback();
                return res.status(400).json({
                    message: "Unit conversion failed between offer and produce listing"
                });
            }

            const currentProduceQty = Number(selectedProduce.quantity);
            const remainingQtyRaw = currentProduceQty - deductInProduceUnit;
            if (remainingQtyRaw < -0.001) {
                await connection.rollback();
                return res.status(400).json({
                    message: "Insufficient produce stock to fulfill this offer"
                });
            }

            const remainingQty = remainingQtyRaw <= 0.001 ? 0 : Number(remainingQtyRaw.toFixed(2));
            const newProduceStatus = remainingQty <= 0 ? "sold" : "available";

            // Insert farmer contract with verified, non-NULL produce_id
            const [contractResult] = await connection.query(
                `INSERT INTO contracts (
                    offer_id,
                    requirement_id,
                    produce_id,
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
                VALUES (?, ?, ?, ?, NULL, NULL, 'farmer', ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', 'order_confirmed')`,
                [
                    offer.id,
                    offer.requirement_id,
                    selectedProduce.id,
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

            // Atomically deduct produce stock (affectedRows === 1 guard prevents overselling)
            const [prodUpdate] = await connection.query(
                `UPDATE produce
                 SET quantity = ?,
                     status = ?
                 WHERE id = ?
                   AND status = 'available'
                   AND quantity >= ?`,
                [remainingQty, newProduceStatus, selectedProduce.id, Number((deductInProduceUnit - 0.001).toFixed(4))]
            );
            if (prodUpdate.affectedRows !== 1) {
                throw new Error("Produce stock changed concurrently during offer acceptance.");
            }

            // Persist resolved produce_id on offer (if not already linked) and update status atomically
            const [offerUpdate] = await connection.query(
                `UPDATE offers
                 SET status = 'accepted',
                     produce_id = COALESCE(produce_id, ?)
                 WHERE id = ? AND status = 'pending'`,
                [selectedProduce.id, offer.id]
            );
            if (offerUpdate.affectedRows !== 1) {
                throw new Error("Offer status changed concurrently during acceptance.");
            }

            await connection.commit();

            return res.status(200).json({
                message: "Deal confirmed and contract created successfully",
                contractCreated: true,
                contractId: contractResult.insertId,
                produceId: selectedProduce.id,
                remainingQuantity: remainingQty,
                produceStatus: newProduceStatus
            });
        }
    } catch (error) {
        try {
            await connection.rollback();
        } catch (rbErr) {
            // connection already closed or rolled back
        }
        if (error && error.code === "ER_DUP_ENTRY") {
            return res.status(409).json({
                message: "A contract already exists for this offer"
            });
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
                offers.produce_id,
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
                users.avatar AS buyer_avatar,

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