import type {
  CourseStatus,
  EnrollmentStatus,
  LessonType,
  Role,
} from "@prisma/client";
import type { SessionUser } from "@/lib/auth";
import { getMediaUrl } from "@/lib/catalog";
import { PREVIEW_VIDEO_SECONDS } from "@/lib/constants";
import { prisma } from "@/lib/db";
import { calculateCourseProgress } from "@/lib/learning";
import { renderSafeLessonHtml } from "@/lib/sanitize";
import { extractYoutubeVideoId } from "@/lib/youtube";

export type LessonAccessMode = "FULL" | "VIDEO_TEASER" | "LOCKED";

export interface ClassroomQuizQuestion {
  id: string;
  order: number;
  questionText: string;
  options: string[];
}

export interface ResolvedLessonView {
  id: string;
  title: string;
  type: LessonType;
  isPreview: boolean;
  accessMode: LessonAccessMode;
  youtubeVideoId: string | null;
  previewLimitSeconds: number | null;
  contentHtml: string | null;
  pdfDownloadUrl: string | null;
  pdfOriginalName: string | null;
  quizQuestions: ClassroomQuizQuestion[];
}

export interface ClassroomLessonInput {
  id: string;
  title: string;
  type: LessonType;
  isPreview: boolean;
  youtubeUrl: string | null;
  contentText: string | null;
  pdfPath: string | null;
  pdfOriginalName: string | null;
  questions?: Array<{
    id: string;
    order: number;
    questionText: string;
    optionsJson?: unknown;
    options?: string[];
    correctIndex?: number;
    explanation?: string;
  }>;
}

export interface ResolveLessonViewParams {
  lesson: ClassroomLessonInput;
  coursePrice: number;
  courseStatus?: CourseStatus;
  courseTeacherId: string;
  user: Pick<SessionUser, "id" | "role"> | { id: string; role: Role } | null;
  enrollmentStatus: EnrollmentStatus | null;
}

export interface ClassroomSidebarLesson {
  id: string;
  chapterId: string;
  title: string;
  type: LessonType;
  order: number;
  isPreview: boolean;
  hasVideo: boolean;
  hasText: boolean;
  hasPdf: boolean;
  questionCount: number;
  accessMode: LessonAccessMode;
}

export interface ClassroomSidebarChapter {
  id: string;
  title: string;
  order: number;
  lessons: ClassroomSidebarLesson[];
}

export interface ClassroomQuizAttemptSummary {
  id: string;
  score: number;
  createdAt: string;
}

export interface ClassroomQuizHistory {
  attemptCount: number;
  bestScore: number | null;
  latestScore: number | null;
  recentAttempts: ClassroomQuizAttemptSummary[];
}

export interface ClassroomLessonNavItem {
  id: string;
  title: string;
}

export interface ClassroomData {
  course: {
    id: string;
    title: string;
    slug: string;
    summary: string;
    price: number;
    status: CourseStatus;
    category: {
      id: string;
      name: string;
      slug: string;
    };
    teacher: {
      id: string;
      name: string;
      avatarUrl: string | null;
      teacherTitle: string | null;
    };
  };
  isLoggedIn: boolean;
  enrollmentStatus: EnrollmentStatus | null;
  hasStaffAccess: boolean;
  hasFullCourseAccess: boolean;
  canPersistProgress: boolean;
  chapters: ClassroomSidebarChapter[];
  activeLesson: ResolvedLessonView | null;
  activeChapterTitle: string | null;
  completedLessonIds: string[];
  completedCount: number;
  totalLessons: number;
  progressPercent: number;
  prevLesson: ClassroomLessonNavItem | null;
  nextLesson: ClassroomLessonNavItem | null;
  quizHistory: ClassroomQuizHistory | null;
}

