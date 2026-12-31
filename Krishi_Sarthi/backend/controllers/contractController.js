import db from "../config/db.js";
import {
    calculateHaversineDistance,
    formatDistanceText,
    resolveUserCoordinates,
    resolveRequirementCoordinates
} from "../services/locationService.js";
import { getTodayIST, isRequirementExpired } from "../jobs/requirementExpiryJob.js";

export const CONTRACT_STAGES = [
    "order_confirmed",
    "pickup_completed",
    "in_delivery",
    "delivered",
    "payment_initiated",
    "payment_successful"
];

export const getBuyerContracts = async (req, res) => {
    try {
        const buyerId = req.user.id;

        const [contracts] = await db.query(
            `SELECT
                c.id,
                c.offer_id,
                c.requirement_id,
                c.produce_id,
                c.farmer_id,
                c.fpo_id,
                c.fpo_lot_id,
                c.seller_type,
                c.buyer_id,
                c.crop_name,
                c.quantity,
                c.unit,
                c.agreed_price,
                c.total_amount,
                c.quality_grade,
                c.delivery_location,
                c.required_by,
                c.status,
                c.stage,
                c.cancelled_by,
                c.cancellation_reason,
                c.cancelled_at,
                c.created_at,
                COALESCE(u.name, fp.fpo_name) AS seller_name,
                COALESCE(u.avatar, fpo_users.avatar) AS seller_avatar,
                u.email AS seller_email,
                f.phone AS farmer_phone,
                f.village AS seller_village,
                f.district AS seller_district,
                f.state AS seller_state,
                fp.fpo_name,
                fp.contact_person AS fpo_contact_person,
                fp.phone AS fpo_phone,
                fl.lot_number
             FROM contracts c
             LEFT JOIN farmer_profiles f ON c.farmer_id = f.id
             LEFT JOIN users u ON f.user_id = u.id
             LEFT JOIN fpo_profiles fp ON c.fpo_id = fp.id
             LEFT JOIN users fpo_users ON fp.user_id = fpo_users.id
             LEFT JOIN fpo_lots fl ON c.fpo_lot_id = fl.id
             WHERE c.buyer_id = ?
             ORDER BY c.created_at DESC`,
            [buyerId]
        );

        res.status(200).json({
            contracts
        });

    } catch (error) {
        console.error("Error in getBuyerContracts:", error);
        res.status(500).json({
            message: "Server error"
        });
    }
};

export const getFarmerContracts = async (req, res) => {
    try {
        const farmerUserId = req.user.id;

        const [contracts] = await db.query(
            `SELECT
                contracts.id,
                contracts.offer_id,
                contracts.requirement_id,
                contracts.produce_id,
                contracts.farmer_id,
                contracts.buyer_id,
                contracts.crop_name,
                contracts.quantity,
                contracts.unit,
                contracts.agreed_price,
                contracts.total_amount,
                contracts.quality_grade,
                contracts.delivery_location,
                contracts.required_by,
                contracts.status,
                contracts.stage,
                contracts.cancelled_by,
                contracts.cancellation_reason,
                contracts.cancelled_at,
                contracts.created_at,
                users.name AS buyer_name,
                users.email AS buyer_email,
                users.avatar AS buyer_avatar
             FROM contracts
             INNER JOIN users
                ON contracts.buyer_id = users.id
             INNER JOIN farmer_profiles
                ON contracts.farmer_id = farmer_profiles.id
             WHERE farmer_profiles.user_id = ?
             ORDER BY contracts.created_at DESC`,
            [farmerUserId]
        );

        res.status(200).json({
            contracts
        });

    } catch (error) {
        console.error("Error in getFarmerContracts:", error);
        res.status(500).json({
            message: "Server error"
        });
    }
};

