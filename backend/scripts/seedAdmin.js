// Creates or updates the admin account from ADMIN_EMAIL and ADMIN_PASSWORD
import "dotenv/config";
import mongoose from "mongoose";

import connectDb from "../src/db/db.js";
import User from "../src/models/User.model.js";

const { ADMIN_EMAIL, ADMIN_PASSWORD } = process.env;
if (!ADMIN_EMAIL || !ADMIN_PASSWORD) {
  throw new Error("Set ADMIN_EMAIL and ADMIN_PASSWORD first");
}

await connectDb();
try {
  const email = ADMIN_EMAIL.trim().toLowerCase();
  const admin =
    (await User.findOne({ email })) ?? new User({ name: "Admin", email });
  // The password is reset too, so whoever signed up with this email first
  // does not keep access to the admin account
  admin.set({ role: "admin", password: ADMIN_PASSWORD });
  await admin.save();
  console.log("Admin account is ready");
} finally {
  await mongoose.disconnect();
}
