import path from "node:path";
import type { CourseStatus, LessonType, Role } from "@prisma/client";
import { z } from "zod";
import { UPLOAD_LIMITS } from "@/lib/constants";
import { getMediaUrl } from "@/lib/catalog";
import { prisma } from "@/lib/db";
import { calculateCourseProgress } from "@/lib/learning";
import {
  deleteUploadFile,
  saveUploadFile,
  validateUploadBuffer,
} from "@/lib/storage";
import { extractYoutubeVideoId } from "@/lib/youtube";

export interface TeacherCourseInput {
  title: string;
  summary: string;
  description: string;
  categoryId: string;
  price: number;
  status: CourseStatus;
  teacherId?: string;
}

export interface QuizQuestionInput {
  questionText: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

export interface NormalizedLessonInput {
  title: string;
  type: LessonType;
  isPreview: boolean;
  youtubeUrl: string | null;
  contentText: string | null;
  questions: QuizQuestionInput[];
}

export interface TeacherDashboardCourseItem {
  id: string;
  title: string;
  slug: string;
  summary: string;
  price: number;
  status: CourseStatus;
  thumbnailPath: string | null;
  thumbnailUrl: string | null;
  category: {
    id: string;
    name: string;
    slug: string;
  };
  chapterCount: number;
  lessonCount: number;
  activeStudentCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface TeacherDashboardStats {
  totalCourses: number;
  publishedCourses: number;
  draftCourses: number;
  totalChapters: number;
  totalLessons: number;
  activeEnrollmentCount: number;
  uniqueActiveStudents: number;
}

export interface TeacherEditorQuizQuestion {
  id: string;
  order: number;
  questionText: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

export interface TeacherEditorLesson {
  id: string;
  chapterId: string;
  title: string;
  type: LessonType;
  order: number;
  isPreview: boolean;
  youtubeUrl: string | null;
  contentText: string | null;
  pdfPath: string | null;
  pdfOriginalName: string | null;
  pdfDownloadUrl: string | null;
  questions: TeacherEditorQuizQuestion[];
}

export interface TeacherEditorChapter {
  id: string;
  title: string;
  order: number;
  lessons: TeacherEditorLesson[];
}

export interface TeacherEnrolledStudent {
  id: string;
  name: string;
  email: string;
  progressPercent: number;
  approvedAt: string | null;
}

export interface TeacherCourseEditorData {
  course: {
    id: string;
    title: string;
    slug: string;
    summary: string;
    description: string;
    thumbnailPath: string | null;
    thumbnailUrl: string | null;
    price: number;
    status: CourseStatus;
    categoryId: string;
    teacherId: string;
    category: {
      id: string;
      name: string;
      slug: string;
    };
    teacher: {
      id: string;
      name: string;
      email: string;
      teacherTitle: string | null;
    };
    createdAt: string;
    updatedAt: string;
  };
  chapters: TeacherEditorChapter[];
  enrolledStudents: TeacherEnrolledStudent[];
  activeStudentCount: number;
}

const PriceSchema = z.preprocess(
  (value) => {
    if (value === "" || value === undefined) {
      return 0;
    }
    if (typeof value === "string") {
      const trimmed = value.trim();
      if (!trimmed) {
        return 0;
      }
      return Number(trimmed);
    }
    return value;
  },
  z
    .number({
      invalid_type_error: "Harga kelas harus berupa angka.",
    })
    .int("Harga kelas harus berupa bilangan bulat.")
    .min(0, "Harga kelas tidak boleh negatif.")
    .max(100_000_000, "Harga kelas maksimal Rp 100.000.000."),
);

export const TeacherCourseSchema = z.object({
  title: z
    .string()
    .trim()
    .min(3, "Judul kelas minimal 3 karakter.")
    .max(160, "Judul kelas maksimal 160 karakter."),
  summary: z
    .string()
    .trim()
    .min(10, "Ringkasan kelas minimal 10 karakter.")
    .max(500, "Ringkasan kelas maksimal 500 karakter."),
  description: z
    .string()
    .trim()
    .min(10, "Deskripsi kelas minimal 10 karakter.")
    .max(10_000, "Deskripsi kelas maksimal 10.000 karakter."),
  categoryId: z.string().trim().min(1, "Kategori kelas wajib dipilih."),
  price: PriceSchema,
  status: z.enum(["DRAFT", "PUBLISHED"]).optional().default("DRAFT"),
  teacherId: z.string().trim().min(1).optional(),
});

export const TeacherCoursePatchSchema = z.object({
  title: z
    .string()
    .trim()
    .min(3, "Judul kelas minimal 3 karakter.")
    .max(160, "Judul kelas maksimal 160 karakter.")
    .optional(),
  summary: z
    .string()
    .trim()
    .min(10, "Ringkasan kelas minimal 10 karakter.")
    .max(500, "Ringkasan kelas maksimal 500 karakter.")
    .optional(),
  description: z
    .string()
    .trim()
    .min(10, "Deskripsi kelas minimal 10 karakter.")
    .max(10_000, "Deskripsi kelas maksimal 10.000 karakter.")
    .optional(),
  categoryId: z.string().trim().min(1, "Kategori kelas wajib dipilih.").optional(),
  price: PriceSchema.optional(),
  status: z.enum(["DRAFT", "PUBLISHED"]).optional(),
  teacherId: z.string().trim().min(1).optional(),
  removeThumbnail: z.boolean().optional(),
});

export const ChapterCreateSchema = z.object({
  title: z
    .string()
    .trim()
    .min(2, "Judul bab minimal 2 karakter.")
    .max(160, "Judul bab maksimal 160 karakter."),
});

export const ChapterUpdateSchema = z
  .object({
    title: z
      .string()
      .trim()
      .min(2, "Judul bab minimal 2 karakter.")
      .max(160, "Judul bab maksimal 160 karakter.")
      .optional(),
    direction: z.enum(["up", "down"]).optional(),
  })
  .refine((value) => value.title !== undefined || value.direction !== undefined, {
    message: "Perubahan bab tidak boleh kosong.",
  });

export const QuizQuestionInputSchema = z.object({
  questionText: z
    .string()
    .trim()
    .min(1, "Teks pertanyaan wajib diisi.")
    .max(2000, "Teks pertanyaan maksimal 2.000 karakter."),
  options: z
    .array(
      z
        .string()
        .trim()
        .min(1, "Setiap pilihan jawaban wajib diisi.")
        .max(500, "Pilihan jawaban maksimal 500 karakter."),
    )
    .length(4, "Setiap soal harus memiliki tepat 4 pilihan jawaban (A–D)."),
  correctIndex: z
    .number({ invalid_type_error: "Jawaban benar wajib dipilih." })
    .int()
    .min(0, "Pilihan jawaban benar tidak valid.")
    .max(3, "Pilihan jawaban benar harus antara opsi A hingga D."),
  explanation: z
    .string()
    .trim()
    .min(1, "Pembahasan jawaban wajib diisi.")
    .max(3000, "Pembahasan jawaban maksimal 3.000 karakter."),
});

export const LessonInputSchema = z
  .object({
    title: z
      .string()
      .trim()
      .min(2, "Judul materi/kuis minimal 2 karakter.")
      .max(160, "Judul materi/kuis maksimal 160 karakter."),
    type: z.enum(["MATERIAL", "QUIZ"]),
    isPreview: z.boolean().optional().default(false),
    youtubeUrl: z.string().trim().nullable().optional(),
    contentText: z
      .string()
      .trim()
      .max(50_000, "Materi bacaan maksimal 50.000 karakter.")
      .nullable()
      .optional(),
    questions: z.array(QuizQuestionInputSchema).optional().default([]),
  })
  .superRefine((value, ctx) => {
    if (value.type === "QUIZ" && value.questions.length === 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["questions"],
        message: "Kuis evaluasi harus memiliki minimal 1 soal.",
      });
    }

