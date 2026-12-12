import crypto from "node:crypto";
import { NextRequest } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { GET as googleCallbackRoute } from "@/app/api/auth/google/callback/route";
import { GET as googleStartRoute } from "@/app/api/auth/google/route";
import { POST as forgotPasswordRoute } from "@/app/api/auth/forgot-password/route";
import { POST as loginRoute } from "@/app/api/auth/login/route";
import { POST as logoutRoute } from "@/app/api/auth/logout/route";
import { POST as registerRoute } from "@/app/api/auth/register/route";
import {
  consumePasswordReset,
  createPasswordReset,
  getCurrentUser,
  getDashboardPathForRole,
  hashPassword,
  hashResetToken,
  loginWithPassword,
  registerStudent,
  requireApiUser,
  resolveActiveSessionUser,
  SESSION_COOKIE_NAME,
  signSessionToken,
  verifyPassword,
  verifySessionToken,
} from "@/lib/auth";
import { prisma } from "@/lib/db";
import { sendPasswordResetEmail } from "@/lib/mailer";
import {
  buildGoogleAuthUrl,
  isGoogleOAuthConfigured,
  OAUTH_STATE_COOKIE_NAME,
  upsertGoogleUser,
} from "@/lib/oauth-google";

const ORIGINAL_ENV = { ...process.env };

afterEach(() => {
  vi.unstubAllEnvs();
  process.env = { ...ORIGINAL_ENV };
  vi.restoreAllMocks();
});

