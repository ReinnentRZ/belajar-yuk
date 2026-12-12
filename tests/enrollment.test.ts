import { NextResponse } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { POST as postEnrollmentsRoute } from "@/app/api/enrollments/route";
import * as authModule from "@/lib/auth";
import { prisma } from "@/lib/db";
import {
  buildWhatsappCheckoutUrl,
  decideEnrollmentTransition,
  getStudentDashboardData,
  requestCourseEnrollment,
} from "@/lib/enrollment";

afterEach(() => {
  vi.restoreAllMocks();
});

describe("enrollment state machine & WhatsApp checkout helper", () => {
  it("auto-activates free courses and creates PENDING for paid courses", () => {
    expect(decideEnrollmentTransition(0, null)).toEqual({
      allowed: true,
      nextStatus: "ACTIVE",
    });
    expect(decideEnrollmentTransition(150000, null)).toEqual({
      allowed: true,
      nextStatus: "PENDING",
    });
    expect(decideEnrollmentTransition(150000, "PENDING")).toEqual({
      allowed: true,
      nextStatus: "PENDING",
    });
  });

  it("allows REJECTED students to re-submit but blocks REVOKED and ALREADY_ACTIVE", () => {
    expect(decideEnrollmentTransition(150000, "REJECTED")).toEqual({
      allowed: true,
      nextStatus: "PENDING",
    });
    expect(decideEnrollmentTransition(0, "REJECTED")).toEqual({
      allowed: true,
      nextStatus: "ACTIVE",
    });
    expect(decideEnrollmentTransition(150000, "REVOKED")).toEqual({
      allowed: false,
      reason: "REVOKED",
    });
    expect(decideEnrollmentTransition(0, "REVOKED")).toEqual({
      allowed: false,
      reason: "REVOKED",
    });
    expect(decideEnrollmentTransition(150000, "ACTIVE")).toEqual({
      allowed: false,
      reason: "ALREADY_ACTIVE",
    });
    expect(decideEnrollmentTransition(0, "ACTIVE")).toEqual({
      allowed: false,
      reason: "ALREADY_ACTIVE",
    });
  });

  it("formats WhatsApp confirmation URL cleanly with normalized Indonesian phone number", () => {
    const url = buildWhatsappCheckoutUrl("0812-3456-789", {
      studentName: "Budi",
      studentEmail: "budi@mail.com",
      courseTitle: "Aljabar SMA",
      price: 149000,
    });
    expect(url).toMatch(/^https:\/\/wa\.me\/628123456789\?text=/);
    const decoded = decodeURIComponent(url);
    expect(decoded).toContain("Aljabar SMA");
    expect(decoded).toContain("Budi");
    expect(decoded).toContain("budi@mail.com");
    expect(decoded).toContain("Rp 149.000");

    const plusUrl = buildWhatsappCheckoutUrl("+62 813-9999-0001", {
      studentName: "Sari",
      studentEmail: "sari@mail.com",
      courseTitle: "Fisika Dasar",
      price: 200000,
    });
    expect(plusUrl).toMatch(/^https:\/\/wa\.me\/6281399990001\?text=/);
  });
});

