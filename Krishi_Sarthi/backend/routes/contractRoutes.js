import express from "express";

import {
    getBuyerContracts,
    getFarmerContracts,
    getFpoContracts,
    confirmDeal,
    advanceContractStage,
    cancelContract,
    updateContractStatus,
    getContractBackupBuyers
} from "../controllers/contractController.js";

import { protect } from "../middleware/authMiddleware.js";
import { allowRoles } from "../middleware/roleMiddleware.js";

const router = express.Router();

router.get(
    "/buyer",
    protect,
    allowRoles("buyer"),
    getBuyerContracts
);

router.get(
    "/farmer",
    protect,
    allowRoles("farmer"),
    getFarmerContracts
);

router.get(
    "/fpo",
    protect,
    allowRoles("fpo"),
    getFpoContracts
);

router.get(
    "/",
    protect,
    allowRoles("buyer"),
    getBuyerContracts
);

router.post(
    "/confirm-deal",
    protect,
    allowRoles("buyer"),
    confirmDeal
);

router.patch(
    "/:id/stage",
    protect,
    allowRoles("buyer", "delivery_partner", "logistics"),
    advanceContractStage
);

router.post(
    "/:id/cancel",
    protect,
    allowRoles("farmer", "buyer", "fpo"),
    cancelContract
);

router.get(
    "/:id/backup-buyers",
    protect,
    allowRoles("farmer", "fpo", "buyer", "admin"),
    getContractBackupBuyers
);

router.patch(
    "/:id/status",
    protect,
    allowRoles("buyer", "delivery_partner", "logistics"),
    updateContractStatus
);

export default router;