export const getFpoContracts = async (req, res) => {
    try {
        const userId = req.user.id;

        const [fpoProfiles] = await db.query(
            "SELECT id FROM fpo_profiles WHERE user_id = ?",
            [userId]
        );

        if (fpoProfiles.length === 0) {
            return res.status(404).json({
                message: "FPO profile not found"
            });
        }

        const fpoId = fpoProfiles[0].id;

        const [contracts] = await db.query(
            `SELECT
                c.id,
                c.offer_id,
                c.requirement_id,
                c.produce_id,
                c.fpo_id,
                c.fpo_lot_id,
                c.seller_type,
                c.buyer_id,
                c.crop_name,
                c.quantity,
                c.unit,
                c.agreed_price,
                c.total_amount,
                c.quality_grade,
                c.delivery_location,
                c.required_by,
                c.status,
                c.stage,
                c.cancelled_by,
                c.cancellation_reason,
                c.cancelled_at,
                c.created_at,
                u.name AS buyer_name,
                u.email AS buyer_email,
                u.avatar AS buyer_avatar,
                fl.lot_number,
                fl.aggregation_center,
                br.location AS buyer_location
             FROM contracts c
             JOIN users u ON c.buyer_id = u.id
             LEFT JOIN fpo_lots fl ON c.fpo_lot_id = fl.id
             LEFT JOIN buyer_requirements br ON c.requirement_id = br.id
             WHERE c.seller_type = 'fpo' AND c.fpo_id = ?
             ORDER BY c.created_at DESC`,
            [fpoId]
        );

        res.status(200).json({
            contracts
        });

    } catch (error) {
        console.error("Error in getFpoContracts:", error);
        res.status(500).json({
            message: "Server error"
        });
    }
};

/**
 * Confirm deal strictly from a verified, seller-accepted offer.
 * Direct unilateral booking from produce_id without seller consent is prohibited.
 * Creates the contract and deducts produce/lot stock atomically in a single transaction.
 * POST /api/contracts/confirm-deal
 */
