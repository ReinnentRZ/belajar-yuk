import crypto from "node:crypto";
import { type NextRequest, NextResponse } from "next/server";
import {
  getDashboardPathForRole,
  resolvePublicBaseUrl,
  setSessionCookie,
  shouldUseSecureCookies,
  signSessionToken,
} from "@/lib/auth";
import {
  getGoogleRedirectUri,
  isGoogleOAuthConfigured,
  OAUTH_STATE_COOKIE_NAME,
  upsertGoogleUser,
} from "@/lib/oauth-google";

export const dynamic = "force-dynamic";

function statesMatch(
  received: string | null | undefined,
  expected: string | null | undefined,
): boolean {
  if (!received || !expected) {
    return false;
  }
  const bufA = Buffer.from(received);
  const bufB = Buffer.from(expected);
  if (bufA.length !== bufB.length) {
    return false;
  }
  return crypto.timingSafeEqual(bufA, bufB);
}

function clearOAuthStateCookie(response: NextResponse, req: Request): void {
  response.cookies.set(OAUTH_STATE_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 0,
    secure: shouldUseSecureCookies(req),
  });
}

function redirectWithAuthError(
  baseUrl: string,
  errorCode: string,
  req: Request,
): NextResponse {
  const response = NextResponse.redirect(
    new URL(`/masuk?error=${encodeURIComponent(errorCode)}`, baseUrl),
  );
  clearOAuthStateCookie(response, req);
  return response;
}

export async function GET(req: NextRequest) {
  const baseUrl = resolvePublicBaseUrl(req);

  if (!isGoogleOAuthConfigured()) {
    return redirectWithAuthError(baseUrl, "google_belum_aktif", req);
  }

  const oauthError = req.nextUrl.searchParams.get("error");
  if (oauthError) {
    return redirectWithAuthError(baseUrl, "google_dibatalkan", req);
  }

  const code = req.nextUrl.searchParams.get("code");
  const state = req.nextUrl.searchParams.get("state");
  const cookieState = req.cookies.get(OAUTH_STATE_COOKIE_NAME)?.value;

  if (!code || !statesMatch(state, cookieState)) {
    return redirectWithAuthError(baseUrl, "google_state_tidak_valid", req);
  }

  try {
    const clientId = process.env.GOOGLE_CLIENT_ID?.trim() ?? "";
    const clientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim() ?? "";
    const redirectUri = getGoogleRedirectUri(baseUrl);

    const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: new URLSearchParams({
        code,
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: redirectUri,
        grant_type: "authorization_code",
      }),
    });

    if (!tokenRes.ok) {
      return redirectWithAuthError(baseUrl, "google_gagal", req);
    }

    const tokenData = (await tokenRes.json()) as { access_token?: string };
    if (!tokenData.access_token) {
      return redirectWithAuthError(baseUrl, "google_gagal", req);
    }

    const userInfoRes = await fetch(
      "https://openidconnect.googleapis.com/v1/userinfo",
      {
        headers: {
          Authorization: `Bearer ${tokenData.access_token}`,
        },
      },
    );

    if (!userInfoRes.ok) {
      return redirectWithAuthError(baseUrl, "google_gagal", req);
    }

    const profile = (await userInfoRes.json()) as {
      sub?: string;
      email?: string;
      email_verified?: boolean;
      name?: string;
    };

    if (!profile.sub || !profile.email || profile.email_verified !== true) {
      return redirectWithAuthError(baseUrl, "google_email_belum_terverifikasi", req);
    }

    const upserted = await upsertGoogleUser({
      providerAccountId: profile.sub,
      email: profile.email,
      name: profile.name ?? "",
    });

    if (!upserted.ok) {
      const codeParam =
        upserted.reason === "INACTIVE" ? "akun_nonaktif" : "google_gagal";
      return redirectWithAuthError(baseUrl, codeParam, req);
    }

    const sessionToken = await signSessionToken({
      userId: upserted.user.id,
      role: upserted.user.role,
    });

    const destination = getDashboardPathForRole(upserted.user.role);
    const response = NextResponse.redirect(new URL(destination, baseUrl));
    clearOAuthStateCookie(response, req);
    setSessionCookie(response, sessionToken, req);
    return response;
  } catch (err) {
    console.error("[oauth-google] Gagal memproses callback Google:", err);
    return redirectWithAuthError(baseUrl, "google_gagal", req);
  }
}