describe("auth core", () => {
  it("maps each role to its dedicated dashboard", () => {
    expect(getDashboardPathForRole("STUDENT")).toBe("/belajar");
    expect(getDashboardPathForRole("TEACHER")).toBe("/pengajar");
    expect(getDashboardPathForRole("ADMIN")).toBe("/admin");
  });

  it("hashes passwords and signs/verifies JWT session tokens", async () => {
    const hash = await hashPassword("Rahasia123!");
    expect(hash).not.toBe("Rahasia123!");
    expect(await verifyPassword("Rahasia123!", hash)).toBe(true);
    expect(await verifyPassword("Salah", hash)).toBe(false);
    expect(await verifyPassword("", hash)).toBe(false);

    const token = await signSessionToken({ userId: "u1", role: "TEACHER" });
    const decoded = await verifySessionToken(token);
    expect(decoded).toEqual({ userId: "u1", role: "TEACHER" });

    expect(await verifySessionToken(`${token}tampered`)).toBeNull();
    expect(await verifySessionToken("")).toBeNull();
  });

  it("uses fallback secret in dev/test and throws in production when AUTH_SECRET is missing or placeholder", async () => {
    vi.stubEnv("NODE_ENV", "development");
    delete process.env.AUTH_SECRET;
    const devToken = await signSessionToken({ userId: "u-dev", role: "STUDENT" });
    expect(await verifySessionToken(devToken)).toEqual({
      userId: "u-dev",
      role: "STUDENT",
    });

    vi.stubEnv("AUTH_SECRET", "ganti-dengan-secret-acak-minimal-32-karakter");
    const devPlaceholderToken = await signSessionToken({
      userId: "u-dev-2",
      role: "TEACHER",
    });
    expect(await verifySessionToken(devPlaceholderToken)).toEqual({
      userId: "u-dev-2",
      role: "TEACHER",
    });

    vi.stubEnv("NODE_ENV", "production");
    delete process.env.NEXT_PHASE;
    delete process.env.AUTH_SECRET;
    await expect(
      signSessionToken({ userId: "u-prod", role: "ADMIN" }),
    ).rejects.toThrow(/AUTH_SECRET/);
    await expect(verifySessionToken(devToken)).rejects.toThrow(/AUTH_SECRET/);

    vi.stubEnv("AUTH_SECRET", "   ");
    await expect(
      signSessionToken({ userId: "u-prod", role: "ADMIN" }),
    ).rejects.toThrow(/AUTH_SECRET/);

    vi.stubEnv("AUTH_SECRET", "ganti-dengan-secret-acak-minimal-32-karakter");
    await expect(
      signSessionToken({ userId: "u-prod", role: "ADMIN" }),
    ).rejects.toThrow(/AUTH_SECRET/);
    await expect(verifySessionToken(devToken)).rejects.toThrow(/AUTH_SECRET/);

    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.stubEnv("NEXT_PHASE", "phase-production-build");
    const buildToken = await signSessionToken({ userId: "u-build", role: "ADMIN" });
    expect(await verifySessionToken(buildToken)).toEqual({
      userId: "u-build",
      role: "ADMIN",
    });
    expect(warnSpy).toHaveBeenCalled();

    delete process.env.NEXT_PHASE;
    vi.stubEnv("AUTH_SECRET", "real-production-secret-at-least-32-chars-long");
    const prodToken = await signSessionToken({ userId: "u-prod", role: "ADMIN" });
    expect(await verifySessionToken(prodToken)).toEqual({
      userId: "u-prod",
      role: "ADMIN",
    });
  });

  it("rejects valid token when DB user is deactivated (isActive = false) or missing", async () => {
    const token = await signSessionToken({ userId: "u-inactive", role: "STUDENT" });

    const inactiveUser = await resolveActiveSessionUser(token, async () => ({
      id: "u-inactive",
      name: "Nonaktif",
      email: "a@b.com",
      role: "STUDENT",
      avatarPath: null,
      isActive: false,
    }));
    expect(inactiveUser).toBeNull();

    const missingUser = await resolveActiveSessionUser(token, async () => null);
    expect(missingUser).toBeNull();
  });

  it("returns fresh DB user fields when active and enforces roles in requireApiUser", async () => {
    const token = await signSessionToken({ userId: "u1", role: "STUDENT" });
    const lookupUserById = async () => ({
      id: "u1",
      name: "Budi",
      email: "budi@mail.com",
      role: "TEACHER" as const,
      avatarPath: "avatar.png",
      isActive: true,
    });

    const current = await getCurrentUser({
      readCookie: async () => token,
      lookupUserById,
    });
    expect(current).toEqual({
      id: "u1",
      name: "Budi",
      email: "budi@mail.com",
      role: "TEACHER",
      avatarPath: "avatar.png",
    });

    const unauth = await requireApiUser(["TEACHER"], {
      readCookie: async () => undefined,
      lookupUserById,
    });
    expect(unauth.user).toBeUndefined();
    expect(unauth.response?.status).toBe(401);

    const forbidden = await requireApiUser(["ADMIN"], {
      readCookie: async () => token,
      lookupUserById,
    });
    expect(forbidden.user).toBeUndefined();
    expect(forbidden.response?.status).toBe(403);

    const allowed = await requireApiUser(["TEACHER", "ADMIN"], {
      readCookie: async () => token,
      lookupUserById,
    });
    expect(allowed.response).toBeUndefined();
    expect(allowed.user?.id).toBe("u1");
  });
});

