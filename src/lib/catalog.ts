import type { EnrollmentStatus, LessonType, Prisma } from "@prisma/client";
import {
  DEFAULT_BRAND_NAME,
  DEFAULT_BRAND_TAGLINE,
  DEFAULT_WHATSAPP_NUMBER,
} from "@/lib/constants";
import { prisma } from "@/lib/db";

export type CatalogPriceType = "all" | "free" | "paid" | "preview";

export interface CatalogFilters {
  q?: string;
  categorySlug?: string;
  priceType?: CatalogPriceType;
}

export interface SiteSettingsData {
  brandName: string;
  brandTagline: string;
  whatsappNumber: string;
}

export interface CatalogCategory {
  id: string;
  name: string;
  slug: string;
  order: number;
  publishedCourseCount: number;
}

export interface CatalogCourseCard {
  id: string;
  title: string;
  slug: string;
  summary: string;
  price: number;
  thumbnailPath: string | null;
  thumbnailUrl: string | null;
  category: {
    id: string;
    name: string;
    slug: string;
  };
  teacher: {
    id: string;
    name: string;
    avatarPath: string | null;
    avatarUrl: string | null;
    teacherTitle: string | null;
  };
  chapterCount: number;
  lessonCount: number;
  hasFreePreview: boolean;
  hasVideoTeaser: boolean;
  hasQuiz: boolean;
  createdAt: Date;
}

export interface SyllabusLessonItem {
  id: string;
  title: string;
  type: LessonType;
  order: number;
  isPreview: boolean;
  hasVideo: boolean;
  hasText: boolean;
  hasPdf: boolean;
  questionCount: number;
}

export interface SyllabusChapterItem {
  id: string;
  title: string;
  order: number;
  lessons: SyllabusLessonItem[];
}

export interface PublishedCourseDetail {
  id: string;
  title: string;
  slug: string;
  summary: string;
  description: string;
  price: number;
  thumbnailPath: string | null;
  thumbnailUrl: string | null;
  category: {
    id: string;
    name: string;
    slug: string;
  };
  teacher: {
    id: string;
    name: string;
    avatarPath: string | null;
    avatarUrl: string | null;
    teacherTitle: string | null;
    teacherBio: string | null;
  };
  chapters: SyllabusChapterItem[];
  chapterCount: number;
  lessonCount: number;
  previewCount: number;
  quizCount: number;
  enrollmentStatus: EnrollmentStatus | null;
}

export interface PublicTeacherSummary {
  id: string;
  name: string;
  avatarPath: string | null;
  avatarUrl: string | null;
  teacherTitle: string | null;
  teacherBio: string | null;
  publishedCourseCount: number;
}

export interface PublicTeacherProfile extends PublicTeacherSummary {
  courses: CatalogCourseCard[];
}

export interface SyllabusLessonBadge {
  label: "Terbuka" | "Preview Gratis" | "Cuplikan 15d" | "Terkunci";
  variant: "unlocked" | "preview" | "teaser" | "locked";
  clickable: boolean;
}

interface RawCatalogCourseRow {
  id: string;
  title: string;
  slug: string;
  summary: string;
  price: number;
  thumbnailPath: string | null;
  createdAt: Date;
  category: {
    id: string;
    name: string;
    slug: string;
  };
  teacher: {
    id: string;
    name: string;
    avatarPath: string | null;
    teacherTitle: string | null;
  };
  chapters: Array<{
    id: string;
    lessons: Array<{
      type: LessonType;
      isPreview: boolean;
      youtubeUrl: string | null;
    }>;
  }>;
}

const VALID_PRICE_TYPES = new Set<CatalogPriceType>([
  "all",
  "free",
  "paid",
  "preview",
]);

/**
 * Normalizes arbitrary price/filter query values to a supported `CatalogPriceType`.
 */
export function normalizeCatalogPriceType(
  raw: string | null | undefined,
): CatalogPriceType {
  const normalized = (raw ?? "").trim().toLowerCase() as CatalogPriceType;
  return VALID_PRICE_TYPES.has(normalized) ? normalized : "all";
}

/**
 * Builds a clean `/kelas` URL preserving active search, category, and price filters.
 */
export function buildCatalogHref(filters: CatalogFilters): string {
  const params = new URLSearchParams();
  const q = filters.q?.trim();
  const categorySlug = filters.categorySlug?.trim();
  const priceType = filters.priceType;

  if (q) {
    params.set("q", q);
  }
  if (categorySlug && categorySlug !== "all") {
    params.set("kategori", categorySlug);
  }
  if (priceType && priceType !== "all") {
    params.set("harga", priceType);
  }

  const query = params.toString();
  return query ? `/kelas?${query}` : "/kelas";
}