describe("requestCourseEnrollment service", () => {
  function createFakeDb(seed?: {
    existingEnrollment?: {
      id: string;
      status: "PENDING" | "ACTIVE" | "REJECTED" | "REVOKED";
      approvedById: string | null;
      approvedAt: Date | null;
    } | null;
    course?: {
      id: string;
      title: string;
      slug: string;
      price: number;
      status: "DRAFT" | "PUBLISHED";
    } | null;
  }) {
    const state = {
      user: {
        id: "student-1",
        name: "Budi Santoso",
        email: "budi@mail.com",
        isActive: true,
      },
      course:
        seed?.course === undefined
          ? {
              id: "course-1",
              title: "Aljabar SMA",
              slug: "aljabar-sma",
              price: 149000,
              status: "PUBLISHED" as const,
            }
          : seed.course,
      enrollment: seed?.existingEnrollment ?? null,
    };

    const upsertSpy = vi.fn(
      async ({
        create,
        update,
      }: {
        where: { userId_courseId: { userId: string; courseId: string } };
        create: {
          userId: string;
          courseId: string;
          status: "PENDING" | "ACTIVE";
          approvedById: string | null;
          approvedAt: Date | null;
        };
        update: {
          status: "PENDING" | "ACTIVE";
          approvedById: string | null;
          approvedAt: Date | null;
        };
      }) => {
        if (state.enrollment) {
          state.enrollment = {
            ...state.enrollment,
            ...update,
          };
        } else {
          state.enrollment = {
            id: "enr-1",
            status: create.status,
            approvedById: create.approvedById,
            approvedAt: create.approvedAt,
          };
        }
        return state.enrollment;
      },
    );

    const db = {
      user: {
        findUnique: vi.fn(async () => state.user),
      },
      course: {
        findFirst: vi.fn(async ({ where }: { where: { id: string; status: string } }) =>
          state.course &&
          state.course.id === where.id &&
          state.course.status === where.status
            ? state.course
            : null,
        ),
      },
      enrollment: {
        findUnique: vi.fn(async () => state.enrollment),
        upsert: upsertSpy,
      },
      siteSetting: {
        findFirst: vi.fn(async () => ({
          brandName: "BelajarYuk",
          brandTagline: "Belajar Terarah",
          whatsappNumber: "0812-3456-7890",
        })),
      },
    };

    return { db, state, upsertSpy };
  }

  it("auto-activates free published courses and sets approvedAt", async () => {
    const { db, state, upsertSpy } = createFakeDb({
      course: {
        id: "course-free",
        title: "Matematika SD Gratis",
        slug: "matematika-sd-gratis",
        price: 0,
        status: "PUBLISHED",
      },
    });

    const result = await requestCourseEnrollment("student-1", "course-free", db as never);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.httpStatus).toBe(201);
      expect(result.status).toBe("ACTIVE");
      expect(result.whatsappUrl).toBeNull();
    }
    expect(upsertSpy).toHaveBeenCalledTimes(1);
    expect(state.enrollment?.status).toBe("ACTIVE");
    expect(state.enrollment?.approvedAt).toBeInstanceOf(Date);
    expect(state.enrollment?.approvedById).toBeNull();
  });

  it("clears approvedById and approvedAt when REJECTED student re-submits paid course", async () => {
    const { db, state } = createFakeDb({
      existingEnrollment: {
        id: "enr-1",
        status: "REJECTED",
        approvedById: "admin-1",
        approvedAt: new Date("2026-01-01T00:00:00Z"),
      },
    });

    const result = await requestCourseEnrollment("student-1", "course-1", db as never);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.httpStatus).toBe(200);
      expect(result.status).toBe("PENDING");
      expect(result.whatsappUrl).toMatch(/^https:\/\/wa\.me\/6281234567890\?text=/);
    }
    expect(state.enrollment?.status).toBe("PENDING");
    expect(state.enrollment?.approvedById).toBeNull();
    expect(state.enrollment?.approvedAt).toBeNull();
  });

  it("rejects unpublished/missing courses with 404, REVOKED with 403, and ACTIVE with 409", async () => {
    const draftCase = createFakeDb({
      course: {
        id: "course-draft",
        title: "Draft",
        slug: "draft",
        price: 0,
        status: "DRAFT",
      },
    });
    const draftRes = await requestCourseEnrollment(
      "student-1",
      "course-draft",
      draftCase.db as never,
    );
    expect(draftRes).toMatchObject({ ok: false, status: 404 });

    const revokedCase = createFakeDb({
      existingEnrollment: {
        id: "enr-rev",
        status: "REVOKED",
        approvedById: "admin-1",
        approvedAt: new Date(),
      },
    });
    const revokedRes = await requestCourseEnrollment(
      "student-1",
      "course-1",
      revokedCase.db as never,
    );
    expect(revokedRes).toMatchObject({
      ok: false,
      status: 403,
      reason: "REVOKED",
    });
    expect(revokedCase.upsertSpy).not.toHaveBeenCalled();

    const activeCase = createFakeDb({
      existingEnrollment: {
        id: "enr-act",
        status: "ACTIVE",
        approvedById: "admin-1",
        approvedAt: new Date(),
      },
    });
    const activeRes = await requestCourseEnrollment(
      "student-1",
      "course-1",
      activeCase.db as never,
    );
    expect(activeRes).toMatchObject({
      ok: false,
      status: 409,
      reason: "ALREADY_ACTIVE",
    });
    expect(activeCase.upsertSpy).not.toHaveBeenCalled();
  });
});