describe("registerStudent and loginWithPassword", () => {
  it("registers new STUDENT with normalized email and rejects duplicates", async () => {
    const users: Array<{
      id: string;
      name: string;
      email: string;
      passwordHash: string | null;
      role: "STUDENT" | "TEACHER" | "ADMIN";
      avatarPath: string | null;
      isActive: boolean;
    }> = [];

    const fakeDb = {
      user: {
        findUnique: async ({ where }: { where: { email: string } }) =>
          users.find((u) => u.email === where.email) ?? null,
        create: async ({
          data,
        }: {
          data: {
            name: string;
            email: string;
            passwordHash: string;
            role: "STUDENT";
            isActive: boolean;
          };
        }) => {
          const created = {
            id: `u-${users.length + 1}`,
            avatarPath: null,
            ...data,
          };
          users.push(created);
          return created;
        },
      },
    };

    const res = await registerStudent(
      {
        name: "  Siti Aminah  ",
        email: "  SITI@Example.COM ",
        password: "Password123!",
      },
      fakeDb as never,
    );

    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.user.role).toBe("STUDENT");
      expect(res.user.email).toBe("siti@example.com");
      expect(res.user.name).toBe("Siti Aminah");
      expect(await verifySessionToken(res.token)).toEqual({
        userId: res.user.id,
        role: "STUDENT",
      });
    }

    const dup = await registerStudent(
      {
        name: "Siti Lain",
        email: "siti@example.com",
        password: "Password123!",
      },
      fakeDb as never,
    );
    expect(dup.ok).toBe(false);
    if (!dup.ok) {
      expect(dup.status).toBe(409);
    }
  });

  it("authenticates active users, blocks wrong passwords and deactivated users", async () => {
    const passwordHash = await hashPassword("SecretPass1!");
    const records = [
      {
        id: "u-teacher",
        name: "Pak Raka",
        email: "raka@school.id",
        passwordHash,
        role: "TEACHER" as const,
        avatarPath: null,
        isActive: true,
      },
      {
        id: "u-disabled",
        name: "Nonaktif",
        email: "off@school.id",
        passwordHash,
        role: "STUDENT" as const,
        avatarPath: null,
        isActive: false,
      },
      {
        id: "u-google",
        name: "Google Only",
        email: "g@school.id",
        passwordHash: null,
        role: "STUDENT" as const,
        avatarPath: null,
        isActive: true,
      },
    ];

    const fakeDb = {
      user: {
        findUnique: async ({ where }: { where: { email: string } }) =>
          records.find((u) => u.email === where.email) ?? null,
      },
    };

    const ok = await loginWithPassword(
      { email: " RAKA@school.id ", password: "SecretPass1!" },
      fakeDb as never,
    );
    expect(ok.ok).toBe(true);
    if (ok.ok) {
      expect(ok.redirectTo).toBe("/pengajar");
      expect(ok.user.role).toBe("TEACHER");
    }

    const badPass = await loginWithPassword(
      { email: "raka@school.id", password: "wrong" },
      fakeDb as never,
    );
    expect(badPass).toMatchObject({ ok: false, status: 401 });

    const googleOnly = await loginWithPassword(
      { email: "g@school.id", password: "SecretPass1!" },
      fakeDb as never,
    );
    expect(googleOnly).toMatchObject({ ok: false, status: 401 });

    const disabled = await loginWithPassword(
      { email: "off@school.id", password: "SecretPass1!" },
      fakeDb as never,
    );
    expect(disabled).toMatchObject({ ok: false, status: 403 });
  });
});