export const confirmDeal = async (req, res) => {
    const {
        offer_id,
        requirement_id,
        produce_id,
        farmer_id,
        fpo_id,
        quantity,
        agreed_price,
        delivery_location,
        required_by,
        quality_grade
    } = req.body || {};

    // Reject unsafe direct unilateral produce booking without an accepted offer
    if (offer_id === undefined || offer_id === null || offer_id === "") {
        return res.status(403).json({
            message:
                "Direct deal confirmation without seller consent is not permitted. A contract can only be created from a seller-accepted offer (offer_id is required).",
            code: "SELLER_CONSENT_REQUIRED"
        });
    }

    const parsedOfferId = Number(offer_id);
    if (!Number.isInteger(parsedOfferId) || parsedOfferId <= 0) {
        return res.status(400).json({ message: "A valid numeric offer_id is required." });
    }

    let connection = null;
    try {
        const buyerId = req.user.id;
        connection = await db.getConnection();
        await connection.beginTransaction();

        // 1. Lock the offer row and join requirement + seller ownership details
        const [offerRows] = await connection.query(
            `SELECT
                o.id,
                o.requirement_id,
                o.farmer_id,
                o.fpo_id,
                o.fpo_lot_id,
                o.seller_type,
                o.offer_price,
                o.quantity,
                o.status,
                br.buyer_id,
                br.crop_name,
                br.unit AS requirement_unit,
                br.quality_grade AS requirement_grade,
                br.location AS requirement_location,
                DATE_FORMAT(br.required_by, '%Y-%m-%d') AS requirement_required_by,
                br.status AS requirement_status,
                f.user_id AS farmer_user_id,
                u_f.name AS farmer_name,
                fp.user_id AS fpo_user_id,
                fp.fpo_name
             FROM offers o
             INNER JOIN buyer_requirements br ON o.requirement_id = br.id
             LEFT JOIN farmer_profiles f ON o.farmer_id = f.id
             LEFT JOIN users u_f ON f.user_id = u_f.id
             LEFT JOIN fpo_profiles fp ON o.fpo_id = fp.id
             WHERE o.id = ?
             FOR UPDATE`,
            [parsedOfferId]
        );

        if (offerRows.length === 0) {
            await connection.rollback();
            return res.status(404).json({ message: "Offer not found." });
        }

        const offer = offerRows[0];

        // 2. Verify authenticated buyer owns the requirement this offer addresses
        if (offer.buyer_id !== buyerId) {
            await connection.rollback();
            return res.status(403).json({
                message: "Unauthorized. This offer is not addressed to your buyer requirement."
            });
        }

        // 3. Verify optional requirement_id and seller identity match the offer
        if (requirement_id !== undefined && requirement_id !== null && Number(requirement_id) !== offer.requirement_id) {
            await connection.rollback();
            return res.status(400).json({ message: "Offer does not belong to the specified requirement." });
        }

        if (farmer_id !== undefined && farmer_id !== null && Number(farmer_id) !== Number(offer.farmer_id)) {
            await connection.rollback();
            return res.status(403).json({ message: "Seller identity does not match the offer." });
        }

        if (fpo_id !== undefined && fpo_id !== null && Number(fpo_id) !== Number(offer.fpo_id)) {
            await connection.rollback();
            return res.status(403).json({ message: "FPO identity does not match the offer." });
        }

        // 4. Verify explicit seller acceptance (not pending/rejected/cancelled)
        if (offer.status !== "accepted") {
            await connection.rollback();
            return res.status(offer.status === "pending" ? 403 : 400).json({
                message: `Cannot confirm deal. Offer status is '${offer.status}'; explicit seller acceptance is required.`
            });
        }

        // 5. Reject if requirement is cancelled or expired
        if (offer.requirement_status === "cancelled") {
            await connection.rollback();
            return res.status(400).json({ message: "Associated buyer requirement is cancelled." });
        }

        if (isRequirementExpired(offer.requirement_required_by, getTodayIST())) {
            await connection.rollback();
            return res.status(400).json({
                message: `Cannot confirm deal: buyer requirement expired after ${offer.requirement_required_by}.`
            });
        }

        // 6. Prevent duplicate contract generation for the same offer
        const [existingContracts] = await connection.query(
            `SELECT id FROM contracts WHERE offer_id = ? FOR UPDATE`,
            [offer.id]
        );
        if (existingContracts.length > 0) {
            await connection.rollback();
            return res.status(409).json({
                message: "A contract has already been created for this offer.",
                contractId: existingContracts[0].id
            });
        }

        // 7. Determine authoritative agreed price & quantity from latest negotiation or offer
        const [negRows] = await connection.query(
            `SELECT price, quantity
             FROM offer_negotiations
             WHERE offer_id = ?
             ORDER BY created_at DESC, id DESC
             LIMIT 1`,
            [offer.id]
        );

        const acceptedPrice = negRows.length > 0 ? Number(negRows[0].price) : Number(offer.offer_price);
        const acceptedQty = negRows.length > 0 ? Number(negRows[0].quantity) : Number(offer.quantity);

        if (!Number.isFinite(acceptedPrice) || acceptedPrice <= 0) {
            await connection.rollback();
            return res.status(400).json({ message: "Accepted offer has an invalid price." });
        }

        if (!Number.isFinite(acceptedQty) || acceptedQty <= 0) {
            await connection.rollback();
            return res.status(400).json({ message: "Accepted offer has an invalid quantity." });
        }

        // Buyer must NOT override the accepted offer price
        if (agreed_price !== undefined && agreed_price !== null && agreed_price !== "") {
            const requestedPrice = Number(agreed_price);
            if (!Number.isFinite(requestedPrice) || requestedPrice <= 0 || Math.abs(requestedPrice - acceptedPrice) > 0.009) {
                await connection.rollback();
                return res.status(400).json({
                    message: `Agreed price must match the accepted offer price (₹${acceptedPrice}). Price override is not permitted.`
                });
            }
        }

        // Quantity validation: cannot exceed accepted offer quantity
        let dealQty = acceptedQty;
        if (quantity !== undefined && quantity !== null && quantity !== "") {
            const requestedQty = Number(quantity);
            if (!Number.isFinite(requestedQty) || requestedQty <= 0) {
                await connection.rollback();
                return res.status(400).json({ message: "Quantity must be a valid number greater than 0." });
            }
            if (requestedQty > acceptedQty + 0.001) {
                await connection.rollback();
                return res.status(400).json({
                    message: `Requested quantity (${requestedQty}) exceeds the accepted offer quantity (${acceptedQty}).`
                });
            }
            dealQty = requestedQty;
        }

        const totalAmount = Number((dealQty * acceptedPrice).toFixed(2));
        const finalDeliveryLocation = delivery_location || offer.requirement_location || "Buyer Designated Facility";
        const finalRequiredBy = required_by || offer.requirement_required_by || null;
        const finalQuality = quality_grade || offer.requirement_grade || "Standard";

        let lockedProduce = null;
        let lockedLot = null;

        // 8. Lock and verify seller stock (FPO lot vs Farmer produce)
        if (offer.seller_type === "fpo") {
            if (!offer.fpo_id || !offer.fpo_lot_id) {
                await connection.rollback();
                return res.status(400).json({ message: "Invalid FPO offer: missing FPO or lot reference." });
            }

            const [lotRows] = await connection.query(
                `SELECT id, fpo_id, status, total_quantity, unit
                 FROM fpo_lots
                 WHERE id = ?
                 FOR UPDATE`,
                [offer.fpo_lot_id]
            );

            if (lotRows.length === 0 || Number(lotRows[0].fpo_id) !== Number(offer.fpo_id)) {
                await connection.rollback();
                return res.status(403).json({ message: "FPO lot does not exist or does not belong to the offering FPO." });
            }

            lockedLot = lotRows[0];
            if (!["offered", "aggregated"].includes(lockedLot.status)) {
                await connection.rollback();
                return res.status(400).json({
                    message: `Cannot confirm deal: FPO lot status is '${lockedLot.status}'.`
                });
            }

            if (dealQty > Number(lockedLot.total_quantity) + 0.001) {
                await connection.rollback();
                return res.status(400).json({
                    message: `Requested quantity (${dealQty}) exceeds available FPO lot quantity (${lockedLot.total_quantity}).`
                });
            }
        } else {
            if (!offer.farmer_id) {
                await connection.rollback();
                return res.status(400).json({ message: "Invalid farmer offer: missing farmer identity." });
            }

            if (produce_id !== undefined && produce_id !== null && produce_id !== "") {
                const parsedProduceId = Number(produce_id);
                if (!Number.isInteger(parsedProduceId) || parsedProduceId <= 0) {
                    await connection.rollback();
                    return res.status(400).json({ message: "Invalid produce_id." });
                }

                const [prodRows] = await connection.query(
                    `SELECT p.id, p.farmer_id, p.crop_name, p.quantity, p.unit, p.status
                     FROM produce p
                     WHERE p.id = ?
                     FOR UPDATE`,
                    [parsedProduceId]
                );

                if (prodRows.length === 0) {
                    await connection.rollback();
                    return res.status(404).json({ message: "Produce listing not found." });
                }

                lockedProduce = prodRows[0];

                if (Number(lockedProduce.farmer_id) !== Number(offer.farmer_id)) {
                    await connection.rollback();
                    return res.status(403).json({ message: "Produce listing does not belong to the offering farmer." });
                }

                if (lockedProduce.status !== "available") {
                    await connection.rollback();
                    return res.status(400).json({
                        message: `This produce listing is no longer available (current status: ${lockedProduce.status}).`
                    });
                }

                if (lockedProduce.crop_name.trim().toLowerCase() !== offer.crop_name.trim().toLowerCase()) {
                    await connection.rollback();
                    return res.status(400).json({
                        message: "Produce crop does not match the accepted offer crop."
                    });
                }

                // Subtract any quantity already allocated inside FPO lots
                const [allocRows] = await connection.query(
                    `SELECT COALESCE(SUM(quantity_contributed), 0) AS allocated
                     FROM fpo_lot_items
                     WHERE produce_id = ?`,
                    [lockedProduce.id]
                );
                const availableStock = Number(lockedProduce.quantity) - Number(allocRows[0]?.allocated || 0);

                if (dealQty > availableStock + 0.001) {
                    await connection.rollback();
                    return res.status(400).json({
                        message: `Requested quantity (${dealQty}) exceeds available unallocated stock (${Math.max(0, availableStock)}).`
                    });
                }
            }
        }

        // 9. Insert contract inside transaction (UNIQUE KEY on offer_id provides DB-level guard)
        const [insertRes] = await connection.query(
            `INSERT INTO contracts
             (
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
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', 'order_confirmed')`,
            [
                offer.id,
                offer.requirement_id,
                lockedProduce ? lockedProduce.id : null,
                offer.seller_type === "farmer" ? offer.farmer_id : null,
                offer.seller_type === "fpo" ? offer.fpo_id : null,
                lockedLot ? lockedLot.id : null,
                offer.seller_type,
                buyerId,
                offer.crop_name,
                dealQty,
                offer.requirement_unit || (lockedProduce ? lockedProduce.unit : lockedLot?.unit) || "quintal",
                acceptedPrice,
                totalAmount,
                finalQuality,
                finalDeliveryLocation,
                finalRequiredBy
            ]
        );

        const newContractId = insertRes.insertId;

        // 10. Deduct stock atomically inside transaction
        if (lockedLot) {
            const [lotUpdate] = await connection.query(
                `UPDATE fpo_lots
                 SET status = 'contracted'
                 WHERE id = ? AND status IN ('offered', 'aggregated')`,
                [lockedLot.id]
            );
            if (lotUpdate.affectedRows !== 1) {
                throw new Error("FPO lot state changed concurrently during confirmation.");
            }
        } else if (lockedProduce) {
            const remainingQty = Math.max(0, Number((Number(lockedProduce.quantity) - dealQty).toFixed(2)));
            const newStatus = remainingQty <= 0.01 ? "sold" : "available";
            const [prodUpdate] = await connection.query(
                `UPDATE produce
                 SET status = ?, quantity = ?
                 WHERE id = ? AND status = 'available' AND quantity >= ?`,
                [newStatus, remainingQty <= 0.01 ? 0 : remainingQty, lockedProduce.id, dealQty - 0.001]
            );
            if (prodUpdate.affectedRows !== 1) {
                throw new Error("Produce stock changed concurrently during confirmation.");
            }
        }

        await connection.commit();

        res.status(201).json({
            message: "Deal confirmed and contract created successfully.",
            contractId: newContractId,
            contract: {
                id: newContractId,
                offer_id: offer.id,
                produce_id: lockedProduce ? lockedProduce.id : null,
                fpo_lot_id: lockedLot ? lockedLot.id : null,
                seller_type: offer.seller_type,
                crop_name: offer.crop_name,
                farmer_name: offer.seller_type === "farmer" ? offer.farmer_name : offer.fpo_name,
                quantity: dealQty,
                unit: offer.requirement_unit || (lockedProduce ? lockedProduce.unit : lockedLot?.unit) || "quintal",
                agreed_price: acceptedPrice,
                total_amount: totalAmount,
                delivery_location: finalDeliveryLocation,
                status: "active",
                stage: "order_confirmed"
            }
        });
    } catch (error) {
        if (connection) {
            try {
                await connection.rollback();
            } catch {
                // ignore rollback failure
            }
        }
        if (error && error.code === "ER_DUP_ENTRY") {
            return res.status(409).json({
                message: "A contract has already been created for this offer."
            });
        }
        console.error("Error in confirmDeal:", error);
        res.status(500).json({ message: "Server error confirming deal." });
    } finally {
        if (connection) connection.release();
    }
};

