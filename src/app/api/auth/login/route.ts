import { compare } from "bcryptjs";
import { NextRequest, NextResponse } from "next/server";
import {
  createAdminToken,
  getAdminPasswordHash,
  SESSION_COOKIE,
  sessionCookieOptions,
} from "@/lib/auth";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    const password = typeof body.password === "string" ? body.password : "";
    const adminEmail = process.env.ADMIN_EMAIL?.trim().toLowerCase();
    const passwordHash = getAdminPasswordHash();

    if (!adminEmail || !passwordHash || !process.env.AUTH_SECRET) {
      return NextResponse.json(
        { error: "Administrator credentials are not configured correctly on the server." },
        { status: 503 },
      );
    }

    if (!email || !password || email !== adminEmail || !(await compare(password, passwordHash))) {
      return NextResponse.json({ error: "The email or password is incorrect." }, { status: 401 });
    }

    const token = await createAdminToken(adminEmail);
    const response = NextResponse.json({ ok: true });
    response.cookies.set(SESSION_COOKIE, token, sessionCookieOptions);
    return response;
  } catch (error) {
    console.error("Administrator login failed:", error);
    return NextResponse.json({ error: "Unable to process the sign-in request." }, { status: 400 });
  }
}
