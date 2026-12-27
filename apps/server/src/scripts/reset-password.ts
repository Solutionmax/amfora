#!/usr/bin/env node
import * as readline from "readline";
import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

function createReadlineInterface() {
  return readline.createInterface({
    input: process.stdin,
    output: process.stdout,
  });
}

function question(rl: readline.Interface, query: string): Promise<string> {
  return new Promise((resolve) => rl.question(query, resolve));
}

function isValidEmail(email: string): boolean {
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  return emailRegex.test(email);
}

const DEFAULT_MIN_LENGTH = 8;

/** "Shortest password" of the Settings page, within the limits that count there. */
async function minimumLength(): Promise<number> {
  const stored = await prisma.appConfig.findUnique({ where: { key: "passwordMinLength" } });
  const length = Number(stored?.value);
  return Number.isInteger(length) && length >= 6 && length <= 64 ? length : DEFAULT_MIN_LENGTH;
}

/** Capitals in a mail address do not count, but an exact match goes first. */
async function findUserId(email: string): Promise<string> {
  const rows = await prisma.$queryRaw<Array<{ id: string }>>`
    SELECT "id" FROM "users" WHERE "email" = ${email} COLLATE NOCASE ORDER BY "email" = ${email} DESC LIMIT 1`;
  return rows[0]?.id ?? "";
}

async function resetUserPassword() {
  const rl = createReadlineInterface();

  try {
    console.log("\n🔐 Amfora Password Reset Tool");
    console.log("===============================");
    console.log("This script allows you to reset a user's password directly from the Docker terminal.");
    console.log("⚠️  WARNING: This bypasses normal security checks. Use only when necessary!\n");

    let email: string;
    let user: any;

    while (true) {
      email = await question(rl, "Enter user email: ");

      if (!email.trim()) {
        console.log("❌ Email cannot be empty. Please try again.\n");
        continue;
      }

      if (!isValidEmail(email.trim())) {
        console.log("❌ Please enter a valid email address.\n");
        continue;
      }

      user = await prisma.user.findUnique({
        where: { id: await findUserId(email.trim()) },
        select: {
          id: true,
          firstName: true,
          lastName: true,
          email: true,
          username: true,
          isActive: true,
          isAdmin: true,
        },
      });

      if (!user) {
        console.log(`❌ No user found with email: ${email}\n`);
        const retry = await question(rl, "Try another email? (y/n): ");
        if (retry.toLowerCase() !== "y") {
          console.log("\n👋 Exiting...");
          return;
        }
        console.log();
        continue;
      }

      break;
    }

    console.log("\n✅ User found:");
    console.log(`   Name: ${user.firstName} ${user.lastName}`);
    console.log(`   Username: ${user.username}`);
    console.log(`   Email: ${user.email}`);
    console.log(`   Status: ${user.isActive ? "Active" : "Inactive"}`);
    console.log(`   Admin: ${user.isAdmin ? "Yes" : "No"}\n`);

    const confirm = await question(rl, "Do you want to reset the password for this user? (y/n): ");
    if (confirm.toLowerCase() !== "y") {
      console.log("\n👋 Operation cancelled.");
      return;
    }

    // Without this somebody who is switched off still cannot sign in with the new password.
    const activate =
      !user.isActive &&
      (await question(rl, "This user is inactive and cannot sign in. Make active again? (y/n): ")).toLowerCase() ===
        "y";

    const minLength = await minimumLength();
    let newPassword: string;
    while (true) {
      console.log("\n🔑 Enter new password requirements:");
      console.log(`   - Minimum ${minLength} characters`);

      newPassword = await question(rl, "\nEnter new password: ");

      if (!newPassword.trim()) {
        console.log("❌ Password cannot be empty. Please try again.");
        continue;
      }

      if (newPassword.length < minLength) {
        console.log(`❌ Password must be at least ${minLength} characters long. Please try again.`);
        continue;
      }

      const confirmPassword = await question(rl, "Confirm new password: ");

      if (newPassword !== confirmPassword) {
        console.log("❌ Passwords do not match. Please try again.");
        continue;
      }

      break;
    }

    console.log("\n🔄 Hashing password...");
    const hashedPassword = await bcrypt.hash(newPassword, 10);

    console.log("💾 Updating password in database...");
    await prisma.$transaction([
      prisma.user.update({
        where: { id: user.id },
        data: { password: hashedPassword, sessionVersion: { increment: 1 }, ...(activate ? { isActive: true } : {}) },
      }),
      prisma.session.deleteMany({ where: { userId: user.id } }),
      prisma.trustedDevice.deleteMany({ where: { userId: user.id } }),
      prisma.loginChallenge.deleteMany({ where: { userId: user.id } }),
      prisma.credentialProof.deleteMany({ where: { userId: user.id } }),
      prisma.passwordReset.deleteMany({ where: { userId: user.id, used: false } }),
      // The pause was for guesses at the old password.
      prisma.loginAttempt.deleteMany({ where: { userId: user.id } }),
    ]);

    console.log("\n✅ Password reset successful!");
    console.log(`   User: ${user.firstName} ${user.lastName} (${user.email})`);
    console.log(
      user.isActive || activate
        ? "   The user can now login with the new password."
        : "   The user is still inactive and cannot sign in."
    );
    console.log("\n🔐 Security Note: The password has been encrypted using bcrypt with salt rounds of 10.");
  } catch (error) {
    console.error("\n❌ Error resetting password:", error);
    process.exit(1);
  } finally {
    rl.close();
    await prisma.$disconnect();
  }
}

