import type { EnrollmentStatus } from "@prisma/client";
import { formatRupiah, getMediaUrl, getSiteSettings } from "@/lib/catalog";
import { DEFAULT_WHATSAPP_NUMBER } from "@/lib/constants";
import { prisma } from "@/lib/db";
import { calculateCourseProgress } from "@/lib/learning";

export type EnrollmentTransitionDecision =
  | { allowed: true; nextStatus: "ACTIVE" | "PENDING" }
  | { allowed: false; reason: "REVOKED" | "ALREADY_ACTIVE" };

export interface WhatsappCheckoutParams {
  studentName: string;
  studentEmail: string;
  courseTitle: string;
  price: number;
}

export type RequestCourseEnrollmentResult =
  | {
      ok: true;
      httpStatus: 200 | 201;
      status: "ACTIVE" | "PENDING";
      whatsappUrl: string | null;
      enrollmentId: string;
    }
  | {
      ok: false;
      status: 401 | 403 | 404 | 409;
      reason?: "REVOKED" | "ALREADY_ACTIVE";
      error: string;
    };

export interface StudentDashboardCourseTeacher {
  id: string;
  name: string;
  avatarUrl: string | null;
  teacherTitle: string | null;
}

export interface StudentDashboardActiveCourse {
  enrollmentId: string;
  courseId: string;
  courseTitle: string;
  courseSlug: string;
  summary: string;
  price: number;
  thumbnailUrl: string | null;
  category: {
    id: string;
    name: string;
    slug: string;
  };
  teacher: StudentDashboardCourseTeacher;
  chapterCount: number;
  totalLessons: number;
  completedLessons: number;
  progressPercent: number;
  updatedAt: Date;
  approvedAt: Date | null;
}

export interface StudentDashboardAttentionCourse {
  enrollmentId: string;
  status: "PENDING" | "REJECTED" | "REVOKED";
  courseId: string;
  courseTitle: string;
  courseSlug: string;
  summary: string;
  price: number;
  thumbnailUrl: string | null;
  category: {
    id: string;
    name: string;
    slug: string;
  };
  teacher: StudentDashboardCourseTeacher;
  chapterCount: number;
  totalLessons: number;
  whatsappUrl: string | null;
  updatedAt: Date;
}

export interface StudentDashboardData {
  activeCourses: StudentDashboardActiveCourse[];
  pendingOrAttentionCourses: StudentDashboardAttentionCourse[];
  stats: {
    activeCount: number;
    pendingCount: number;
    rejectedCount: number;
    revokedCount: number;
    totalCompletedLessons: number;
    averageProgressPercent: number;
  };
}

/**
 * Normalizes an Indonesian WhatsApp/phone number (`08...`, `+62...`, dashes/spaces)
 * into clean `62...` digits suitable for `https://wa.me/`.
 */
export function normalizeWhatsappDigits(whatsappNumber: string): string {
  const digits = whatsappNumber.replace(/\D/g, "");
  if (!digits) {
    return DEFAULT_WHATSAPP_NUMBER;
  }
  if (digits.startsWith("0062")) {
    return digits.slice(2);
  }
  if (digits.startsWith("0")) {
    return `62${digits.slice(1)}`;
  }
  if (digits.startsWith("8")) {
    return `62${digits}`;
  }
  return digits;
}

/**
 * Builds a pre-filled WhatsApp checkout/unlock confirmation link containing
 * student identity, course title, and formatted Rupiah price.
 */
export function buildWhatsappCheckoutUrl(
  whatsappNumber: string,
  params: WhatsappCheckoutParams,
): string {
  const digits = normalizeWhatsappDigits(whatsappNumber);
  const formattedPrice = formatRupiah(params.price);
  const message = [
    "Halo Admin, saya ingin konfirmasi unlock kelas:",
    `Kelas: ${params.courseTitle}`,
    `Biaya: ${formattedPrice}`,
    `Nama: ${params.studentName}`,
    `Email: ${params.studentEmail}`,
    "Mohon bantuan aktivasi akses kelas saya. Terima kasih!",
  ].join("\n");

  return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
}