/**
 * Formats integer IDR price into Indonesian Rupiah display or `"Gratis"` when 0.
 */
export function formatRupiah(price: number): string {
  if (!Number.isFinite(price) || price <= 0) {
    return "Gratis";
  }

  const formatted = new Intl.NumberFormat("id-ID", {
    maximumFractionDigits: 0,
  }).format(Math.round(price));

  return `Rp ${formatted}`;
}

/**
 * Converts a stored avatar or thumbnail filename into its public media API URL,
 * returning `null` if empty or invalid.
 */
export function getMediaUrl(
  bucket: "avatars" | "thumbnails",
  filename: string | null | undefined,
): string | null {
  const trimmed = filename?.trim();
  if (
    !trimmed ||
    trimmed.includes("/") ||
    trimmed.includes("\\") ||
    trimmed.includes("..")
  ) {
    return null;
  }

  return `/api/files/media/${bucket}/${encodeURIComponent(trimmed)}`;
}

/**
 * Normalizes an Indonesian phone/WhatsApp number into a safe `https://wa.me/...` URL.
 */
export function buildWhatsappContactUrl(whatsappNumber: string): string {
  const digits = whatsappNumber.replace(/\D/g, "");
  const normalized = digits.startsWith("0")
    ? `62${digits.slice(1)}`
    : digits || DEFAULT_WHATSAPP_NUMBER;
  return `https://wa.me/${normalized}`;
}

/**
 * Builds the Prisma `CourseWhereInput` filter for published catalog queries.
 */
export function buildCatalogWhere(
  filters: CatalogFilters = {},
): Prisma.CourseWhereInput {
  const where: Prisma.CourseWhereInput = {
    status: "PUBLISHED",
  };

  const trimmedCategory = filters.categorySlug?.trim();
  if (trimmedCategory && trimmedCategory !== "all") {
    where.category = { slug: trimmedCategory };
  }

  const priceType = filters.priceType ?? "all";
  if (priceType === "free") {
    where.price = 0;
  } else if (priceType === "paid") {
    where.price = { gt: 0 };
  } else if (priceType === "preview") {
    where.chapters = {
      some: {
        lessons: {
          some: {
            type: "MATERIAL",
            isPreview: true,
          },
        },
      },
    };
  }

  const trimmedQuery = filters.q?.trim();
  if (trimmedQuery) {
    where.OR = [
      { title: { contains: trimmedQuery, mode: "insensitive" } },
      { summary: { contains: trimmedQuery, mode: "insensitive" } },
      { teacher: { name: { contains: trimmedQuery, mode: "insensitive" } } },
    ];
  }

  return where;
}

/**
 * Determines the syllabus badge and clickability for a single lesson row.
 * 15-second video teasers (`Cuplikan 15d`) apply only to paid courses (`isPaid: true`).
 */
export function getSyllabusLessonBadge(params: {
  type: LessonType;
  isPreview: boolean;
  hasVideo: boolean;
  hasFullAccess: boolean;
  isPaid: boolean;
}): SyllabusLessonBadge {
  if (params.hasFullAccess) {
    return { label: "Terbuka", variant: "unlocked", clickable: true };
  }

  if (params.type === "MATERIAL" && params.isPreview) {
    return { label: "Preview Gratis", variant: "preview", clickable: true };
  }

  if (params.isPaid && params.type === "MATERIAL" && params.hasVideo) {
    return { label: "Cuplikan 15d", variant: "teaser", clickable: true };
  }

  return { label: "Terkunci", variant: "locked", clickable: false };
}

function toCatalogCourseCard(course: RawCatalogCourseRow): CatalogCourseCard {
  let lessonCount = 0;
  let hasFreePreview = false;
  let hasVideoTeaser = false;
  let hasQuiz = false;

  for (const chapter of course.chapters) {
    for (const lesson of chapter.lessons) {
      lessonCount += 1;
      if (lesson.type === "MATERIAL" && lesson.isPreview) {
        hasFreePreview = true;
      }
      if (
        course.price > 0 &&
        lesson.type === "MATERIAL" &&
        Boolean(lesson.youtubeUrl)
      ) {
        hasVideoTeaser = true;
      }
      if (lesson.type === "QUIZ") {
        hasQuiz = true;
      }
    }
  }

  return {
    id: course.id,
    title: course.title,
    slug: course.slug,
    summary: course.summary,
    price: course.price,
    thumbnailPath: course.thumbnailPath,
    thumbnailUrl: getMediaUrl("thumbnails", course.thumbnailPath),
    category: course.category,
    teacher: {
      id: course.teacher.id,
      name: course.teacher.name,
      avatarPath: course.teacher.avatarPath,
      avatarUrl: getMediaUrl("avatars", course.teacher.avatarPath),
      teacherTitle: course.teacher.teacherTitle,
    },
    chapterCount: course.chapters.length,
    lessonCount,
    hasFreePreview,
    hasVideoTeaser,
    hasQuiz,
    createdAt: course.createdAt,
  };
}

