import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { NextResponse } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GET as getHealthRoute } from "@/app/api/health/route";
import { POST as postAvatarRoute } from "@/app/api/profile/avatar/route";
import {
  GET as getProfileRoute,
  PATCH as patchProfileRoute,
} from "@/app/api/profile/route";
import * as authModule from "@/lib/auth";
import * as bootstrapModule from "@/lib/bootstrap";
import { prisma } from "@/lib/db";
import { resolveSafeUploadPath, saveUploadFile } from "@/lib/storage";

const ORIGINAL_ENV = { ...process.env };

afterEach(() => {
  vi.restoreAllMocks();
  process.env = { ...ORIGINAL_ENV };
});

describe("profile APIs", () => {
  let tempRoot: string;

  beforeEach(async () => {
    tempRoot = await fs.mkdtemp(path.join(os.tmpdir(), "belajaryuk-profile-"));
    process.env.UPLOAD_ROOT = tempRoot;
  });

  afterEach(async () => {
    await fs.rm(tempRoot, { recursive: true, force: true });
  });

  it("requires authentication on GET /api/profile and omits passwordHash", async () => {
    vi.spyOn(authModule, "requireApiUser").mockResolvedValueOnce({
      response: NextResponse.json({ error: "Unauth" }, { status: 401 }),
    });
    const unauth = await getProfileRoute();
    expect(unauth.status).toBe(401);

    vi.spyOn(authModule, "requireApiUser").mockResolvedValueOnce({
      user: {
        id: "u1",
        name: "Budi",
        email: "budi@mail.com",
        role: "STUDENT",
        avatarPath: null,
      },
    });
    vi.spyOn(prisma.user, "findUnique").mockResolvedValueOnce({
      id: "u1",
      name: "Budi",
      email: "budi@mail.com",
      role: "STUDENT",
      avatarPath: null,
      teacherTitle: null,
      teacherBio: null,
      passwordHash: "hashed-secret",
      createdAt: new Date("2026-12-12T00:00:00Z"),
    } as never);

    const okRes = await getProfileRoute();
    expect(okRes.status).toBe(200);
    const body = await okRes.json();
    expect(body.profile.hasPassword).toBe(true);
    expect(JSON.stringify(body)).not.toContain("hashed-secret");
  });

  it("blocks STUDENT from updating teacherTitle/teacherBio and verifies currentPassword when changing password", async () => {
    vi.spyOn(authModule, "requireApiUser").mockResolvedValue({
      user: {
        id: "s1",
        name: "Siswa",
        email: "siswa@mail.com",
        role: "STUDENT",
        avatarPath: null,
      },
    });

    const studentTeacherFieldsRes = await patchProfileRoute(
      new Request("http://localhost:3000/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: "Siswa Baru",
          teacherTitle: "Profesor",
        }),
      }),
    );
    expect(studentTeacherFieldsRes.status).toBe(403);

    const existingHash = await authModule.hashPassword("OldSecret123!");
    vi.spyOn(prisma.user, "findUnique").mockResolvedValue({
      id: "s1",
      passwordHash: existingHash,
    } as never);

    const wrongCurrentPwRes = await patchProfileRoute(
      new Request("http://localhost:3000/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          currentPassword: "WrongPassword123!",
          newPassword: "NewPassword123!",
        }),
      }),
    );
    expect(wrongCurrentPwRes.status).toBe(400);

    const updateSpy = vi.spyOn(prisma.user, "update").mockResolvedValueOnce({
      id: "s1",
      name: "Siswa Updated",
      email: "siswa@mail.com",
      role: "STUDENT",
      avatarPath: null,
      teacherTitle: null,
      teacherBio: null,
    } as never);

    const okPwRes = await patchProfileRoute(
      new Request("http://localhost:3000/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: "Siswa Updated",
          currentPassword: "OldSecret123!",
          newPassword: "NewPassword123!",
        }),
      }),
    );
    expect(okPwRes.status).toBe(200);
    expect(updateSpy).toHaveBeenCalledTimes(1);
    const updateArg = updateSpy.mock.calls[0]?.[0] as {
      data: { passwordHash?: string; name?: string };
    };
    expect(updateArg.data.name).toBe("Siswa Updated");
    expect(
      await authModule.verifyPassword(
        "NewPassword123!",
        updateArg.data.passwordHash ?? "",
      ),
    ).toBe(true);
  });

  it("allows TEACHER to update teacherTitle/teacherBio and Google-only users to set initial password", async () => {
    vi.spyOn(authModule, "requireApiUser").mockResolvedValueOnce({
      user: {
        id: "t1",
        name: "Kak Raka",
        email: "raka@mail.com",
        role: "TEACHER",
        avatarPath: null,
      },
    });
    vi.spyOn(prisma.user, "findUnique").mockResolvedValueOnce({
      id: "t1",
      passwordHash: null,
    } as never);
    const updateSpy = vi.spyOn(prisma.user, "update").mockResolvedValueOnce({
      id: "t1",
      name: "Kak Raka",
      email: "raka@mail.com",
      role: "TEACHER",
      avatarPath: null,
      teacherTitle: "Mentor Matematika",
      teacherBio: "Pengajar berpengalaman.",
    } as never);

    const res = await patchProfileRoute(
      new Request("http://localhost:3000/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          teacherTitle: "Mentor Matematika",
          teacherBio: "Pengajar berpengalaman.",
          newPassword: "FirstPassword123!",
        }),
      }),
    );
    expect(res.status).toBe(200);
    const data = (
      updateSpy.mock.calls[0]?.[0] as {
        data: { teacherTitle?: string; teacherBio?: string; passwordHash?: string };
      }
    ).data;
    expect(data.teacherTitle).toBe("Mentor Matematika");
    expect(data.teacherBio).toBe("Pengajar berpengalaman.");
    expect(
      await authModule.verifyPassword("FirstPassword123!", data.passwordHash ?? ""),
    ).toBe(true);
  });

  it("validates avatar upload buffer, stores new UUID avatar, and deletes previous avatar", async () => {
    vi.spyOn(authModule, "requireApiUser").mockResolvedValue({
      user: {
        id: "u1",
        name: "Budi",
        email: "budi@mail.com",
        role: "STUDENT",
        avatarPath: null,
      },
    });

    // Reject HTML disguised as JPEG
    const fakeForm = new FormData();
    fakeForm.append(
      "file",
      new File([Buffer.from("<html>bad</html>")], "evil.jpg", {
        type: "image/jpeg",
      }),
    );
    const badRes = await postAvatarRoute(
      new Request("http://localhost:3000/api/profile/avatar", {
        method: "POST",
        body: fakeForm,
      }),
    );
    expect(badRes.status).toBe(400);

    // Reject oversized (>2 MB) JPEG
    const bigBuf = Buffer.concat([
      Buffer.from([0xff, 0xd8, 0xff]),
      Buffer.alloc(2 * 1024 * 1024),
    ]);
    const bigForm = new FormData();
    bigForm.append(
      "file",
      new File([bigBuf], "big.jpg", { type: "image/jpeg" }),
    );
    const bigRes = await postAvatarRoute(
      new Request("http://localhost:3000/api/profile/avatar", {
        method: "POST",
        body: bigForm,
      }),
    );
    expect(bigRes.status).toBe(400);

    // Prepare existing avatar on disk
    const oldPng = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    const oldSaved = await saveUploadFile("avatars", oldPng, "image/png");
    const oldPath = resolveSafeUploadPath("avatars", oldSaved.storedName)!;

    vi.spyOn(prisma.user, "findUnique").mockResolvedValueOnce({
      avatarPath: oldSaved.storedName,
    } as never);
    const updateSpy = vi.spyOn(prisma.user, "update").mockImplementation((async (
      args: { data: { avatarPath: string } },
    ) => ({
      id: "u1",
      name: "Budi",
      email: "budi@mail.com",
      role: "STUDENT",
      avatarPath: args.data.avatarPath,
    })) as never);

    const newJpg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);
    const goodForm = new FormData();
    goodForm.append(
      "file",
      new File([newJpg], "foto.jpg", { type: "image/jpeg" }),
    );
    const goodRes = await postAvatarRoute(
      new Request("http://localhost:3000/api/profile/avatar", {
        method: "POST",
        body: goodForm,
      }),
    );
    expect(goodRes.status).toBe(200);
    expect(updateSpy).toHaveBeenCalledTimes(1);
    const body = await goodRes.json();
    expect(body.avatarPath).toMatch(/\.jpg$/);
    expect(body.avatarUrl).toBe(`/api/files/media/avatars/${body.avatarPath}`);

    const newPath = resolveSafeUploadPath("avatars", body.avatarPath)!;
    const savedBytes = await fs.readFile(newPath);
    expect(savedBytes.equals(newJpg)).toBe(true);
    await expect(fs.access(oldPath)).rejects.toThrow();
  });
});