describe("POST /api/enrollments route handler", () => {
  it("returns 401 when unauthenticated and 400 on invalid payload", async () => {
    vi.spyOn(authModule, "requireApiUser").mockResolvedValueOnce({
      response: NextResponse.json({ error: "Unauth" }, { status: 401 }),
    });
    const unauth = await postEnrollmentsRoute(
      new Request("http://localhost:3000/api/enrollments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ courseId: "c1" }),
      }),
    );
    expect(unauth.status).toBe(401);

    vi.spyOn(authModule, "requireApiUser").mockResolvedValue({
      user: {
        id: "s1",
        name: "Budi",
        email: "budi@mail.com",
        role: "STUDENT",
        avatarPath: null,
      },
    });

    const badJson = await postEnrollmentsRoute(
      new Request("http://localhost:3000/api/enrollments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "{invalid",
      }),
    );
    expect(badJson.status).toBe(400);

    const emptyCourseId = await postEnrollmentsRoute(
      new Request("http://localhost:3000/api/enrollments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ courseId: "   " }),
      }),
    );
    expect(emptyCourseId.status).toBe(400);
  });

  it("returns 201 with whatsappUrl for paid course, 403 for REVOKED, and 409 for ACTIVE", async () => {
    vi.spyOn(authModule, "requireApiUser").mockResolvedValue({
      user: {
        id: "s1",
        name: "Budi",
        email: "budi@mail.com",
        role: "STUDENT",
        avatarPath: null,
      },
    });
    vi.spyOn(prisma.user, "findUnique").mockResolvedValue({
      id: "s1",
      name: "Budi",
      email: "budi@mail.com",
      isActive: true,
    } as never);
    vi.spyOn(prisma.course, "findFirst").mockResolvedValue({
      id: "c-paid",
      title: "Kalkulus Dasar",
      slug: "kalkulus-dasar",
      price: 199000,
      status: "PUBLISHED",
    } as never);
    vi.spyOn(prisma.siteSetting, "findFirst").mockResolvedValue({
      brandName: "BelajarYuk",
      brandTagline: "Belajar Terarah",
      whatsappNumber: "081122334455",
    } as never);

    vi.spyOn(prisma.enrollment, "findUnique").mockResolvedValueOnce(null);
    vi.spyOn(prisma.enrollment, "upsert").mockResolvedValueOnce({
      id: "enr-new",
      status: "PENDING",
    } as never);

    const paidRes = await postEnrollmentsRoute(
      new Request("http://localhost:3000/api/enrollments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ courseId: "c-paid" }),
      }),
    );
    expect(paidRes.status).toBe(201);
    const paidBody = await paidRes.json();
    expect(paidBody.status).toBe("PENDING");
    expect(paidBody.whatsappUrl).toMatch(/^https:\/\/wa\.me\/6281122334455\?text=/);

    vi.spyOn(prisma.enrollment, "findUnique").mockResolvedValueOnce({
      id: "enr-revoked",
      status: "REVOKED",
    } as never);
    const revokedRes = await postEnrollmentsRoute(
      new Request("http://localhost:3000/api/enrollments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ courseId: "c-paid" }),
      }),
    );
    expect(revokedRes.status).toBe(403);
    expect(await revokedRes.json()).toEqual({
      error: "Akses kelas Anda dikunci oleh Admin. Silakan hubungi Admin.",
    });

    vi.spyOn(prisma.enrollment, "findUnique").mockResolvedValueOnce({
      id: "enr-active",
      status: "ACTIVE",
    } as never);
    const activeRes = await postEnrollmentsRoute(
      new Request("http://localhost:3000/api/enrollments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ courseId: "c-paid" }),
      }),
    );
    expect(activeRes.status).toBe(409);
    expect(await activeRes.json()).toEqual({
      error: "Anda sudah terdaftar aktif di kelas ini.",
    });
  });
});

