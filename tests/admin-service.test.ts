import { NextResponse } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  DELETE as deleteCategoryRoute,
  PATCH as patchCategoryRoute,
} from "@/app/api/admin/categories/[categoryId]/route";
import {
  GET as getCategoriesRoute,
  POST as postCategoriesRoute,
} from "@/app/api/admin/categories/route";
import {
  DELETE as deleteAdminCourseRoute,
  GET as getAdminCourseRoute,
  PATCH as patchAdminCourseRoute,
} from "@/app/api/admin/courses/[courseId]/route";
import {
  GET as getAdminCoursesRoute,
  POST as postAdminCoursesRoute,
} from "@/app/api/admin/courses/route";
import { PATCH as patchEnrollmentRoute } from "@/app/api/admin/enrollments/[enrollmentId]/route";
import {
  GET as getEnrollmentsRoute,
  POST as postEnrollmentsRoute,
} from "@/app/api/admin/enrollments/route";
import {
  GET as getSettingsRoute,
  PATCH as patchSettingsRoute,
} from "@/app/api/admin/settings/route";
import { PATCH as patchUserRoute } from "@/app/api/admin/users/[userId]/route";
import {
  GET as getUsersRoute,
  POST as postUsersRoute,
} from "@/app/api/admin/users/route";
import {
  applyAdminEnrollmentAction,
  manualUnlockEnrollment,
  mapAdminEnrollmentAction,
  sortEnrollmentsPendingFirst,
  updateSiteSettings,
  validateAdminUserUpdateGuard,
  validateCategoryDeletion,
} from "@/lib/admin-service";
import * as authModule from "@/lib/auth";
import { prisma } from "@/lib/db";

afterEach(() => {
  vi.restoreAllMocks();
});

function mockAdminSession(adminId = "admin-1") {
  vi.spyOn(authModule, "requireApiUser").mockResolvedValue({
    user: {
      id: adminId,
      name: "Admin Utama",
      email: "admin@belajaryuk.id",
      role: "ADMIN",
      avatarPath: null,
    },
  });
}

describe("admin service rules", () => {
  it("maps Admin unlock/reject/lock actions to exact EnrollmentStatus", () => {
    expect(mapAdminEnrollmentAction("UNLOCK")).toBe("ACTIVE");
    expect(mapAdminEnrollmentAction("REJECT")).toBe("REJECTED");
    expect(mapAdminEnrollmentAction("LOCK")).toBe("REVOKED");
  });

  it("blocks deleting a category that still has courses", () => {
    expect(validateCategoryDeletion(2)).toEqual({
      ok: false,
      error: "Kategori tidak bisa dihapus karena masih digunakan oleh 2 kelas.",
    });
    expect(validateCategoryDeletion(0)).toEqual({ ok: true });
  });

  it("blocks Admin from deactivating or demoting their own account", () => {
    expect(
      validateAdminUserUpdateGuard({
        targetUserId: "admin-1",
        targetCurrentRole: "ADMIN",
        actorAdminId: "admin-1",
        nextIsActive: false,
      }),
    ).toMatchObject({ ok: false, status: 400 });

    expect(
      validateAdminUserUpdateGuard({
        targetUserId: "admin-1",
        targetCurrentRole: "ADMIN",
        actorAdminId: "admin-1",
        nextRole: "TEACHER",
      }),
    ).toMatchObject({ ok: false, status: 400 });

    expect(
      validateAdminUserUpdateGuard({
        targetUserId: "admin-1",
        targetCurrentRole: "ADMIN",
        actorAdminId: "admin-1",
        nextRole: "STUDENT",
      }),
    ).toMatchObject({ ok: false, status: 400 });

    expect(
      validateAdminUserUpdateGuard({
        targetUserId: "user-2",
        targetCurrentRole: "STUDENT",
        actorAdminId: "admin-1",
        nextRole: "TEACHER",
        nextIsActive: false,
      }),
    ).toEqual({ ok: true });
  });
});

