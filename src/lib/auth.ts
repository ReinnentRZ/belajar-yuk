import crypto from "node:crypto";
import type { Role } from "@prisma/client";
import bcrypt from "bcryptjs";
import { jwtVerify, SignJWT } from "jose";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { sendPasswordResetEmail } from "@/lib/mailer";

export type SessionUser = {
  id: string;
  name: string;
  email: string;
  role: Role;
  avatarPath: string | null;
};

export interface SessionTokenPayload {
  userId: string;
  role: Role;
}

export type ActiveUserRecord = SessionUser & {
  isActive: boolean;
};

export type LookupUserById = (userId: string) => Promise<ActiveUserRecord | null>;

export interface CurrentUserDeps {
  readCookie?: () => Promise<string | undefined> | string | undefined;
  lookupUserById?: LookupUserById;
}

export const SESSION_COOKIE_NAME = "belajaryuk_session";
export const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 7;

const PLACEHOLDER_AUTH_SECRET = "ganti-dengan-secret-acak-minimal-32-karakter";
const FALLBACK_AUTH_SECRET = "dev-insecure-change-me-do-not-use-in-production";
const VALID_ROLES = new Set<Role>(["STUDENT", "TEACHER", "ADMIN"]);
const PASSWORD_RESET_TTL_MS = 60 * 60 * 1000;
const BCRYPT_ROUNDS = 10;

let hasWarnedProductionSecret = false;

const RegisterSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Nama minimal 2 karakter.")
    .max(100, "Nama maksimal 100 karakter."),
  email: z.string().trim().email("Format email tidak valid.").max(255),
  password: z
    .string()
    .min(8, "Password minimal 8 karakter.")
    .max(128, "Password maksimal 128 karakter."),
});

const LoginSchema = z.object({
  email: z.string().trim().email("Format email tidak valid.").max(255),
  password: z.string().min(1, "Password wajib diisi.").max(128),
});

const ResetPasswordSchema = z.object({
  token: z.string().trim().min(1, "Token reset password wajib diisi."),
  newPassword: z
    .string()
    .min(8, "Password baru minimal 8 karakter.")
    .max(128, "Password maksimal 128 karakter."),
});

function getAuthSecretBytes(): Uint8Array {
  const raw = process.env.AUTH_SECRET?.trim();
  const isMissingOrPlaceholder = !raw || raw === PLACEHOLDER_AUTH_SECRET;

  if (isMissingOrPlaceholder) {
    if (process.env.NODE_ENV === "production") {
      if (process.env.NEXT_PHASE === "phase-production-build") {
        if (!hasWarnedProductionSecret) {
          hasWarnedProductionSecret = true;
          console.warn(
            "[auth] PERINGATAN: AUTH_SECRET belum diisi saat build; pastikan AUTH_SECRET acak minimal 32 karakter diatur pada runtime produksi.",
          );
        }
        return new TextEncoder().encode(FALLBACK_AUTH_SECRET);
      }

      throw new Error(
        "AUTH_SECRET wajib diisi dengan string acak minimal 32 karakter saat NODE_ENV=production (tidak boleh kosong atau memakai nilai placeholder).",
      );
    }

    return new TextEncoder().encode(FALLBACK_AUTH_SECRET);
  }

  return new TextEncoder().encode(raw);
}

function isValidRole(value: unknown): value is Role {
  return typeof value === "string" && VALID_ROLES.has(value as Role);
}

function isUniqueEmailConstraintError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: string }).code === "P2002"
  );
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function toSessionUser(user: SessionUser): SessionUser {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    avatarPath: user.avatarPath ?? null,
  };
}

export function getDashboardPathForRole(role: Role): string {
  switch (role) {
    case "ADMIN":
      return "/admin";
    case "TEACHER":
      return "/pengajar";
    case "STUDENT":
    default:
      return "/belajar";
  }
}

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, BCRYPT_ROUNDS);
}