/**
 * Evaluates whether a user can enroll or re-submit an enrollment for a course
 * and determines the resulting status (`ACTIVE` for free, `PENDING` for paid).
 */
export function decideEnrollmentTransition(
  price: number,
  existingStatus: EnrollmentStatus | null,
): EnrollmentTransitionDecision {
  if (existingStatus === "REVOKED") {
    return { allowed: false, reason: "REVOKED" };
  }
  if (existingStatus === "ACTIVE") {
    return { allowed: false, reason: "ALREADY_ACTIVE" };
  }

  return {
    allowed: true,
    nextStatus: price <= 0 ? "ACTIVE" : "PENDING",
  };
}

/**
 * Processes an enrollment or paid-unlock request for a published course,
 * enforcing `REVOKED` and `ALREADY_ACTIVE` guards and building the WhatsApp URL when `PENDING`.
 */
export async function requestCourseEnrollment(
  userId: string,
  courseId: string,
  db: typeof prisma = prisma,
): Promise<RequestCourseEnrollmentResult> {
  const trimmedCourseId = courseId.trim();
  if (!trimmedCourseId) {
    return {
      ok: false,
      status: 404,
      error: "Kelas tidak ditemukan atau belum dipublikasikan.",
    };
  }

  const user = await db.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      name: true,
      email: true,
      isActive: true,
    },
  });
  if (!user || !user.isActive) {
    return {
      ok: false,
      status: 401,
      error: "Silakan masuk terlebih dahulu.",
    };
  }

  const course = await db.course.findFirst({
    where: { id: trimmedCourseId, status: "PUBLISHED" },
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
      error: "Kelas tidak ditemukan atau belum dipublikasikan.",
    };
  }

  const existing = await db.enrollment.findUnique({
    where: {
      userId_courseId: {
        userId: user.id,
        courseId: course.id,
      },
    },
    select: {
      id: true,
      status: true,
    },
  });

  const decision = decideEnrollmentTransition(
    course.price,
    existing?.status ?? null,
  );
  if (!decision.allowed) {
    if (decision.reason === "REVOKED") {
      return {
        ok: false,
        status: 403,
        reason: "REVOKED",
        error: "Akses kelas Anda dikunci oleh Admin. Silakan hubungi Admin.",
      };
    }

    return {
      ok: false,
      status: 409,
      reason: "ALREADY_ACTIVE",
      error: "Anda sudah terdaftar aktif di kelas ini.",
    };
  }

  const isAutoActive = decision.nextStatus === "ACTIVE";
  const approvedAt = isAutoActive ? new Date() : null;

  const enrollment = await db.enrollment.upsert({
    where: {
      userId_courseId: {
        userId: user.id,
        courseId: course.id,
      },
    },
    create: {
      userId: user.id,
      courseId: course.id,
      status: decision.nextStatus,
      approvedById: null,
      approvedAt,
    },
    update: {
      status: decision.nextStatus,
      approvedById: null,
      approvedAt,
    },
    select: {
      id: true,
      status: true,
    },
  });

  let whatsappUrl: string | null = null;
  if (decision.nextStatus === "PENDING") {
    const siteSettings = await getSiteSettings(db);
    whatsappUrl = buildWhatsappCheckoutUrl(siteSettings.whatsappNumber, {
      studentName: user.name,
      studentEmail: user.email,
      courseTitle: course.title,
      price: course.price,
    });
  }

  return {
    ok: true,
    httpStatus: existing ? 200 : 201,
    status: decision.nextStatus,
    whatsappUrl,
    enrollmentId: enrollment.id,
  };
}

/**
 * Loads a student's enrolled published courses with lesson completion progress
 * and groups them into active classes vs pending/attention items.
 */