describe("manualUnlockEnrollment and enrollment actions", () => {
  it("returns 404 when student email is not found", async () => {
    const fakeDb = {
      user: { findUnique: vi.fn(async () => null) },
      course: { findUnique: vi.fn() },
      enrollment: { upsert: vi.fn() },
    };

    const result = await manualUnlockEnrollment(
      "  Missing@Mail.com ",
      "course-1",
      "admin-1",
      fakeDb as unknown as typeof prisma,
    );

    expect(result).toMatchObject({ ok: false, status: 404 });
    expect(fakeDb.user.findUnique).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { email: "missing@mail.com" },
      }),
    );
    expect(fakeDb.enrollment.upsert).not.toHaveBeenCalled();
  });

  it("returns 400 when target user account is inactive", async () => {
    const fakeDb = {
      user: {
        findUnique: vi.fn(async () => ({
          id: "student-1",
          name: "Budi",
          email: "budi@mail.com",
          role: "STUDENT",
          isActive: false,
        })),
      },
      course: { findUnique: vi.fn() },
      enrollment: { upsert: vi.fn() },
    };

    const result = await manualUnlockEnrollment(
      "budi@mail.com",
      "course-1",
      "admin-1",
      fakeDb as unknown as typeof prisma,
    );

    expect(result).toMatchObject({ ok: false, status: 400 });
    expect(fakeDb.enrollment.upsert).not.toHaveBeenCalled();
  });

  it("returns 404 when target course does not exist", async () => {
    const fakeDb = {
      user: {
        findUnique: vi.fn(async () => ({
          id: "student-1",
          name: "Budi",
          email: "budi@mail.com",
          role: "STUDENT",
          isActive: true,
        })),
      },
      course: { findUnique: vi.fn(async () => null) },
      enrollment: { upsert: vi.fn() },
    };

    const result = await manualUnlockEnrollment(
      "budi@mail.com",
      "missing-course",
      "admin-1",
      fakeDb as unknown as typeof prisma,
    );

    expect(result).toMatchObject({ ok: false, status: 404 });
    expect(fakeDb.enrollment.upsert).not.toHaveBeenCalled();
  });

  it("upserts Enrollment as ACTIVE with approvedById and approvedAt using normalized email", async () => {
    const fakeDb = {
      user: {
        findUnique: vi.fn(async () => ({
          id: "student-1",
          name: "Budi Santoso",
          email: "budi@mail.com",
          role: "STUDENT",
          isActive: true,
        })),
      },
      course: {
        findUnique: vi.fn(async () => ({
          id: "course-1",
          title: "Aljabar SMA",
          slug: "aljabar-sma",
          price: 150000,
          status: "PUBLISHED",
        })),
      },
      enrollment: {
        upsert: vi.fn(async ({ create }: { create: Record<string, unknown> }) => ({
          id: "enr-1",
          ...create,
          createdAt: new Date("2026-01-01T00:00:00.000Z"),
          updatedAt: new Date("2026-01-01T00:00:00.000Z"),
        })),
      },
    };

    const result = await manualUnlockEnrollment(
      "  BUDI@MAIL.COM ",
      "course-1",
      "admin-1",
      fakeDb as unknown as typeof prisma,
    );

    expect(result.ok).toBe(true);
    expect(fakeDb.enrollment.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          userId_courseId: { userId: "student-1", courseId: "course-1" },
        },
        create: expect.objectContaining({
          userId: "student-1",
          courseId: "course-1",
          status: "ACTIVE",
          approvedById: "admin-1",
          approvedAt: expect.any(Date),
        }),
        update: expect.objectContaining({
          status: "ACTIVE",
          approvedById: "admin-1",
          approvedAt: expect.any(Date),
        }),
      }),
    );
  });

  it("records approvedById and approvedAt on UNLOCK and clears approval metadata on LOCK", async () => {
    const updateMock = vi.fn(
      async ({ data }: { data: Record<string, unknown> }) => ({
        id: "enr-1",
        status: data.status,
        approvedById: data.approvedById,
        approvedAt: data.approvedAt,
        updatedAt: new Date("2026-01-02T00:00:00.000Z"),
      }),
    );
    const fakeDb = {
      enrollment: {
        findUnique: vi.fn(async () => ({ id: "enr-1", status: "PENDING" })),
        update: updateMock,
      },
    };

    const unlocked = await applyAdminEnrollmentAction(
      { enrollmentId: "enr-1", action: "UNLOCK", adminId: "admin-1" },
      fakeDb as unknown as typeof prisma,
    );
    expect(unlocked.ok).toBe(true);
    expect(updateMock).toHaveBeenLastCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          status: "ACTIVE",
          approvedById: "admin-1",
          approvedAt: expect.any(Date),
        }),
      }),
    );

    const locked = await applyAdminEnrollmentAction(
      { enrollmentId: "enr-1", action: "LOCK", adminId: "admin-1" },
      fakeDb as unknown as typeof prisma,
    );
    expect(locked.ok).toBe(true);
    expect(updateMock).toHaveBeenLastCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          status: "REVOKED",
          approvedById: null,
          approvedAt: null,
        }),
      }),
    );
  });
});