/**
 * Sequential stage advancement with strict validation (no skipping).
 * PATCH /api/contracts/:id/stage
 */
export const advanceContractStage = async (req, res) => {
    try {
        const userId = req.user.id;
        const userRole = req.user.role;
        const contractId = req.params.id;
        const { stage: targetStage } = req.body;

        if (!targetStage || !CONTRACT_STAGES.includes(targetStage)) {
            return res.status(400).json({
                message: `Invalid stage. Allowed stages are: ${CONTRACT_STAGES.join(", ")}.`
            });
        }

        const [contracts] = await db.query(
            `SELECT c.*, f.user_id AS farmer_user_id
             FROM contracts c
             LEFT JOIN farmer_profiles f ON c.farmer_id = f.id
             WHERE c.id = ?`,
            [contractId]
        );

        if (contracts.length === 0) {
            return res.status(404).json({ message: "Contract not found." });
        }

        const contract = contracts[0];

        // Strict Authorization: Farmers must NOT update/advance the transaction lifecycle.
        if (userRole === "farmer") {
            return res.status(403).json({
                message: "Access denied. Farmers cannot advance transaction stages. Status updates are managed by the buyer and delivery partners."
            });
        }

        // Authorization check: buyer or authorized delivery/logistics partner
        const isBuyer = userRole === "buyer" && contract.buyer_id === userId;
        const isLogistics = userRole === "delivery_partner" || userRole === "logistics";

        if (!isBuyer && !isLogistics) {
            return res.status(403).json({ message: "Unauthorized. You are not authorized to update this contract's stage." });
        }

        if (contract.status === "cancelled") {
            return res.status(400).json({ message: "Cannot advance stage on a cancelled contract." });
        }

        if (contract.status === "completed" || contract.stage === "payment_successful") {
            return res.status(400).json({ message: "This contract is already completed." });
        }

        const currentStageIndex = CONTRACT_STAGES.indexOf(contract.stage || "order_confirmed");
        const targetStageIndex = CONTRACT_STAGES.indexOf(targetStage);

        // Enforce strict sequential transition (must be currentStageIndex + 1)
        if (targetStageIndex !== currentStageIndex + 1) {
            const expectedNext = CONTRACT_STAGES[currentStageIndex + 1];
            return res.status(400).json({
                message: `Invalid stage transition from '${contract.stage}' to '${targetStage}'. Next required stage is '${expectedNext}'. Skipping stages is prohibited.`
            });
        }

        let newOverallStatus = contract.status;
        if (targetStage === "payment_successful") {
            newOverallStatus = "completed";
        }

        await db.query(
            "UPDATE contracts SET stage = ?, status = ? WHERE id = ?",
            [targetStage, newOverallStatus, contractId]
        );

        res.status(200).json({
            message: `Contract #${contractId} advanced to stage '${targetStage}'.`,
            contractId,
            stage: targetStage,
            status: newOverallStatus
        });

    } catch (error) {
        console.error("Error in advanceContractStage:", error);
        res.status(500).json({ message: "Server error advancing contract stage." });
    }
};