export async function verifyPassword(
  password: string,
  hash: string,
): Promise<boolean> {
  if (!password || !hash) {
    return false;
  }
  return bcrypt.compare(password, hash);
}

export async function signSessionToken(
  payload: SessionTokenPayload,
): Promise<string> {
  return new SignJWT({ role: payload.role })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(payload.userId)
    .setIssuedAt()
    .setExpirationTime(`${SESSION_MAX_AGE_SECONDS}s`)
    .sign(getAuthSecretBytes());
}

export async function verifySessionToken(
  token: string,
): Promise<SessionTokenPayload | null> {
  if (!token || typeof token !== "string") {
    return null;
  }

  const secret = getAuthSecretBytes();

  try {
    const { payload } = await jwtVerify(token, secret, {
      algorithms: ["HS256"],
    });

    if (
      typeof payload.sub !== "string" ||
      !payload.sub ||
      !isValidRole(payload.role)
    ) {
      return null;
    }

    return {
      userId: payload.sub,
      role: payload.role,
    };
  } catch {
    return null;
  }
}

/**
 * Verifies a session JWT and checks the backing user record so deactivated
 * accounts (`isActive = false`) are rejected immediately and role changes apply.
 */
export async function resolveActiveSessionUser(
  token: string | null | undefined,
  lookupUserById: LookupUserById,
): Promise<SessionUser | null> {
  if (!token) {
    return null;
  }

  const decoded = await verifySessionToken(token);
  if (!decoded) {
    return null;
  }

  const user = await lookupUserById(decoded.userId);
  if (!user || !user.isActive) {
    return null;
  }

  return toSessionUser(user);
}

async function defaultReadSessionCookie(): Promise<string | undefined> {
  const cookieStore = await cookies();
  return cookieStore.get(SESSION_COOKIE_NAME)?.value;
}

async function defaultLookupUserById(
  userId: string,
): Promise<ActiveUserRecord | null> {
  return prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      avatarPath: true,
      isActive: true,
    },
  });
}

export async function getCurrentUser(
  deps?: CurrentUserDeps,
): Promise<SessionUser | null> {
  const readCookie = deps?.readCookie ?? defaultReadSessionCookie;
  const lookupUserById = deps?.lookupUserById ?? defaultLookupUserById;
  const token = await readCookie();
  return resolveActiveSessionUser(token, lookupUserById);
}

export function resolvePublicBaseUrl(req?: Request): string {
  const envUrl = process.env.APP_URL?.trim();
  if (envUrl) {
    return envUrl.replace(/\/+$/, "");
  }

  if (req) {
    try {
      return new URL(req.url).origin.replace(/\/+$/, "");
    } catch {
      return "http://localhost:3000";
    }
  }

  return "http://localhost:3000";
}

export async function parseJsonWithSchema<T>(
  req: Request,
  schema: z.ZodType<T>,
): Promise<{ ok: true; data: T } | { ok: false; response: NextResponse }> {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Format permintaan JSON tidak valid." },
        { status: 400 },
      ),
    };
  }

  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Data permintaan tidak valid." },
        { status: 400 },
      ),
    };
  }

  return { ok: true, data: parsed.data };
}

export function shouldUseSecureCookies(req?: Request): boolean {
  const appUrl = (process.env.APP_URL ?? "").trim().toLowerCase();
  if (appUrl.startsWith("https://")) {
    return true;
  }

  const forwardedProto = req?.headers
    .get("x-forwarded-proto")
    ?.split(",")[0]
    ?.trim()
    .toLowerCase();
  if (forwardedProto === "https") {
    return true;
  }

  if (req) {
    try {
      return new URL(req.url).protocol === "https:";
    } catch {
      return false;
    }
  }

  return false;
}

export function setSessionCookie(
  response: NextResponse,
  token: string,
  req?: Request,
): void {
  response.cookies.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_MAX_AGE_SECONDS,
    secure: shouldUseSecureCookies(req),
  });
}

