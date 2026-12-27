import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { after, before, test } from "node:test";
import bcrypt from "bcryptjs";

import { useTestDatabase } from "../../../test-support/test-db";

const database = useTestDatabase();
let prisma: typeof import("../../shared/prisma").prisma;
let app: Awaited<ReturnType<typeof import("../../app").buildApp>>;
before(async () => {
  ({ prisma } = await import("../../shared/prisma"));
  const { buildApp } = await import("../../app");
  const { registerRoutes } = await import("../../routes");
  app = await buildApp();
  registerRoutes(app);
  await app.ready();
  await prisma.user.create({
    data: {
      id: "recovery-member",
      firstName: "Recovery",
      lastName: "Member",
      username: "recovery-member",
      email: "recovery@example.test",
      password: await bcrypt.hash("old-recovery-password", 4),
    },
  });
});
after(async () => {
  await app.close();
  await prisma.$disconnect();
  database.cleanup();
});
/** Runs the tool and gives each answer once its question is on the screen. */
function runTool(
  dialogue: Array<[question: string, answer: string]>
): Promise<{ code: number | null; output: string }> {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, ["--import", "tsx", "src/scripts/reset-password.ts"], {
      cwd: process.cwd(),
      env: process.env,
      stdio: ["pipe", "pipe", "pipe"],
    });
    let output = "",
      step = 0;
    const timer = setTimeout(() => {
      child.kill();
      reject(new Error(`Terminal recovery timed out: ${output}`));
    }, 60000);
    child.stdout.on("data", (chunk) => {
      output += chunk.toString();
      if (step < dialogue.length && output.includes(dialogue[step][0])) child.stdin.write(`${dialogue[step++][1]}\n`);
    });
    child.stderr.on("data", (chunk) => {
      output += chunk.toString();
    });
    child.on("error", reject);
    child.on("close", (code) => {
      clearTimeout(timer);
      resolve({ code, output });
    });
  });
}

test("SEC-04: real terminal password recovery revokes saved JWT and other recovery credentials", async () => {
  const { sessionClaims, createCredentialProof } = await import("./session");
  const claims = await sessionClaims("recovery-member");
  const token = app.jwt.sign(claims);
  await createCredentialProof(claims);
  await prisma.trustedDevice.create({
    data: { userId: claims.userId, deviceHash: "old-device", expiresAt: new Date(Date.now() + 60000) },
  });
  await prisma.passwordReset.create({
    data: { userId: claims.userId, token: "other-recovery", expiresAt: new Date(Date.now() + 60000) },
  });
  await prisma.loginChallenge.create({
    data: {
      id: "old-challenge",
      userId: claims.userId,
      fingerprint: "old-credential",
      expiresAt: new Date(Date.now() + 60000),
    },
  });
  const result = await runTool([
    ["Enter user email:", "recovery@example.test"],
    ["Do you want to reset the password for this user?", "y"],
    ["Enter new password:", "terminal-recovered-password"],
    ["Confirm new password:", "terminal-recovered-password"],
  ]);
  assert.equal(result.code, 0, result.output);
  assert.match(result.output, /Password reset successful/);
  assert.equal((await app.inject({ url: "/files", cookies: { token } })).statusCode, 401);
  const user = await prisma.user.findUniqueOrThrow({ where: { id: claims.userId } });
  assert.equal(await bcrypt.compare("terminal-recovered-password", user.password!), true);
  assert.equal(await prisma.trustedDevice.count({ where: { userId: claims.userId } }), 0);
  assert.equal(await prisma.loginChallenge.count({ where: { userId: claims.userId } }), 0);
  assert.equal(await prisma.credentialProof.count({ where: { userId: claims.userId } }), 0);
  const login = await app.inject({
    method: "POST",
    url: "/auth/login",
    payload: { emailOrUsername: "recovery-member", password: "terminal-recovered-password" },
  });
  assert.equal(login.statusCode, 200, login.body);
});

test("the tool finds an address with capitals, follows the shortest password and lets a blocked, inactive administrator back in", async () => {
  await prisma.user.create({
    data: {
      id: "last-admin",
      firstName: "Last",
      lastName: "Admin",
      username: "last-admin",
      email: "Last.Admin@Example.test",
      password: await bcrypt.hash("old-recovery-password", 4),
      isAdmin: true,
      isActive: false,
    },
  });
  await prisma.loginAttempt.create({ data: { userId: "last-admin", attempts: 50, lastAttempt: new Date() } });
  await prisma.appConfig.update({ where: { key: "passwordMinLength" }, data: { value: "12" } });

  const fresh = "a-long-new-one";
  const result = await runTool([
    ["Enter user email:", "last.admin@example.test"],
    ["Do you want to reset the password for this user?", "y"],
    ["Make active again?", "y"],
    ["Enter new password:", "only-eleven"],
    ["Password must be at least 12 characters long", fresh],
    ["Confirm new password:", fresh],
  ]);
  assert.equal(result.code, 0, result.output);
  const login = await app.inject({
    method: "POST",
    url: "/auth/login",
    payload: { emailOrUsername: "last-admin", password: fresh },
  });
  assert.equal(login.statusCode, 200, login.body);
});
