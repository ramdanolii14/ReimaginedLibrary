import { readFileSync } from "node:fs";
import { cookies } from "next/headers";
import { jwtVerify, SignJWT } from "jose";

export const SESSION_COOKIE = "reimagined_library_session";
const SESSION_DURATION_SECONDS = 60 * 60 * 24 * 7;
const BCRYPT_HASH_PATTERN = /^\$2[aby]\$\d{2}\$[./A-Za-z0-9]{53}$/;

function getSecret(): Uint8Array {
  const secret = process.env.AUTH_SECRET;

  if (!secret || secret.length < 32) {
    throw new Error("AUTH_SECRET must contain at least 32 characters.");
  }

  return new TextEncoder().encode(secret);
}

/**
 * Next.js expands dollar expressions in environment files. An unescaped
 * bcrypt hash can therefore be truncated before it reaches process.env.
 * Prefer a valid process environment value, then read the raw local env
 * file as a compatibility fallback for existing installations.
 */
export function getAdminPasswordHash(): string {
  const environmentHash = process.env.ADMIN_PASSWORD_HASH?.trim() || "";

  if (BCRYPT_HASH_PATTERN.test(environmentHash)) {
    return environmentHash;
  }

  for (const filename of [".env.local", ".env"]) {
    try {
      const contents = readFileSync(filename, "utf8");
      const match = contents.match(/^\s*(?:export\s+)?ADMIN_PASSWORD_HASH\s*=\s*(.*?)\s*$/m);

      if (!match) continue;

      let candidate = match[1].trim();

      if (
        (candidate.startsWith('"') && candidate.endsWith('"')) ||
        (candidate.startsWith("'") && candidate.endsWith("'"))
      ) {
        candidate = candidate.slice(1, -1);
      }

      candidate = candidate.replace(/\\\$/g, "$");

      if (BCRYPT_HASH_PATTERN.test(candidate)) {
        return candidate;
      }
    } catch {
      // The env file may not exist in production. Use the process env value.
    }
  }

  return "";
}

export async function createAdminToken(email: string): Promise<string> {
  return new SignJWT({ email, role: "admin" })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("7d")
    .sign(getSecret());
}

export async function getAdminSession(): Promise<{ email: string } | null> {
  try {
    const cookieStore = await cookies();
    const token = cookieStore.get(SESSION_COOKIE)?.value;
    if (!token) return null;

    const { payload } = await jwtVerify(token, getSecret());
    if (payload.role !== "admin" || typeof payload.email !== "string") return null;

    return { email: payload.email };
  } catch {
    return null;
  }
}

export const sessionCookieOptions = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax" as const,
  path: "/",
  maxAge: SESSION_DURATION_SECONDS,
};