export function clearSessionCookie(
  response: NextResponse,
  req?: Request,
): void {
  response.cookies.set(SESSION_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 0,
    secure: shouldUseSecureCookies(req),
  });
}

/**
 * Guard for API Route Handlers: returns `{ user }` when authenticated & permitted,
 * or `{ response }` with JSON 401/403 otherwise.
 */
export async function requireApiUser(
  roles?: Role[],
  deps?: CurrentUserDeps,
): Promise<
  | { user: SessionUser; response?: never }
  | { user?: never; response: NextResponse }
> {
  const user = await getCurrentUser(deps);
  if (!user) {
    return {
      response: NextResponse.json(
        { error: "Silakan masuk terlebih dahulu." },
        { status: 401 },
      ),
    };
  }

  if (roles && roles.length > 0 && !roles.includes(user.role)) {
    return {
      response: NextResponse.json(
        { error: "Anda tidak memiliki izin untuk mengakses sumber daya ini." },
        { status: 403 },
      ),
    };
  }

  return { user };
}

/**
 * Guard for Server Components: redirects unauthenticated visitors to `/masuk`
 * and unauthorized roles to their own role dashboard.
 */
export async function requirePageUser(roles?: Role[]): Promise<SessionUser> {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/masuk");
  }

  if (roles && roles.length > 0 && !roles.includes(user.role)) {
    redirect(getDashboardPathForRole(user.role));
  }

  return user;
}

export const requireUser = requirePageUser;

export async function registerStudent(
  input: { name: string; email: string; password: string },
  db: typeof prisma = prisma,
): Promise<
  | { ok: true; user: SessionUser; token: string; redirectTo: string }
  | { ok: false; status: number; error: string }
> {
  const parsed = RegisterSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      status: 400,
      error: parsed.error.issues[0]?.message || "Data pendaftaran tidak valid.",
    };
  }

  const email = normalizeEmail(parsed.data.email);
  const existing = await db.user.findUnique({
    where: { email },
    select: { id: true },
  });
  if (existing) {
    return {
      ok: false,
      status: 409,
      error: "Email sudah terdaftar. Silakan masuk atau gunakan email lain.",
    };
  }

  const passwordHash = await hashPassword(parsed.data.password);

  try {
    const created = await db.user.create({
      data: {
        name: parsed.data.name,
        email,
        passwordHash,
        role: "STUDENT",
        isActive: true,
      },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        avatarPath: true,
      },
    });

    const user = toSessionUser(created);
    const token = await signSessionToken({ userId: user.id, role: user.role });

    return {
      ok: true,
      user,
      token,
      redirectTo: getDashboardPathForRole(user.role),
    };
  } catch (error) {
    if (isUniqueEmailConstraintError(error)) {
      return {
        ok: false,
        status: 409,
        error: "Email sudah terdaftar. Silakan masuk atau gunakan email lain.",
      };
    }
    throw error;
  }
}

export async function loginWithPassword(
  input: { email: string; password: string },
  db: typeof prisma = prisma,
): Promise<
  | { ok: true; user: SessionUser; token: string; redirectTo: string }
  | { ok: false; status: number; error: string }
> {
  const parsed = LoginSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      status: 400,
      error: parsed.error.issues[0]?.message || "Data masuk tidak valid.",
    };
  }

  const email = normalizeEmail(parsed.data.email);
  const user = await db.user.findUnique({
    where: { email },
    select: {
      id: true,
      name: true,
      email: true,
      passwordHash: true,
      role: true,
      avatarPath: true,
      isActive: true,
    },
  });

  if (!user || !user.passwordHash) {
    return {
      ok: false,
      status: 401,
      error: "Email atau password salah.",
    };
  }

  const passwordValid = await verifyPassword(
    parsed.data.password,
    user.passwordHash,
  );
  if (!passwordValid) {
    return {
      ok: false,
      status: 401,
      error: "Email atau password salah.",
    };
  }

  if (!user.isActive) {
    return {
      ok: false,
      status: 403,
      error: "Akun Anda sedang dinonaktifkan. Hubungi Admin untuk bantuan.",
    };
  }

  const sessionUser = toSessionUser(user);
  const token = await signSessionToken({
    userId: sessionUser.id,
    role: sessionUser.role,
  });

  return {
    ok: true,
    user: sessionUser,
    token,
    redirectTo: getDashboardPathForRole(sessionUser.role),
  };
}

