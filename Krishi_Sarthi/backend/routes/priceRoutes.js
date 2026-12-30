import express from "express";
import {
    getPrices,
    getDistricts,
    getMarkets,
    getPriceHistory
} from "../controllers/priceController.js";

const router = express.Router();

router.get("/", getPrices);

// router.get("/districts", getDistricts); // Temporarily disabled per user request

router.get("/markets", getMarkets);

router.get("/history", getPriceHistory);

export default router;