describe("password reset flow", () => {
  it("hashes reset token with SHA-256, does not return raw token, and consumes single-use atomically", async () => {
    const passwordHash = await hashPassword("OldPass123!");
    const userRecord = {
      id: "u-reset",
      email: "siswa@mail.com",
      passwordHash,
      isActive: true,
    };
    const tokenRows: Array<{
      id: string;
      userId: string;
      tokenHash: string;
      expiresAt: Date;
      usedAt: Date | null;
    }> = [];

    const fakeTx = {
      user: {
        findUnique: async ({ where }: { where: { email?: string; id?: string } }) => {
          if (where.email && where.email !== userRecord.email) return null;
          if (where.id && where.id !== userRecord.id) return null;
          return userRecord;
        },
        update: async ({ data }: { data: { passwordHash: string } }) => {
          userRecord.passwordHash = data.passwordHash;
          return userRecord;
        },
      },
      passwordResetToken: {
        updateMany: async ({
          where,
          data,
        }: {
          where: { id?: string; userId?: string; usedAt: null; expiresAt?: { gt: Date } };
          data: { usedAt: Date };
        }) => {
          let count = 0;
          for (const row of tokenRows) {
            if (where.id && row.id !== where.id) continue;
            if (where.userId && row.userId !== where.userId) continue;
            if (row.usedAt !== null) continue;
            if (where.expiresAt?.gt && !(row.expiresAt > where.expiresAt.gt)) continue;
            row.usedAt = data.usedAt;
            count += 1;
          }
          return { count };
        },
        create: async ({
          data,
        }: {
          data: { userId: string; tokenHash: string; expiresAt: Date };
        }) => {
          const row = { id: `prt-${tokenRows.length + 1}`, usedAt: null, ...data };
          tokenRows.push(row);
          return row;
        },
        findUnique: async ({ where }: { where: { tokenHash: string } }) => {
          const row = tokenRows.find((r) => r.tokenHash === where.tokenHash);
          if (!row) return null;
          return {
            ...row,
            user: { id: userRecord.id, isActive: userRecord.isActive },
          };
        },
      },
    };
    const fakeDb = {
      ...fakeTx,
      $transaction: async <T>(fn: (tx: typeof fakeTx) => Promise<T>) => fn(fakeTx),
    };

    let capturedResetUrl = "";
    const resetRes = await createPasswordReset("siswa@mail.com", {
      db: fakeDb as never,
      appUrl: "https://belajar.example.com",
      sendEmail: async (_to, url) => {
        capturedResetUrl = url;
        return { sent: false, mode: "log" };
      },
    });

    expect(resetRes).toEqual({ ok: true, requested: true });
    expect(JSON.stringify(resetRes)).not.toContain("token");
    expect(capturedResetUrl).toMatch(
      /^https:\/\/belajar\.example\.com\/reset-password\?token=[0-9a-f]{64}$/,
    );

    const rawToken = new URL(capturedResetUrl).searchParams.get("token")!;
    expect(tokenRows).toHaveLength(1);
    expect(tokenRows[0].tokenHash).toBe(
      crypto.createHash("sha256").update(rawToken).digest("hex"),
    );
    expect(tokenRows[0].tokenHash).toBe(hashResetToken(rawToken));
    expect(tokenRows[0].tokenHash).not.toBe(rawToken);
    expect(tokenRows[0].expiresAt.getTime()).toBeGreaterThan(Date.now() + 50 * 60 * 1000);

    // First consumption succeeds
    const consumed = await consumePasswordReset(
      { token: rawToken, newPassword: "NewPassword99!" },
      fakeDb as never,
    );
    expect(consumed).toEqual({ ok: true });
    expect(await verifyPassword("NewPassword99!", userRecord.passwordHash)).toBe(true);
    expect(tokenRows[0].usedAt).not.toBeNull();

    // Replay with the same token must fail (single-use)
    const replay = await consumePasswordReset(
      { token: rawToken, newPassword: "AnotherPassword99!" },
      fakeDb as never,
    );
    expect(replay.ok).toBe(false);
    expect(await verifyPassword("NewPassword99!", userRecord.passwordHash)).toBe(true);
  });

  it("rejects expired reset tokens and stays silent on unknown emails", async () => {
    const expiredHash = hashResetToken("expired-token-123456");
    const fakeTx = {
      user: {
        findUnique: async () => null,
      },
      passwordResetToken: {
        findUnique: async () => ({
          id: "prt-exp",
          userId: "u1",
          tokenHash: expiredHash,
          expiresAt: new Date(Date.now() - 1000),
          usedAt: null,
          user: { id: "u1", isActive: true },
        }),
      },
    };
    const fakeDb = {
      ...fakeTx,
      $transaction: async <T>(fn: (tx: typeof fakeTx) => Promise<T>) => fn(fakeTx),
    };

    const sendSpy = vi.fn(async () => ({ sent: true as const, mode: "smtp" as const }));
    const unknownRes = await createPasswordReset("tidakada@mail.com", {
      db: fakeDb as never,
      sendEmail: sendSpy,
    });
    expect(unknownRes).toEqual({ ok: true, requested: true });
    expect(sendSpy).not.toHaveBeenCalled();

    const expiredRes = await consumePasswordReset(
      { token: "expired-token-123456", newPassword: "NewPassword99!" },
      fakeDb as never,
    );
    expect(expiredRes.ok).toBe(false);
  });
});

