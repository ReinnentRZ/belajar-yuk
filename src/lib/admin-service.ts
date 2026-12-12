import type { CourseStatus, EnrollmentStatus, Prisma, Role } from "@prisma/client";
import { z } from "zod";
import { hashPassword, normalizeEmail } from "@/lib/auth";
import { getMediaUrl } from "@/lib/catalog";
import { prisma } from "@/lib/db";
import { normalizeWhatsappDigits } from "@/lib/enrollment";
import {
  cleanupUploadFiles,
  extractOptionalFormFile,
  generateUniqueCourseSlug,
  listCategoriesForSelect,
  parseBooleanInput,
  readMultipartOrJsonRequest,
  TeacherCoursePatchSchema,
  TeacherCourseSchema,
  validateAndSaveTeacherUpload,
} from "@/lib/teacher-service";

export type AdminEnrollmentAction = "UNLOCK" | "REJECT" | "LOCK";

export interface AdminEnrollmentItem {
  id: string;
  status: EnrollmentStatus;
  createdAt: string;
  updatedAt: string;
  approvedAt: string | null;
  student: {
    id: string;
    name: string;
    email: string;
    isActive: boolean;
  };
  course: {
    id: string;
    title: string;
    slug: string;
    price: number;
    status: CourseStatus;
    category: {
      id: string;
      name: string;
    };
    teacher: {
      id: string;
      name: string;
    };
  };
  approvedBy: {
    id: string;
    name: string;
  } | null;
}

export interface AdminOverviewStats {
  pendingCount: number;
  activeStudentsCount: number;
  activeEnrollmentCount: number;
  totalCoursesCount: number;
  publishedCoursesCount: number;
  draftCoursesCount: number;
  totalTeachersCount: number;
  activeTeachersCount: number;
}

export interface AdminEnrollmentStatusCounts {
  ALL: number;
  PENDING: number;
  ACTIVE: number;
  REJECTED: number;
  REVOKED: number;
}

export interface AdminCourseOption {
  id: string;
  title: string;
  price: number;
  status: CourseStatus;
  categoryName: string;
  teacherName: string;
}

export interface AdminOverviewData {
  stats: AdminOverviewStats;
  statusCounts: AdminEnrollmentStatusCounts;
  enrollments: AdminEnrollmentItem[];
  courses: AdminCourseOption[];
}

export interface AdminCourseListItem {
  id: string;
  title: string;
  slug: string;
  summary: string;
  description: string;
  price: number;
  status: CourseStatus;
  thumbnailPath: string | null;
  thumbnailUrl: string | null;
  categoryId: string;
  category: {
    id: string;
    name: string;
    slug: string;
  };
  teacherId: string;
  teacher: {
    id: string;
    name: string;
    email: string;
    isActive: boolean;
  };
  chapterCount: number;
  lessonCount: number;
  activeStudentCount: number;
  pendingStudentCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface AdminTeacherSelectOption {
  id: string;
  name: string;
  email: string;
  role: Role;
  teacherTitle: string | null;
}

export interface AdminCategoryItem {
  id: string;
  name: string;
  slug: string;
  order: number;
  courseCount: number;
  publishedCourseCount: number;
}

export interface AdminUserItem {
  id: string;
  name: string;
  email: string;
  role: Role;
  avatarUrl: string | null;
  teacherTitle: string | null;
  teacherBio: string | null;
  isActive: boolean;
  createdAt: string;
  taughtCourseCount: number;
  enrollmentCount: number;
}

export interface AdminUserRoleCounts {
  ALL: number;
  STUDENT: number;
  TEACHER: number;
  ADMIN: number;
}

export const AdminEnrollmentActionSchema = z.object({
  action: z.enum(["UNLOCK", "REJECT", "LOCK"], {
    errorMap: () => ({
      message: "Aksi tidak valid. Gunakan UNLOCK, REJECT, atau LOCK.",
    }),
  }),
});

export const ManualUnlockSchema = z.object({
  studentEmail: z
    .string()
    .trim()
    .email("Format email siswa tidak valid.")
    .max(255, "Email maksimal 255 karakter."),
  courseId: z.string().trim().min(1, "Kelas wajib dipilih.").max(100),
});

export const CategoryCreateSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Nama kategori minimal 2 karakter.")
    .max(60, "Nama kategori maksimal 60 karakter."),
  slug: z
    .string()
    .trim()
    .max(80, "Slug kategori maksimal 80 karakter.")
    .optional(),
  order: z
    .preprocess(
      (val) => (val === "" || val === undefined || val === null ? undefined : Number(val)),
      z
        .number({ invalid_type_error: "Urutan harus berupa angka." })
        .int("Urutan harus berupa bilangan bulat.")
        .min(0, "Urutan tidak boleh negatif.")
        .max(10_000, "Urutan maksimal 10.000."),
    )
    .optional(),
});

export const CategoryUpdateSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, "Nama kategori minimal 2 karakter.")
      .max(60, "Nama kategori maksimal 60 karakter.")
      .optional(),
    slug: z
      .string()
      .trim()
      .min(1, "Slug kategori tidak boleh kosong.")
      .max(80, "Slug kategori maksimal 80 karakter.")
      .optional(),
    order: z
      .preprocess(
        (val) => (val === "" || val === undefined || val === null ? undefined : Number(val)),
        z
          .number({ invalid_type_error: "Urutan harus berupa angka." })
          .int("Urutan harus berupa bilangan bulat.")
          .min(0, "Urutan tidak boleh negatif.")
          .max(10_000, "Urutan maksimal 10.000."),
      )
      .optional(),
  })
  .refine(
    (value) =>
      value.name !== undefined ||
      value.slug !== undefined ||
      value.order !== undefined,
    { message: "Minimal satu kolom kategori harus diubah." },
  );

