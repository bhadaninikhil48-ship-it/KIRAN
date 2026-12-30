import express from "express";

import {
    createBuyerRequirement,
    getMyRequirements,
    updateBuyerRequirement,
    deleteBuyerRequirement,
    getNearbySellers,
    getOpenRequirements,
    getBuyerProfileById,
} from "../controllers/buyerController.js";

import { protect } from "../middleware/authMiddleware.js";
import { allowRoles } from "../middleware/roleMiddleware.js";

const router = express.Router();

router.post(
    "/requirements",
    protect,
    allowRoles("buyer"),
    createBuyerRequirement
);

router.get(
    "/requirements/my",
    protect,
    allowRoles("buyer"),
    getMyRequirements
);

router.put(
    "/requirements/:id",
    protect,
    allowRoles("buyer"),
    updateBuyerRequirement
);

router.delete(
    "/requirements/:id",
    protect,
    allowRoles("buyer"),
    deleteBuyerRequirement
);

router.get(
    "/sellers/nearby",
    protect,
    allowRoles("buyer"),
    getNearbySellers
);

router.get(
    "/requirements/open",
    protect,
    allowRoles("farmer", "fpo"),
    getOpenRequirements
);

router.get(
    "/profile/:id",
    protect,
    getBuyerProfileById
);

export default router;