describe("mailer and Google OAuth graceful degradation", () => {
  it("logs reset link safely when SMTP_HOST is unset", async () => {
    delete process.env.SMTP_HOST;
    const infoSpy = vi.spyOn(console, "info").mockImplementation(() => {});

    const res = await sendPasswordResetEmail(
      "siswa@mail.com",
      "http://localhost:3000/reset-password?token=abc",
    );

    expect(res).toEqual({ sent: false, mode: "log" });
    expect(infoSpy).toHaveBeenCalledTimes(1);
    expect(infoSpy.mock.calls[0]?.join(" ")).toContain("siswa@mail.com");
  });

  it("detects Google OAuth configuration and builds auth URL", () => {
    delete process.env.GOOGLE_CLIENT_ID;
    delete process.env.GOOGLE_CLIENT_SECRET;
    expect(isGoogleOAuthConfigured()).toBe(false);

    process.env.GOOGLE_CLIENT_ID = "client-123";
    process.env.GOOGLE_CLIENT_SECRET = "secret-456";
    process.env.APP_URL = "https://kelas.example.com";
    expect(isGoogleOAuthConfigured()).toBe(true);

    const url = new URL(buildGoogleAuthUrl("csrf-state-xyz"));
    expect(url.origin).toBe("https://accounts.google.com");
    expect(url.searchParams.get("client_id")).toBe("client-123");
    expect(url.searchParams.get("state")).toBe("csrf-state-xyz");
    expect(url.searchParams.get("redirect_uri")).toBe(
      "https://kelas.example.com/api/auth/google/callback",
    );
  });

  it("creates STUDENT user on first Google login and rejects deactivated users", async () => {
    const users: Array<{
      id: string;
      name: string;
      email: string;
      passwordHash: string | null;
      role: "STUDENT" | "TEACHER" | "ADMIN";
      avatarPath: string | null;
      isActive: boolean;
    }> = [];
    const accounts: Array<{
      id: string;
      provider: string;
      providerAccountId: string;
      userId: string;
    }> = [];

    const fakeDb = {
      account: {
        findUnique: async ({
          where,
        }: {
          where: { provider_providerAccountId: { provider: string; providerAccountId: string } };
        }) => {
          const acc = accounts.find(
            (a) =>
              a.provider === where.provider_providerAccountId.provider &&
              a.providerAccountId === where.provider_providerAccountId.providerAccountId,
          );
          if (!acc) return null;
          const user = users.find((u) => u.id === acc.userId)!;
          return { ...acc, user };
        },
        create: async ({
          data,
        }: {
          data: { provider: string; providerAccountId: string; userId: string };
        }) => {
          const acc = { id: `acc-${accounts.length + 1}`, ...data };
          accounts.push(acc);
          return acc;
        },
      },
      user: {
        findUnique: async ({ where }: { where: { email: string } }) =>
          users.find((u) => u.email === where.email) ?? null,
        create: async ({
          data,
        }: {
          data: {
            name: string;
            email: string;
            passwordHash: null;
            role: "STUDENT";
            isActive: boolean;
            accounts?: { create: { provider: string; providerAccountId: string } };
          };
        }) => {
          const user = {
            id: `u-${users.length + 1}`,
            name: data.name,
            email: data.email,
            passwordHash: data.passwordHash,
            role: data.role,
            avatarPath: null,
            isActive: data.isActive,
          };
          users.push(user);
          if (data.accounts?.create) {
            accounts.push({
              id: `acc-${accounts.length + 1}`,
              userId: user.id,
              ...data.accounts.create,
            });
          }
          return user;
        },
      },
    };

    const created = await upsertGoogleUser(
      {
        providerAccountId: "google-sub-1",
        email: "GoogleStudent@Example.com",
        name: "Anak Rajin",
      },
      fakeDb as never,
    );
    expect(created.ok).toBe(true);
    if (created.ok) {
      expect(created.user.role).toBe("STUDENT");
      expect(created.user.email).toBe("googlestudent@example.com");
    }

    // Deactivate user and test subsequent Google login
    users[0].isActive = false;
    const blocked = await upsertGoogleUser(
      {
        providerAccountId: "google-sub-1",
        email: "googlestudent@example.com",
        name: "Anak Rajin",
      },
      fakeDb as never,
    );
    expect(blocked).toEqual({ ok: false, reason: "INACTIVE" });
  });
});