export function hashResetToken(rawToken: string): string {
  return crypto.createHash("sha256").update(rawToken).digest("hex");
}

/**
 * Generates a single-use 32-byte random reset token, stores only its SHA-256 hash
 * in `PasswordResetToken` with a 1-hour expiry, and dispatches the reset URL via mailer.
 * Never leaks token values or whether the email exists.
 */
export async function createPasswordReset(
  emailInput: string,
  deps?: {
    db?: typeof prisma;
    appUrl?: string;
    sendEmail?: typeof sendPasswordResetEmail;
  },
): Promise<{ ok: true; requested: true }> {
  const db = deps?.db ?? prisma;
  const sendEmail = deps?.sendEmail ?? sendPasswordResetEmail;
  const email = normalizeEmail(emailInput);

  if (!email) {
    return { ok: true, requested: true };
  }

  const user = await db.user.findUnique({
    where: { email },
    select: { id: true, email: true, isActive: true },
  });

  if (!user || !user.isActive) {
    return { ok: true, requested: true };
  }

  const rawToken = crypto.randomBytes(32).toString("hex");
  const tokenHash = hashResetToken(rawToken);
  const now = new Date();
  const expiresAt = new Date(now.getTime() + PASSWORD_RESET_TTL_MS);

  await db.$transaction(async (tx) => {
    await tx.passwordResetToken.updateMany({
      where: { userId: user.id, usedAt: null },
      data: { usedAt: now },
    });

    await tx.passwordResetToken.create({
      data: {
        userId: user.id,
        tokenHash,
        expiresAt,
      },
    });
  });

  const baseUrl = (
    deps?.appUrl?.trim() ||
    process.env.APP_URL?.trim() ||
    "http://localhost:3000"
  ).replace(/\/+$/, "");
  const resetUrl = `${baseUrl}/reset-password?token=${encodeURIComponent(rawToken)}`;

  await sendEmail(user.email, resetUrl);

  return { ok: true, requested: true };
}

/**
 * Atomically consumes a password reset token inside a Prisma transaction and updates
 * the user's password hash.
 */
export async function consumePasswordReset(
  input: { token: string; newPassword: string },
  db: typeof prisma = prisma,
): Promise<{ ok: true } | { ok: false; status: number; error: string }> {
  const parsed = ResetPasswordSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      status: 400,
      error:
        parsed.error.issues[0]?.message ||
        "Data reset password tidak valid.",
    };
  }

  const tokenHash = hashResetToken(parsed.data.token);
  const passwordHash = await hashPassword(parsed.data.newPassword);

  return db.$transaction(async (tx) => {
    const now = new Date();
    const record = await tx.passwordResetToken.findUnique({
      where: { tokenHash },
      include: {
        user: {
          select: { id: true, isActive: true },
        },
      },
    });

    if (
      !record ||
      record.usedAt !== null ||
      record.expiresAt <= now ||
      !record.user.isActive
    ) {
      return {
        ok: false,
        status: 400,
        error: "Tautan reset password tidak valid atau sudah kedaluwarsa.",
      };
    }

    const updated = await tx.passwordResetToken.updateMany({
      where: {
        id: record.id,
        usedAt: null,
        expiresAt: { gt: now },
      },
      data: { usedAt: now },
    });

    if (updated.count !== 1) {
      return {
        ok: false,
        status: 400,
        error: "Tautan reset password sudah pernah digunakan atau kedaluwarsa.",
      };
    }

    await tx.user.update({
      where: { id: record.userId },
      data: { passwordHash },
    });

    return { ok: true };
  });
}