function normalizeQuizOptions(optionsJson: unknown, options?: string[]): string[] {
  if (Array.isArray(options)) {
    return options.map((opt) => String(opt));
  }
  if (Array.isArray(optionsJson)) {
    return optionsJson.map((opt) => String(opt));
  }
  return [];
}

/**
 * Resolves lesson access (`FULL` | `VIDEO_TEASER` | `LOCKED`) and sanitizes all
 * returned content fields so locked materials, PDFs, and quiz answers never leak.
 */
export function resolveLessonViewForUser(
  params: ResolveLessonViewParams,
): ResolvedLessonView {
  const {
    lesson,
    coursePrice,
    courseStatus = "PUBLISHED",
    courseTeacherId,
    user,
    enrollmentStatus,
  } = params;

  const isAdmin = user?.role === "ADMIN";
  const isOwningTeacher =
    user?.role === "TEACHER" && user.id === courseTeacherId;
  const isPublished = courseStatus === "PUBLISHED";
  const hasActiveEnrollment =
    isPublished && user !== null && enrollmentStatus === "ACTIVE";
  const hasMaterialPreview =
    isPublished && lesson.type === "MATERIAL" && lesson.isPreview;

  const isFullAccess =
    isAdmin || isOwningTeacher || hasActiveEnrollment || hasMaterialPreview;

  if (isFullAccess) {
    if (lesson.type === "QUIZ") {
      const sortedQuestions = (lesson.questions ?? [])
        .slice()
        .sort((a, b) => a.order - b.order)
        .map(
          (q): ClassroomQuizQuestion => ({
            id: q.id,
            order: q.order,
            questionText: q.questionText,
            options: normalizeQuizOptions(q.optionsJson, q.options),
          }),
        );

      return {
        id: lesson.id,
        title: lesson.title,
        type: lesson.type,
        isPreview: lesson.isPreview,
        accessMode: "FULL",
        youtubeVideoId: null,
        previewLimitSeconds: null,
        contentHtml: null,
        pdfDownloadUrl: null,
        pdfOriginalName: null,
        quizQuestions: sortedQuestions,
      };
    }

    const youtubeVideoId = lesson.youtubeUrl
      ? extractYoutubeVideoId(lesson.youtubeUrl)
      : null;
    const renderedHtml = lesson.contentText
      ? renderSafeLessonHtml(lesson.contentText)
      : "";
    const hasPdf = Boolean(lesson.pdfPath?.trim());

    return {
      id: lesson.id,
      title: lesson.title,
      type: lesson.type,
      isPreview: lesson.isPreview,
      accessMode: "FULL",
      youtubeVideoId,
      previewLimitSeconds: null,
      contentHtml: renderedHtml || null,
      pdfDownloadUrl: hasPdf ? `/api/files/lessons/${lesson.id}/pdf` : null,
      pdfOriginalName: hasPdf
        ? lesson.pdfOriginalName?.trim() || "modul-pembelajaran.pdf"
        : null,
      quizQuestions: [],
    };
  }

  const teaserVideoId =
    isPublished &&
    coursePrice > 0 &&
    lesson.type === "MATERIAL" &&
    !lesson.isPreview &&
    lesson.youtubeUrl
      ? extractYoutubeVideoId(lesson.youtubeUrl)
      : null;

  if (teaserVideoId) {
    return {
      id: lesson.id,
      title: lesson.title,
      type: lesson.type,
      isPreview: lesson.isPreview,
      accessMode: "VIDEO_TEASER",
      youtubeVideoId: teaserVideoId,
      previewLimitSeconds: PREVIEW_VIDEO_SECONDS,
      contentHtml: null,
      pdfDownloadUrl: null,
      pdfOriginalName: null,
      quizQuestions: [],
    };
  }

  return {
    id: lesson.id,
    title: lesson.title,
    type: lesson.type,
    isPreview: lesson.isPreview,
    accessMode: "LOCKED",
    youtubeVideoId: null,
    previewLimitSeconds: null,
    contentHtml: null,
    pdfDownloadUrl: null,
    pdfOriginalName: null,
    quizQuestions: [],
  };
}

