import express from "express";
import db from "../config/db.js";
import { register, login } from "../controllers/authController.js";
import { protect } from "../middleware/authMiddleware.js";
import { allowRoles } from "../middleware/roleMiddleware.js";

const router = express.Router();

router.post("/register", register);

router.post("/login", login);

router.get("/me", protect, async (req, res) => {
    try {
        const [users] = await db.query(
            "SELECT id, name, email, role, avatar FROM users WHERE id = ?",
            [req.user.id]
        );

        if (users.length === 0) {
            return res.status(404).json({
                message: "User not found"
            });
        }

        res.json({
            message: "You are authenticated",
            user: users[0]
        });

    } catch (error) {
        console.error("Get current user error:", error);

        res.status(500).json({
            message: "Server error"
        });
    }
});

router.put("/profile", protect, async (req, res) => {
    try {
        const { name, avatar } = req.body || {};

        if (name !== undefined && (typeof name !== "string" || name.trim().length > 100)) {
            return res.status(400).json({ message: "Invalid name" });
        }

        if (avatar !== undefined && avatar !== null && typeof avatar !== "string") {
            return res.status(400).json({ message: "Invalid avatar format" });
        }

        // Guard against excessively large base64 payloads (~2MB max)
        if (typeof avatar === "string" && avatar.length > 2 * 1024 * 1024) {
            return res.status(400).json({ message: "Avatar image payload is too large" });
        }

        const updates = [];
        const params = [];

        if (typeof name === "string" && name.trim()) {
            updates.push("name = ?");
            params.push(name.trim());
        }

        // Distinguish omitted (undefined -> keep) from explicit clear (null or "") -> SET NULL
        if (avatar !== undefined) {
            updates.push("avatar = ?");
            params.push(avatar === "" ? null : avatar);
        }

        if (updates.length > 0) {
            params.push(req.user.id);
            await db.query(
                `UPDATE users SET ${updates.join(", ")} WHERE id = ?`,
                params
            );
        }

        const [users] = await db.query(
            "SELECT id, name, email, role, avatar FROM users WHERE id = ?",
            [req.user.id]
        );

        res.json({
            message: "Profile updated successfully",
            user: users[0]
        });
    } catch (error) {
        console.error("Update profile error:", error);
        res.status(500).json({
            message: "Server error"
        });
    }
});

export default router;