export const AdminCreateTeacherSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Nama pengajar minimal 2 karakter.")
    .max(100, "Nama pengajar maksimal 100 karakter."),
  email: z
    .string()
    .trim()
    .email("Format email tidak valid.")
    .max(255, "Email maksimal 255 karakter."),
  password: z
    .string()
    .min(8, "Password minimal 8 karakter.")
    .max(128, "Password maksimal 128 karakter."),
  teacherTitle: z
    .string()
    .trim()
    .max(120, "Gelar atau spesialisasi maksimal 120 karakter.")
    .nullable()
    .optional(),
  teacherBio: z
    .string()
    .trim()
    .max(2000, "Bio pengajar maksimal 2.000 karakter.")
    .nullable()
    .optional(),
});

export const AdminUserPatchSchema = z
  .object({
    role: z
      .enum(["STUDENT", "TEACHER"], {
        errorMap: () => ({
          message: "Peran hanya dapat diubah antara STUDENT dan TEACHER.",
        }),
      })
      .optional(),
    isActive: z.boolean().optional(),
    newPassword: z
      .string()
      .min(8, "Password baru minimal 8 karakter.")
      .max(128, "Password maksimal 128 karakter.")
      .optional(),
  })
  .refine(
    (value) =>
      value.role !== undefined ||
      value.isActive !== undefined ||
      value.newPassword !== undefined,
    { message: "Tidak ada perubahan akun yang dikirim." },
  );

export const SiteSettingsSchema = z.object({
  brandName: z
    .string()
    .trim()
    .min(2, "Nama situs minimal 2 karakter.")
    .max(80, "Nama situs maksimal 80 karakter."),
  brandTagline: z
    .string()
    .trim()
    .min(4, "Tagline situs minimal 4 karakter.")
    .max(200, "Tagline situs maksimal 200 karakter."),
  whatsappNumber: z
    .string()
    .trim()
    .min(8, "Nomor WhatsApp minimal 8 digit.")
    .max(30, "Nomor WhatsApp maksimal 30 karakter.")
    .refine((value) => !/[a-zA-Z]/.test(value), {
      message: "Nomor WhatsApp tidak boleh mengandung huruf.",
    })
    .refine((value) => {
      const digits = value.replace(/\D/g, "");
      return digits.length >= 8 && digits.length <= 16;
    }, {
      message: "Nomor WhatsApp harus berisi 8 hingga 16 digit angka.",
    }),
});

const ENROLLMENT_PRIORITY: Record<EnrollmentStatus, number> = {
  PENDING: 0,
  ACTIVE: 1,
  REJECTED: 2,
  REVOKED: 3,
};

function isUniqueConstraintError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: string }).code === "P2002"
  );
}

/**
 * Maps an Admin enrollment decision (`UNLOCK`, `REJECT`, `LOCK`) to the exact
 * `EnrollmentStatus` enum value (`ACTIVE`, `REJECTED`, `REVOKED`).
 */
export function mapAdminEnrollmentAction(
  action: AdminEnrollmentAction,
): EnrollmentStatus {
  switch (action) {
    case "UNLOCK":
      return "ACTIVE";
    case "REJECT":
      return "REJECTED";
    case "LOCK":
      return "REVOKED";
  }
}

/**
 * Validates whether a category can be deleted based on its referencing course count.
 */
export function validateCategoryDeletion(
  courseCount: number,
): { ok: true } | { ok: false; error: string } {
  if (courseCount > 0) {
    return {
      ok: false,
      error: `Kategori tidak bisa dihapus karena masih digunakan oleh ${courseCount} kelas.`,
    };
  }
  return { ok: true };
}

/**
 * Guards Admin user mutations against self-deactivation, self-demotion, or
 * demoting another Admin account.
 */
export function validateAdminUserUpdateGuard(params: {
  targetUserId: string;
  targetCurrentRole: Role;
  actorAdminId: string;
  nextRole?: Role;
  nextIsActive?: boolean;
}): { ok: true } | { ok: false; status: 400; error: string } {
  if (params.targetUserId === params.actorAdminId) {
    if (params.nextIsActive === false) {
      return {
        ok: false,
        status: 400,
        error: "Anda tidak dapat menonaktifkan akun Admin Anda sendiri.",
      };
    }
    if (params.nextRole !== undefined && params.nextRole !== "ADMIN") {
      return {
        ok: false,
        status: 400,
        error: "Anda tidak dapat menurunkan peran akun Admin Anda sendiri.",
      };
    }
  }

  if (
    params.targetCurrentRole === "ADMIN" &&
    params.nextRole !== undefined &&
    params.nextRole !== "ADMIN"
  ) {
    return {
      ok: false,
      status: 400,
      error: "Peran akun Admin tidak dapat diubah melalui daftar pengguna.",
    };
  }

  return { ok: true };
}

/**
 * Sorts enrollment records with `PENDING` prioritized first, then newest updates first.
 */
export function sortEnrollmentsPendingFirst<
  T extends { status: EnrollmentStatus; updatedAt: Date | string },
>(items: T[]): T[] {
  return items.slice().sort((a, b) => {
    const priorityDiff =
      ENROLLMENT_PRIORITY[a.status] - ENROLLMENT_PRIORITY[b.status];
    if (priorityDiff !== 0) {
      return priorityDiff;
    }
    const timeA =
      a.updatedAt instanceof Date
        ? a.updatedAt.getTime()
        : new Date(a.updatedAt).getTime();
    const timeB =
      b.updatedAt instanceof Date
        ? b.updatedAt.getTime()
        : new Date(b.updatedAt).getTime();
    return timeB - timeA;
  });
}

/**
 * Normalizes a category name or custom slug into a lowercase URL-safe slug.
 */
export function slugifyCategoryName(input: string): string {
  return input
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 64);
}

/**
 * Applies a 1-click Admin enrollment transition (`UNLOCK`, `REJECT`, `LOCK`),
 * recording `approvedById` and `approvedAt` when unlocking to `ACTIVE`.
 */
