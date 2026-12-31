import express from "express";

import { createOffer, createBuyerOffer, getMyOffers, getBuyerOffers, updateOfferStatus } from "../controllers/offerController.js";

import { protect } from "../middleware/authMiddleware.js";
import { allowRoles } from "../middleware/roleMiddleware.js";

const router = express.Router();

router.post(
    "/",
    protect,
    allowRoles("farmer"),
    createOffer
);

router.post(
    "/buyer",
    protect,
    allowRoles("buyer"),
    createBuyerOffer
);

router.get(
    "/my",
    protect,
    allowRoles("farmer"),
    getMyOffers
);

router.get(
    "/buyer",
    protect,
    allowRoles("buyer"),
    getBuyerOffers
);

router.patch(
  "/:id/status",
  protect,
  allowRoles("buyer", "farmer", "fpo"),
  updateOfferStatus
);

export default router;