describe("auth API route handlers", () => {
  it("degrades Google OAuth routes gracefully when credentials are unset and verifies CSRF state", async () => {
    delete process.env.GOOGLE_CLIENT_ID;
    delete process.env.GOOGLE_CLIENT_SECRET;

    const unconfiguredStart = await googleStartRoute(
      new Request("http://localhost:3000/api/auth/google"),
    );
    expect(unconfiguredStart.status).toBe(307);
    expect(unconfiguredStart.headers.get("location")).toBe(
      "http://localhost:3000/masuk?error=google_belum_aktif",
    );

    const unconfiguredCb = await googleCallbackRoute(
      new NextRequest("http://localhost:3000/api/auth/google/callback?code=abc&state=123"),
    );
    expect(unconfiguredCb.status).toBe(307);
    expect(unconfiguredCb.headers.get("location")).toBe(
      "http://localhost:3000/masuk?error=google_belum_aktif",
    );

    process.env.GOOGLE_CLIENT_ID = "client-123";
    process.env.GOOGLE_CLIENT_SECRET = "secret-456";
    process.env.APP_URL = "https://kelas.example.com";

    const configuredStart = await googleStartRoute(
      new Request("https://kelas.example.com/api/auth/google"),
    );
    expect(configuredStart.status).toBe(307);
    const location = configuredStart.headers.get("location")!;
    expect(location.startsWith("https://accounts.google.com/o/oauth2/v2/auth")).toBe(true);
    const stateCookie = configuredStart.cookies.get(OAUTH_STATE_COOKIE_NAME);
    expect(stateCookie?.value).toMatch(/^[0-9a-f]{64}$/);
    expect(stateCookie?.httpOnly).toBe(true);

    const badStateCb = await googleCallbackRoute(
      new NextRequest(
        "https://kelas.example.com/api/auth/google/callback?code=abc&state=wrong-state",
        {
          headers: {
            cookie: `${OAUTH_STATE_COOKIE_NAME}=${stateCookie!.value}`,
          },
        },
      ),
    );
    expect(badStateCb.status).toBe(307);
    expect(badStateCb.headers.get("location")).toBe(
      "https://kelas.example.com/masuk?error=google_state_tidak_valid",
    );
  });

  it("clears session cookie on logout and rejects malformed JSON cleanly", async () => {
    const logoutRes = await logoutRoute(
      new Request("http://localhost:3000/api/auth/logout", { method: "POST" }),
    );
    expect(logoutRes.status).toBe(200);
    const clearedCookie = logoutRes.cookies.get(SESSION_COOKIE_NAME);
    expect(clearedCookie?.value).toBe("");
    expect(clearedCookie?.maxAge).toBe(0);

    const badJsonRegister = await registerRoute(
      new Request("http://localhost:3000/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "{not-json",
      }),
    );
    expect(badJsonRegister.status).toBe(400);

    const badJsonLogin = await loginRoute(
      new Request("http://localhost:3000/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "{not-json",
      }),
    );
    expect(badJsonLogin.status).toBe(400);
  });

  it("never leaks reset tokens in /api/auth/forgot-password response", async () => {
    vi.spyOn(prisma.user, "findUnique").mockResolvedValueOnce(null);

    const res = await forgotPasswordRoute(
      new Request("http://localhost:3000/api/auth/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: "siswa@mail.com" }),
      }),
    );

    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toEqual({
      ok: true,
      message:
        "Jika email tersebut terdaftar, tautan reset password telah dikirim.",
    });
    expect(JSON.stringify(body)).not.toContain("token");
  });
});