export async function applyAdminEnrollmentAction(
  params: {
    enrollmentId: string;
    action: AdminEnrollmentAction;
    adminId: string;
  },
  db: typeof prisma = prisma,
): Promise<
  | {
      ok: true;
      enrollment: {
        id: string;
        status: EnrollmentStatus;
        approvedById: string | null;
        approvedAt: string | null;
        updatedAt: string;
      };
    }
  | { ok: false; status: 400 | 404; error: string }
> {
  const trimmedId = params.enrollmentId.trim();
  if (!trimmedId) {
    return { ok: false, status: 400, error: "ID pendaftaran tidak valid." };
  }

  const parsedAction = AdminEnrollmentActionSchema.safeParse({
    action: params.action,
  });
  if (!parsedAction.success) {
    return {
      ok: false,
      status: 400,
      error: parsedAction.error.issues[0]?.message || "Aksi tidak valid.",
    };
  }

  const existing = await db.enrollment.findUnique({
    where: { id: trimmedId },
    select: { id: true, status: true },
  });

  if (!existing) {
    return {
      ok: false,
      status: 404,
      error: "Data pendaftaran kelas tidak ditemukan.",
    };
  }

  const nextStatus = mapAdminEnrollmentAction(parsedAction.data.action);
  const now = new Date();
  const updated = await db.enrollment.update({
    where: { id: existing.id },
    data: {
      status: nextStatus,
      approvedById: nextStatus === "ACTIVE" ? params.adminId : null,
      approvedAt: nextStatus === "ACTIVE" ? now : null,
    },
    select: {
      id: true,
      status: true,
      approvedById: true,
      approvedAt: true,
      updatedAt: true,
    },
  });

  return {
    ok: true,
    enrollment: {
      id: updated.id,
      status: updated.status,
      approvedById: updated.approvedById,
      approvedAt: updated.approvedAt ? updated.approvedAt.toISOString() : null,
      updatedAt: updated.updatedAt.toISOString(),
    },
  };
}

/**
 * Unlocks course access manually for a student identified by normalized email,
 * rejecting unknown emails (`404`), inactive accounts (`400`), or missing courses (`404`).
 */
export async function manualUnlockEnrollment(
  studentEmail: string,
  courseId: string,
  adminId: string,
  db: typeof prisma = prisma,
): Promise<
  | {
      ok: true;
      enrollment: {
        id: string;
        userId: string;
        courseId: string;
        status: EnrollmentStatus;
        approvedById: string | null;
        approvedAt: string | null;
        studentName: string;
        studentEmail: string;
        courseTitle: string;
      };
    }
  | { ok: false; status: 400 | 404; error: string }
> {
  const parsed = ManualUnlockSchema.safeParse({ studentEmail, courseId });
  if (!parsed.success) {
    return {
      ok: false,
      status: 400,
      error:
        parsed.error.issues[0]?.message || "Data unlock manual tidak valid.",
    };
  }

  const normalized = normalizeEmail(parsed.data.studentEmail);
  const student = await db.user.findUnique({
    where: { email: normalized },
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      isActive: true,
    },
  });

  if (!student) {
    return {
      ok: false,
      status: 404,
      error: "Pengguna dengan email tersebut tidak ditemukan.",
    };
  }

  if (!student.isActive) {
    return {
      ok: false,
      status: 400,
      error: "Akun pengguna sedang nonaktif dan tidak dapat di-unlock.",
    };
  }

  const course = await db.course.findUnique({
    where: { id: parsed.data.courseId },
    select: {
      id: true,
      title: true,
      slug: true,
      price: true,
      status: true,
    },
  });

  if (!course) {
    return {
      ok: false,
      status: 404,
      error: "Kelas tidak ditemukan.",
    };
  }

  const now = new Date();
  const enrollment = await db.enrollment.upsert({
    where: {
      userId_courseId: {
        userId: student.id,
        courseId: course.id,
      },
    },
    create: {
      userId: student.id,
      courseId: course.id,
      status: "ACTIVE",
      approvedById: adminId,
      approvedAt: now,
    },
    update: {
      status: "ACTIVE",
      approvedById: adminId,
      approvedAt: now,
    },
    select: {
      id: true,
      userId: true,
      courseId: true,
      status: true,
      approvedById: true,
      approvedAt: true,
    },
  });

  return {
    ok: true,
    enrollment: {
      id: enrollment.id,
      userId: enrollment.userId,
      courseId: enrollment.courseId,
      status: enrollment.status,
      approvedById: enrollment.approvedById,
      approvedAt: enrollment.approvedAt
        ? enrollment.approvedAt.toISOString()
        : null,
      studentName: student.name,
      studentEmail: student.email,
      courseTitle: course.title,
    },
  };
}

/**
 * Lists enrollments filtered by optional status/search query, sorted `PENDING` first,
 * along with aggregate status tab counts.
 */
