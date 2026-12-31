import db from "../config/db.js";

async function addAvatar() {
  try {
    const [cols] = await db.query("SHOW COLUMNS FROM users LIKE 'avatar'");
    if (cols.length === 0) {
      console.log("Adding avatar column to users table...");
      await db.query("ALTER TABLE users ADD COLUMN avatar LONGTEXT NULL AFTER role");
      console.log("Successfully added avatar column.");
    } else {
      console.log("avatar column already exists.");
    }
  } catch (err) {
    console.error("Error adding avatar column:", err);
  } finally {
    process.exit(0);
  }
}

addAvatar();