describe("admin API routes authorization boundaries", () => {
  it("enforces requireApiUser(['ADMIN']) and returns 403 across all /api/admin/* routes for non-admin callers", async () => {
    const guardSpy = vi
      .spyOn(authModule, "requireApiUser")
      .mockImplementation(async (roles) => {
        expect(roles).toEqual(["ADMIN"]);
        return {
          response: NextResponse.json(
            { error: "Anda tidak memiliki izin untuk mengakses sumber daya ini." },
            { status: 403 },
          ),
        };
      });

    const responses = await Promise.all([
      getEnrollmentsRoute(new Request("http://localhost/api/admin/enrollments")),
      postEnrollmentsRoute(
        new Request("http://localhost/api/admin/enrollments", { method: "POST" }),
      ),
      patchEnrollmentRoute(
        new Request("http://localhost/api/admin/enrollments/e1", { method: "PATCH" }),
        { params: Promise.resolve({ enrollmentId: "e1" }) },
      ),
      getAdminCoursesRoute(new Request("http://localhost/api/admin/courses")),
      postAdminCoursesRoute(
        new Request("http://localhost/api/admin/courses", { method: "POST" }),
      ),
      getAdminCourseRoute(new Request("http://localhost/api/admin/courses/c1"), {
        params: Promise.resolve({ courseId: "c1" }),
      }),
      patchAdminCourseRoute(
        new Request("http://localhost/api/admin/courses/c1", { method: "PATCH" }),
        { params: Promise.resolve({ courseId: "c1" }) },
      ),
      deleteAdminCourseRoute(
        new Request("http://localhost/api/admin/courses/c1", { method: "DELETE" }),
        { params: Promise.resolve({ courseId: "c1" }) },
      ),
      getCategoriesRoute(),
      postCategoriesRoute(
        new Request("http://localhost/api/admin/categories", { method: "POST" }),
      ),
      patchCategoryRoute(
        new Request("http://localhost/api/admin/categories/cat1", { method: "PATCH" }),
        { params: Promise.resolve({ categoryId: "cat1" }) },
      ),
      deleteCategoryRoute(
        new Request("http://localhost/api/admin/categories/cat1", { method: "DELETE" }),
        { params: Promise.resolve({ categoryId: "cat1" }) },
      ),
      getUsersRoute(new Request("http://localhost/api/admin/users")),
      postUsersRoute(
        new Request("http://localhost/api/admin/users", { method: "POST" }),
      ),
      patchUserRoute(
        new Request("http://localhost/api/admin/users/u1", { method: "PATCH" }),
        { params: Promise.resolve({ userId: "u1" }) },
      ),
      getSettingsRoute(),
      patchSettingsRoute(
        new Request("http://localhost/api/admin/settings", { method: "PATCH" }),
      ),
    ]);

    expect(guardSpy).toHaveBeenCalledTimes(17);
    for (const res of responses) {
      expect(res.status).toBe(403);
    }
  });
});