export async function listAdminEnrollments(
  filters: {
    status?: string;
    q?: string;
  } = {},
  db: typeof prisma = prisma,
): Promise<{
  enrollments: AdminEnrollmentItem[];
  statusCounts: AdminEnrollmentStatusCounts;
}> {
  const statusParam = (filters.status ?? "ALL").trim().toUpperCase();
  const validFilterStatus: EnrollmentStatus | null =
    statusParam === "PENDING" ||
    statusParam === "ACTIVE" ||
    statusParam === "REJECTED" ||
    statusParam === "REVOKED"
      ? statusParam
      : null;

  const trimmedQ = filters.q?.trim();
  const where: Prisma.EnrollmentWhereInput = {};
  if (validFilterStatus) {
    where.status = validFilterStatus;
  }
  if (trimmedQ) {
    where.OR = [
      { user: { name: { contains: trimmedQ, mode: "insensitive" } } },
      { user: { email: { contains: trimmedQ, mode: "insensitive" } } },
      { course: { title: { contains: trimmedQ, mode: "insensitive" } } },
    ];
  }

  const [rows, grouped] = await Promise.all([
    db.enrollment.findMany({
      where,
      orderBy: [{ updatedAt: "desc" }, { createdAt: "desc" }],
      select: {
        id: true,
        status: true,
        createdAt: true,
        updatedAt: true,
        approvedAt: true,
        user: {
          select: {
            id: true,
            name: true,
            email: true,
            isActive: true,
          },
        },
        course: {
          select: {
            id: true,
            title: true,
            slug: true,
            price: true,
            status: true,
            category: {
              select: { id: true, name: true },
            },
            teacher: {
              select: { id: true, name: true },
            },
          },
        },
        approvedBy: {
          select: { id: true, name: true },
        },
      },
    }),
    db.enrollment.groupBy({
      by: ["status"],
      _count: { _all: true },
    }),
  ]);

  const statusCounts: AdminEnrollmentStatusCounts = {
    ALL: 0,
    PENDING: 0,
    ACTIVE: 0,
    REJECTED: 0,
    REVOKED: 0,
  };
  for (const item of grouped) {
    const count = item._count._all;
    statusCounts[item.status] = count;
    statusCounts.ALL += count;
  }

  const sorted = sortEnrollmentsPendingFirst(rows);

  const enrollments: AdminEnrollmentItem[] = sorted.map((row) => ({
    id: row.id,
    status: row.status,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    approvedAt: row.approvedAt ? row.approvedAt.toISOString() : null,
    student: row.user,
    course: row.course,
    approvedBy: row.approvedBy,
  }));

  return { enrollments, statusCounts };
}

/**
 * Loads summary KPIs, pending-first enrollment queue, and course options
 * for `/admin`.
 */
export async function getAdminOverviewData(
  filters: { status?: string; q?: string } = {},
  db: typeof prisma = prisma,
): Promise<AdminOverviewData> {
  const [
    enrollmentResult,
    activeStudentGroups,
    publishedCoursesCount,
    draftCoursesCount,
    totalTeachersCount,
    activeTeachersCount,
    courseRows,
  ] = await Promise.all([
    listAdminEnrollments(filters, db),
    db.enrollment.groupBy({
      by: ["userId"],
      where: { status: "ACTIVE" },
    }),
    db.course.count({ where: { status: "PUBLISHED" } }),
    db.course.count({ where: { status: "DRAFT" } }),
    db.user.count({ where: { role: "TEACHER" } }),
    db.user.count({ where: { role: "TEACHER", isActive: true } }),
    db.course.findMany({
      orderBy: [{ status: "desc" }, { title: "asc" }],
      select: {
        id: true,
        title: true,
        price: true,
        status: true,
        category: { select: { name: true } },
        teacher: { select: { name: true } },
      },
    }),
  ]);

  return {
    stats: {
      pendingCount: enrollmentResult.statusCounts.PENDING,
      activeStudentsCount: activeStudentGroups.length,
      activeEnrollmentCount: enrollmentResult.statusCounts.ACTIVE,
      totalCoursesCount: publishedCoursesCount + draftCoursesCount,
      publishedCoursesCount,
      draftCoursesCount,
      totalTeachersCount,
      activeTeachersCount,
    },
    statusCounts: enrollmentResult.statusCounts,
    enrollments: enrollmentResult.enrollments,
    courses: courseRows.map((c) => ({
      id: c.id,
      title: c.title,
      price: c.price,
      status: c.status,
      categoryName: c.category.name,
      teacherName: c.teacher.name,
    })),
  };
}

/**
 * Lists active teachers (and admins) eligible to own or supervise courses.
 */
export async function listActiveCourseTeachers(
  db: typeof prisma = prisma,
): Promise<AdminTeacherSelectOption[]> {
  return db.user.findMany({
    where: {
      isActive: true,
      role: { in: ["TEACHER", "ADMIN"] },
    },
    orderBy: [{ role: "desc" }, { name: "asc" }],
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      teacherTitle: true,
    },
  });
}

/**
 * Lists all courses across all teachers for Admin supervision.
 */
export async function listAdminCourses(
  filters: { q?: string; status?: string; categoryId?: string } = {},
  db: typeof prisma = prisma,
): Promise<{
  courses: AdminCourseListItem[];
  categories: Array<{ id: string; name: string; slug: string; order: number }>;
  teachers: AdminTeacherSelectOption[];
}> {
  const where: Prisma.CourseWhereInput = {};
  const statusParam = (filters.status ?? "ALL").trim().toUpperCase();
  if (statusParam === "DRAFT" || statusParam === "PUBLISHED") {
    where.status = statusParam;
  }

  const categoryId = filters.categoryId?.trim();
  if (categoryId && categoryId !== "ALL") {
    where.categoryId = categoryId;
  }

  const trimmedQ = filters.q?.trim();
  if (trimmedQ) {
    where.OR = [
      { title: { contains: trimmedQ, mode: "insensitive" } },
      { summary: { contains: trimmedQ, mode: "insensitive" } },
      { teacher: { name: { contains: trimmedQ, mode: "insensitive" } } },
    ];
  }

  const [rows, categories, teachers] = await Promise.all([
    db.course.findMany({
      where,
      orderBy: [{ updatedAt: "desc" }, { createdAt: "desc" }],
      select: {
        id: true,
        title: true,
        slug: true,
        summary: true,
        description: true,
        price: true,
        status: true,
        thumbnailPath: true,
        categoryId: true,
        teacherId: true,
        createdAt: true,
        updatedAt: true,
        category: {
          select: { id: true, name: true, slug: true },
        },
        teacher: {
          select: { id: true, name: true, email: true, isActive: true },
        },
        chapters: {
          select: {
            id: true,
            _count: { select: { lessons: true } },
          },
        },
        enrollments: {
          where: { status: { in: ["ACTIVE", "PENDING"] } },
          select: { status: true },
        },
      },
    }),
    listCategoriesForSelect(db),
    listActiveCourseTeachers(db),
  ]);

  const courses: AdminCourseListItem[] = rows.map((row) => {
    const lessonCount = row.chapters.reduce(
      (sum, ch) => sum + ch._count.lessons,
      0,
    );
    let activeStudentCount = 0;
    let pendingStudentCount = 0;
    for (const enr of row.enrollments) {
      if (enr.status === "ACTIVE") {
        activeStudentCount += 1;
      } else if (enr.status === "PENDING") {
        pendingStudentCount += 1;
      }
    }

    return {
      id: row.id,
      title: row.title,
      slug: row.slug,
      summary: row.summary,
      description: row.description,
      price: row.price,
      status: row.status,
      thumbnailPath: row.thumbnailPath,
      thumbnailUrl: getMediaUrl("thumbnails", row.thumbnailPath),
      categoryId: row.categoryId,
      category: row.category,
      teacherId: row.teacherId,
      teacher: row.teacher,
      chapterCount: row.chapters.length,
      lessonCount,
      activeStudentCount,
      pendingStudentCount,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    };
  });

  return { courses, categories, teachers };
}