/**
 * Loads `SiteSetting` from PostgreSQL and falls back safely to default constants
 * when the row does not exist yet or during build/DB-unavailable states.
 */
export async function getSiteSettings(
  db: typeof prisma = prisma,
): Promise<SiteSettingsData> {
  try {
    const row = await db.siteSetting.findFirst({
      select: {
        brandName: true,
        brandTagline: true,
        whatsappNumber: true,
      },
    });

    return {
      brandName: row?.brandName?.trim() || DEFAULT_BRAND_NAME,
      brandTagline: row?.brandTagline?.trim() || DEFAULT_BRAND_TAGLINE,
      whatsappNumber: row?.whatsappNumber?.trim() || DEFAULT_WHATSAPP_NUMBER,
    };
  } catch {
    return {
      brandName: DEFAULT_BRAND_NAME,
      brandTagline: DEFAULT_BRAND_TAGLINE,
      whatsappNumber: DEFAULT_WHATSAPP_NUMBER,
    };
  }
}

/**
 * Lists categories ordered ascending by `order`, including published course counts.
 */
export async function getCatalogCategories(
  db: typeof prisma = prisma,
): Promise<CatalogCategory[]> {
  const categories = await db.category.findMany({
    orderBy: [{ order: "asc" }, { name: "asc" }],
    select: {
      id: true,
      name: true,
      slug: true,
      order: true,
      _count: {
        select: {
          courses: {
            where: { status: "PUBLISHED" },
          },
        },
      },
    },
  });

  return categories.map((cat) => ({
    id: cat.id,
    name: cat.name,
    slug: cat.slug,
    order: cat.order,
    publishedCourseCount: cat._count.courses,
  }));
}

/**
 * Queries published courses matching search, category, and price/preview filters.
 */
export async function getPublishedCatalog(
  filters: CatalogFilters & { limit?: number } = {},
  db: typeof prisma = prisma,
): Promise<CatalogCourseCard[]> {
  const where = buildCatalogWhere(filters);
  const courses = await db.course.findMany({
    where,
    take: filters.limit,
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      title: true,
      slug: true,
      summary: true,
      price: true,
      thumbnailPath: true,
      createdAt: true,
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
              type: true,
              isPreview: true,
              youtubeUrl: true,
            },
          },
        },
      },
    },
  });

  return courses.map(toCatalogCourseCard);
}

/**
 * Fetches a single published course with ordered syllabus metadata (without leaking
 * protected lesson text, PDF paths, or quiz questions) and the caller's enrollment status.
 */
export async function getPublishedCourseDetail(
  slug: string,
  userId?: string | null,
  db: typeof prisma = prisma,
): Promise<PublishedCourseDetail | null> {
  const trimmedSlug = slug.trim();
  if (!trimmedSlug) {
    return null;
  }

  const course = await db.course.findFirst({
    where: { slug: trimmedSlug, status: "PUBLISHED" },
    select: {
      id: true,
      title: true,
      slug: true,
      summary: true,
      description: true,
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
          teacherBio: true,
        },
      },
      chapters: {
        orderBy: { order: "asc" },
        select: {
          id: true,
          title: true,
          order: true,
          lessons: {
            orderBy: { order: "asc" },
            select: {
              id: true,
              title: true,
              type: true,
              order: true,
              isPreview: true,
              youtubeUrl: true,
              contentText: true,
              pdfPath: true,
              _count: {
                select: { questions: true },
              },
            },
          },
        },
      },
    },
  });

  if (!course) {
    return null;
  }

  let enrollmentStatus: EnrollmentStatus | null = null;
  if (userId) {
    const enrollment = await db.enrollment.findUnique({
      where: {
        userId_courseId: {
          userId,
          courseId: course.id,
        },
      },
      select: { status: true },
    });
    enrollmentStatus = enrollment?.status ?? null;
  }

  let lessonCount = 0;
  let previewCount = 0;
  let quizCount = 0;

  const chapters: SyllabusChapterItem[] = course.chapters
    .slice()
    .sort((a, b) => a.order - b.order)
    .map((chapter) => ({
      id: chapter.id,
      title: chapter.title,
      order: chapter.order,
      lessons: chapter.lessons
        .slice()
        .sort((a, b) => a.order - b.order)
        .map((lesson) => {
          lessonCount += 1;
          if (lesson.type === "MATERIAL" && lesson.isPreview) {
            previewCount += 1;
          }
          if (lesson.type === "QUIZ") {
            quizCount += 1;
          }

          return {
            id: lesson.id,
            title: lesson.title,
            type: lesson.type,
            order: lesson.order,
            isPreview: lesson.isPreview,
            hasVideo: Boolean(lesson.youtubeUrl?.trim()),
            hasText: Boolean(lesson.contentText?.trim()),
            hasPdf: Boolean(lesson.pdfPath?.trim()),
            questionCount: lesson._count.questions,
          };
        }),
    }));

  return {
    id: course.id,
    title: course.title,
    slug: course.slug,
    summary: course.summary,
    description: course.description,
    price: course.price,
    thumbnailPath: course.thumbnailPath,
    thumbnailUrl: getMediaUrl("thumbnails", course.thumbnailPath),
    category: course.category,
    teacher: {
      id: course.teacher.id,
      name: course.teacher.name,
      avatarPath: course.teacher.avatarPath,
      avatarUrl: getMediaUrl("avatars", course.teacher.avatarPath),
      teacherTitle: course.teacher.teacherTitle,
      teacherBio: course.teacher.teacherBio,
    },
    chapters,
    chapterCount: chapters.length,
    lessonCount,
    previewCount,
    quizCount,
    enrollmentStatus,
  };
}