describe("admin API route handlers behavior", () => {
  it("returns 409 when deleting a category that still has courses", async () => {
    mockAdminSession();
    vi.spyOn(prisma.category, "findUnique").mockResolvedValue({
      id: "cat-sd",
      name: "SD",
      slug: "sd",
      order: 1,
      _count: { courses: 3 },
    } as never);
    const deleteSpy = vi.spyOn(prisma.category, "delete");

    const res = await deleteCategoryRoute(
      new Request("http://localhost/api/admin/categories/cat-sd", {
        method: "DELETE",
      }),
      { params: Promise.resolve({ categoryId: "cat-sd" }) },
    );

    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({
      ok: false,
      error: "Kategori tidak bisa dihapus karena masih digunakan oleh 3 kelas.",
    });
    expect(deleteSpy).not.toHaveBeenCalled();
  });

  it("blocks Admin self-deactivation and self-demotion with 400 on PATCH /api/admin/users/[userId]", async () => {
    mockAdminSession("admin-1");
    vi.spyOn(prisma.user, "findUnique").mockResolvedValue({
      id: "admin-1",
      role: "ADMIN",
      isActive: true,
    } as never);
    const updateSpy = vi.spyOn(prisma.user, "update");

    const deactivateRes = await patchUserRoute(
      new Request("http://localhost/api/admin/users/admin-1", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isActive: false }),
      }),
      { params: Promise.resolve({ userId: "admin-1" }) },
    );
    expect(deactivateRes.status).toBe(400);

    const demoteRes = await patchUserRoute(
      new Request("http://localhost/api/admin/users/admin-1", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ role: "TEACHER" }),
      }),
      { params: Promise.resolve({ userId: "admin-1" }) },
    );
    expect(demoteRes.status).toBe(400);
    expect(updateSpy).not.toHaveBeenCalled();
  });

  it("never returns passwordHash in user list, create, or patch responses", async () => {
    mockAdminSession("admin-1");
    vi.spyOn(prisma.user, "findMany").mockResolvedValue([
      {
        id: "u1",
        name: "Siti",
        email: "siti@mail.com",
        role: "STUDENT",
        avatarPath: null,
        teacherTitle: null,
        teacherBio: null,
        isActive: true,
        createdAt: new Date("2026-01-01T00:00:00.000Z"),
        _count: { taughtCourses: 0, enrollments: 1 },
      },
    ] as never);
    vi.spyOn(prisma.user, "groupBy").mockResolvedValue([
      { role: "STUDENT", _count: { _all: 1 } },
    ] as never);

    const listRes = await getUsersRoute(
      new Request("http://localhost/api/admin/users"),
    );
    expect(listRes.status).toBe(200);
    const listJson = (await listRes.json()) as { users: Array<Record<string, unknown>> };
    expect(listJson.users[0]).not.toHaveProperty("passwordHash");

    vi.spyOn(prisma.user, "findUnique").mockResolvedValue(null);
    vi.spyOn(prisma.user, "create").mockResolvedValue({
      id: "teacher-new",
      name: "Pak Budi",
      email: "budi@mail.com",
      role: "TEACHER",
      avatarPath: null,
      teacherTitle: "Pengajar Fisika",
      teacherBio: null,
      isActive: true,
      createdAt: new Date("2026-01-02T00:00:00.000Z"),
      _count: { taughtCourses: 0, enrollments: 0 },
    } as never);

    const createRes = await postUsersRoute(
      new Request("http://localhost/api/admin/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: "Pak Budi",
          email: "BUDI@mail.com",
          password: "Password123!",
          teacherTitle: "Pengajar Fisika",
        }),
      }),
    );
    expect(createRes.status).toBe(201);
    const createJson = (await createRes.json()) as { user: Record<string, unknown> };
    expect(createJson.user).not.toHaveProperty("passwordHash");
  });

  it("handles POST /api/admin/enrollments manual unlock and PATCH /api/admin/settings", async () => {
    mockAdminSession("admin-1");

    vi.spyOn(prisma.user, "findUnique").mockResolvedValue({
      id: "s1",
      name: "Andi",
      email: "andi@mail.com",
      role: "STUDENT",
      isActive: true,
    } as never);
    vi.spyOn(prisma.course, "findUnique").mockResolvedValue({
      id: "c1",
      title: "Matematika SD",
      slug: "matematika-sd",
      price: 50000,
      status: "PUBLISHED",
    } as never);
    vi.spyOn(prisma.enrollment, "upsert").mockResolvedValue({
      id: "enr-manual-1",
      userId: "s1",
      courseId: "c1",
      status: "ACTIVE",
      approvedById: "admin-1",
      approvedAt: new Date("2026-01-05T00:00:00.000Z"),
      createdAt: new Date("2026-01-05T00:00:00.000Z"),
      updatedAt: new Date("2026-01-05T00:00:00.000Z"),
    } as never);

    const unlockRes = await postEnrollmentsRoute(
      new Request("http://localhost/api/admin/enrollments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ studentEmail: "ANDI@mail.com", courseId: "c1" }),
      }),
    );
    expect(unlockRes.status).toBe(200);
    const unlockJson = (await unlockRes.json()) as {
      enrollment: { status: string; approvedById: string };
    };
    expect(unlockJson.enrollment.status).toBe("ACTIVE");
    expect(unlockJson.enrollment.approvedById).toBe("admin-1");

    const fakeSettingsDb = {
      siteSetting: {
        upsert: vi.fn(async ({ update }: { update: Record<string, unknown> }) => ({
          id: "default",
          ...update,
          updatedAt: new Date(),
        })),
      },
    };
    const updatedSettings = await updateSiteSettings(
      {
        brandName: "BelajarYuk Pro",
        brandTagline: "Belajar Lebih Terarah",
        whatsappNumber: "0812-3456-7890",
      },
      fakeSettingsDb as unknown as typeof prisma,
    );
    expect(updatedSettings).toEqual({
      ok: true,
      settings: {
        brandName: "BelajarYuk Pro",
        brandTagline: "Belajar Lebih Terarah",
        whatsappNumber: "6281234567890",
      },
    });
  });

  it("sorts enrollments with PENDING prioritized first ahead of ACTIVE, REJECTED, and REVOKED", () => {
    const sorted = sortEnrollmentsPendingFirst([
      { id: "e-active", status: "ACTIVE", updatedAt: "2026-01-10T00:00:00.000Z" },
      { id: "e-revoked", status: "REVOKED", updatedAt: "2026-01-12T00:00:00.000Z" },
      { id: "e-pending-old", status: "PENDING", updatedAt: "2026-01-01T00:00:00.000Z" },
      { id: "e-pending-new", status: "PENDING", updatedAt: "2026-01-05T00:00:00.000Z" },
      { id: "e-rejected", status: "REJECTED", updatedAt: "2026-01-09T00:00:00.000Z" },
    ]);

    expect(sorted.map((item) => item.id)).toEqual([
      "e-pending-new",
      "e-pending-old",
      "e-active",
      "e-rejected",
      "e-revoked",
    ]);
  });

  it("hashes emergency password reset, switches STUDENT <-> TEACHER role, and omits passwordHash on PATCH /api/admin/users/[userId]", async () => {
    mockAdminSession("admin-1");
    vi.spyOn(prisma.user, "findUnique").mockResolvedValue({
      id: "u-student",
      role: "STUDENT",
      isActive: true,
    } as never);

    let capturedUpdateData: Record<string, unknown> | undefined;
    vi.spyOn(prisma.user, "update").mockImplementation((async ({
      data,
    }: {
      data: Record<string, unknown>;
    }) => {
      capturedUpdateData = data;
      return {
        id: "u-student",
        name: "Siswa Satu",
        email: "siswa@mail.com",
        role: "TEACHER",
        avatarPath: null,
        teacherTitle: null,
        teacherBio: null,
        isActive: true,
        createdAt: new Date("2026-01-01T00:00:00.000Z"),
        _count: { taughtCourses: 0, enrollments: 1 },
      };
    }) as never);

    const res = await patchUserRoute(
      new Request("http://localhost/api/admin/users/u-student", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          role: "TEACHER",
          newPassword: "EmergencyPass123!",
        }),
      }),
      { params: Promise.resolve({ userId: "u-student" }) },
    );

    expect(res.status).toBe(200);
    expect(capturedUpdateData?.role).toBe("TEACHER");
    expect(typeof capturedUpdateData?.passwordHash).toBe("string");
    expect(capturedUpdateData?.passwordHash).not.toBe("EmergencyPass123!");

    const json = (await res.json()) as { user: Record<string, unknown> };
    expect(json.user.role).toBe("TEACHER");
    expect(json.user).not.toHaveProperty("passwordHash");
  });

  it("allows Admin course creation for another teacher and teacher reassignment on PATCH /api/admin/courses/[courseId]", async () => {
    mockAdminSession("admin-1");

    vi.spyOn(prisma.category, "findUnique").mockResolvedValue({ id: "cat-sma" } as never);
    vi.spyOn(prisma.user, "findUnique").mockResolvedValue({
      id: "teacher-2",
      role: "TEACHER",
      isActive: true,
    } as never);
    vi.spyOn(prisma.course, "findUnique")
      .mockResolvedValueOnce(null as never)
      .mockResolvedValueOnce({
        id: "course-1",
        teacherId: "teacher-1",
        thumbnailPath: null,
      } as never);

    let createdTeacherId: string | undefined;
    vi.spyOn(prisma.course, "create").mockImplementation((async ({
      data,
    }: {
      data: Record<string, unknown>;
    }) => {
      createdTeacherId = data.teacherId as string;
      return {
        id: "course-1",
        ...data,
        createdAt: new Date("2026-01-01T00:00:00.000Z"),
        updatedAt: new Date("2026-01-01T00:00:00.000Z"),
        category: { id: "cat-sma", name: "SMA", slug: "sma" },
        teacher: { id: "teacher-2", name: "Bu Sinta", email: "sinta@mail.com", isActive: true },
      };
    }) as never);

    const createRes = await postAdminCoursesRoute(
      new Request("http://localhost/api/admin/courses", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: "Fisika SMA Modern",
          summary: "Ringkasan kelas fisika SMA modern untuk UTBK.",
          description: "Deskripsi lengkap materi fisika SMA modern dan latihan soal.",
          categoryId: "cat-sma",
          teacherId: "teacher-2",
          price: 99000,
          status: "PUBLISHED",
        }),
      }),
    );

    expect(createRes.status).toBe(201);
    expect(createdTeacherId).toBe("teacher-2");

    let reassignedTeacherId: string | undefined;
    let updatedStatus: string | undefined;
    vi.spyOn(prisma.course, "update").mockImplementation((async ({
      data,
    }: {
      data: Record<string, unknown>;
    }) => {
      reassignedTeacherId = data.teacherId as string | undefined;
      updatedStatus = data.status as string | undefined;
      return {
        id: "course-1",
        title: "Fisika SMA Modern",
        slug: "fisika-sma-modern",
        summary: "Ringkasan kelas fisika SMA modern untuk UTBK.",
        description: "Deskripsi lengkap materi fisika SMA modern dan latihan soal.",
        thumbnailPath: null,
        price: 99000,
        status: updatedStatus ?? "DRAFT",
        categoryId: "cat-sma",
        teacherId: reassignedTeacherId ?? "teacher-2",
        createdAt: new Date("2026-01-01T00:00:00.000Z"),
        updatedAt: new Date("2026-01-02T00:00:00.000Z"),
        category: { id: "cat-sma", name: "SMA", slug: "sma" },
        teacher: { id: "teacher-2", name: "Bu Sinta", email: "sinta@mail.com", isActive: true },
      };
    }) as never);

    const patchRes = await patchAdminCourseRoute(
      new Request("http://localhost/api/admin/courses/course-1", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          teacherId: "teacher-2",
          status: "DRAFT",
        }),
      }),
      { params: Promise.resolve({ courseId: "course-1" }) },
    );

    expect(patchRes.status).toBe(200);
    expect(reassignedTeacherId).toBe("teacher-2");
    expect(updatedStatus).toBe("DRAFT");
  });
});