async function resolveAssignedCourseOwnerId(
  requestedTeacherId: string | undefined,
  fallbackAdminId: string,
  db: typeof prisma = prisma,
): Promise<{ ok: true; teacherId: string } | { ok: false; error: string }> {
  const candidateId = requestedTeacherId?.trim();
  if (!candidateId) {
    return { ok: true, teacherId: fallbackAdminId };
  }

  const targetTeacher = await db.user.findUnique({
    where: { id: candidateId },
    select: { id: true, role: true, isActive: true },
  });

  if (
    !targetTeacher ||
    !targetTeacher.isActive ||
    (targetTeacher.role !== "TEACHER" && targetTeacher.role !== "ADMIN")
  ) {
    return {
      ok: false,
      error: "Pengajar yang dipilih tidak valid atau tidak aktif.",
    };
  }

  return { ok: true, teacherId: targetTeacher.id };
}

async function parseAdminCourseBody(
  req: Request,
  mode: "create" | "patch",
): Promise<
  | {
      ok: true;
      rawFields: Record<string, unknown>;
      thumbnailFile: File | null;
    }
  | { ok: false; error: string }
> {
  const parsedPayload = await readMultipartOrJsonRequest(req);
  if (!parsedPayload.ok) {
    return { ok: false, error: parsedPayload.error };
  }

  if (parsedPayload.kind === "json") {
    return { ok: true, rawFields: parsedPayload.body, thumbnailFile: null };
  }

  const { formData } = parsedPayload;
  const fileRes = extractOptionalFormFile(formData, ["thumbnail", "file"]);
  if (!fileRes.ok) {
    return { ok: false, error: fileRes.error };
  }

  const rawFields: Record<string, unknown> = {};
  const keys = [
    "title",
    "summary",
    "description",
    "categoryId",
    "price",
    "status",
    "teacherId",
  ] as const;

  for (const key of keys) {
    if (mode === "create" || formData.has(key)) {
      const value = formData.get(key);
      if (typeof value === "string") {
        const trimmed = value.trim();
        if (key === "teacherId") {
          if (trimmed.length > 0) {
            rawFields[key] = trimmed;
          }
        } else {
          rawFields[key] = value;
        }
      }
    }
  }

  if (mode === "create" && !rawFields.status) {
    rawFields.status = "DRAFT";
  }
  if (mode === "patch" && formData.has("removeThumbnail")) {
    rawFields.removeThumbnail = parseBooleanInput(
      formData.get("removeThumbnail"),
    );
  }

  return { ok: true, rawFields, thumbnailFile: fileRes.file };
}

/**
 * Creates a new course on behalf of any active Teacher/Admin, reusing shared
 * `TeacherCourseSchema`, upload validation, and slug generation.
 */
export async function createCourseAsAdmin(
  req: Request,
  adminId: string,
  db: typeof prisma = prisma,
): Promise<
  | { ok: true; course: Record<string, unknown> }
  | { ok: false; status: number; error: string }
> {
  const parsedBody = await parseAdminCourseBody(req, "create");
  if (!parsedBody.ok) {
    return { ok: false, status: 400, error: parsedBody.error };
  }

  const validated = TeacherCourseSchema.safeParse(parsedBody.rawFields);
  if (!validated.success) {
    return {
      ok: false,
      status: 400,
      error: validated.error.issues[0]?.message || "Data kelas tidak valid.",
    };
  }

  const category = await db.category.findUnique({
    where: { id: validated.data.categoryId },
    select: { id: true },
  });
  if (!category) {
    return {
      ok: false,
      status: 400,
      error: "Kategori kelas tidak ditemukan.",
    };
  }

  const ownerRes = await resolveAssignedCourseOwnerId(
    validated.data.teacherId,
    adminId,
    db,
  );
  if (!ownerRes.ok) {
    return { ok: false, status: 400, error: ownerRes.error };
  }

  let thumbnailPath: string | null = null;
  if (parsedBody.thumbnailFile) {
    const uploaded = await validateAndSaveTeacherUpload(
      "thumbnails",
      parsedBody.thumbnailFile,
    );
    if (!uploaded.ok) {
      return { ok: false, status: uploaded.status, error: uploaded.error };
    }
    thumbnailPath = uploaded.storedName;
  }

  const slug = await generateUniqueCourseSlug(validated.data.title, db);

  try {
    const created = await db.course.create({
      data: {
        title: validated.data.title,
        slug,
        summary: validated.data.summary,
        description: validated.data.description,
        categoryId: validated.data.categoryId,
        price: validated.data.price,
        status: validated.data.status,
        teacherId: ownerRes.teacherId,
        thumbnailPath,
      },
      include: {
        category: { select: { id: true, name: true, slug: true } },
        teacher: { select: { id: true, name: true, email: true, isActive: true } },
      },
    });

    return {
      ok: true,
      course: {
        ...created,
        thumbnailUrl: getMediaUrl("thumbnails", created.thumbnailPath),
        createdAt: created.createdAt.toISOString(),
        updatedAt: created.updatedAt.toISOString(),
      },
    };
  } catch (error) {
    if (thumbnailPath) {
      await cleanupUploadFiles([thumbnailPath], []);
    }
    throw error;
  }
}