describe("health route and idempotent bootstrap seed", () => {
  let tempRoot: string;

  beforeEach(async () => {
    tempRoot = await fs.mkdtemp(path.join(os.tmpdir(), "belajaryuk-seed-"));
    process.env.UPLOAD_ROOT = tempRoot;
  });

  afterEach(async () => {
    await fs.rm(tempRoot, { recursive: true, force: true });
  });

  it("reports { ok: true, db: 'up' } when DB responds and 503 when DB fails", async () => {
    vi.spyOn(prisma, "$queryRaw").mockResolvedValueOnce([1] as never);
    vi.spyOn(bootstrapModule, "ensureSeededDatabase").mockResolvedValueOnce();

    const upRes = await getHealthRoute();
    expect(upRes.status).toBe(200);
    expect(await upRes.json()).toEqual({ ok: true, db: "up" });

    vi.spyOn(prisma, "$queryRaw").mockRejectedValueOnce(new Error("DB down"));
    const downRes = await getHealthRoute();
    expect(downRes.status).toBe(503);
    expect(await downRes.json()).toEqual({ ok: false, db: "down" });
  });

  it("seeds site settings, categories, users, 3 courses with 5-question quiz, and real PDFs idempotently", async () => {
    const state = {
      siteSettings: [] as Array<Record<string, unknown>>,
      categories: [] as Array<{ id: string; name: string; slug: string; order: number }>,
      users: [] as Array<{
        id: string;
        name: string;
        email: string;
        passwordHash: string;
        role: string;
        teacherTitle?: string | null;
        teacherBio?: string | null;
        isActive: boolean;
      }>,
      courses: [] as Array<Record<string, unknown>>,
      chapters: [] as Array<Record<string, unknown>>,
      lessons: [] as Array<Record<string, unknown>>,
      questions: [] as Array<Record<string, unknown>>,
    };

    const fakeDb = {
      siteSetting: {
        upsert: async ({
          where,
          create,
        }: {
          where: { id: string };
          update: Record<string, unknown>;
          create: Record<string, unknown>;
        }) => {
          const existing = state.siteSettings.find((s) => s.id === where.id);
          if (existing) return existing;
          const row = { ...create };
          state.siteSettings.push(row);
          return row;
        },
      },
      category: {
        upsert: async ({
          where,
          create,
        }: {
          where: { slug: string };
          update: Record<string, unknown>;
          create: { name: string; slug: string; order: number };
        }) => {
          const existing = state.categories.find((c) => c.slug === where.slug);
          if (existing) return existing;
          const row = { id: `cat-${state.categories.length + 1}`, ...create };
          state.categories.push(row);
          return row;
        },
      },
      user: {
        upsert: async ({
          where,
          create,
        }: {
          where: { email: string };
          update: Record<string, unknown>;
          create: {
            name: string;
            email: string;
            passwordHash: string;
            role: string;
            teacherTitle?: string | null;
            teacherBio?: string | null;
            isActive: boolean;
          };
        }) => {
          const existing = state.users.find((u) => u.email === where.email);
          if (existing) return existing;
          const row = { id: `user-${state.users.length + 1}`, ...create };
          state.users.push(row);
          return row;
        },
      },
      course: {
        count: async () => state.courses.length,
        create: async ({ data }: { data: Record<string, unknown> }) => {
          const courseId = `course-${state.courses.length + 1}`;
          const chaptersInput =
            (data.chapters as { create?: Array<Record<string, unknown>> } | undefined)
              ?.create ?? [];
          const { chapters: _c, ...courseFields } = data;
          const courseRow = { id: courseId, ...courseFields };
          state.courses.push(courseRow);

          for (const ch of chaptersInput) {
            const chapterId = `chap-${state.chapters.length + 1}`;
            const lessonsInput =
              (ch.lessons as { create?: Array<Record<string, unknown>> } | undefined)
                ?.create ?? [];
            const { lessons: _l, ...chapterFields } = ch;
            state.chapters.push({ id: chapterId, courseId, ...chapterFields });

            for (const ls of lessonsInput) {
              const lessonId = `les-${state.lessons.length + 1}`;
              const questionsInput =
                (ls.questions as { create?: Array<Record<string, unknown>> } | undefined)
                  ?.create ?? [];
              const { questions: _q, ...lessonFields } = ls;
              state.lessons.push({ id: lessonId, chapterId, ...lessonFields });

              for (const q of questionsInput) {
                state.questions.push({
                  id: `q-${state.questions.length + 1}`,
                  lessonId,
                  ...q,
                });
              }
            }
          }
          return courseRow;
        },
      },
      lesson: {
        findMany: async () =>
          state.lessons
            .filter((l) => typeof l.pdfPath === "string")
            .map((l) => ({ pdfPath: l.pdfPath as string, title: l.title as string })),
      },
    };

    await bootstrapModule.ensureSeededDatabase({
      db: fakeDb as never,
      force: true,
    });

    expect(state.siteSettings).toHaveLength(1);
    expect(state.categories.map((c) => c.name)).toEqual([
      "SD",
      "SMP",
      "SMA",
      "Kuliah",
    ]);
    expect(state.users.map((u) => u.email).sort()).toEqual([
      "admin@belajaryuk.local",
      "dina@belajaryuk.local",
      "raka@belajaryuk.local",
      "siswa@belajaryuk.local",
    ]);
    expect(state.courses).toHaveLength(3);
    expect(state.courses.every((c) => c.status === "PUBLISHED")).toBe(true);

    // Every seeded PDF exists on disk with valid %PDF-1.4 header
    const pdfLessons = state.lessons.filter((l) => typeof l.pdfPath === "string");
    expect(pdfLessons.length).toBeGreaterThanOrEqual(2);
    for (const l of pdfLessons) {
      const pdfFile = resolveSafeUploadPath("pdfs", l.pdfPath as string);
      expect(pdfFile).not.toBeNull();
      const buf = await fs.readFile(pdfFile!);
      expect(buf.subarray(0, 8).toString("ascii")).toBe("%PDF-1.4");
    }

    // At least one quiz lesson has 5 questions with explanations
    const quizCounts = new Map<string, number>();
    for (const q of state.questions) {
      const lid = q.lessonId as string;
      quizCounts.set(lid, (quizCounts.get(lid) ?? 0) + 1);
      expect(typeof q.explanation).toBe("string");
      expect((q.explanation as string).length).toBeGreaterThan(0);
    }
    expect(Array.from(quizCounts.values()).some((n) => n >= 5)).toBe(true);

    // Re-running seed must be idempotent (no duplicate courses/users/categories)
    await bootstrapModule.ensureSeededDatabase({
      db: fakeDb as never,
      force: true,
    });
    expect(state.courses).toHaveLength(3);
    expect(state.users).toHaveLength(4);
    expect(state.categories).toHaveLength(4);
  });
});
