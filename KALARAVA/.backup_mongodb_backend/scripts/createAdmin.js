import dotenv from "dotenv";
import path from "path";
import { fileURLToPath } from "url";
import bcrypt from "bcryptjs";
import mongoose from "mongoose";
import { connectDB } from "../config/db.js";
import User from "../models/User.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, "../.env") });

const run = async () => {
  await connectDB();

  const email = (process.argv[2] || process.env.ADMIN_EMAIL || "admin@kalarava.edu")
    .trim()
    .toLowerCase();
  const password = (process.argv[3] || process.env.ADMIN_PASSWORD || "gecr").trim();
  const fullName = (process.argv[4] || process.env.ADMIN_NAME || "KALARAVA Administrator").trim();

  if (password.length < 4) {
    console.error("Admin password must be at least 4 characters long.");
    process.exit(1);
  }

  const passwordHash = await bcrypt.hash(password, 12);

  // Keep all admin accounts synchronized to the shared admin password
  await User.updateMany({ role: "admin" }, { password: passwordHash });

  const existing = await User.findOne({ email }).select("+password");
  if (existing) {
    existing.fullName = fullName;
    existing.password = passwordHash;
    existing.role = "admin";
    existing.isActive = true;
    await existing.save();
    console.log(`Updated existing admin account: ${email}`);
  } else {
    await User.create({
      fullName,
      email,
      password: passwordHash,
      role: "admin",
      department: "Administration",
      isActive: true,
    });
    console.log(`Created new admin account: ${email}`);
  }

  await mongoose.disconnect();
  process.exit(0);
};

run().catch(async (err) => {
  console.error("createAdmin failed:", err.message);
  await mongoose.disconnect().catch(() => {});
  process.exit(1);
});