/**
 * Updates any course's metadata, status (`DRAFT` <-> `PUBLISHED`), assigned teacher,
 * or thumbnail as Admin supervisor.
 */
export async function updateCourseAsAdmin(
  courseId: string,
  req: Request,
  db: typeof prisma = prisma,
): Promise<
  | { ok: true; course: Record<string, unknown> }
  | { ok: false; status: number; error: string }
> {
  const trimmedId = courseId.trim();
  if (!trimmedId) {
    return { ok: false, status: 400, error: "ID kelas tidak valid." };
  }

  const existing = await db.course.findUnique({
    where: { id: trimmedId },
    select: {
      id: true,
      teacherId: true,
      thumbnailPath: true,
    },
  });
  if (!existing) {
    return { ok: false, status: 404, error: "Kelas tidak ditemukan." };
  }

  const parsedBody = await parseAdminCourseBody(req, "patch");
  if (!parsedBody.ok) {
    return { ok: false, status: 400, error: parsedBody.error };
  }

  const validated = TeacherCoursePatchSchema.safeParse(parsedBody.rawFields);
  if (!validated.success) {
    return {
      ok: false,
      status: 400,
      error:
        validated.error.issues[0]?.message ||
        "Data pembaruan kelas tidak valid.",
    };
  }

  if (validated.data.categoryId) {
    const category = await db.category.findUnique({
      where: { id: validated.data.categoryId },
      select: { id: true },
    });
    if (!category) {
      return {
        ok: false,
        status: 400,
        error: "Kategori kelas tidak ditemukan.",
      };
    }
  }

  let nextTeacherId: string | undefined;
  if (validated.data.teacherId !== undefined) {
    const ownerRes = await resolveAssignedCourseOwnerId(
      validated.data.teacherId,
      existing.teacherId,
      db,
    );
    if (!ownerRes.ok) {
      return { ok: false, status: 400, error: ownerRes.error };
    }
    nextTeacherId = ownerRes.teacherId;
  }

  let newThumbnailPath: string | null = null;
  if (parsedBody.thumbnailFile) {
    const uploaded = await validateAndSaveTeacherUpload(
      "thumbnails",
      parsedBody.thumbnailFile,
    );
    if (!uploaded.ok) {
      return { ok: false, status: uploaded.status, error: uploaded.error };
    }
    newThumbnailPath = uploaded.storedName;
  }

  const shouldRemoveThumbnail = Boolean(validated.data.removeThumbnail);
  const nextThumbnailPath = newThumbnailPath
    ? newThumbnailPath
    : shouldRemoveThumbnail
      ? null
      : existing.thumbnailPath;

  const updateData: {
    title?: string;
    summary?: string;
    description?: string;
    categoryId?: string;
    price?: number;
    status?: CourseStatus;
    teacherId?: string;
    thumbnailPath?: string | null;
  } = {};

  if (validated.data.title !== undefined) {
    updateData.title = validated.data.title;
  }
  if (validated.data.summary !== undefined) {
    updateData.summary = validated.data.summary;
  }
  if (validated.data.description !== undefined) {
    updateData.description = validated.data.description;
  }
  if (validated.data.categoryId !== undefined) {
    updateData.categoryId = validated.data.categoryId;
  }
  if (validated.data.price !== undefined) {
    updateData.price = validated.data.price;
  }
  if (validated.data.status !== undefined) {
    updateData.status = validated.data.status;
  }
  if (nextTeacherId !== undefined) {
    updateData.teacherId = nextTeacherId;
  }
  if (newThumbnailPath !== null || shouldRemoveThumbnail) {
    updateData.thumbnailPath = nextThumbnailPath;
  }

  try {
    const updated = await db.course.update({
      where: { id: existing.id },
      data: updateData,
      include: {
        category: { select: { id: true, name: true, slug: true } },
        teacher: { select: { id: true, name: true, email: true, isActive: true } },
      },
    });

    if (
      existing.thumbnailPath &&
      (newThumbnailPath !== null || shouldRemoveThumbnail) &&
      existing.thumbnailPath !== nextThumbnailPath
    ) {
      await cleanupUploadFiles([existing.thumbnailPath], []);
    }

    return {
      ok: true,
      course: {
        ...updated,
        thumbnailUrl: getMediaUrl("thumbnails", updated.thumbnailPath),
        createdAt: updated.createdAt.toISOString(),
        updatedAt: updated.updatedAt.toISOString(),
      },
    };
  } catch (error) {
    if (newThumbnailPath) {
      await cleanupUploadFiles([newThumbnailPath], []);
    }
    throw error;
  }
}

/**
 * Lists all categories ordered by `order` ascending with course counts.
 */
export async function listAdminCategories(
  db: typeof prisma = prisma,
): Promise<AdminCategoryItem[]> {
  const rows = await db.category.findMany({
    orderBy: [{ order: "asc" }, { name: "asc" }],
    select: {
      id: true,
      name: true,
      slug: true,
      order: true,
      courses: {
        select: { status: true },
      },
    },
  });

  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    slug: row.slug,
    order: row.order,
    courseCount: row.courses.length,
    publishedCourseCount: row.courses.filter((c) => c.status === "PUBLISHED")
      .length,
  }));
}

/**
 * Creates a new category with a normalized unique slug.
 */
export async function createAdminCategory(
  input: unknown,
  db: typeof prisma = prisma,
): Promise<
  | { ok: true; category: AdminCategoryItem }
  | { ok: false; status: 400 | 409; error: string }