async function listUsers() {
  try {
    console.log("\n👥 Registered Users:");
    console.log("===================");

    const users = await prisma.user.findMany({
      select: {
        firstName: true,
        lastName: true,
        email: true,
        username: true,
        isActive: true,
        isAdmin: true,
        createdAt: true,
      },
      orderBy: {
        createdAt: "desc",
      },
    });

    if (users.length === 0) {
      console.log("No users found in the system.");
      return;
    }

    users.forEach((user, index) => {
      console.log(`\n${index + 1}. ${user.firstName} ${user.lastName}`);
      console.log(`   Email: ${user.email}`);
      console.log(`   Username: ${user.username}`);
      console.log(`   Status: ${user.isActive ? "Active" : "Inactive"}`);
      console.log(`   Admin: ${user.isAdmin ? "Yes" : "No"}`);
      console.log(`   Created: ${user.createdAt.toLocaleDateString()}`);
    });
  } catch (error) {
    console.error("❌ Error listing users:", error);
  }
}

async function main() {
  const args = process.argv.slice(2);

  if (args.includes("--help") || args.includes("-h")) {
    console.log("\n🔐 Amfora Password Reset Tool");
    console.log("=============================");
    console.log("Interactive password reset tool for Docker terminal access");
    console.log("\nUsage:");
    console.log("  ./reset-password.sh         - Reset a user's password interactively");
    console.log("  ./reset-password.sh --list  - List all users in the system");
    console.log("  ./reset-password.sh --help  - Show this help message");
    console.log("\nExamples:");
    console.log("  ./reset-password.sh");
    console.log("  ./reset-password.sh --list");
    console.log("\nNote: This script must be run inside the Docker container with database access.");
    console.log("⚠️  For security, all password resets require interactive confirmation.");
    return;
  }

  if (args.includes("--list") || args.includes("-l")) {
    await listUsers();
    await prisma.$disconnect();
    return;
  }

  await resetUserPassword();
}

process.on("SIGINT", async () => {
  console.log("\n\n👋 Goodbye!");
  await prisma.$disconnect();
  process.exit(0);
});

process.on("SIGTERM", async () => {
  await prisma.$disconnect();
  process.exit(0);
});

if (require.main === module) {
  main().catch(console.error);
}