    if (value.type === "MATERIAL" && value.youtubeUrl && value.youtubeUrl.trim().length > 0) {
      if (!extractYoutubeVideoId(value.youtubeUrl)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["youtubeUrl"],
          message:
            "URL YouTube tidak valid. Gunakan tautan youtube.com, youtu.be, atau YouTube Shorts yang sah.",
        });
      }
    }
  })
  .transform((value): NormalizedLessonInput => {
    if (value.type === "QUIZ") {
      return {
        title: value.title,
        type: "QUIZ",
        isPreview: false,
        youtubeUrl: null,
        contentText: null,
        questions: value.questions,
      };
    }

    const trimmedYoutube = value.youtubeUrl?.trim() ?? "";
    const trimmedContent = value.contentText?.trim() ?? "";

    return {
      title: value.title,
      type: "MATERIAL",
      isPreview: Boolean(value.isPreview),
      youtubeUrl: trimmedYoutube.length > 0 ? trimmedYoutube : null,
      contentText: trimmedContent.length > 0 ? trimmedContent : null,
      questions: [],
    };
  });

/**
 * Checks whether `actor` is allowed to manage a course owned by `courseTeacherId`.
 * Grants access only to the owning `TEACHER` or an `ADMIN` supervisor.
 */
export function assertCourseManagerAccess(
  courseTeacherId: string,
  actor: { id: string; role: Role } | null | undefined,
): boolean {
  if (!actor) {
    return false;
  }
  if (actor.role === "ADMIN") {
    return true;
  }
  if (actor.role === "TEACHER") {
    return actor.id === courseTeacherId;
  }
  return false;
}

