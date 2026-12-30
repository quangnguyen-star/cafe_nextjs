// Mints a QA session the way the app's own sign-in does: finds or creates the user, then prints the signed
// NextAuth JWT that is the value of the session cookie. Run with the app's runtime deps and env (DATABASE_URL,
// NEXTAUTH_SECRET): node - <qa-login-email> <role> < scripts/qa-mint.cjs   (role is "" or ADMIN)
const { encode } = require("next-auth/jwt");
const { PrismaClient } = require("@prisma/client");
const { readFileSync } = require("node:fs");
const { homedir } = require("node:os");
const { join } = require("node:path");

const [email, roleArg] = process.argv.slice(-2);
if (!/^qa\+[^@\s]+@[^@\s]+$/i.test(email || "")) throw new Error("qa-mint: the email must be a qa+* address");
const requested = (roleArg || "").trim().toUpperCase();
if (requested !== "" && requested !== "ADMIN" && requested !== "CUSTOMER") {
  throw new Error("qa-mint: role must be ADMIN or CUSTOMER");
}
// Without a NEXTAUTH_SECRET in the env, the container start (Dockerfile CMD) makes one and keeps it in this file, in the
// app user's home directory (mode 600), not a shared temp directory.
function readSecret() {
  if (process.env.NEXTAUTH_SECRET) return process.env.NEXTAUTH_SECRET;
  try {
    return readFileSync(join(homedir(), ".nextauth-secret"), "utf8").trim();
  } catch {
    return "";
  }
}
const secret = readSecret();
if (!secret) throw new Error("qa-mint: NEXTAUTH_SECRET is empty");

const LIFETIME_SECONDS = 8 * 60 * 60;

async function main() {
  const prisma = new PrismaClient();
  try {
    const role = requested === "ADMIN" ? "ADMIN" : "CUSTOMER";
    // No passwordHash: the credentials provider refuses a user without one, so nobody can sign in as it.
    const user = await prisma.user.upsert({
      where: { email },
      create: { email, name: "QA User", role },
      update: requested === "ADMIN" ? { role } : {},
    });
    const token = await encode({
      token: { sub: user.id, email: user.email, name: user.name, role: user.role },
      secret,
      maxAge: LIFETIME_SECONDS,
    });
    process.stdout.write(token + "\n");
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
