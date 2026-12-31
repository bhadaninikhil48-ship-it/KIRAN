import fs from "node:fs";
import path from "node:path";
import bcrypt from "../backend/node_modules/bcryptjs/index.js";

const envContent = fs.readFileSync(path.resolve("backend/.env"), "utf-8");
envContent.split("\n").forEach((line) => {
  const trimmed = line.trim();
  if (!trimmed || trimmed.startsWith("#")) return;
  const eqIdx = trimmed.indexOf("=");
  if (eqIdx !== -1) {
    const k = trimmed.slice(0, eqIdx).trim();
    const v = trimmed.slice(eqIdx + 1).trim().replace(/^["']|["']$/g, "");
    process.env[k] = v;
  }
});

const db = (await import("../backend/config/db.js")).default;

async function testPassword() {
  const [rows] = await db.query("SELECT id, name, email, password FROM users WHERE email = 'kalua@gmail.com'");
  if (rows.length > 0) {
    const u = rows[0];
    console.log("Found user:", u.email);
    for (const testPass of ["Password@123", "password", "password123", "kalua123", "kalua@123", "123456", "admin123"]) {
      const match = await bcrypt.compare(testPass, u.password);
      if (match) {
        console.log("MATCH FOUND!", testPass);
        process.exit(0);
      }
    }
    console.log("No common match found for kalua, hash is:", u.password);
  }
  process.exit(0);
}

testPassword().catch(console.error);