/**
 * Validates and normalizes lesson payload, forcing `isPreview = false` for QUIZ
 * lessons and rejecting invalid YouTube URLs on MATERIAL lessons.
 */
export function normalizeLessonInput(
  input: unknown,
): { ok: true; data: NormalizedLessonInput } | { ok: false; error: string } {
  const parsed = LessonInputSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message || "Data materi tidak valid.",
    };
  }

  return { ok: true, data: parsed.data };
}

/**
 * Converts a course title into a clean URL-safe slug base.
 */
export function slugifyCourseTitle(title: string): string {
  const normalized = title
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 72);

  return normalized || "kelas-baru";
}

/**
 * Generates a unique course slug against existing `Course.slug` rows.
 */
export async function generateUniqueCourseSlug(
  title: string,
  db: typeof prisma = prisma,
): Promise<string> {
  const base = slugifyCourseTitle(title);
  let candidate = base;
  let suffix = 2;

  while (suffix < 50) {
    const existing = await db.course.findUnique({
      where: { slug: candidate },
      select: { id: true },
    });
    if (!existing) {
      return candidate;
    }
    candidate = `${base}-${suffix}`;
    suffix += 1;
  }

  return `${base}-${Date.now().toString(36)}`;
}

/**
 * Normalizes booleans sent via JSON or multipart FormData strings.
 */
export function parseBooleanInput(raw: unknown): boolean {
  if (typeof raw === "boolean") {
    return raw;
  }
  if (typeof raw === "string") {
    const normalized = raw.trim().toLowerCase();
    return normalized === "true" || normalized === "1" || normalized === "on";
  }
  return false;
}

/**
 * Sanitizes an uploaded PDF's original filename for safe storage in metadata.
 */
