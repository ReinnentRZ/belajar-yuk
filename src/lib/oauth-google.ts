import { normalizeEmail, toSessionUser, type SessionUser } from "@/lib/auth";
import { prisma } from "@/lib/db";

const GOOGLE_PROVIDER = "google";

export const OAUTH_STATE_COOKIE_NAME = "belajaryuk_oauth_state";

export function isGoogleOAuthConfigured(): boolean {
  return Boolean(
    process.env.GOOGLE_CLIENT_ID?.trim() &&
      process.env.GOOGLE_CLIENT_SECRET?.trim(),
  );
}

export function getGoogleRedirectUri(requestOrigin?: string): string {
  const baseUrl = (
    process.env.APP_URL?.trim() ||
    requestOrigin ||
    "http://localhost:3000"
  ).replace(/\/+$/, "");

  return `${baseUrl}/api/auth/google/callback`;
}

export function buildGoogleAuthUrl(
  state: string,
  redirectUri?: string,
): string {
  const clientId = process.env.GOOGLE_CLIENT_ID?.trim();
  if (!clientId || !process.env.GOOGLE_CLIENT_SECRET?.trim()) {
    throw new Error("Google OAuth belum dikonfigurasi.");
  }

  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri ?? getGoogleRedirectUri(),
    response_type: "code",
    scope: "openid email profile",
    state,
    prompt: "select_account",
  });

  return `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;
}

export interface GoogleUserInput {
  providerAccountId: string;
  email: string;
  name: string;
}

export async function upsertGoogleUser(
  input: GoogleUserInput,
  db: typeof prisma = prisma,
): Promise<
  | { ok: true; user: SessionUser }
  | { ok: false; reason: "INACTIVE" | "INVALID_PROFILE" }
> {
  const email = normalizeEmail(input.email);
  const providerAccountId = input.providerAccountId.trim();
  const displayName = input.name.trim() || email.split("@")[0] || "Siswa";

  if (!providerAccountId || !email) {
    return { ok: false, reason: "INVALID_PROFILE" };
  }

  const existingAccount = await db.account.findUnique({
    where: {
      provider_providerAccountId: {
        provider: GOOGLE_PROVIDER,
        providerAccountId,
      },
    },
    include: {
      user: {
        select: {
          id: true,
          name: true,
          email: true,
          role: true,
          avatarPath: true,
          isActive: true,
        },
      },
    },
  });

  if (existingAccount) {
    if (!existingAccount.user.isActive) {
      return { ok: false, reason: "INACTIVE" };
    }
    return { ok: true, user: toSessionUser(existingAccount.user) };
  }

  const existingUser = await db.user.findUnique({
    where: { email },
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      avatarPath: true,
      isActive: true,
    },
  });

  if (existingUser) {
    if (!existingUser.isActive) {
      return { ok: false, reason: "INACTIVE" };
    }

    await db.account.create({
      data: {
        provider: GOOGLE_PROVIDER,
        providerAccountId,
        userId: existingUser.id,
      },
    });

    return { ok: true, user: toSessionUser(existingUser) };
  }

  const createdUser = await db.user.create({
    data: {
      name: displayName,
      email,
      passwordHash: null,
      role: "STUDENT",
      isActive: true,
      accounts: {
        create: {
          provider: GOOGLE_PROVIDER,
          providerAccountId,
        },
      },
    },
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      avatarPath: true,
    },
  });

  return { ok: true, user: toSessionUser(createdUser) };
}
