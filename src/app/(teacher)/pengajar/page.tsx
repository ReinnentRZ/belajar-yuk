import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowRight,
  BookOpen,
  ExternalLink,
  Layers,
  Plus,
  Users,
} from "lucide-react";
import { requirePageUser } from "@/lib/auth";
import { formatRupiah } from "@/lib/catalog";
import { listTeacherDashboardCourses } from "@/lib/teacher-service";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Dashboard Pengajar",
  description:
    "Kelola kelas yang Anda ampu, susun bab materi, unggah PDF, dan buat kuis interaktif.",
};

export default async function TeacherDashboardPage() {
  const user = await requirePageUser(["TEACHER", "ADMIN"]);
  const dashboard = await listTeacherDashboardCourses(user.id);

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:flex-row sm:items-center">
        <div>
          <span className="inline-flex items-center rounded-full bg-brand-50 px-3 py-0.5 text-xs font-bold text-brand-700">
            Dashboard Pengajar
          </span>
          <h1 className="mt-2 text-2xl font-extrabold tracking-tight text-slate-900">
            Selamat Datang, {user.name}
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Buat dan kelola kelas Anda sendiri lengkap dengan bab materi,
            video YouTube, modul PDF, dan kuis evaluasi.
          </p>
        </div>

        <Link
          href="/pengajar/kelas/baru"
          className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-brand-600 px-4 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-brand-700"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>Buat Kelas Baru</span>
        </Link>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Kelas Saya
            </span>
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-50 text-brand-600">
              <BookOpen className="h-4 w-4" aria-hidden="true" />
            </span>
          </div>
          <p className="mt-2 text-3xl font-extrabold text-slate-900">
            {dashboard.stats.totalCourses}
          </p>
          <p className="mt-0.5 text-xs text-slate-500">
            {dashboard.stats.publishedCourses} Terbit •{" "}
            {dashboard.stats.draftCourses} Draft
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Siswa Aktif
            </span>
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-success-50 text-success-600">
              <Users className="h-4 w-4" aria-hidden="true" />
            </span>
          </div>
          <p className="mt-2 text-3xl font-extrabold text-slate-900">
            {dashboard.stats.uniqueActiveStudents}
          </p>
          <p className="mt-0.5 text-xs text-slate-500">
            {dashboard.stats.activeEnrollmentCount} pendaftaran aktif di kelas
            Anda
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Bab &amp; Materi
            </span>
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-accent-50 text-accent-600">
              <Layers className="h-4 w-4" aria-hidden="true" />
            </span>
          </div>
          <p className="mt-2 text-3xl font-extrabold text-slate-900">
            {dashboard.stats.totalLessons}
          </p>
          <p className="mt-0.5 text-xs text-slate-500">
            Tersebar di {dashboard.stats.totalChapters} bab kurikulum
          </p>
        </div>
      </div>

      {/* Course List */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-extrabold text-slate-900">
            Daftar Kelas yang Anda Ampu
          </h2>
          <span className="text-xs font-semibold text-slate-500">
            {dashboard.courses.length} kelas
          </span>
        </div>

        {dashboard.courses.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center">
            <BookOpen
              className="mx-auto h-10 w-10 text-slate-400"
              aria-hidden="true"
            />
            <h3 className="mt-3 text-base font-bold text-slate-900">
              Anda belum membuat kelas
            </h3>
            <p className="mt-1 text-sm text-slate-600">
              Mulai buat kelas pertama Anda untuk jenjang SD, SMP, SMA, atau
              Kuliah.
            </p>
            <Link
              href="/pengajar/kelas/baru"
              className="mt-5 inline-flex items-center gap-2 rounded-xl bg-brand-600 px-5 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-brand-700"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>Buat Kelas Pertama</span>
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
            {dashboard.courses.map((course) => (
              <article
                key={course.id}
                className="flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm transition hover:border-brand-300 hover:shadow-md"
              >
                <div className="relative aspect-video w-full bg-gradient-to-br from-brand-700 via-brand-600 to-cyan-500">
                  {course.thumbnailUrl ? (
                    <img
                      src={course.thumbnailUrl}
                      alt={course.title}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="flex h-full items-center justify-center p-4 text-center">
                      <span className="rounded-xl bg-white/15 px-3 py-1.5 text-xs font-bold text-white ring-1 ring-white/25">
                        {course.category.name}
                      </span>
                    </div>
                  )}

                  <div className="absolute left-3 top-3 flex flex-wrap gap-1.5">
                    <span className="rounded-full bg-slate-900/80 px-2.5 py-0.5 text-[11px] font-bold text-white backdrop-blur-sm">
                      {course.category.name}
                    </span>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                        course.status === "PUBLISHED"
                          ? "bg-success-100 text-success-700"
                          : "bg-amber-100 text-amber-800"
                      }`}
                    >
                      {course.status === "PUBLISHED" ? "Terbit" : "Draft"}
                    </span>
                  </div>
                </div>

                <div className="flex flex-1 flex-col p-5">
                  <div className="flex items-start justify-between gap-3">
                    <h3 className="line-clamp-2 text-base font-extrabold text-slate-900">
                      {course.title}
                    </h3>
                    <span className="shrink-0 rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-extrabold text-slate-800">
                      {formatRupiah(course.price)}
                    </span>
                  </div>

                  <p className="mt-2 line-clamp-2 flex-1 text-sm text-slate-600">
                    {course.summary}
                  </p>

                  <div className="mt-4 flex flex-wrap items-center gap-3 border-t border-slate-100 pt-3 text-xs font-medium text-slate-500">
                    <span>{course.chapterCount} Bab</span>
                    <span>•</span>
                    <span>{course.lessonCount} Materi/Kuis</span>
                    <span>•</span>
                    <span className="font-bold text-slate-700">
                      {course.activeStudentCount} Siswa Aktif
                    </span>
                  </div>

                  <div className="mt-4 flex flex-wrap items-center gap-2">
                    <Link
                      href={`/pengajar/kelas/${course.id}`}
                      className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-brand-600 px-4 py-2.5 text-xs font-bold text-white transition hover:bg-brand-700"
                    >
                      <span>Kelola Kurikulum &amp; Info</span>
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </Link>

                    {course.status === "PUBLISHED" && (
                      <Link
                        href={`/kelas/${course.slug}`}
                        className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-xs font-bold text-slate-700 transition hover:bg-slate-50"
                      >
                        <ExternalLink
                          className="h-3.5 w-3.5"
                          aria-hidden="true"
                        />
                        <span>Katalog</span>
                      </Link>
                    )}
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
