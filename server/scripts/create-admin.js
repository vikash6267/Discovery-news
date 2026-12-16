/**
 * Idempotent helper to create or update an admin account in MongoDB.
 *
 * Usage:
 *   cd server && node scripts/create-admin.js --email <email> --password <password> [--name "MP Update Admin"] [--role Admin]
 *   (or set ADMIN_EMAIL / ADMIN_PASSWORD / ADMIN_NAME / ADMIN_ROLE environment variables)
 */
require("dotenv").config();
const mongoose = require("mongoose");
const bcrypt = require("bcrypt");
const User = require("../models/authModel");

function arg(flag, envKey, fallback = "") {
  const idx = process.argv.indexOf(flag);
  if (idx !== -1 && process.argv[idx + 1]) return process.argv[idx + 1].trim();
  return (process.env[envKey] || fallback).trim();
}

(async () => {
  if (!process.env.MONGODB_URL) throw new Error("MONGODB_URL missing in .env");

  const email = arg("--email", "ADMIN_EMAIL").toLowerCase();
  const password = arg("--password", "ADMIN_PASSWORD");
  const name = arg("--name", "ADMIN_NAME", "MP Update Admin");
  const role = arg("--role", "ADMIN_ROLE", "Admin");
  const location = arg("--location", "ADMIN_LOCATION", "Madhya Pradesh");

  if (!email || !password) {
    throw new Error("Both --email and --password (or ADMIN_EMAIL / ADMIN_PASSWORD) are required");
  }
  if (!["Admin", "SuperAdmin", "Editor", "Writer", "Reporter"].includes(role)) {
    throw new Error(`Invalid role: ${role}`);
  }

  await mongoose.connect(process.env.MONGODB_URL);
  const hashedPassword = await bcrypt.hash(password, 10);
  const permissions = { canAdd: true, canEdit: true, canDelete: ["SuperAdmin", "Admin", "Editor"].includes(role) };

  let user = await User.findOne({ email: new RegExp(`^${email.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, "i") });
  if (user) {
    user.email = email;
    user.password = hashedPassword;
    user.role = role;
    user.active = true;
    user.permissions = permissions;
    if (!user.name) user.name = name;
    await user.save();
    console.log(`Updated existing ${role} account: ${user.email} (${user._id})`);
  } else {
    user = await User.create({
      name,
      email,
      password: hashedPassword,
      role,
      location,
      active: true,
      permissions,
    });
    console.log(`Created new ${role} account: ${user.email} (${user._id})`);
  }

  await mongoose.disconnect();
})().catch((e) => {
  console.error(e.message || e);
  process.exit(1);
});
