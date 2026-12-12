import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  BookOpen,
  ChevronRight,
  ClipboardCheck,
  Clock,
  FileDown,
  FileText,
  Layers,
  Lock,
  PlayCircle,
  Sparkles,
  Unlock,
} from "lucide-react";
import { AvatarBadge } from "@/components/AvatarBadge";
import { EnrollActionButton } from "@/components/EnrollActionButton";
import { Footer } from "@/components/Footer";
import { Navbar } from "@/components/Navbar";
import { getCurrentUser } from "@/lib/auth";
import {
  buildCatalogHref,
  formatRupiah,
  getPublishedCourseDetail,
  getSiteSettings,
  getSyllabusLessonBadge,
  type SyllabusLessonBadge,
  type SyllabusLessonItem,
} from "@/lib/catalog";

export const dynamic = "force-dynamic";

interface CourseDetailPageProps {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({
  params,
}: CourseDetailPageProps): Promise<Metadata> {
  const { slug } = await params;
  const course = await getPublishedCourseDetail(slug);
  if (!course) {
    return { title: "Kelas Tidak Ditemukan" };
  }

  return {
    title: course.title,
    description: course.summary,
  };
}

function getBadgeStyle(variant: SyllabusLessonBadge["variant"]): string {
  switch (variant) {
    case "unlocked":
      return "border border-success-200 bg-success-50 text-success-700";
    case "preview":
      return "border border-accent-200 bg-accent-50 text-accent-700";
    case "teaser":
      return "border border-brand-200 bg-brand-50 text-brand-700";
    case "locked":
    default:
      return "border border-slate-200 bg-slate-100 text-slate-600";
  }
}

function renderBadgeIcon(variant: SyllabusLessonBadge["variant"]) {
  switch (variant) {
    case "unlocked":
      return <Unlock className="h-3 w-3" aria-hidden="true" />;
    case "preview":
      return <Sparkles className="h-3 w-3" aria-hidden="true" />;
    case "teaser":
      return <Clock className="h-3 w-3" aria-hidden="true" />;
    case "locked":
    default:
      return <Lock className="h-3 w-3" aria-hidden="true" />;
  }
}

function renderLessonPrimaryIcon(lesson: SyllabusLessonItem) {
  if (lesson.type === "QUIZ") {
    return (
      <ClipboardCheck
        className="h-4 w-4 shrink-0 text-accent-600"
        aria-hidden="true"
      />
    );
  }
  if (lesson.hasVideo) {
    return (
      <PlayCircle
        className="h-4 w-4 shrink-0 text-brand-600"
        aria-hidden="true"
      />
    );
  }
  if (lesson.hasPdf) {
    return (
      <FileDown
        className="h-4 w-4 shrink-0 text-rose-600"
        aria-hidden="true"
      />
    );
  }
  return (
    <FileText
      className="h-4 w-4 shrink-0 text-slate-600"
      aria-hidden="true"
    />
  );
}

export default async function CourseDetailPage({
  params,
}: CourseDetailPageProps) {
  const { slug } = await params;
  const [siteSettings, currentUser] = await Promise.all([
    getSiteSettings(),
    getCurrentUser(),
  ]);

  const course = await getPublishedCourseDetail(slug, currentUser?.id);
  if (!course) {
    notFound();
  }

  const isAdmin = currentUser?.role === "ADMIN";
  const isOwningTeacher =
    currentUser?.role === "TEACHER" && currentUser.id === course.teacher.id;
  const hasFullAccess =
    course.enrollmentStatus === "ACTIVE" || isAdmin || isOwningTeacher;
  const isFree = course.price <= 0;

  return (
    <div className="flex min-h-screen flex-col bg-slate-50">
      <Navbar
        brandName={siteSettings.brandName}
        user={currentUser}
        activePath="/kelas"
      />

      <main className="flex-1">
        {/* Course Banner */}
        <section className="bg-gradient-to-br from-brand-800 via-brand-700 to-brand-600 text-white">
          <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:py-12">
            <nav
              aria-label="Breadcrumb"
              className="flex flex-wrap items-center gap-1.5 text-xs font-medium text-brand-100"
            >
              <Link href="/" className="hover:text-white">
                Beranda
              </Link>
              <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
              <Link href="/kelas" className="hover:text-white">
                Kelas
              </Link>
              <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
              <Link
                href={buildCatalogHref({ categorySlug: course.category.slug })}
                className="hover:text-white"
              >
                {course.category.name}
              </Link>
            </nav>

            <div className="mt-4 flex flex-wrap items-center gap-2">
              <span className="rounded-lg bg-white/15 px-3 py-1 text-xs font-bold text-white ring-1 ring-white/25">
                {course.category.name}
              </span>
              <span
                className={`rounded-lg px-3 py-1 text-xs font-bold ${
                  isFree
                    ? "bg-success-500 text-white"
                    : "bg-accent-400 text-slate-950"
                }`}
              >
                {formatRupiah(course.price)}
              </span>
              {course.previewCount > 0 && (
                <span className="inline-flex items-center gap-1 rounded-lg bg-white/15 px-3 py-1 text-xs font-semibold text-accent-200">
                  <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{course.previewCount} Materi Preview Gratis</span>
                </span>
              )}
            </div>

            <h1 className="mt-4 max-w-3xl text-2xl font-extrabold leading-tight tracking-tight text-white sm:text-3xl lg:text-4xl">
              {course.title}
            </h1>

            <p className="mt-3 max-w-3xl text-sm leading-relaxed text-brand-50 sm:text-base">
              {course.summary}
            </p>

            <div className="mt-5 flex flex-wrap items-center gap-5 text-xs font-medium text-brand-100 sm:text-sm">
              <span className="inline-flex items-center gap-1.5">
                <Layers className="h-4 w-4 text-accent-300" aria-hidden="true" />
                <span>{course.chapterCount} Bab</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <BookOpen className="h-4 w-4 text-accent-300" aria-hidden="true" />
                <span>{course.lessonCount} Materi &amp; Kuis</span>
              </span>
              {course.quizCount > 0 && (
                <span className="inline-flex items-center gap-1.5">
                  <ClipboardCheck
                    className="h-4 w-4 text-accent-300"
                    aria-hidden="true"
                  />
                  <span>{course.quizCount} Kuis Evaluasi</span>
                </span>
              )}
            </div>
          </div>
        </section>

        {/* Body + Sticky Sidebar */}
        <section className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:py-10">
          <div className="grid gap-8 lg:grid-cols-12">
            {/* Sidebar Action Card & Teacher Card (Top on Mobile, Right on Desktop) */}
            <aside className="space-y-6 lg:order-2 lg:col-span-4">
              <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm lg:sticky lg:top-24">
                <div className="relative aspect-[16/9] w-full bg-slate-100">
                  {course.thumbnailUrl ? (
                    <img
                      src={course.thumbnailUrl}
                      alt={course.title}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div
                      className={`flex h-full w-full flex-col justify-between p-5 text-white ${
                        isFree
                          ? "bg-gradient-to-br from-success-600 via-teal-600 to-brand-600"
                          : "bg-gradient-to-br from-brand-700 via-brand-600 to-cyan-500"
                      }`}
                    >
                      <span className="self-start rounded-lg bg-white/20 px-2.5 py-1 text-xs font-bold">
                        {course.category.name}
                      </span>
                      <div>
                        <p className="text-xs font-semibold text-white/80">
                          {course.chapterCount} Bab • {course.lessonCount} Materi
                        </p>
                        <p className="mt-0.5 line-clamp-1 text-base font-extrabold">
                          {course.title}
                        </p>
                      </div>
                    </div>
                  )}
                </div>

                <div className="space-y-5 p-5">
                  <div className="flex items-baseline justify-between border-b border-slate-100 pb-4">
                    <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                      Biaya Kelas
                    </span>
                    <span
                      className={`text-2xl font-extrabold ${
                        isFree ? "text-success-600" : "text-brand-600"
                      }`}
                    >
                      {formatRupiah(course.price)}
                    </span>
                  </div>

                  <EnrollActionButton
                    courseId={course.id}
                    courseSlug={course.slug}
                    price={course.price}
                    isLoggedIn={Boolean(currentUser)}
                    enrollmentStatus={course.enrollmentStatus}
                    hasStaffAccess={isAdmin || isOwningTeacher}
                  />

                  <ul className="space-y-2 border-t border-slate-100 pt-4 text-xs text-slate-600">
                    <li className="flex items-center gap-2">
                      <PlayCircle
                        className="h-4 w-4 shrink-0 text-brand-500"
                        aria-hidden="true"
                      />
                      <span>
                        {hasFullAccess
                          ? "Akses penuh video, bacaan, PDF, dan kuis terbuka"
                          : isFree
                            ? "Kelas gratis — klik Daftar Gratis untuk akses penuh"
                            : "Tersedia Preview Gratis & cuplikan video 15 detik"}
                      </span>
                    </li>
                    <li className="flex items-center gap-2">
                      <FileDown
                        className="h-4 w-4 shrink-0 text-brand-500"
                        aria-hidden="true"
                      />
                      <span>Modul PDF aman diunduh saat materi terbuka</span>
                    </li>
                    <li className="flex items-center gap-2">
                      <ClipboardCheck
                        className="h-4 w-4 shrink-0 text-brand-500"
                        aria-hidden="true"
                      />
                      <span>Kuis latihan dapat diulang dengan pembahasan</span>
                    </li>
                  </ul>

                  <div className="border-t border-slate-100 pt-4">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                      Pengajar Pengampu
                    </p>
                    <Link
                      href={`/pengajar/${course.teacher.id}`}
                      className="mt-2.5 flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3 transition hover:border-brand-300 hover:bg-brand-50/50"
                    >
                      <AvatarBadge
                        name={course.teacher.name}
                        avatarUrl={course.teacher.avatarUrl}
                        size="md"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-bold text-slate-900">
                          {course.teacher.name}
                        </p>
                        <p className="truncate text-xs font-medium text-brand-600">
                          {course.teacher.teacherTitle || "Pengajar"}
                        </p>
                        <p className="mt-0.5 text-[11px] font-semibold text-slate-500">
                          Lihat profil &amp; kelas lain →
                        </p>
                      </div>
                    </Link>
                  </div>
                </div>
              </div>
            </aside>

            {/* Left Column: Description + Chapter Syllabus */}
            <div className="space-y-8 lg:order-1 lg:col-span-8">
              <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
                <h2 className="text-lg font-extrabold text-slate-900">
                  Tentang Kelas Ini
                </h2>
                <div className="mt-3 whitespace-pre-line text-sm leading-relaxed text-slate-700 sm:text-base">
                  {course.description}
                </div>
              </section>

              <section className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-lg font-extrabold text-slate-900 sm:text-xl">
                      Silabus &amp; Daftar Materi
                    </h2>
                    <p className="text-xs text-slate-600 sm:text-sm">
                      {hasFullAccess ? (
                        "Seluruh materi dan kuis di kelas ini sudah terbuka untuk Anda."
                      ) : isFree ? (
                        <>
                          Klik materi berlabel{" "}
                          <span className="font-semibold text-accent-700">
                            Preview Gratis
                          </span>{" "}
                          untuk langsung mencoba, atau klik{" "}
                          <span className="font-semibold text-success-700">
                            Daftar Gratis
                          </span>{" "}
                          untuk membuka seluruh materi.
                        </>
                      ) : (
                        <>
                          Klik materi berlabel{" "}
                          <span className="font-semibold text-accent-700">
                            Preview Gratis
                          </span>{" "}
                          atau{" "}
                          <span className="font-semibold text-brand-700">
                            Cuplikan 15d
                          </span>{" "}
                          untuk langsung mencobanya di ruang belajar.
                        </>
                      )}
                    </p>
                  </div>
                  <span className="rounded-xl bg-white px-3 py-1.5 text-xs font-bold text-slate-700 ring-1 ring-slate-200">
                    {course.chapterCount} Bab • {course.lessonCount} Materi
                  </span>
                </div>

                {course.chapters.length > 0 ? (
                  <div className="space-y-4">
                    {course.chapters.map((chapter, chapterIdx) => (
                      <div
                        key={chapter.id}
                        className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"
                      >
                        <div className="flex items-center justify-between gap-3 border-b border-slate-100 bg-slate-50/80 px-5 py-3.5">
                          <div className="flex items-center gap-2.5">
                            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-brand-600 text-xs font-bold text-white">
                              {chapterIdx + 1}
                            </span>
                            <h3 className="text-sm font-bold text-slate-900 sm:text-base">
                              {chapter.title}
                            </h3>
                          </div>
                          <span className="shrink-0 text-xs font-semibold text-slate-500">
                            {chapter.lessons.length} Materi
                          </span>
                        </div>

                        {chapter.lessons.length > 0 ? (
                          <ul className="divide-y divide-slate-100">
                            {chapter.lessons.map((lesson) => {
                              const badge = getSyllabusLessonBadge({
                                type: lesson.type,
                                isPreview: lesson.isPreview,
                                hasVideo: lesson.hasVideo,
                                hasFullAccess,
                                isPaid: course.price > 0,
                              });

                              const content = (
                                <div className="flex items-center justify-between gap-3 px-5 py-3.5">
                                  <div className="flex min-w-0 items-start gap-3">
                                    <div className="mt-0.5">
                                      {renderLessonPrimaryIcon(lesson)}
                                    </div>
                                    <div className="min-w-0">
                                      <p
                                        className={`text-sm font-semibold ${
                                          badge.clickable
                                            ? "text-slate-900 group-hover:text-brand-700"
                                            : "text-slate-500"
                                        }`}
                                      >
                                        {lesson.title}
                                      </p>
                                      <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                                        {lesson.type === "QUIZ" ? (
                                          <span className="inline-flex items-center gap-1 font-medium text-accent-700">
                                            <ClipboardCheck
                                              className="h-3 w-3"
                                              aria-hidden="true"
                                            />
                                            <span>
                                              Kuis
                                              {lesson.questionCount > 0
                                                ? ` (${lesson.questionCount} soal)`
                                                : ""}
                                            </span>
                                          </span>
                                        ) : (
                                          <>
                                            {lesson.hasVideo && (
                                              <span className="inline-flex items-center gap-1">
                                                <PlayCircle
                                                  className="h-3 w-3 text-brand-500"
                                                  aria-hidden="true"
                                                />
                                                <span>Video</span>
                                              </span>
                                            )}
                                            {lesson.hasText && (
                                              <span className="inline-flex items-center gap-1">
                                                <FileText
                                                  className="h-3 w-3 text-slate-500"
                                                  aria-hidden="true"
                                                />
                                                <span>Teks</span>
                                              </span>
                                            )}
                                            {lesson.hasPdf && (
                                              <span className="inline-flex items-center gap-1">
                                                <FileDown
                                                  className="h-3 w-3 text-rose-500"
                                                  aria-hidden="true"
                                                />
                                                <span>PDF</span>
                                              </span>
                                            )}
                                            {!lesson.hasVideo &&
                                              !lesson.hasText &&
                                              !lesson.hasPdf && (
                                                <span className="inline-flex items-center gap-1">
                                                  <FileText
                                                    className="h-3 w-3 text-slate-400"
                                                    aria-hidden="true"
                                                  />
                                                  <span>Teks</span>
                                                </span>
                                              )}
                                          </>
                                        )}
                                      </div>
                                    </div>
                                  </div>

                                  <span
                                    className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold ${getBadgeStyle(badge.variant)}`}
                                  >
                                    {renderBadgeIcon(badge.variant)}
                                    <span>{badge.label}</span>
                                  </span>
                                </div>
                              );

                              if (badge.clickable) {
                                return (
                                  <li key={lesson.id}>
                                    <Link
                                      href={`/belajar/${encodeURIComponent(course.slug)}?lesson=${encodeURIComponent(lesson.id)}`}
                                      className="group block transition hover:bg-brand-50/60"
                                    >
                                      {content}
                                    </Link>
                                  </li>
                                );
                              }

                              return (
                                <li
                                  key={lesson.id}
                                  className="bg-slate-50/40"
                                  aria-disabled="true"
                                >
                                  {content}
                                </li>
                              );
                            })}
                          </ul>
                        ) : (
                          <p className="px-5 py-4 text-xs text-slate-500">
                            Belum ada materi di bab ini.
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-600">
                    Silabus bab dan materi sedang disusun oleh pengajar.
                  </div>
                )}
              </section>
            </div>
          </div>
        </section>
      </main>

      <Footer
        brandName={siteSettings.brandName}
        brandTagline={siteSettings.brandTagline}
        whatsappNumber={siteSettings.whatsappNumber}
      />
    </div>
  );
}
