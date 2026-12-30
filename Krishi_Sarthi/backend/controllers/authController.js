import bcrypt from "bcryptjs";
import db from "../config/db.js";
import jwt from "jsonwebtoken";

const ALLOWED_ROLES = new Set(["farmer", "buyer", "fpo"]);
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export const register = async (req, res) => {
    const { name, email, password, role } = req.body || {};

    // Validate name
    if (typeof name !== "string") {
        return res.status(400).json({ message: "Name is required and must be a string" });
    }
    const trimmedName = name.trim();
    if (trimmedName.length < 2 || trimmedName.length > 100) {
        return res.status(400).json({ message: "Name must be between 2 and 100 characters" });
    }

    // Validate & normalize email
    if (typeof email !== "string") {
        return res.status(400).json({ message: "Email is required and must be a string" });
    }
    const normalizedEmail = email.trim().toLowerCase();
    if (!normalizedEmail || normalizedEmail.length > 150 || !EMAIL_REGEX.test(normalizedEmail)) {
        return res.status(400).json({ message: "A valid email address is required" });
    }

    // Validate password (never log or return)
    if (typeof password !== "string") {
        return res.status(400).json({ message: "Password is required and must be a string" });
    }
    if (password.length < 8) {
        return res.status(400).json({ message: "Password must be at least 8 characters long" });
    }
    if (password.length > 72) {
        return res.status(400).json({ message: "Password must not exceed 72 characters" });
    }

    // Strict role allowlist
    if (typeof role !== "string") {
        return res.status(400).json({ message: "Role is required and must be one of: farmer, buyer, fpo" });
    }
    const normalizedRole = role.trim().toLowerCase();
    if (!ALLOWED_ROLES.has(normalizedRole)) {
        return res.status(400).json({ message: "Invalid role. Allowed roles are: farmer, buyer, fpo" });
    }

    let connection = null;
    try {
        connection = await db.getConnection();

        // Pre-check duplicate email
        const [existingUser] = await connection.query(
            "SELECT id FROM users WHERE LOWER(email) = ?",
            [normalizedEmail]
        );
        if (existingUser.length > 0) {
            return res.status(409).json({
                message: "Email already registered"
            });
        }

        // Hash password before opening transaction
        const hashedPassword = await bcrypt.hash(password, 10);

        await connection.beginTransaction();

        // Insert user
        const [result] = await connection.query(
            `INSERT INTO users (name, email, password, role)
             VALUES (?, ?, ?, ?)`,
            [trimmedName, normalizedEmail, hashedPassword, normalizedRole]
        );

        const userId = result.insertId;

        // Create farmer profile atomically inside same transaction
        if (normalizedRole === "farmer") {
            await connection.query(
                `INSERT INTO farmer_profiles (user_id)
                 VALUES (?)`,
                [userId]
            );
        }

        await connection.commit();

        res.status(201).json({
            message: "User registered successfully",
            userId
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
                message: "Email already registered"
            });
        }
        console.error("Registration error:", error.code || error.message);
        res.status(500).json({
            message: "Server error"
        });
    } finally {
        if (connection) connection.release();
    }
};

export const login = async (req, res) => {

    try {

        const { email, password } = req.body;

        const [users] = await db.query(
            "SELECT * FROM users WHERE email = ?",
            [email]
        );

        if (users.length === 0) {
            return res.status(401).json({
                message: "Invalid email or password"
            });
        }

        const user = users[0];

        const isPasswordCorrect = await bcrypt.compare(
            password,
            user.password
        );

        if (!isPasswordCorrect) {
            return res.status(401).json({
                message: "Invalid email or password"
            });
        }

        const token = jwt.sign(
            {
                id: user.id,
                role: user.role
            },
            process.env.JWT_SECRET,
            {
                expiresIn: "1d"
            }
        );

        res.json({
            message: "Login successful",
            token,
            user: {
                id: user.id,
                name: user.name,
                email: user.email,
                role: user.role,
                avatar: user.avatar || null
            }
        });

    } catch (error) {

        console.error(error);

        res.status(500).json({
            message: "Server error"
        });
    }
};