/**
 * Loads classroom data for `/belajar/[slug]`, enforcing DRAFT visibility,
 * stripping sensitive payloads from sidebar metadata, omitting quiz solutions,
 * and computing course progress + quiz attempt history.
 */
export async function getClassroomData(
  slug: string,
  user: SessionUser | null,
  requestedLessonId?: string,
  db: typeof prisma = prisma,
): Promise<ClassroomData | null> {
  const trimmedSlug = slug.trim();
  if (!trimmedSlug) {
    return null;
  }

  const course = await db.course.findUnique({
    where: { slug: trimmedSlug },
    select: {
      id: true,
      title: true,
      slug: true,
      summary: true,
      price: true,
      status: true,
      teacherId: true,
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
              pdfOriginalName: true,
              questions: {
                orderBy: { order: "asc" },
                select: {
                  id: true,
                  order: true,
                  questionText: true,
                  optionsJson: true,
                },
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

  const isAdmin = user?.role === "ADMIN";
  const isOwningTeacher =
    user?.role === "TEACHER" && user.id === course.teacherId;
  const hasStaffAccess = isAdmin || isOwningTeacher;

  if (course.status !== "PUBLISHED" && !hasStaffAccess) {
    return null;
  }

  let enrollmentStatus: EnrollmentStatus | null = null;
  if (user) {
    const enrollment = await db.enrollment.findUnique({
      where: {
        userId_courseId: {
          userId: user.id,
          courseId: course.id,
        },
      },
      select: { status: true },
    });
    enrollmentStatus = enrollment?.status ?? null;
  }

  const hasFullCourseAccess =
    (course.status === "PUBLISHED" && enrollmentStatus === "ACTIVE") ||
    hasStaffAccess;
  const canPersistProgress =
    course.status === "PUBLISHED" &&
    user !== null &&
    enrollmentStatus === "ACTIVE";

  const sortedChapters = course.chapters
    .slice()
    .sort((a, b) => a.order - b.order)
    .map((chapter) => ({
      ...chapter,
      lessons: chapter.lessons.slice().sort((a, b) => a.order - b.order),
    }));

  const flattenedLessons = sortedChapters.flatMap((chapter) =>
    chapter.lessons.map((lesson) => {
      const resolved = resolveLessonViewForUser({
        lesson,
        coursePrice: course.price,
        courseStatus: course.status,
        courseTeacherId: course.teacherId,
        user,
        enrollmentStatus,
      });
      return {
        chapterId: chapter.id,
        chapterTitle: chapter.title,
        raw: lesson,
        resolved,
      };
    }),
  );

  const validLessonIds = new Set(flattenedLessons.map((item) => item.raw.id));
  const completedSet = new Set<string>();
  if (user && validLessonIds.size > 0) {
    const progressRows = await db.lessonProgress.findMany({
      where: {
        userId: user.id,
        lesson: { chapter: { courseId: course.id } },
      },
      select: { lessonId: true },
    });
    for (const row of progressRows) {
      if (validLessonIds.has(row.lessonId)) {
        completedSet.add(row.lessonId);
      }
    }
  }

  const totalLessons = flattenedLessons.length;
  const completedCount = completedSet.size;
  const progressPercent = calculateCourseProgress(completedCount, totalLessons);

  const trimmedRequestedId = requestedLessonId?.trim();
  let activeIndex = -1;
  if (trimmedRequestedId) {
    activeIndex = flattenedLessons.findIndex(
      (item) => item.raw.id === trimmedRequestedId,
    );
  }

  if (activeIndex === -1 && flattenedLessons.length > 0) {
    if (hasFullCourseAccess) {
      const firstUncompleted = flattenedLessons.findIndex(
        (item) => !completedSet.has(item.raw.id),
      );
      activeIndex = firstUncompleted !== -1 ? firstUncompleted : 0;
    } else {
      const firstFull = flattenedLessons.findIndex(
        (item) => item.resolved.accessMode === "FULL",
      );
      const firstTeaser = flattenedLessons.findIndex(
        (item) => item.resolved.accessMode === "VIDEO_TEASER",
      );
      activeIndex =
        firstFull !== -1 ? firstFull : firstTeaser !== -1 ? firstTeaser : 0;
    }
  }

  const activeEntry =
    activeIndex >= 0 ? flattenedLessons[activeIndex] ?? null : null;
  const prevEntry =
    activeIndex > 0 ? flattenedLessons[activeIndex - 1] ?? null : null;
  const nextEntry =
    activeIndex >= 0 && activeIndex < flattenedLessons.length - 1
      ? flattenedLessons[activeIndex + 1] ?? null
      : null;

  let quizHistory: ClassroomQuizHistory | null = null;
  if (
    activeEntry &&
    activeEntry.resolved.type === "QUIZ" &&
    activeEntry.resolved.accessMode === "FULL" &&
    user
  ) {
    const attempts = await db.quizAttempt.findMany({
      where: {
        userId: user.id,
        lessonId: activeEntry.resolved.id,
      },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        score: true,
        createdAt: true,
      },
    });

    const latestScore = attempts[0]?.score ?? null;
    const bestScore =
      attempts.length > 0
        ? attempts.reduce((max, item) => Math.max(max, item.score), 0)
        : null;

    quizHistory = {
      attemptCount: attempts.length,
      bestScore,
      latestScore,
      recentAttempts: attempts.slice(0, 5).map((attempt) => ({
        id: attempt.id,
        score: attempt.score,
        createdAt: attempt.createdAt.toISOString(),
      })),
    };
  }

  const modeByLessonId = new Map<string, LessonAccessMode>();
  for (const item of flattenedLessons) {
    modeByLessonId.set(item.raw.id, item.resolved.accessMode);
  }

  const chapters: ClassroomSidebarChapter[] = sortedChapters.map((chapter) => ({
    id: chapter.id,
    title: chapter.title,
    order: chapter.order,
    lessons: chapter.lessons.map((lesson) => ({
      id: lesson.id,
      chapterId: chapter.id,
      title: lesson.title,
      type: lesson.type,
      order: lesson.order,
      isPreview: lesson.isPreview,
      hasVideo: Boolean(
        lesson.youtubeUrl && extractYoutubeVideoId(lesson.youtubeUrl),
      ),
      hasText: Boolean(lesson.contentText?.trim()),
      hasPdf: Boolean(lesson.pdfPath?.trim()),
      questionCount: lesson.questions.length,
      accessMode: modeByLessonId.get(lesson.id) ?? "LOCKED",
    })),
  }));

  return {
    course: {
      id: course.id,
      title: course.title,
      slug: course.slug,
      summary: course.summary,
      price: course.price,
      status: course.status,
      category: course.category,
      teacher: {
        id: course.teacher.id,
        name: course.teacher.name,
        avatarUrl: getMediaUrl("avatars", course.teacher.avatarPath),
        teacherTitle: course.teacher.teacherTitle,
      },
    },
    isLoggedIn: user !== null,
    enrollmentStatus,
    hasStaffAccess,
    hasFullCourseAccess,
    canPersistProgress,
    chapters,
    activeLesson: activeEntry ? activeEntry.resolved : null,
    activeChapterTitle: activeEntry ? activeEntry.chapterTitle : null,
    completedLessonIds: Array.from(completedSet),
    completedCount,
    totalLessons,
    progressPercent,
    prevLesson: prevEntry
      ? { id: prevEntry.raw.id, title: prevEntry.raw.title }
      : null,
    nextLesson: nextEntry
      ? { id: nextEntry.raw.id, title: nextEntry.raw.title }
      : null,
    quizHistory,
  };
}
