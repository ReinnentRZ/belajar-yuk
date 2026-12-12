"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  FileDown,
  FileText,
  GraduationCap,
  Layers,
  ListChecks,
  Loader2,
  Lock,
  PanelRightClose,
  PanelRightOpen,
  PlayCircle,
  Sparkles,
  Unlock,
} from "lucide-react";
import { AvatarBadge } from "@/components/AvatarBadge";
import { EnrollActionButton } from "@/components/EnrollActionButton";
import { QuizRunner } from "@/components/QuizRunner";
import { YoutubePreviewPlayer } from "@/components/YoutubePreviewPlayer";
import { formatRupiah } from "@/lib/catalog";
import type {
  ClassroomData,
  ClassroomSidebarLesson,
  LessonAccessMode,
} from "@/lib/classroom";
import { calculateCourseProgress } from "@/lib/learning";

interface ClassroomShellProps {
  brandName: string;
  data: ClassroomData;
}

function getLessonSidebarBadge(
  lesson: ClassroomSidebarLesson,
  hasFullCourseAccess: boolean,
): {
  label: string;
  className: string;
  showLock?: boolean;
} | null {
  if (lesson.accessMode === "FULL") {
    if (!hasFullCourseAccess && lesson.isPreview) {
      return {
        label: "Preview",
        className: "bg-accent-100 text-accent-700",
      };
    }
    return null;
  }

  if (lesson.accessMode === "VIDEO_TEASER") {
    return {
      label: "15d",
      className: "bg-brand-100 text-brand-700",
    };
  }

  return {
    label: "Terkunci",
    className: "bg-slate-100 text-slate-500",
    showLock: true,
  };
}

function getAccessHeaderBadge(
  accessMode: LessonAccessMode,
  isPreview: boolean,
  hasFullCourseAccess: boolean,
): { label: string; className: string } {
  if (accessMode === "FULL") {
    if (!hasFullCourseAccess && isPreview) {
      return {
        label: "Preview Gratis",
        className: "border border-accent-200 bg-accent-50 text-accent-700",
      };
    }
    return {
      label: "Akses Terbuka",
      className: "border border-success-500/30 bg-success-100 text-success-700",
    };
  }

  if (accessMode === "VIDEO_TEASER") {
    return {
      label: "Cuplikan Video 15 Detik",
      className: "border border-brand-200 bg-brand-50 text-brand-700",
    };
  }

  return {
    label: "Materi Terkunci",
    className: "border border-slate-200 bg-slate-100 text-slate-600",
  };
}