> {
  const parsed = CategoryCreateSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      status: 400,
      error: parsed.error.issues[0]?.message || "Data kategori tidak valid.",
    };
  }

  const slug = slugifyCategoryName(
    parsed.data.slug && parsed.data.slug.length > 0
      ? parsed.data.slug
      : parsed.data.name,
  );
  if (!slug) {
    return {
      ok: false,
      status: 400,
      error: "Slug kategori harus berisi huruf atau angka yang valid.",
    };
  }

  const existing = await db.category.findUnique({
    where: { slug },
    select: { id: true },
  });
  if (existing) {
    return {
      ok: false,
      status: 409,
      error: `Slug kategori "${slug}" sudah digunakan.`,
    };
  }

  let nextOrder = parsed.data.order;
  if (nextOrder === undefined) {
    const agg = await db.category.aggregate({
      _max: { order: true },
    });
    nextOrder = (agg._max.order ?? 0) + 1;
  }

  try {
    const created = await db.category.create({
      data: {
        name: parsed.data.name,
        slug,
        order: nextOrder,
      },
    });

    return {
      ok: true,
      category: {
        id: created.id,
        name: created.name,
        slug: created.slug,
        order: created.order,
        courseCount: 0,
        publishedCourseCount: 0,
      },
    };
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      return {
        ok: false,
        status: 409,
        error: `Slug kategori "${slug}" sudah digunakan.`,
      };
    }
    throw error;
  }
}

/**
 * Updates an existing category (`name`, `slug`, `order`).
 */
export async function updateAdminCategory(
  categoryId: string,
  input: unknown,
  db: typeof prisma = prisma,
): Promise<
  | { ok: true; category: AdminCategoryItem }
  | { ok: false; status: 400 | 404 | 409; error: string }
> {
  const trimmedId = categoryId.trim();
  if (!trimmedId) {
    return { ok: false, status: 400, error: "ID kategori tidak valid." };
  }

  const parsed = CategoryUpdateSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      status: 400,
      error: parsed.error.issues[0]?.message || "Data kategori tidak valid.",
    };
  }

  const existing = await db.category.findUnique({
    where: { id: trimmedId },
    select: {
      id: true,
      name: true,
      slug: true,
      order: true,
      courses: { select: { status: true } },
    },
  });
  if (!existing) {
    return { ok: false, status: 404, error: "Kategori tidak ditemukan." };
  }

  const updateData: { name?: string; slug?: string; order?: number } = {};
  if (parsed.data.name !== undefined) {
    updateData.name = parsed.data.name;
  }
  if (parsed.data.slug !== undefined) {
    const normalizedSlug = slugifyCategoryName(parsed.data.slug);
    if (!normalizedSlug) {
      return {
        ok: false,
        status: 400,
        error: "Slug kategori harus berisi huruf atau angka yang valid.",
      };
    }
    if (normalizedSlug !== existing.slug) {
      const conflict = await db.category.findUnique({
        where: { slug: normalizedSlug },
        select: { id: true },
      });
      if (conflict && conflict.id !== existing.id) {
        return {
          ok: false,
          status: 409,
          error: `Slug kategori "${normalizedSlug}" sudah digunakan.`,
        };
      }
    }
    updateData.slug = normalizedSlug;
  }
  if (parsed.data.order !== undefined) {
    updateData.order = parsed.data.order;
  }

  try {
    const updated = await db.category.update({
      where: { id: existing.id },
      data: updateData,
    });

    return {
      ok: true,
      category: {
        id: updated.id,
        name: updated.name,
        slug: updated.slug,
        order: updated.order,
        courseCount: existing.courses.length,
        publishedCourseCount: existing.courses.filter(
          (c) => c.status === "PUBLISHED",
        ).length,
      },
    };
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      return {
        ok: false,
        status: 409,
        error: "Slug kategori sudah digunakan.",
      };
    }
    throw error;
  }
}

/**
 * Deletes a category only when zero courses reference it; otherwise returns `409`.
 */
export async function deleteAdminCategory(
  categoryId: string,
  db: typeof prisma = prisma,
): Promise<
  | { ok: true; deletedCategoryId: string }
  | { ok: false; status: 400 | 404 | 409; error: string }
> {
  const trimmedId = categoryId.trim();
  if (!trimmedId) {
    return { ok: false, status: 400, error: "ID kategori tidak valid." };
  }

  const category = await db.category.findUnique({
    where: { id: trimmedId },
    select: {
      id: true,
      _count: { select: { courses: true } },
    },
  });

  if (!category) {
    return { ok: false, status: 404, error: "Kategori tidak ditemukan." };
  }

  const validation = validateCategoryDeletion(category._count.courses);
  if (!validation.ok) {
    return { ok: false, status: 409, error: validation.error };
  }

  await db.category.delete({ where: { id: category.id } });
  return { ok: true, deletedCategoryId: category.id };
}

function toSafeAdminUserItem(row: {
  id: string;
  name: string;
  email: string;
  role: Role;
  avatarPath: string | null;
  teacherTitle: string | null;
  teacherBio: string | null;
  isActive: boolean;
  createdAt: Date;
  _count: {
    taughtCourses: number;
    enrollments: number;
  };
}): AdminUserItem {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    role: row.role,
    avatarUrl: getMediaUrl("avatars", row.avatarPath),
    teacherTitle: row.teacherTitle,
    teacherBio: row.teacherBio,
    isActive: row.isActive,
    createdAt: row.createdAt.toISOString(),
    taughtCourseCount: row._count.taughtCourses,
    enrollmentCount: row._count.enrollments,
  };
}

/**
 * Lists users (never selecting or exposing `passwordHash`) with optional search & role filter.
 */