/**
 * Lists active teachers for the public teacher directory and home strip.
 */
export async function getPublicTeachers(
  options: { limit?: number } = {},
  db: typeof prisma = prisma,
): Promise<PublicTeacherSummary[]> {
  const teachers = await db.user.findMany({
    where: {
      isActive: true,
      OR: [
        { role: "TEACHER" },
        { taughtCourses: { some: { status: "PUBLISHED" } } },
      ],
    },
    take: options.limit,
    orderBy: [{ createdAt: "asc" }, { name: "asc" }],
    select: {
      id: true,
      name: true,
      avatarPath: true,
      teacherTitle: true,
      teacherBio: true,
      _count: {
        select: {
          taughtCourses: {
            where: { status: "PUBLISHED" },
          },
        },
      },
    },
  });

  return teachers.map((teacher) => ({
    id: teacher.id,
    name: teacher.name,
    avatarPath: teacher.avatarPath,
    avatarUrl: getMediaUrl("avatars", teacher.avatarPath),
    teacherTitle: teacher.teacherTitle,
    teacherBio: teacher.teacherBio,
    publishedCourseCount: teacher._count.taughtCourses,
  }));
}

/**
 * Loads a public teacher profile along with their published courses only.
 */
export async function getPublicTeacherProfile(
  teacherId: string,
  db: typeof prisma = prisma,
): Promise<PublicTeacherProfile | null> {
  const trimmedId = teacherId.trim();
  if (!trimmedId) {
    return null;
  }

  const teacher = await db.user.findFirst({
    where: {
      id: trimmedId,
      isActive: true,
      OR: [
        { role: "TEACHER" },
        { taughtCourses: { some: { status: "PUBLISHED" } } },
      ],
    },
    select: {
      id: true,
      name: true,
      avatarPath: true,
      teacherTitle: true,
      teacherBio: true,
      taughtCourses: {
        where: { status: "PUBLISHED" },
        orderBy: { createdAt: "desc" },
        select: {
          id: true,
          title: true,
          slug: true,
          summary: true,
          price: true,
          thumbnailPath: true,
          createdAt: true,
          category: {
            select: { id: true, name: true, slug: true },
          },
          chapters: {
            select: {
              id: true,
              lessons: {
                select: {
                  type: true,
                  isPreview: true,
                  youtubeUrl: true,
                },
              },
            },
          },
        },
      },
    },
  });

  if (!teacher) {
    return null;
  }

  const courses = teacher.taughtCourses.map((course) =>
    toCatalogCourseCard({
      ...course,
      teacher: {
        id: teacher.id,
        name: teacher.name,
        avatarPath: teacher.avatarPath,
        teacherTitle: teacher.teacherTitle,
      },
    }),
  );

  return {
    id: teacher.id,
    name: teacher.name,
    avatarPath: teacher.avatarPath,
    avatarUrl: getMediaUrl("avatars", teacher.avatarPath),
    teacherTitle: teacher.teacherTitle,
    teacherBio: teacher.teacherBio,
    publishedCourseCount: courses.length,
    courses,
  };
}