/**
 * Deal cancellation with mandatory structured reason.
 * Allowed only prior to delivery and executed atomically inside a DB transaction.
 * POST /api/contracts/:id/cancel
 */
export const cancelContract = async (req, res) => {
    const userId = req.user.id;
    const userRole = req.user.role;
    const contractId = Number(req.params.id);
    const { reason, notes } = req.body || {};

    if (!Number.isInteger(contractId) || contractId <= 0) {
        return res.status(400).json({ message: "Invalid contract ID." });
    }

    const reasonText = typeof (reason ?? notes) === "string" ? (reason ?? notes).trim() : "";
    if (!reasonText) {
        return res.status(400).json({
            message: "A structured cancellation reason is mandatory to cancel a deal."
        });
    }

    let connection = null;
    try {
        connection = await db.getConnection();
        await connection.beginTransaction();

        // Lock the contract row inside the transaction to prevent concurrent cancellation races
        const [contracts] = await connection.query(
            `SELECT c.*, f.user_id AS farmer_user_id, fp.user_id AS fpo_user_id
             FROM contracts c
             LEFT JOIN farmer_profiles f ON c.farmer_id = f.id
             LEFT JOIN fpo_profiles fp ON c.fpo_id = fp.id
             LEFT JOIN users fpo_users ON fp.user_id = fpo_users.id
             WHERE c.id = ?
             FOR UPDATE`,
            [contractId]
        );

        if (contracts.length === 0) {
            await connection.rollback();
            return res.status(404).json({ message: "Contract not found." });
        }

        const contract = contracts[0];

        // Strict ownership check per role (no role-only bypass)
        const isBuyer = userRole === "buyer" && Number(contract.buyer_id) === Number(userId);
        const isFarmer =
            userRole === "farmer" &&
            contract.seller_type === "farmer" &&
            contract.farmer_id != null &&
            Number(contract.farmer_user_id) === Number(userId);
        const isFpo =
            userRole === "fpo" &&
            contract.seller_type === "fpo" &&
            contract.fpo_id != null &&
            Number(contract.fpo_user_id) === Number(userId);

        if (!isBuyer && !isFarmer && !isFpo) {
            await connection.rollback();
            return res.status(403).json({ message: "Unauthorized. You are not a party to this contract." });
        }

        if (contract.status === "cancelled") {
            await connection.rollback();
            return res.status(400).json({ message: "Contract is already cancelled." });
        }

        if (contract.status === "completed" || ["delivered", "payment_initiated", "payment_successful"].includes(contract.stage)) {
            await connection.rollback();
            return res.status(400).json({
                message: `Cannot cancel contract at stage '${contract.stage}'. Cancellation is permitted only prior to delivery.`
            });
        }

        // Conditional atomic status transition prevents duplicate stock restoration
        const [cancelResult] = await connection.query(
            `UPDATE contracts
             SET status = 'cancelled',
                 stage = 'cancelled',
                 cancelled_by = ?,
                 cancellation_reason = ?,
                 cancelled_at = CURRENT_TIMESTAMP
             WHERE id = ? AND status = 'active'`,
            [userId, reasonText, contractId]
        );

        if (cancelResult.affectedRows !== 1) {
            await connection.rollback();
            return res.status(409).json({
                message: "Contract could not be cancelled because its status changed concurrently."
            });
        }

        // If originated from produce, lock produce row and restore stock atomically (unit-aware)
        if (contract.produce_id) {
            const [produceRows] = await connection.query(
                `SELECT id, quantity, unit, status FROM produce WHERE id = ? FOR UPDATE`,
                [contract.produce_id]
            );
            if (produceRows.length > 0) {
                const UNIT_TO_KG = { kg: 1, quintal: 100, tonne: 1000, tonnes: 1000 };
                const contractFactor = UNIT_TO_KG[String(contract.unit || "kg").trim().toLowerCase()] || 1;
                const produceFactor = UNIT_TO_KG[String(produceRows[0].unit || "kg").trim().toLowerCase()] || 1;
                const restoreQty = Number(((Number(contract.quantity) * contractFactor) / produceFactor).toFixed(2));
                await connection.query(
                    `UPDATE produce
                     SET status = 'available',
                         quantity = quantity + ?
                     WHERE id = ?`,
                    [restoreQty, contract.produce_id]
                );
            }
        }

        await connection.commit();

        res.status(200).json({
            message: `Contract #${contractId} has been successfully cancelled.`,
            contractId,
            status: "cancelled",
            stage: "cancelled",
            cancellation_reason: reasonText
        });
    } catch (error) {
        if (connection) {
            try {
                await connection.rollback();
            } catch {
                // ignore rollback failure
            }
        }
        console.error("Error in cancelContract:", error);
        res.status(500).json({ message: "Server error cancelling contract." });
    } finally {
        if (connection) connection.release();
    }
};

