import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { resolvePublicBaseUrl, shouldUseSecureCookies } from "@/lib/auth";
import {
  buildGoogleAuthUrl,
  getGoogleRedirectUri,
  isGoogleOAuthConfigured,
  OAUTH_STATE_COOKIE_NAME,
} from "@/lib/oauth-google";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const baseUrl = resolvePublicBaseUrl(req);

  if (!isGoogleOAuthConfigured()) {
    return NextResponse.redirect(
      new URL("/masuk?error=google_belum_aktif", baseUrl),
    );
  }

  const state = crypto.randomBytes(32).toString("hex");
  const redirectUri = getGoogleRedirectUri(baseUrl);
  const authUrl = buildGoogleAuthUrl(state, redirectUri);

  const response = NextResponse.redirect(authUrl);
  response.cookies.set(OAUTH_STATE_COOKIE_NAME, state, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 600,
    secure: shouldUseSecureCookies(req),
  });

  return response;
}