export function sanitizePdfOriginalName(
  filename: string | null | undefined,
): string {
  const normalizedSeparators = (filename ?? "").replace(/\\/g, "/");
  const base = path.posix
    .basename(normalizedSeparators)
    .replace(/[\r\n\0<>:"|?*]/g, "")
    .trim();
  if (!base || base === "." || base === "..") {
    return "modul-pembelajaran.pdf";
  }
  return base.slice(0, 180);
}

/**
 * Deletes deduplicated thumbnail and PDF files from local upload storage without
 * failing the caller if an individual file was already absent.
 */
export async function cleanupUploadFiles(
  thumbnails: Array<string | null | undefined>,
  pdfs: Array<string | null | undefined>,
  deleteFile: typeof deleteUploadFile = deleteUploadFile,
): Promise<{ cleanedThumbnails: string[]; cleanedPdfs: string[] }> {
  const uniqueThumbnails = Array.from(
    new Set(thumbnails.filter((item): item is string => Boolean(item && item.trim()))),
  );
  const uniquePdfs = Array.from(
    new Set(pdfs.filter((item): item is string => Boolean(item && item.trim()))),
  );

  const tasks = [
    ...uniqueThumbnails.map((name) =>
      deleteFile("thumbnails", name).catch((err) => {
        console.warn("[teacher] Gagal menghapus thumbnail lama:", err);
      }),
    ),
    ...uniquePdfs.map((name) =>
      deleteFile("pdfs", name).catch((err) => {
        console.warn("[teacher] Gagal menghapus PDF lama:", err);
      }),
    ),
  ];

  await Promise.allSettled(tasks);

  return {
    cleanedThumbnails: uniqueThumbnails,
    cleanedPdfs: uniquePdfs,
  };
}

function normalizeQuestionOptions(rawOptions: unknown): string[] {
  if (!Array.isArray(rawOptions)) {
    return ["", "", "", ""];
  }
  const normalized = rawOptions
    .slice(0, 4)
    .map((item) => (typeof item === "string" ? item : String(item ?? "")));
  while (normalized.length < 4) {
    normalized.push("");
  }
  return normalized;
}

/**
 * Lists categories ordered by `order` ascending for course creation/edit forms.
 */
export async function listCategoriesForSelect(
  db: typeof prisma = prisma,
): Promise<Array<{ id: string; name: string; slug: string; order: number }>> {
  return db.category.findMany({
    orderBy: [{ order: "asc" }, { name: "asc" }],
    select: {
      id: true,
      name: true,
      slug: true,
      order: true,
    },
  });
}

/**
 * Loads courses owned by `teacherId` and aggregate summary counts for `/pengajar`.
 */
export async function listTeacherDashboardCourses(
  teacherId: string,
  db: typeof prisma = prisma,
): Promise<{
  courses: TeacherDashboardCourseItem[];
  stats: TeacherDashboardStats;
}> {
  const rows = await db.course.findMany({
    where: { teacherId },
    orderBy: [{ updatedAt: "desc" }, { createdAt: "desc" }],
    select: {
      id: true,
      title: true,
      slug: true,
      summary: true,
      price: true,
      status: true,
      thumbnailPath: true,
      createdAt: true,
      updatedAt: true,
      category: {
        select: { id: true, name: true, slug: true },
      },
      chapters: {
        select: {
          id: true,
          _count: {
            select: { lessons: true },
          },
        },
      },
      enrollments: {
        where: { status: "ACTIVE" },
        select: { userId: true },
      },
    },
  });

  const activeUserIds = new Set<string>();
  let publishedCourses = 0;
  let draftCourses = 0;
  let totalChapters = 0;
  let totalLessons = 0;
  let activeEnrollmentCount = 0;

  const courses: TeacherDashboardCourseItem[] = rows.map((row) => {
    if (row.status === "PUBLISHED") {
      publishedCourses += 1;
    } else {
      draftCourses += 1;
    }

    const chapterCount = row.chapters.length;
    const lessonCount = row.chapters.reduce(
      (sum, ch) => sum + ch._count.lessons,
      0,
    );
    const courseActiveCount = row.enrollments.length;

    totalChapters += chapterCount;
    totalLessons += lessonCount;
    activeEnrollmentCount += courseActiveCount;

    for (const enr of row.enrollments) {
      activeUserIds.add(enr.userId);
    }

    return {
      id: row.id,
      title: row.title,
      slug: row.slug,
      summary: row.summary,
      price: row.price,
      status: row.status,
      thumbnailPath: row.thumbnailPath,
      thumbnailUrl: getMediaUrl("thumbnails", row.thumbnailPath),
      category: row.category,
      chapterCount,
      lessonCount,
      activeStudentCount: courseActiveCount,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    };
  });

  return {
    courses,
    stats: {
      totalCourses: courses.length,
      publishedCourses,
      draftCourses,
      totalChapters,
      totalLessons,
      activeEnrollmentCount,
      uniqueActiveStudents: activeUserIds.size,
    },
  };
}

/**
 * Loads full course metadata, ordered curriculum, and read-only active student
 * progress for the owning Teacher or Admin supervisor.
 */
export async function getTeacherCourseEditorData(
  courseId: string,
  actor: { id: string; role: Role },
  db: typeof prisma = prisma,
): Promise<
  | { ok: true; data: TeacherCourseEditorData }
  | { ok: false; status: 403 | 404; error: string }
> {
  const course = await db.course.findUnique({
    where: { id: courseId },
    select: {
      id: true,
      title: true,
      slug: true,
      summary: true,
      description: true,
      thumbnailPath: true,
      price: true,
      status: true,
      categoryId: true,
      teacherId: true,
      createdAt: true,
      updatedAt: true,
      category: {
        select: { id: true, name: true, slug: true },
      },
      teacher: {
        select: { id: true, name: true, email: true, teacherTitle: true },
      },
      chapters: {
        orderBy: [{ order: "asc" }, { id: "asc" }],
        select: {
          id: true,
          title: true,
          order: true,
          lessons: {
            orderBy: [{ order: "asc" }, { id: "asc" }],
            select: {
              id: true,
              title: true,
              type: true,
              order: true,
              isPreview: true,
              youtubeUrl: true,
              contentText: true,
              pdfPath: true,
              pdfOriginalName: true,
              questions: {
                orderBy: [{ order: "asc" }, { id: "asc" }],
                select: {
                  id: true,
                  order: true,
                  questionText: true,
                  optionsJson: true,
                  correctIndex: true,
                  explanation: true,
                },
              },
            },
          },
        },
      },
      enrollments: {
        where: { status: "ACTIVE" },
        orderBy: [{ approvedAt: "desc" }, { createdAt: "desc" }],
        select: {
          id: true,
          approvedAt: true,
          user: {
            select: {
              id: true,
              name: true,
              email: true,
            },
          },
        },
      },
    },
  });

  if (!course) {
    return {
      ok: false,
      status: 404,
      error: "Kelas tidak ditemukan.",
    };
  }

  if (!assertCourseManagerAccess(course.teacherId, actor)) {
    return {
      ok: false,
      status: 403,
      error: "Anda tidak memiliki izin untuk mengelola kelas ini.",
    };
  }

  const totalLessons = course.chapters.reduce(
    (sum, chapter) => sum + chapter.lessons.length,
    0,
  );

  const studentIds = course.enrollments.map((item) => item.user.id);
  const completedByUser = new Map<string, number>();

  if (studentIds.length > 0 && totalLessons > 0) {
    const progresses = await db.lessonProgress.findMany({
      where: {
        userId: { in: studentIds },
        lesson: { chapter: { courseId: course.id } },
      },
      select: {
        userId: true,
        lessonId: true,
      },
    });

    for (const progress of progresses) {
      completedByUser.set(
        progress.userId,
        (completedByUser.get(progress.userId) ?? 0) + 1,
      );
    }
  }

  const chapters: TeacherEditorChapter[] = course.chapters.map((chapter) => ({
    id: chapter.id,
    title: chapter.title,
    order: chapter.order,
    lessons: chapter.lessons.map((lesson) =>
      toTeacherEditorLesson({ ...lesson, chapterId: chapter.id }),
    ),
  }));

  const enrolledStudents: TeacherEnrolledStudent[] = course.enrollments.map(
    (enrollment) => ({
      id: enrollment.user.id,
      name: enrollment.user.name,
      email: enrollment.user.email,
      progressPercent: calculateCourseProgress(
        completedByUser.get(enrollment.user.id) ?? 0,
        totalLessons,
      ),
      approvedAt: enrollment.approvedAt ? enrollment.approvedAt.toISOString() : null,
    }),
  );

  return {
    ok: true,
    data: {
      course: {
        id: course.id,
        title: course.title,
        slug: course.slug,
        summary: course.summary,
        description: course.description,
        thumbnailPath: course.thumbnailPath,
        thumbnailUrl: getMediaUrl("thumbnails", course.thumbnailPath),
        price: course.price,
        status: course.status,
        categoryId: course.categoryId,
        teacherId: course.teacherId,
        category: course.category,
        teacher: course.teacher,
        createdAt: course.createdAt.toISOString(),
        updatedAt: course.updatedAt.toISOString(),
      },
      chapters,
      enrolledStudents,
      activeStudentCount: enrolledStudents.length,
    },
  };
}

/**
 * Deletes a course after verifying ownership/Admin supervision and removes its
 * thumbnail plus all child lessons' PDFs from disk.
 */
export async function deleteCourseAndCleanupUploads(
  courseId: string,
  actor: { id: string; role: Role },
  deps?: {
    db?: typeof prisma;
    deleteFile?: typeof deleteUploadFile;
  },
): Promise<
  | {
      ok: true;
      deletedCourseId: string;
      cleanedThumbnails: string[];
      cleanedPdfs: string[];
    }
  | { ok: false; status: 403 | 404; error: string }
> {
  const db = deps?.db ?? prisma;
  const deleteFile = deps?.deleteFile ?? deleteUploadFile;

  const course = await db.course.findUnique({
    where: { id: courseId },
    select: {
      id: true,
      teacherId: true,
      thumbnailPath: true,
      chapters: {
        select: {
          lessons: {
            select: {
              pdfPath: true,
            },
          },
        },
      },
    },
  });

  if (!course) {
    return {
      ok: false,
      status: 404,
      error: "Kelas tidak ditemukan.",
    };
  }

  if (!assertCourseManagerAccess(course.teacherId, actor)) {
    return {
      ok: false,
      status: 403,
      error: "Anda tidak memiliki izin untuk menghapus kelas ini.",
    };
  }

  const pdfPaths: Array<string | null> = [];
  for (const chapter of course.chapters) {
    for (const lesson of chapter.lessons) {
      if (lesson.pdfPath) {
        pdfPaths.push(lesson.pdfPath);
      }
    }
  }

  await db.course.delete({
    where: { id: course.id },
  });

  const cleaned = await cleanupUploadFiles(
    [course.thumbnailPath],
    pdfPaths,
    deleteFile,
  );

  return {
    ok: true,
    deletedCourseId: course.id,
    cleanedThumbnails: cleaned.cleanedThumbnails,
    cleanedPdfs: cleaned.cleanedPdfs,
  };
}

/**
 * Computes deterministic 1-based `order` values after moving `targetId` one slot
 * up or down within an ordered sibling list.
 */
export function computeReorderedItems(
  items: Array<{ id: string; order: number }>,
  targetId: string,
  direction: "up" | "down",
): Array<{ id: string; order: number }> {
  const ordered = items.map((item) => ({ id: item.id, order: item.order }));
  const currentIndex = ordered.findIndex((item) => item.id === targetId);
  if (currentIndex === -1) {
    return [];
  }

  const swapIndex =
    direction === "up" ? currentIndex - 1 : currentIndex + 1;
  if (swapIndex >= 0 && swapIndex < ordered.length) {
    const temp = ordered[currentIndex]!;
    ordered[currentIndex] = ordered[swapIndex]!;
    ordered[swapIndex] = temp;
  }

  return ordered.map((item, idx) => ({
    id: item.id,
    order: idx + 1,
  }));
}

/**
 * Extracts an optional uploaded file from FormData across given field names.
 */
export function extractOptionalFormFile(
  formData: FormData,
  fieldNames: string[],
): { ok: true; file: File | null } | { ok: false; error: string } {
  for (const fieldName of fieldNames) {
    const entry = formData.get(fieldName);
    if (!entry || typeof entry === "string") {
      continue;
    }
    if (typeof entry.arrayBuffer !== "function") {
      continue;
    }
    if (entry.size === 0 && !entry.name) {
      continue;
    }
    if (entry.size === 0) {
      return { ok: false, error: "File unggahan tidak boleh kosong." };
    }
    return { ok: true, file: entry };
  }

  return { ok: true, file: null };
}

/**
 * Validates size, MIME, and magic bytes of a thumbnail or PDF file and writes it
 * to disk under a generated UUID filename.
 */
export async function validateAndSaveTeacherUpload(
  bucket: "thumbnails" | "pdfs",
  file: File,
): Promise<
  | { ok: true; storedName: string; originalName: string }
  | { ok: false; status: 400; error: string }
> {
  const limit =
    bucket === "thumbnails" ? UPLOAD_LIMITS.thumbnail : UPLOAD_LIMITS.pdf;
  const label = bucket === "thumbnails" ? "thumbnail kelas" : "modul PDF";

  if (file.size === 0) {
    return { ok: false, status: 400, error: "File unggahan tidak boleh kosong." };
  }

  if (file.size > limit) {
    return {
      ok: false,
      status: 400,
      error: `Ukuran ${label} maksimal ${Math.round(limit / (1024 * 1024))} MB.`,
    };
  }

  const buffer = Buffer.from(await file.arrayBuffer());
  const validation = validateUploadBuffer(bucket, buffer, file.type || "");
  if (!validation.ok) {
    return { ok: false, status: 400, error: validation.error };
  }

  const saved = await saveUploadFile(bucket, buffer, file.type || "");
  return {
    ok: true,
    storedName: saved.storedName,
    originalName: sanitizePdfOriginalName(file.name),
  };
}

/**
 * Parses either `multipart/form-data` or `application/json` request bodies.
 */
export async function readMultipartOrJsonRequest(
  req: Request,
): Promise<
  | { ok: true; kind: "form"; formData: FormData }
  | { ok: true; kind: "json"; body: Record<string, unknown> }
  | { ok: false; error: string }
> {
  const contentType = (req.headers.get("content-type") ?? "").toLowerCase();

  if (contentType.includes("multipart/form-data")) {
    try {
      const formData = await req.formData();
      return { ok: true, kind: "form", formData };
    } catch {
      return { ok: false, error: "Format unggahan multipart tidak valid." };
    }
  }

  try {
    const parsed: unknown = await req.json();
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return { ok: false, error: "Payload JSON harus berupa objek." };
    }
    return { ok: true, kind: "json", body: parsed as Record<string, unknown> };
  } catch {
    return { ok: false, error: "Format permintaan JSON tidak valid." };
  }
}

/**
 * Maps a Prisma lesson record with questions into the serialized editor DTO.
 */
export function toTeacherEditorLesson(lesson: {
  id: string;
  chapterId: string;
  title: string;
  type: LessonType;
  order: number;
  isPreview: boolean;
  youtubeUrl: string | null;
  contentText: string | null;
  pdfPath: string | null;
  pdfOriginalName: string | null;
  questions: Array<{
    id: string;
    order: number;
    questionText: string;
    optionsJson: unknown;
    correctIndex: number;
    explanation: string;
  }>;
}): TeacherEditorLesson {
  return {
    id: lesson.id,
    chapterId: lesson.chapterId,
    title: lesson.title,
    type: lesson.type,
    order: lesson.order,
    isPreview: lesson.type === "MATERIAL" ? lesson.isPreview : false,
    youtubeUrl: lesson.youtubeUrl,
    contentText: lesson.contentText,
    pdfPath: lesson.pdfPath,
    pdfOriginalName: lesson.pdfOriginalName,
    pdfDownloadUrl: lesson.pdfPath ? `/api/files/lessons/${lesson.id}/pdf` : null,
    questions: lesson.questions.map((q) => ({
      id: q.id,
      order: q.order,
      questionText: q.questionText,
      options: normalizeQuestionOptions(q.optionsJson),
      correctIndex: q.correctIndex,
      explanation: q.explanation,
    })),
  };
}

/**
 * Normalizes a lesson create/update payload from either multipart FormData or JSON.
 */
export function extractLessonRequestPayload(
  payload:
    | { kind: "form"; formData: FormData }
    | { kind: "json"; body: Record<string, unknown> },
  fallbackType: LessonType = "MATERIAL",
):
  | {
      ok: true;
      rawInput: unknown;
      pdfFile: File | null;
      removePdf: boolean;
    }
  | { ok: false; error: string } {
  if (payload.kind === "json") {
    return {
      ok: true,
      rawInput: payload.body,
      pdfFile: null,
      removePdf: parseBooleanInput(payload.body.removePdf),
    };
  }

  const { formData } = payload;
  const fileRes = extractOptionalFormFile(formData, ["pdf", "file"]);
  if (!fileRes.ok) {
    return { ok: false, error: fileRes.error };
  }

  let parsedQuestions: unknown = [];
  const rawQuestions = formData.get("questions");
  if (typeof rawQuestions === "string" && rawQuestions.trim().length > 0) {
    try {
      parsedQuestions = JSON.parse(rawQuestions);
    } catch {
      return { ok: false, error: "Format daftar soal kuis tidak valid." };
    }
  }

  return {
    ok: true,
    pdfFile: fileRes.file,
    removePdf: parseBooleanInput(formData.get("removePdf")),
    rawInput: {
      title: formData.get("title"),
      type: formData.get("type") || fallbackType,
      isPreview: parseBooleanInput(formData.get("isPreview")),
      youtubeUrl:
        typeof formData.get("youtubeUrl") === "string"
          ? formData.get("youtubeUrl")
          : null,
      contentText:
        typeof formData.get("contentText") === "string"
          ? formData.get("contentText")
          : null,
      questions: parsedQuestions,
    },
  };
}
