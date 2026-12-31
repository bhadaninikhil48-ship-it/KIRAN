import express from "express";
import { getMspLookup, getAllRates } from "../controllers/mspController.js";

const router = express.Router();

/**
 * STRICT READ-ONLY ROUTES
 * No POST/PUT/PATCH/DELETE endpoints are defined.
 * Farmers and buyers cannot mutate master MSP reference data.
 */
router.get("/lookup", getMspLookup);
router.get("/all", getAllRates);

export default router;
