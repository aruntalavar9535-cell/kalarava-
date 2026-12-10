import dotenv from "dotenv";
import path from "path";
import { fileURLToPath } from "url";
import bcrypt from "bcryptjs";
import { connectDB, query, queryOne, pool } from "../config/db.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, "../.env") });

const run = async () => {
  await connectDB();

  const email = (process.argv[2] || process.env.ADMIN_EMAIL || "admin@kalarava.edu")
    .trim()
    .toLowerCase();
  const password = (process.argv[3] || process.env.ADMIN_PASSWORD || "gecr").trim();
  const fullName = (process.argv[4] || process.env.ADMIN_NAME || "KALARAVA Administrator").trim();
  const role = process.argv[5] === "super_admin" ? "super_admin" : "admin";

  if (password.length < 4) {
    console.error("Admin password must be at least 4 characters long.");
    process.exit(1);
  }

  // Ensure default college exists
  await query(
    `INSERT INTO colleges (id, college_code, college_name, city, address, contact_email)
     VALUES (1, 'GECR', 'Government Engineering College, Ramanagara', 'Ramanagara', 'Ramanagara - 562159, Karnataka', 'admin@kalarava.edu')
     ON DUPLICATE KEY UPDATE college_name = VALUES(college_name)`
  );

  const passwordHash = await bcrypt.hash(password, 12);

  // Keep shared password synchronized for college admins if default
  if (!process.argv[2]) {
    await query("UPDATE users SET password_hash = ? WHERE role IN ('admin', 'super_admin')", [
      passwordHash,
    ]);
  }

  const existing = await queryOne("SELECT id FROM users WHERE email = ? LIMIT 1", [email]);
  if (existing) {
    await query(
      "UPDATE users SET name = ?, full_name = ?, password_hash = ?, role = ?, is_active = 1 WHERE id = ?",
      [fullName, fullName, passwordHash, role, existing.id]
    );
    console.log(`Updated existing ${role} account: ${email}`);
  } else {
    await query(
      `INSERT INTO users (college_id, name, full_name, email, password_hash, role, department, is_active)
       VALUES (1, ?, ?, ?, ?, ?, 'Administration', 1)`,
      [fullName, fullName, email, passwordHash, role]
    );
    console.log(`Created new ${role} account: ${email}`);
  }

  await pool.end();
  process.exit(0);
};

run().catch(async (err) => {
  console.error("createAdmin failed:", err.message);
  await pool.end().catch(() => {});
  process.exit(1);
});
