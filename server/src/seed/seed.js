import bcrypt from "bcryptjs";
import mongoose from "mongoose";
import { env } from "../config/env.js";
import { connectDB } from "../db.js";
import { KPass } from "../models/KPass.js";
import { Settings } from "../models/Settings.js";
import { User } from "../models/User.js";

const SEED_PASSWORD = "Theranostics123!";

const ACCOUNTS = [
  { name: "Admin Account", email: "admin@unitedtheranostics.com", role: "admin" },
  { name: "Doctor Account", email: "doctor@unitedtheranostics.com", role: "doctor" },
  { name: "NMT Account", email: "nmt@unitedtheranostics.com", role: "nmt" },
  { name: "Patient Account", email: "patient@unitedtheranostics.com", role: "patient" },
  { name: "Scan Account", email: "scan@unitedtheranostics.com", role: "scan" },
];

const KPASS = {
  name: "Example Theranostics Pathway",
  description: "The reference pathway from the problem overview: Doctor 45, NMT 30, Gap 30, Gap 30, Scan 30, Scan 30, Doctor 30.",
  steps: [
    { type: "SERVICE", resourceType: "DOCTOR", durationMinutes: 45 },
    { type: "SERVICE", resourceType: "NMT", durationMinutes: 30 },
    { type: "GAP", durationMinutes: 30 },
    { type: "GAP", durationMinutes: 30 },
    { type: "SERVICE", resourceType: "SCAN", durationMinutes: 30 },
    { type: "SERVICE", resourceType: "SCAN", durationMinutes: 30 },
    { type: "SERVICE", resourceType: "DOCTOR", durationMinutes: 30 },
  ],
};

async function seedUsers(passwordHash) {
  for (const account of ACCOUNTS) {
    await User.updateOne(
      { email: account.email },
      {
        $set: {
          name: account.name,
          role: account.role,
          isActive: true,
          passwordHash,
        },
      },
      { upsert: true, runValidators: true }
    );
    console.log(`  user   ${account.role.padEnd(8)} ${account.email}`);
  }
}

async function seedKPass() {
  const admin = await User.findOne({ email: "admin@unitedtheranostics.com" });

  let kpass = await KPass.findOne({ name: KPASS.name });

  if (!kpass) {
    kpass = new KPass({ name: KPASS.name, createdBy: admin._id });
  }

  kpass.description = KPASS.description;
  kpass.steps = KPASS.steps;
  kpass.isActive = true;
  await kpass.save();

  console.log(
    `  kpass  ${KPASS.name} (${kpass.totalDurationMinutes} min, ${kpass.steps.length} steps)`
  );
}

async function seedSettings() {
  const existing = await Settings.findOne({ key: "app" });

  if (!existing) {
    await Settings.create({});
  }

  console.log(
    `  settings working hours ${env.workingHours.start}-${env.workingHours.end} (${env.businessTimezone})`
  );
}

async function main() {
  await connectDB(env.mongodbUri);

  try {
    console.log("[seed] upserting premade accounts (passwords are not printed)");
    const passwordHash = await bcrypt.hash(SEED_PASSWORD, 10);

    await seedUsers(passwordHash);
    await seedKPass();
    await seedSettings();

    console.log("[seed] done; re-running is safe (everything is upserted by natural key)");
  } finally {
    await mongoose.disconnect();
  }
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error(`[seed] failed: ${err.message}`);
    process.exit(1);
  });