export async function getStudentDashboardData(
  params: {
    userId: string;
    studentName: string;
    studentEmail: string;
    whatsappNumber: string;
  },
  db: typeof prisma = prisma,
): Promise<StudentDashboardData> {
  const enrollments = await db.enrollment.findMany({
    where: {
      userId: params.userId,
      course: { status: "PUBLISHED" },
    },
    orderBy: { updatedAt: "desc" },
    select: {
      id: true,
      status: true,
      createdAt: true,
      updatedAt: true,
      approvedAt: true,
      course: {
        select: {
          id: true,
          title: true,
          slug: true,
          summary: true,
          price: true,
          thumbnailPath: true,
          category: {
            select: { id: true, name: true, slug: true },
          },
          teacher: {
            select: {
              id: true,
              name: true,
              avatarPath: true,
              teacherTitle: true,
            },
          },
          chapters: {
            select: {
              id: true,
              lessons: {
                select: {
                  id: true,
                  progresses: {
                    where: { userId: params.userId },
                    select: { id: true },
                  },
                },
              },
            },
          },
        },
      },
    },
  });

  const activeCourses: StudentDashboardActiveCourse[] = [];
  const pendingOrAttentionCourses: StudentDashboardAttentionCourse[] = [];
  let pendingCount = 0;
  let rejectedCount = 0;
  let revokedCount = 0;
  let totalCompletedLessons = 0;
  let progressSum = 0;

  for (const enrollment of enrollments) {
    const { course } = enrollment;
    let totalLessons = 0;
    let completedLessons = 0;

    for (const chapter of course.chapters) {
      for (const lesson of chapter.lessons) {
        totalLessons += 1;
        if (lesson.progresses.length > 0) {
          completedLessons += 1;
        }
      }
    }

    const baseCourse = {
      enrollmentId: enrollment.id,
      courseId: course.id,
      courseTitle: course.title,
      courseSlug: course.slug,
      summary: course.summary,
      price: course.price,
      thumbnailUrl: getMediaUrl("thumbnails", course.thumbnailPath),
      category: course.category,
      teacher: {
        id: course.teacher.id,
        name: course.teacher.name,
        avatarUrl: getMediaUrl("avatars", course.teacher.avatarPath),
        teacherTitle: course.teacher.teacherTitle,
      },
      chapterCount: course.chapters.length,
      totalLessons,
      updatedAt: enrollment.updatedAt,
    };

    if (enrollment.status === "ACTIVE") {
      const progressPercent = calculateCourseProgress(
        completedLessons,
        totalLessons,
      );
      totalCompletedLessons += completedLessons;
      progressSum += progressPercent;
      activeCourses.push({
        ...baseCourse,
        completedLessons,
        progressPercent,
        approvedAt: enrollment.approvedAt,
      });
      continue;
    }

    if (enrollment.status === "PENDING") {
      pendingCount += 1;
    } else if (enrollment.status === "REJECTED") {
      rejectedCount += 1;
    } else if (enrollment.status === "REVOKED") {
      revokedCount += 1;
    }

    const whatsappUrl =
      enrollment.status === "PENDING"
        ? buildWhatsappCheckoutUrl(params.whatsappNumber, {
            studentName: params.studentName,
            studentEmail: params.studentEmail,
            courseTitle: course.title,
            price: course.price,
          })
        : null;

    pendingOrAttentionCourses.push({
      ...baseCourse,
      status: enrollment.status,
      whatsappUrl,
    });
  }

  const averageProgressPercent =
    activeCourses.length > 0
      ? Math.round(progressSum / activeCourses.length)
      : 0;

  return {
    activeCourses,
    pendingOrAttentionCourses,
    stats: {
      activeCount: activeCourses.length,
      pendingCount,
      rejectedCount,
      revokedCount,
      totalCompletedLessons,
      averageProgressPercent,
    },
  };
}