/**
 * Legacy/general contract status update endpoint.
 * PATCH /api/contracts/:id/status
 */
export const updateContractStatus = async (req, res) => {
    try {
        const userId = req.user.id;
        const userRole = req.user.role;
        const contractId = req.params.id;
        const { status } = req.body;

        if (!["completed", "cancelled"].includes(status)) {
            return res.status(400).json({
                message: "Invalid status transition. Allowed target statuses are 'completed' or 'cancelled'."
            });
        }

        const [contracts] = await db.query(
            `SELECT c.*, f.user_id as farmer_user_id
             FROM contracts c
             LEFT JOIN farmer_profiles f ON c.farmer_id = f.id
             WHERE c.id = ?`,
            [contractId]
        );

        if (contracts.length === 0) {
            return res.status(404).json({ message: "Contract not found." });
        }

        const contract = contracts[0];

        if (contract.status !== "active") {
            return res.status(400).json({
                message: `Cannot change status. Contract is already '${contract.status}'.`
            });
        }

        if (userRole === "farmer") {
            return res.status(403).json({
                message: "Access denied. Farmers cannot modify transaction statuses. Status updates are managed by the buyer."
            });
        }

        if (userRole === "buyer") {
            if (contract.buyer_id !== userId) {
                return res.status(403).json({ message: "Unauthorized. You do not own this contract." });
            }
        } else if (userRole === "delivery_partner" || userRole === "logistics") {
            // Authorized delivery role
        } else {
            return res.status(403).json({ message: "Unauthorized role." });
        }

        const stage = status === "completed" ? "payment_successful" : "cancelled";
        await db.query("UPDATE contracts SET status = ?, stage = ? WHERE id = ?", [status, stage, contractId]);

        res.status(200).json({
            message: `Contract #${contractId} status updated to ${status} successfully.`,
            contractId,
            status,
            stage
        });

    } catch (error) {
        console.error("Error in updateContractStatus:", error);
        res.status(500).json({ message: "Server error updating contract status." });
    }
};