export async function listAdminUsers(
  filters: { q?: string; role?: string } = {},
  db: typeof prisma = prisma,
): Promise<{ users: AdminUserItem[]; counts: AdminUserRoleCounts }> {
  const roleParam = (filters.role ?? "ALL").trim().toUpperCase();
  const validRole: Role | null =
    roleParam === "STUDENT" || roleParam === "TEACHER" || roleParam === "ADMIN"
      ? roleParam
      : null;

  const trimmedQ = filters.q?.trim();
  const where: Prisma.UserWhereInput = {};
  if (validRole) {
    where.role = validRole;
  }
  if (trimmedQ) {
    where.OR = [
      { name: { contains: trimmedQ, mode: "insensitive" } },
      { email: { contains: trimmedQ, mode: "insensitive" } },
    ];
  }

  const [rows, grouped] = await Promise.all([
    db.user.findMany({
      where,
      orderBy: [{ createdAt: "desc" }],
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        avatarPath: true,
        teacherTitle: true,
        teacherBio: true,
        isActive: true,
        createdAt: true,
        _count: {
          select: {
            taughtCourses: true,
            enrollments: true,
          },
        },
      },
    }),
    db.user.groupBy({
      by: ["role"],
      _count: { _all: true },
    }),
  ]);

  const counts: AdminUserRoleCounts = {
    ALL: 0,
    STUDENT: 0,
    TEACHER: 0,
    ADMIN: 0,
  };
  for (const item of grouped) {
    const count = item._count._all;
    counts[item.role] = count;
    counts.ALL += count;
  }

  return {
    users: rows.map(toSafeAdminUserItem),
    counts,
  };
}

/**
 * Creates an active `TEACHER` account with normalized email and bcrypt password hash.
 */
export async function createTeacherAccount(
  input: unknown,
  db: typeof prisma = prisma,
): Promise<
  | { ok: true; user: AdminUserItem }
  | { ok: false; status: 400 | 409; error: string }
> {
  const parsed = AdminCreateTeacherSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      status: 400,
      error:
        parsed.error.issues[0]?.message || "Data akun pengajar tidak valid.",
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
      error: "Email sudah terdaftar. Gunakan email lain.",
    };
  }

  const passwordHash = await hashPassword(parsed.data.password);

  try {
    const created = await db.user.create({
      data: {
        name: parsed.data.name,
        email,
        passwordHash,
        role: "TEACHER",
        teacherTitle: parsed.data.teacherTitle?.trim() || null,
        teacherBio: parsed.data.teacherBio?.trim() || null,
        isActive: true,
      },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        avatarPath: true,
        teacherTitle: true,
        teacherBio: true,
        isActive: true,
        createdAt: true,
        _count: {
          select: {
            taughtCourses: true,
            enrollments: true,
          },
        },
      },
    });

    return { ok: true, user: toSafeAdminUserItem(created) };
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      return {
        ok: false,
        status: 409,
        error: "Email sudah terdaftar. Gunakan email lain.",
      };
    }
    throw error;
  }
}

/**
 * Updates a user's `role` (`STUDENT <-> TEACHER`), `isActive`, or emergency `newPassword`,
 * guarding against Admin self-deactivation/self-demotion and never exposing `passwordHash`.
 */
export async function updateAdminUser(
  userId: string,
  input: unknown,
  actorAdminId: string,
  db: typeof prisma = prisma,
): Promise<
  | { ok: true; user: AdminUserItem }
  | { ok: false; status: 400 | 404; error: string }
> {
  const trimmedId = userId.trim();
  if (!trimmedId) {
    return { ok: false, status: 400, error: "ID pengguna tidak valid." };
  }

  const parsed = AdminUserPatchSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      status: 400,
      error:
        parsed.error.issues[0]?.message ||
        "Data pembaruan pengguna tidak valid.",
    };
  }

  const existing = await db.user.findUnique({
    where: { id: trimmedId },
    select: { id: true, role: true, isActive: true },
  });
  if (!existing) {
    return { ok: false, status: 404, error: "Pengguna tidak ditemukan." };
  }

  const guard = validateAdminUserUpdateGuard({
    targetUserId: existing.id,
    targetCurrentRole: existing.role,
    actorAdminId,
    nextRole: parsed.data.role,
    nextIsActive: parsed.data.isActive,
  });
  if (!guard.ok) {
    return guard;
  }

  const updateData: {
    role?: Role;
    isActive?: boolean;
    passwordHash?: string;
  } = {};

  if (parsed.data.role !== undefined) {
    updateData.role = parsed.data.role;
  }
  if (parsed.data.isActive !== undefined) {
    updateData.isActive = parsed.data.isActive;
  }
  if (parsed.data.newPassword !== undefined) {
    updateData.passwordHash = await hashPassword(parsed.data.newPassword);
  }

  const updated = await db.user.update({
    where: { id: existing.id },
    data: updateData,
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      avatarPath: true,
      teacherTitle: true,
      teacherBio: true,
      isActive: true,
      createdAt: true,
      _count: {
        select: {
          taughtCourses: true,
          enrollments: true,
        },
      },
    },
  });

  return { ok: true, user: toSafeAdminUserItem(updated) };
}

/**
 * Validates and persists the singleton `SiteSetting` record (`id = "default"`),
 * normalizing `whatsappNumber` into `62...` digits.
 */
export async function updateSiteSettings(
  input: unknown,
  db: typeof prisma = prisma,
): Promise<
  | {
      ok: true;
      settings: {
        brandName: string;
        brandTagline: string;
        whatsappNumber: string;
      };
    }
  | { ok: false; status: 400; error: string }
> {
  const parsed = SiteSettingsSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      status: 400,
      error:
        parsed.error.issues[0]?.message || "Data pengaturan situs tidak valid.",
    };
  }

  const normalizedWhatsapp = normalizeWhatsappDigits(parsed.data.whatsappNumber);
  const data = {
    brandName: parsed.data.brandName,
    brandTagline: parsed.data.brandTagline,
    whatsappNumber: normalizedWhatsapp,
  };

  const saved = await db.siteSetting.upsert({
    where: { id: "default" },
    create: {
      id: "default",
      ...data,
    },
    update: data,
    select: {
      brandName: true,
      brandTagline: true,
      whatsappNumber: true,
    },
  });

  return {
    ok: true,
    settings: {
      brandName: saved.brandName,
      brandTagline: saved.brandTagline,
      whatsappNumber: saved.whatsappNumber,
    },
  };
}