export function ClassroomShell({ brandName, data }: ClassroomShellProps) {
  const router = useRouter();
  const {
    course,
    isLoggedIn,
    enrollmentStatus,
    hasStaffAccess,
    hasFullCourseAccess,
    canPersistProgress,
    chapters,
    activeLesson,
    activeChapterTitle,
    completedLessonIds,
    totalLessons,
    progressPercent: initialProgressPercent,
    prevLesson,
    nextLesson,
    quizHistory,
  } = data;

  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [mobileTab, setMobileTab] = useState<"materi" | "syllabus">("materi");
  const [completedIds, setCompletedIds] = useState<string[]>(completedLessonIds);
  const [progressPercent, setProgressPercent] = useState<number>(
    initialProgressPercent,
  );
  const [togglingProgress, setTogglingProgress] = useState(false);
  const [progressError, setProgressError] = useState<string | null>(null);

  useEffect(() => {
    setCompletedIds(completedLessonIds);
    setProgressPercent(initialProgressPercent);
  }, [completedLessonIds, initialProgressPercent]);

  useEffect(() => {
    setProgressError(null);
  }, [activeLesson?.id]);

  const completedSet = useMemo(() => new Set(completedIds), [completedIds]);
  const completedCount = completedIds.length;
  const isActiveLessonCompleted = activeLesson
    ? completedSet.has(activeLesson.id)
    : false;

  async function handleToggleProgress() {
    if (!activeLesson || !canPersistProgress || togglingProgress) {
      return;
    }

    const nextCompleted = !isActiveLessonCompleted;
    setProgressError(null);
    setTogglingProgress(true);

    try {
      const response = await fetch(
        `/api/lessons/${encodeURIComponent(activeLesson.id)}/progress`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ completed: nextCompleted }),
        },
      );

      let payload: {
        completed?: boolean;
        progressPercent?: number;
        error?: string;
      } = {};
      try {
        payload = (await response.json()) as {
          completed?: boolean;
          progressPercent?: number;
          error?: string;
        };
      } catch {
        payload = {};
      }

      if (!response.ok || typeof payload.completed !== "boolean") {
        setProgressError(
          payload.error || "Gagal memperbarui progres materi. Coba lagi.",
        );
        return;
      }

      setCompletedIds((prev) => {
        const nextSet = new Set(prev);
        if (payload.completed) {
          nextSet.add(activeLesson.id);
        } else {
          nextSet.delete(activeLesson.id);
        }
        return Array.from(nextSet);
      });

      if (typeof payload.progressPercent === "number") {
        setProgressPercent(payload.progressPercent);
      } else {
        setProgressPercent(
          calculateCourseProgress(
            payload.completed ? completedCount + 1 : Math.max(0, completedCount - 1),
            totalLessons,
          ),
        );
      }

      router.refresh();
    } catch {
      setProgressError("Terjadi gangguan jaringan saat menyimpan progres.");
    } finally {
      setTogglingProgress(false);
    }
  }

  function handleQuizProgressUpdated(nextProgressPercent: number) {
    if (activeLesson) {
      setCompletedIds((prev) =>
        prev.includes(activeLesson.id) ? prev : [...prev, activeLesson.id],
      );
    }
    setProgressPercent(nextProgressPercent);
  }

  function buildLessonHref(lessonId: string): string {
    return `/belajar/${encodeURIComponent(course.slug)}?lesson=${encodeURIComponent(lessonId)}`;
  }

  function renderSyllabusSidebarContent() {
    return (
      <div className="space-y-4">
        {/* Course Progress / Unlock Status Card */}
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Progres Kelas
            </span>
            <span className="rounded-full bg-brand-50 px-2.5 py-0.5 text-xs font-extrabold text-brand-700">
              {progressPercent}%
            </span>
          </div>

          <div
            role="progressbar"
            aria-label={`Progres kelas ${course.title}`}
            aria-valuenow={progressPercent}
            aria-valuemin={0}
            aria-valuemax={100}
            className="mt-2.5 h-2.5 w-full overflow-hidden rounded-full bg-slate-100"
          >
            <div
              className="h-full rounded-full bg-gradient-to-r from-brand-500 to-success-500 transition-all duration-300"
              style={{ width: `${progressPercent}%` }}
            />
          </div>

          <p className="mt-2 text-xs font-medium text-slate-600">
            {canPersistProgress ? (
              <>
                <strong>{completedCount}</strong> dari{" "}
                <strong>{totalLessons}</strong> materi &amp; kuis selesai
              </>
            ) : hasStaffAccess ? (
              "Mode pratinjau Pengajar / Admin (progres hanya dicatat untuk siswa aktif)."
            ) : (
              `${totalLessons} materi & kuis tersedia di kelas ini.`
            )}
          </p>

          {!hasFullCourseAccess && (
            <div className="mt-3 border-t border-slate-100 pt-3">
              <EnrollActionButton
                courseId={course.id}
                courseSlug={course.slug}
                price={course.price}
                isLoggedIn={isLoggedIn}
                enrollmentStatus={enrollmentStatus}
                hasStaffAccess={hasStaffAccess}
              />
            </div>
          )}
        </div>

        {/* Chapters & Lessons List */}
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50/90 px-4 py-3">
            <h2 className="flex items-center gap-2 text-sm font-extrabold text-slate-900">
              <Layers className="h-4 w-4 text-brand-600" aria-hidden="true" />
              <span>Daftar Bab &amp; Materi</span>
            </h2>
            <span className="text-xs font-semibold text-slate-500">
              {chapters.length} Bab
            </span>
          </div>

          {chapters.length > 0 ? (
            <div className="divide-y divide-slate-200">
              {chapters.map((chapter, chapterIdx) => {
                const chapterCompletedCount = chapter.lessons.filter((item) =>
                  completedSet.has(item.id),
                ).length;

                return (
                  <div key={chapter.id}>
                    <div className="flex items-center justify-between gap-2 bg-slate-50/60 px-4 py-2.5">
                      <div className="flex min-w-0 items-center gap-2">
                        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-brand-600 text-[11px] font-bold text-white">
                          {chapterIdx + 1}
                        </span>
                        <h3 className="truncate text-xs font-bold text-slate-900 sm:text-sm">
                          {chapter.title}
                        </h3>
                      </div>
                      <span className="shrink-0 text-[11px] font-semibold text-slate-500">
                        {canPersistProgress
                          ? `${chapterCompletedCount}/${chapter.lessons.length}`
                          : `${chapter.lessons.length}`}
                      </span>
                    </div>

                    <ul className="divide-y divide-slate-100">
                      {chapter.lessons.map((lesson) => {
                        const isActive = activeLesson?.id === lesson.id;
                        const isCompleted = completedSet.has(lesson.id);
                        const badge = getLessonSidebarBadge(
                          lesson,
                          hasFullCourseAccess,
                        );

                        return (
                          <li key={lesson.id}>
                            <Link
                              href={buildLessonHref(lesson.id)}
                              onClick={() => setMobileTab("materi")}
                              aria-current={isActive ? "page" : undefined}
                              className={`flex items-start justify-between gap-2.5 px-4 py-3 text-left transition ${
                                isActive
                                  ? "border-l-4 border-brand-600 bg-brand-50/80"
                                  : "hover:bg-slate-50"
                              }`}
                            >
                              <div className="flex min-w-0 items-start gap-2.5">
                                {isCompleted ? (
                                  <span
                                    title="Selesai"
                                    className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-success-100 text-success-700"
                                  >
                                    <CheckCircle2
                                      className="h-3.5 w-3.5"
                                      aria-hidden="true"
                                    />
                                  </span>
                                ) : lesson.type === "QUIZ" ? (
                                  <ClipboardCheck
                                    className={`mt-0.5 h-4 w-4 shrink-0 ${
                                      isActive
                                        ? "text-brand-600"
                                        : "text-accent-600"
                                    }`}
                                    aria-hidden="true"
                                  />
                                ) : lesson.hasVideo ? (
                                  <PlayCircle
                                    className={`mt-0.5 h-4 w-4 shrink-0 ${
                                      isActive
                                        ? "text-brand-600"
                                        : "text-brand-500"
                                    }`}
                                    aria-hidden="true"
                                  />
                                ) : (
                                  <FileText
                                    className={`mt-0.5 h-4 w-4 shrink-0 ${
                                      isActive
                                        ? "text-brand-600"
                                        : "text-slate-400"
                                    }`}
                                    aria-hidden="true"
                                  />
                                )}

                                <div className="min-w-0">
                                  <p
                                    className={`text-xs font-semibold leading-snug sm:text-sm ${
                                      isActive
                                        ? "font-bold text-brand-900"
                                        : lesson.accessMode === "LOCKED"
                                          ? "text-slate-500"
                                          : "text-slate-800"
                                    }`}
                                  >
                                    {lesson.title}
                                  </p>
                                  <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                                    {lesson.type === "QUIZ" ? (
                                      <span>
                                        Kuis
                                        {lesson.questionCount > 0
                                          ? ` • ${lesson.questionCount} soal`
                                          : ""}
                                      </span>
                                    ) : (
                                      <>
                                        {lesson.hasVideo && <span>Video</span>}
                                        {lesson.hasText && <span>Bacaan</span>}
                                        {lesson.hasPdf && <span>PDF</span>}
                                      </>
                                    )}
                                  </div>
                                </div>
                              </div>

                              {badge && (
                                <span
                                  className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold ${badge.className}`}
                                >
                                  {badge.showLock && (
                                    <Lock
                                      className="h-2.5 w-2.5"
                                      aria-hidden="true"
                                    />
                                  )}
                                  <span>{badge.label}</span>
                                </span>
                              )}
                            </Link>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                );
              })}
            </div>
          ) : (
            <p className="p-5 text-center text-xs text-slate-500">
              Belum ada bab atau materi pada kelas ini.
            </p>
          )}
        </div>

        {/* Teacher Card */}
        <Link
          href={`/pengajar/${course.teacher.id}`}
          className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm transition hover:border-brand-300 hover:bg-brand-50/40"
        >
          <AvatarBadge
            name={course.teacher.name}
            avatarUrl={course.teacher.avatarUrl}
            size="sm"
          />
          <div className="min-w-0 flex-1">
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Pengajar Pengampu
            </p>
            <p className="truncate text-sm font-bold text-slate-900">
              {course.teacher.name}
            </p>
            {course.teacher.teacherTitle && (
              <p className="truncate text-xs text-brand-600">
                {course.teacher.teacherTitle}
              </p>
            )}
          </div>
        </Link>
      </div>
    );
  }

  const accessHeaderBadge = activeLesson
    ? getAccessHeaderBadge(
        activeLesson.accessMode,
        activeLesson.isPreview,
        hasFullCourseAccess,
      )
    : null;

  const hasVideoPlayer = Boolean(
    activeLesson &&
      activeLesson.type === "MATERIAL" &&
      activeLesson.youtubeVideoId &&
      (activeLesson.accessMode === "FULL" ||
        activeLesson.accessMode === "VIDEO_TEASER"),
  );

  return (
    <div className="min-h-screen bg-slate-50">
      {/* Compact Classroom Header Bar */}
      <header className="border-b border-brand-500/30 bg-gradient-to-r from-brand-800 via-brand-700 to-brand-600 text-white shadow-sm">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <Link
              href={`/kelas/${encodeURIComponent(course.slug)}`}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-white/25 bg-white/10 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-white/20"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Detail Kelas</span>
            </Link>

            <Link
              href="/"
              className="hidden items-center gap-1.5 text-sm font-extrabold text-white/90 hover:text-white md:inline-flex"
            >
              <GraduationCap
                className="h-4 w-4 text-accent-300"
                aria-hidden="true"
              />
              <span>{brandName}</span>
            </Link>

            <span className="hidden text-white/40 md:inline">/</span>

            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <span className="shrink-0 rounded-md bg-white/15 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-accent-200">
                  {course.category.name}
                </span>
                {course.status === "DRAFT" && (
                  <span className="shrink-0 rounded-md bg-accent-400 px-2 py-0.5 text-[10px] font-bold text-slate-950">
                    DRAFT
                  </span>
                )}
              </div>
              <p className="mt-0.5 truncate text-sm font-extrabold text-white sm:text-base">
                {course.title}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {/* Compact Top Progress Indicator */}
            {canPersistProgress ? (
              <div className="hidden items-center gap-2.5 rounded-xl border border-white/20 bg-white/10 px-3 py-1.5 sm:flex">
                <div className="w-24 overflow-hidden rounded-full bg-white/20">
                  <div
                    className="h-2 rounded-full bg-accent-400 transition-all duration-300"
                    style={{ width: `${progressPercent}%` }}
                  />
                </div>
                <span className="text-xs font-extrabold text-white">
                  {progressPercent}%
                </span>
              </div>
            ) : (
              <span className="hidden rounded-xl bg-white/15 px-3 py-1.5 text-xs font-bold text-accent-200 sm:inline-flex">
                {formatRupiah(course.price)}
              </span>
            )}

            <button
              type="button"
              onClick={() => setSidebarOpen((prev) => !prev)}
              aria-expanded={sidebarOpen}
              className="hidden items-center gap-1.5 rounded-xl border border-white/25 bg-white/10 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-white/20 lg:inline-flex"
            >
              {sidebarOpen ? (
                <>
                  <PanelRightClose className="h-4 w-4" aria-hidden="true" />
                  <span>Tutup Daftar Bab</span>
                </>
              ) : (
                <>
                  <PanelRightOpen className="h-4 w-4" aria-hidden="true" />
                  <span>Buka Daftar Bab</span>
                </>
              )}
            </button>
          </div>
        </div>
      </header>

      {/* Classroom Main Container (Layout A: Desktop 70/30 Split, Mobile Sticky Video + Tabs) */}
      <main className="mx-auto max-w-[1440px] lg:px-6 lg:py-6">
        <div className="lg:grid lg:grid-cols-10 lg:items-start lg:gap-6">
          {/* Left Learning Pane (70% when sidebar open, 100% when collapsed) */}
          <div
            className={
              sidebarOpen ? "lg:col-span-7" : "lg:col-span-10"
            }
          >
            {/* Video Player Slot (Sticky 16:9 on Mobile) */}
            {hasVideoPlayer && activeLesson && activeLesson.youtubeVideoId && (
              <div className="sticky top-0 z-30 bg-slate-950 shadow-sm lg:static lg:overflow-hidden lg:rounded-2xl lg:border lg:border-slate-200">
                <YoutubePreviewPlayer
                  key={`${activeLesson.id}-${activeLesson.accessMode}-${activeLesson.youtubeVideoId}`}
                  videoId={activeLesson.youtubeVideoId}
                  title={activeLesson.title}
                  previewLimitSeconds={activeLesson.previewLimitSeconds}
                  courseId={course.id}
                  courseSlug={course.slug}
                  coursePrice={course.price}
                  isLoggedIn={isLoggedIn}
                  enrollmentStatus={enrollmentStatus}
                  hasStaffAccess={hasStaffAccess}
                />
              </div>
            )}

            {/* Mobile Sticky Tab Switcher: Materi | Daftar Bab */}
            <div
              role="tablist"
              aria-label="Navigasi ruang belajar"
              className="grid grid-cols-2 border-b border-slate-200 bg-white lg:hidden"
            >
              <button
                type="button"
                role="tab"
                aria-selected={mobileTab === "materi"}
                onClick={() => setMobileTab("materi")}
                className={`flex items-center justify-center gap-2 border-b-2 px-4 py-3 text-xs font-bold transition ${
                  mobileTab === "materi"
                    ? "border-brand-600 bg-brand-50/50 text-brand-700"
                    : "border-transparent text-slate-600 hover:text-slate-900"
                }`}
              >
                <BookOpen className="h-4 w-4" aria-hidden="true" />
                <span>Materi</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mobileTab === "syllabus"}
                onClick={() => setMobileTab("syllabus")}
                className={`flex items-center justify-center gap-2 border-b-2 px-4 py-3 text-xs font-bold transition ${
                  mobileTab === "syllabus"
                    ? "border-brand-600 bg-brand-50/50 text-brand-700"
                    : "border-transparent text-slate-600 hover:text-slate-900"
                }`}
              >
                <ListChecks className="h-4 w-4" aria-hidden="true" />
                <span>Daftar Bab ({totalLessons})</span>
              </button>
            </div>

            {/* Mobile Daftar Bab Panel */}
            <div
              role="tabpanel"
              className={
                mobileTab === "syllabus" ? "p-4 lg:hidden" : "hidden"
              }
            >
              {renderSyllabusSidebarContent()}
            </div>

            {/* Materi Content Panel (Visible on mobile when tab=materi, always visible on desktop) */}
            <div
              className={`space-y-6 p-4 sm:p-6 lg:px-0 lg:pb-0 ${
                hasVideoPlayer ? "lg:pt-6" : "lg:pt-0"
              } ${mobileTab === "materi" ? "block" : "hidden lg:block"}`}
            >
              {activeLesson ? (
                <>
                  {/* Lesson Title & Progress Toggle Card */}
                  <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
                    <div className="flex flex-wrap items-start justify-between gap-4">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          {activeChapterTitle && (
                            <span className="font-bold text-brand-700">
                              {activeChapterTitle}
                            </span>
                          )}
                          {accessHeaderBadge && (
                            <span
                              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${accessHeaderBadge.className}`}
                            >
                              {activeLesson.accessMode === "FULL" ? (
                                !hasFullCourseAccess &&
                                activeLesson.isPreview ? (
                                  <Sparkles
                                    className="h-3 w-3"
                                    aria-hidden="true"
                                  />
                                ) : (
                                  <Unlock
                                    className="h-3 w-3"
                                    aria-hidden="true"
                                  />
                                )
                              ) : activeLesson.accessMode === "VIDEO_TEASER" ? (
                                <Clock className="h-3 w-3" aria-hidden="true" />
                              ) : (
                                <Lock className="h-3 w-3" aria-hidden="true" />
                              )}
                              <span>{accessHeaderBadge.label}</span>
                            </span>
                          )}
                        </div>

                        <h1 className="mt-2 text-xl font-extrabold tracking-tight text-slate-900 sm:text-2xl">
                          {activeLesson.title}
                        </h1>
                      </div>

                      {activeLesson.type === "MATERIAL" &&
                        activeLesson.accessMode === "FULL" &&
                        canPersistProgress && (
                          <button
                            type="button"
                            onClick={handleToggleProgress}
                            disabled={togglingProgress}
                            aria-pressed={isActiveLessonCompleted}
                            className={`inline-flex shrink-0 items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold shadow-sm transition focus:outline-none focus:ring-2 focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60 sm:text-sm ${
                              isActiveLessonCompleted
                                ? "border border-success-500/30 bg-success-100 text-success-700 hover:bg-success-50 focus:ring-success-500"
                                : "bg-brand-600 text-white hover:bg-brand-700 focus:ring-brand-500"
                            }`}
                          >
                            {togglingProgress ? (
                              <Loader2
                                className="h-4 w-4 animate-spin"
                                aria-hidden="true"
                              />
                            ) : isActiveLessonCompleted ? (
                              <CheckCircle2
                                className="h-4 w-4"
                                aria-hidden="true"
                              />
                            ) : (
                              <Check className="h-4 w-4" aria-hidden="true" />
                            )}
                            <span>
                              {isActiveLessonCompleted
                                ? "Selesai Dipelajari"
                                : "Tandai Selesai"}
                            </span>
                          </button>
                        )}
                    </div>

                    {progressError && (
                      <div
                        role="alert"
                        className="mt-3 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700"
                      >
                        {progressError}
                      </div>
                    )}
                  </section>

                  {/* VIDEO_TEASER Upsell Card */}
                  {activeLesson.accessMode === "VIDEO_TEASER" && (
                    <section className="rounded-2xl border border-brand-200 bg-gradient-to-br from-brand-50 via-white to-accent-50 p-6 shadow-sm">
                      <div className="flex flex-col gap-5 md:flex-row md:items-center md:justify-between">
                        <div className="max-w-xl">
                          <span className="inline-flex items-center gap-1.5 rounded-full bg-brand-100 px-3 py-1 text-xs font-bold text-brand-700">
                            <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Mode Cuplikan 15 Detik</span>
                          </span>
                          <h2 className="mt-3 text-lg font-extrabold text-slate-900">
                            Buka Akses Kelas untuk Materi Lengkap &amp; PDF
                          </h2>
                          <p className="mt-1 text-sm leading-relaxed text-slate-600">
                            Anda dapat menonton cuplikan video selama 15 detik
                            pada pemutar di atas. Ringkasan bacaan lengkap,
                            unduhan modul PDF, dan kuis evaluasi akan langsung
                            terbuka setelah akses kelas diaktifkan.
                          </p>
                        </div>

                        <div className="w-full shrink-0 md:w-72">
                          <EnrollActionButton
                            courseId={course.id}
                            courseSlug={course.slug}
                            price={course.price}
                            isLoggedIn={isLoggedIn}
                            enrollmentStatus={enrollmentStatus}
                            hasStaffAccess={hasStaffAccess}
                          />
                        </div>
                      </div>
                    </section>
                  )}

                  {/* LOCKED State Card */}
                  {activeLesson.accessMode === "LOCKED" && (
                    <section className="rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-sm sm:p-10">
                      <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100 text-slate-600">
                        <Lock className="h-7 w-7" aria-hidden="true" />
                      </div>
                      <h2 className="mt-4 text-lg font-extrabold text-slate-900 sm:text-xl">
                        {activeLesson.type === "QUIZ"
                          ? "Kuis Evaluasi Terkunci"
                          : "Materi Ini Masih Terkunci"}
                      </h2>
                      <p className="mx-auto mt-2 max-w-lg text-sm leading-relaxed text-slate-600">
                        {activeLesson.type === "QUIZ"
                          ? "Kuis latihan beserta skor dan pembahasan hanya tersedia bagi siswa yang telah memiliki akses aktif pada kelas ini."
                          : course.price <= 0
                            ? "Kelas ini gratis! Klik tombol di bawah untuk langsung mengaktifkan akses dan membuka seluruh materi serta kuis."
                            : "Aktifkan akses kelas melalui konfirmasi WhatsApp untuk membuka seluruh video, bacaan materi, modul PDF, dan kuis latihan."}
                      </p>
                      <div className="mx-auto mt-6 max-w-sm">
                        <EnrollActionButton
                          courseId={course.id}
                          courseSlug={course.slug}
                          price={course.price}
                          isLoggedIn={isLoggedIn}
                          enrollmentStatus={enrollmentStatus}
                          hasStaffAccess={hasStaffAccess}
                        />
                      </div>
                    </section>
                  )}

                  {/* FULL MATERIAL: Rich Safe HTML Reading Content */}
                  {activeLesson.accessMode === "FULL" &&
                    activeLesson.type === "MATERIAL" &&
                    activeLesson.contentHtml && (
                      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-7">
                        <h2 className="mb-4 flex items-center gap-2 border-b border-slate-100 pb-3 text-base font-extrabold text-slate-900">
                          <FileText
                            className="h-4 w-4 text-brand-600"
                            aria-hidden="true"
                          />
                          <span>Ringkasan &amp; Bacaan Materi</span>
                        </h2>
                        <div
                          className="space-y-3 text-sm leading-relaxed text-slate-700 sm:text-base [&_a]:font-semibold [&_a]:text-brand-600 [&_a]:underline hover:[&_a]:text-brand-700 [&_em]:italic [&_h1]:mt-2 [&_h1]:text-xl [&_h1]:font-extrabold [&_h1]:text-slate-900 [&_h2]:mt-4 [&_h2]:text-lg [&_h2]:font-bold [&_h2]:text-slate-900 [&_h3]:mt-3 [&_h3]:text-base [&_h3]:font-bold [&_h3]:text-slate-900 [&_li]:leading-relaxed [&_p]:leading-relaxed [&_strong]:font-bold [&_strong]:text-slate-900 [&_ul]:list-disc [&_ul]:space-y-1.5 [&_ul]:pl-5"
                          dangerouslySetInnerHTML={{
                            __html: activeLesson.contentHtml,
                          }}
                        />
                      </section>
                    )}

                  {/* FULL MATERIAL: Protected PDF Download Card */}
                  {activeLesson.accessMode === "FULL" &&
                    activeLesson.type === "MATERIAL" &&
                    activeLesson.pdfDownloadUrl && (
                      <section className="flex flex-col justify-between gap-4 rounded-2xl border border-brand-200 bg-brand-50/60 p-5 shadow-sm sm:flex-row sm:items-center">
                        <div className="flex items-start gap-3">
                          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white text-rose-600 shadow-sm ring-1 ring-slate-200">
                            <FileDown className="h-5 w-5" aria-hidden="true" />
                          </span>
                          <div className="min-w-0">
                            <p className="text-xs font-bold uppercase tracking-wider text-brand-700">
                              Modul PDF Pembelajaran
                            </p>
                            <p className="mt-0.5 truncate text-sm font-bold text-slate-900">
                              {activeLesson.pdfOriginalName ||
                                "modul-pembelajaran.pdf"}
                            </p>
                            <p className="mt-0.5 text-xs text-slate-600">
                              Unduh dokumen modul untuk belajar luring atau
                              mencatat ulang.
                            </p>
                          </div>
                        </div>

                        <a
                          href={activeLesson.pdfDownloadUrl}
                          className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-brand-600 px-4 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-brand-700"
                        >
                          <FileDown className="h-4 w-4" aria-hidden="true" />
                          <span>Unduh Modul PDF</span>
                        </a>
                      </section>
                    )}

                  {/* FULL MATERIAL with no content at all */}
                  {activeLesson.accessMode === "FULL" &&
                    activeLesson.type === "MATERIAL" &&
                    !activeLesson.youtubeVideoId &&
                    !activeLesson.contentHtml &&
                    !activeLesson.pdfDownloadUrl && (
                      <section className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-600">
                        Pengajar belum menambahkan konten video, teks, atau PDF
                        untuk materi ini.
                      </section>
                    )}

                  {/* FULL QUIZ: Interactive QuizRunner */}
                  {activeLesson.accessMode === "FULL" &&
                    activeLesson.type === "QUIZ" && (
                      <QuizRunner
                        key={activeLesson.id}
                        lessonId={activeLesson.id}
                        lessonTitle={activeLesson.title}
                        questions={activeLesson.quizQuestions}
                        canSubmit={canPersistProgress}
                        isStaffPreview={hasStaffAccess && !canPersistProgress}
                        initialBestScore={quizHistory?.bestScore ?? null}
                        initialLatestScore={quizHistory?.latestScore ?? null}
                        initialAttemptCount={quizHistory?.attemptCount ?? 0}
                        initialRecentAttempts={
                          quizHistory?.recentAttempts ?? []
                        }
                        onProgressUpdated={handleQuizProgressUpdated}
                      />
                    )}
                </>
              ) : (
                <section className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center shadow-sm">
                  <BookOpen
                    className="mx-auto h-10 w-10 text-slate-400"
                    aria-hidden="true"
                  />
                  <h1 className="mt-3 text-lg font-bold text-slate-900">
                    Materi Kelas Sedang Disiapkan
                  </h1>
                  <p className="mt-1 text-sm text-slate-600">
                    Belum ada bab atau materi yang ditambahkan ke kelas ini.
                  </p>
                </section>
              )}

              {/* Prev / Next Lesson Navigation */}
              {(prevLesson || nextLesson) && (
                <nav
                  aria-label="Navigasi antar materi"
                  className="grid gap-3 pt-2 sm:grid-cols-2"
                >
                  {prevLesson ? (
                    <Link
                      href={buildLessonHref(prevLesson.id)}
                      onClick={() => setMobileTab("materi")}
                      className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm transition hover:border-brand-300 hover:bg-brand-50/40"
                    >
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-700">
                        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                      </span>
                      <div className="min-w-0">
                        <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                          Materi Sebelumnya
                        </p>
                        <p className="truncate text-sm font-bold text-slate-900">
                          {prevLesson.title}
                        </p>
                      </div>
                    </Link>
                  ) : (
                    <div className="hidden sm:block" />
                  )}

                  {nextLesson ? (
                    <Link
                      href={buildLessonHref(nextLesson.id)}
                      onClick={() => setMobileTab("materi")}
                      className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 text-right shadow-sm transition hover:border-brand-300 hover:bg-brand-50/40"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="text-[11px] font-bold uppercase tracking-wider text-brand-600">
                          Materi Berikutnya
                        </p>
                        <p className="truncate text-sm font-bold text-slate-900">
                          {nextLesson.title}
                        </p>
                      </div>
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-brand-600 text-white">
                        <ArrowRight className="h-4 w-4" aria-hidden="true" />
                      </span>
                    </Link>
                  ) : (
                    <div className="hidden sm:block" />
                  )}
                </nav>
              )}
            </div>
          </div>

          {/* Right Collapsible Syllabus Sidebar (30% on Desktop) */}
          {sidebarOpen && (
            <aside
              aria-label="Daftar bab dan materi kelas"
              className="hidden lg:sticky lg:top-6 lg:col-span-3 lg:block lg:max-h-[calc(100vh-3rem)] lg:overflow-y-auto"
            >
              {renderSyllabusSidebarContent()}
            </aside>
          )}
        </div>
      </main>
    </div>
  );
}