describe("getStudentDashboardData", () => {
  it("groups enrollments and calculates lesson progress percentages accurately", async () => {
    const fakeDb = {
      enrollment: {
        findMany: vi.fn().mockResolvedValue([
          {
            id: "enr-1",
            status: "ACTIVE",
            createdAt: new Date("2026-12-10T00:00:00Z"),
            updatedAt: new Date("2026-12-11T00:00:00Z"),
            approvedAt: new Date("2026-12-10T01:00:00Z"),
            course: {
              id: "c1",
              title: "Matematika SD",
              slug: "matematika-sd",
              summary: "Belajar pecahan",
              price: 0,
              thumbnailPath: null,
              category: { id: "cat-1", name: "SD", slug: "sd" },
              teacher: {
                id: "t1",
                name: "Kak Dina",
                avatarPath: "dina.png",
                teacherTitle: "Guru SD",
              },
              chapters: [
                {
                  id: "ch1",
                  lessons: [
                    { id: "l1", progresses: [{ id: "lp1" }] },
                    { id: "l2", progresses: [{ id: "lp2" }] },
                    { id: "l3", progresses: [] },
                  ],
                },
              ],
            },
          },
          {
            id: "enr-2",
            status: "PENDING",
            createdAt: new Date("2026-12-11T00:00:00Z"),
            updatedAt: new Date("2026-12-11T00:00:00Z"),
            approvedAt: null,
            course: {
              id: "c2",
              title: "Aljabar SMA",
              slug: "aljabar-sma",
              summary: "Aljabar lengkap",
              price: 149000,
              thumbnailPath: "thumb.jpg",
              category: { id: "cat-3", name: "SMA", slug: "sma" },
              teacher: {
                id: "t2",
                name: "Kak Raka",
                avatarPath: null,
                teacherTitle: "Mentor SMA",
              },
              chapters: [
                {
                  id: "ch2",
                  lessons: [{ id: "l4", progresses: [] }],
                },
              ],
            },
          },
          {
            id: "enr-3",
            status: "REJECTED",
            createdAt: new Date("2026-12-09T00:00:00Z"),
            updatedAt: new Date("2026-12-10T00:00:00Z"),
            approvedAt: null,
            course: {
              id: "c3",
              title: "Fisika SMA",
              slug: "fisika-sma",
              summary: "Mekanika dasar",
              price: 199000,
              thumbnailPath: null,
              category: { id: "cat-3", name: "SMA", slug: "sma" },
              teacher: {
                id: "t2",
                name: "Kak Raka",
                avatarPath: null,
                teacherTitle: "Mentor SMA",
              },
              chapters: [],
            },
          },
          {
            id: "enr-4",
            status: "REVOKED",
            createdAt: new Date("2026-12-08T00:00:00Z"),
            updatedAt: new Date("2026-12-09T00:00:00Z"),
            approvedAt: null,
            course: {
              id: "c4",
              title: "Kimia SMA",
              slug: "kimia-sma",
              summary: "Stoikiometri",
              price: 129000,
              thumbnailPath: null,
              category: { id: "cat-3", name: "SMA", slug: "sma" },
              teacher: {
                id: "t2",
                name: "Kak Raka",
                avatarPath: null,
                teacherTitle: "Mentor SMA",
              },
              chapters: [],
            },
          },
        ]),
      },
    };

    const data = await getStudentDashboardData(
      {
        userId: "s1",
        studentName: "Budi",
        studentEmail: "budi@mail.com",
        whatsappNumber: "08123456789",
      },
      fakeDb as never,
    );

    expect(data.activeCourses).toHaveLength(1);
    expect(data.activeCourses[0]).toMatchObject({
      courseId: "c1",
      courseSlug: "matematika-sd",
      completedLessons: 2,
      totalLessons: 3,
      progressPercent: 67,
    });
    expect(data.pendingOrAttentionCourses).toHaveLength(3);
    expect(data.pendingOrAttentionCourses[0]?.whatsappUrl).toMatch(
      /^https:\/\/wa\.me\/628123456789\?text=/,
    );
    expect(data.stats).toEqual({
      activeCount: 1,
      pendingCount: 1,
      rejectedCount: 1,
      revokedCount: 1,
      totalCompletedLessons: 2,
      averageProgressPercent: 67,
    });
  });
});