/**
 * GET /api/contracts/:id/backup-buyers
 * Contract-specific backup buyer / deal recovery endpoint.
 *
 * Security: Validates caller (farmer or fpo) owns/is a party to this contract.
 * Logic:
 * 1. Resolves contract by ID and gets contract.crop_name and contract.buyer_id.
 * 2. Queries open buyer requirements strictly for the same canonical crop:
 *    LOWER(TRIM(crop_name)) = LOWER(TRIM(contract.crop_name)).
 * 3. Strictly excludes current contract buyer: buyer_id != contract.buyer_id.
 * 4. Calculates distances from caller's coordinates using locationService.
 * 5. Returns real, contract-bound backup buyers without fake or unrelated crop records.
 */
export const getContractBackupBuyers = async (req, res) => {
    try {
        const userId = req.user.id;
        const userRole = req.user.role;
        const contractId = req.params.id;

        const [contracts] = await db.query(
            `SELECT c.*, f.user_id AS farmer_user_id, fp.user_id AS fpo_user_id
             FROM contracts c
             LEFT JOIN farmer_profiles f ON c.farmer_id = f.id
             LEFT JOIN fpo_profiles fp ON c.fpo_id = fp.id
             LEFT JOIN users fpo_users ON fp.user_id = fpo_users.id
             WHERE c.id = ?`,
            [contractId]
        );

        if (contracts.length === 0) {
            return res.status(404).json({ message: "Contract not found." });
        }

        const contract = contracts[0];

        // Authorization check: Only the farmer (or FPO) of this contract (or buyer/admin if inspecting) can request backup buyers
        const isFarmer = userRole === "farmer" && contract.farmer_user_id === userId;
        const isFpo = userRole === "fpo" && contract.fpo_user_id === userId;
        const isBuyer = userRole === "buyer" && contract.buyer_id === userId;

        if (!isFarmer && !isFpo && !isBuyer && userRole !== "admin") {
            return res.status(403).json({
                message: "Unauthorized. You do not have permission to view backup buyers for this contract."
            });
        }

        const canonicalCrop = contract.crop_name ? contract.crop_name.trim() : "";
        const currentBuyerId = contract.buyer_id;

        if (!canonicalCrop) {
            return res.status(200).json({
                success: true,
                contractId: contract.id,
                crop: "",
                currentBuyerId,
                total: 0,
                backupBuyers: []
            });
        }

        // Query open buyer requirements strictly matching the canonical crop and excluding the current contract's buyer
        const [rows] = await db.query(
            `SELECT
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
                u.avatar AS buyer_avatar,
                u.created_at AS buyer_since,
                u.avatar AS buyer_avatar
             FROM buyer_requirements br
             LEFT JOIN users u ON br.buyer_id = u.id
             WHERE br.status = 'open'
               AND (br.required_by IS NULL OR br.required_by >= ?)
               AND LOWER(TRIM(br.crop_name)) = LOWER(TRIM(?))
               AND br.buyer_id != ?
             ORDER BY br.created_at DESC`,
            [getTodayIST(), canonicalCrop, currentBuyerId]
        );

        // Resolve caller geographic coordinates
        const callerCoords = await resolveUserCoordinates(userId, userRole || "farmer");

        // Enrich with Haversine distance
        const backupBuyers = await Promise.all(
            rows.map(async (reqItem) => {
                let reqCoords = null;
                if (
                    reqItem.latitude != null &&
                    reqItem.longitude != null &&
                    !isNaN(reqItem.latitude) &&
                    !isNaN(reqItem.longitude)
                ) {
                    reqCoords = { lat: Number(reqItem.latitude), lng: Number(reqItem.longitude) };
                } else {
                    reqCoords = await resolveRequirementCoordinates(reqItem);
                }

                let distanceKm = null;
                let distanceText = "📍 Distance unavailable";

                if (callerCoords && reqCoords) {
                    distanceKm = calculateHaversineDistance(
                        callerCoords.lat,
                        callerCoords.lng,
                        reqCoords.lat,
                        reqCoords.lng
                    );
                    distanceText = formatDistanceText(distanceKm);
                }

                return {
                    id: reqItem.id,
                    requirement_id: reqItem.id,
                    buyer_id: reqItem.buyer_id,
                    buyer_name: reqItem.buyer_name || "Verified Buyer",
                    buyer_email: reqItem.buyer_email,
                    buyer_avatar: reqItem.buyer_avatar,
                    buyer_since: reqItem.buyer_since,
                    crop_name: reqItem.crop_name,
                    quantity: reqItem.quantity,
                    unit: reqItem.unit || contract.unit || "quintal",
                    quality_grade: reqItem.quality_grade || contract.quality_grade || "Standard",
                    max_price: reqItem.max_price,
                    target_price: reqItem.max_price, // backwards compat with UI
                    delivery_location: reqItem.location || "Warehouse",
                    location: reqItem.location,
                    required_by: reqItem.required_by,
                    notes: reqItem.notes,
                    status: reqItem.status,
                    created_at: reqItem.created_at,
                    distance_km: distanceKm,
                    distance_text: distanceText
                };
            })
        );

        res.status(200).json({
            success: true,
            contractId: contract.id,
            crop: contract.crop_name,
            currentBuyerId,
            total: backupBuyers.length,
            backupBuyers
        });

    } catch (error) {
        console.error("Error in getContractBackupBuyers:", error);
        res.status(500).json({ message: "Server error fetching backup buyers." });
    }
};