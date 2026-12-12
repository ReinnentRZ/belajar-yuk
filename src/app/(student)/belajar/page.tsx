import type { Metadata } from "next";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Clock,
  Compass,
  Lock,
  MessageCircle,
  PlayCircle,
  TrendingUp,
  Unlock,
  UserCog,
} from "lucide-react";
import { AvatarBadge } from "@/components/AvatarBadge";
import { Footer } from "@/components/Footer";
import { Navbar } from "@/components/Navbar";
import { requirePageUser } from "@/lib/auth";
import {
  buildWhatsappContactUrl,
  formatRupiah,
  getMediaUrl,
  getSiteSettings,
} from "@/lib/catalog";
import { getStudentDashboardData } from "@/lib/enrollment";
import { ResubmitUnlockButton } from "./_components/ResubmitUnlockButton";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Dashboard Belajar",
  description:
    "Pantau kelas aktif, progres materi, dan status permintaan unlock kelas Anda.",
};

export default async function StudentDashboardPage() {
  const user = await requirePageUser(["STUDENT"]);
  const siteSettings = await getSiteSettings();
  const dashboard = await getStudentDashboardData({
    userId: user.id,
    studentName: user.name,
    studentEmail: user.email,
    whatsappNumber: siteSettings.whatsappNumber,
  });

  const userAvatarUrl = getMediaUrl("avatars", user.avatarPath);
  const adminWhatsappHref = buildWhatsappContactUrl(siteSettings.whatsappNumber);
  const hasAnyEnrollment =
    dashboard.activeCourses.length > 0 ||
    dashboard.pendingOrAttentionCourses.length > 0;

  return (
    <div className="flex min-h-screen flex-col bg-slate-50">
      <Navbar brandName={siteSettings.brandName} user={user} />

      <main className="flex-1">
        {/* Student Header Banner */}
        <section className="bg-gradient-to-br from-brand-800 via-brand-700 to-brand-600 text-white">
          <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-10">
            <div className="flex flex-col justify-between gap-6 md:flex-row md:items-center">
              <div className="flex items-center gap-4">
                <AvatarBadge
                  name={user.name}
                  avatarUrl={userAvatarUrl}
                  size="lg"
                />
                <div className="min-w-0">
                  <span className="inline-flex items-center rounded-full bg-white/15 px-3 py-0.5 text-xs font-bold text-accent-200 ring-1 ring-white/25">
                    Dashboard Siswa
                  </span>
                  <h1 className="mt-2 truncate text-2xl font-extrabold tracking-tight text-white sm:text-3xl">
                    Halo, {user.name}!
                  </h1>
                  <p className="mt-1 truncate text-sm text-brand-100">
                    {user.email} • Lanjutkan belajarmu hari ini
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <Link
                  href="/kelas"
                  className="inline-flex items-center gap-2 rounded-xl bg-accent-400 px-4 py-2.5 text-sm font-bold text-slate-950 shadow-sm transition hover:bg-accent-300"
                >
                  <Compass className="h-4 w-4" aria-hidden="true" />
                  <span>Jelajahi Kelas</span>
                </Link>
                <Link
                  href="/profil"
                  className="inline-flex items-center gap-2 rounded-xl border border-white/30 bg-white/10 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-white/20"
                >
                  <UserCog className="h-4 w-4" aria-hidden="true" />
                  <span>Edit Profil</span>
                </Link>
              </div>
            </div>
          </div>
        </section>

        {/* Summary Stats */}
        <section className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Kelas Aktif
                </span>
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-success-50 text-success-600">
                  <Unlock className="h-4 w-4" aria-hidden="true" />
                </span>
              </div>
              <p className="mt-2 text-2xl font-extrabold text-slate-900 sm:text-3xl">
                {dashboard.stats.activeCount}
              </p>
              <p className="mt-0.5 text-xs text-slate-500">
                Siap diakses penuh
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Menunggu Unlock
                </span>
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-accent-50 text-accent-600">
                  <Clock className="h-4 w-4" aria-hidden="true" />
                </span>
              </div>
              <p className="mt-2 text-2xl font-extrabold text-slate-900 sm:text-3xl">
                {dashboard.stats.pendingCount}
              </p>
              <p className="mt-0.5 text-xs text-slate-500">
                Menunggu verifikasi Admin
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Materi Selesai
                </span>
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-50 text-brand-600">
                  <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                </span>
              </div>
              <p className="mt-2 text-2xl font-extrabold text-slate-900 sm:text-3xl">
                {dashboard.stats.totalCompletedLessons}
              </p>
              <p className="mt-0.5 text-xs text-slate-500">
                Dari seluruh kelas aktif
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Rata-rata Progres
                </span>
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-50 text-brand-600">
                  <TrendingUp className="h-4 w-4" aria-hidden="true" />
                </span>
              </div>
              <p className="mt-2 text-2xl font-extrabold text-slate-900 sm:text-3xl">
                {dashboard.stats.averageProgressPercent}%
              </p>
              <p className="mt-0.5 text-xs text-slate-500">
                Ketuntasan belajar Anda
              </p>
            </div>
          </div>

          {/* Active Courses */}
          <section className="mt-10 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="flex items-center gap-2 text-xl font-extrabold text-slate-900">
                  <Unlock
                    className="h-5 w-5 text-success-600"
                    aria-hidden="true"
                  />
                  <span>Kelas Aktif (Terbuka)</span>
                </h2>
                <p className="mt-0.5 text-sm text-slate-600">
                  Pilih kelas untuk melanjutkan materi video, modul PDF, dan kuis.
                </p>
              </div>
              <span className="rounded-full bg-success-50 px-3 py-1 text-xs font-bold text-success-700 ring-1 ring-success-200">
                {dashboard.activeCourses.length} Kelas Aktif
              </span>
            </div>

            {dashboard.activeCourses.length > 0 ? (
              <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
                {dashboard.activeCourses.map((course) => {
                  const isFree = course.price <= 0;
                  return (
                    <article
                      key={course.enrollmentId}
                      className="flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm transition hover:border-brand-300 hover:shadow-md"
                    >
                      <Link
                        href={`/belajar/${encodeURIComponent(course.courseSlug)}`}
                        className="relative block aspect-[16/9] w-full overflow-hidden bg-slate-100"
                      >
                        {course.thumbnailUrl ? (
                          <img
                            src={course.thumbnailUrl}
                            alt={course.courseTitle}
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <div
                            className={`flex h-full w-full flex-col justify-between p-4 text-white ${
                              isFree
                                ? "bg-gradient-to-br from-success-600 via-teal-600 to-brand-600"
                                : "bg-gradient-to-br from-brand-700 via-brand-600 to-cyan-500"
                            }`}
                          >
                            <div className="flex justify-end">
                              <PlayCircle
                                className="h-7 w-7 text-white/80"
                                aria-hidden="true"
                              />
                            </div>
                            <p className="line-clamp-1 text-sm font-bold text-white">
                              {course.courseTitle}
                            </p>
                          </div>
                        )}

                        <div className="pointer-events-none absolute inset-x-3 top-3 flex items-center justify-between gap-2">
                          <span className="rounded-lg bg-slate-900/75 px-2.5 py-1 text-xs font-bold text-white backdrop-blur-sm">
                            {course.category.name}
                          </span>
                          <span className="inline-flex items-center gap-1 rounded-lg bg-success-600 px-2.5 py-1 text-xs font-bold text-white shadow-sm">
                            <Unlock className="h-3 w-3" aria-hidden="true" />
                            <span>Terbuka</span>
                          </span>
                        </div>
                      </Link>

                      <div className="flex flex-1 flex-col p-5">
                        <Link
                          href={`/belajar/${encodeURIComponent(course.courseSlug)}`}
                          className="block"
                        >
                          <h3 className="line-clamp-2 text-base font-bold leading-snug text-slate-900 transition hover:text-brand-700">
                            {course.courseTitle}
                          </h3>
                        </Link>

                        <div className="mt-3 flex items-center justify-between gap-2 text-xs text-slate-500">
                          <Link
                            href={`/pengajar/${course.teacher.id}`}
                            className="inline-flex min-w-0 items-center gap-2 font-medium text-slate-700 hover:text-brand-700"
                          >
                            <AvatarBadge
                              name={course.teacher.name}
                              avatarUrl={course.teacher.avatarUrl}
                              size="xs"
                            />
                            <span className="truncate">
                              {course.teacher.name}
                            </span>
                          </Link>
                          <span className="shrink-0 font-medium">
                            {course.chapterCount} Bab • {course.totalLessons} Materi
                          </span>
                        </div>

                        <div className="mt-4 space-y-1.5">
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-semibold text-slate-600">
                              Progres ({course.completedLessons}/
                              {course.totalLessons} materi)
                            </span>
                            <span className="font-extrabold text-brand-700">
                              {course.progressPercent}%
                            </span>
                          </div>
                          <div
                            role="progressbar"
                            aria-label={`Progres belajar ${course.courseTitle}`}
                            aria-valuenow={course.progressPercent}
                            aria-valuemin={0}
                            aria-valuemax={100}
                            className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100"
                          >
                            <div
                              className="h-full rounded-full bg-gradient-to-r from-brand-500 to-success-500 transition-all"
                              style={{ width: `${course.progressPercent}%` }}
                            />
                          </div>
                        </div>

                        <div className="mt-5 flex items-center gap-2 border-t border-slate-100 pt-4">
                          <Link
                            href={`/belajar/${encodeURIComponent(course.courseSlug)}`}
                            className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-success-600 px-4 py-2.5 text-xs font-bold text-white shadow-sm transition hover:bg-success-700"
                          >
                            <span>Lanjut Belajar</span>
                            <ArrowRight
                              className="h-3.5 w-3.5"
                              aria-hidden="true"
                            />
                          </Link>
                          <Link
                            href={`/kelas/${encodeURIComponent(course.courseSlug)}`}
                            className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-100"
                          >
                            Silabus
                          </Link>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            ) : (
              <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center shadow-sm">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-50 text-brand-600">
                  <BookOpen className="h-6 w-6" aria-hidden="true" />
                </div>
                <h3 className="mt-3 text-base font-bold text-slate-900">
                  {hasAnyEnrollment
                    ? "Belum ada kelas yang berstatus aktif"
                    : "Belum ada kelas di dashboard belajarmu"}
                </h3>
                <p className="mx-auto mt-1 max-w-md text-sm text-slate-600">
                  {hasAnyEnrollment
                    ? "Kelas yang sedang menunggu konfirmasi akan muncul pada daftar di bawah. Kamu juga dapat mendaftar kelas gratis untuk langsung belajar."
                    : "Mulai jelajahi katalog kelas SD, SMP, SMA, hingga Kuliah. Kelas gratis bisa langsung dibuka tanpa menunggu verifikasi."}
                </p>
                <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
                  <Link
                    href="/kelas"
                    className="inline-flex items-center gap-2 rounded-xl bg-brand-600 px-5 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-brand-700"
                  >
                    <Compass className="h-4 w-4" aria-hidden="true" />
                    <span>Jelajahi Katalog Kelas</span>
                  </Link>
                  <Link
                    href="/kelas?harga=free"
                    className="inline-flex items-center gap-2 rounded-xl border border-success-200 bg-success-50 px-5 py-2.5 text-sm font-bold text-success-700 transition hover:bg-success-100"
                  >
                    <span>Lihat Kelas Gratis</span>
                  </Link>
                </div>
              </div>
            )}
          </section>

          {/* Pending / Rejected / Revoked Attention Section */}
          {dashboard.pendingOrAttentionCourses.length > 0 && (
            <section className="mt-12 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="flex items-center gap-2 text-xl font-extrabold text-slate-900">
                    <Clock
                      className="h-5 w-5 text-accent-600"
                      aria-hidden="true"
                    />
                    <span>Menunggu Unlock / Perlu Konfirmasi</span>
                  </h2>
                  <p className="mt-0.5 text-sm text-slate-600">
                    Status permintaan akses kelas berbayar dan tindak lanjut yang
                    diperlukan.
                  </p>
                </div>
                <span className="rounded-full bg-accent-50 px-3 py-1 text-xs font-bold text-accent-700 ring-1 ring-accent-200">
                  {dashboard.pendingOrAttentionCourses.length} Kelas
                </span>
              </div>

              <div className="grid gap-5 md:grid-cols-2">
                {dashboard.pendingOrAttentionCourses.map((item) => {
                  const isPending = item.status === "PENDING";
                  const isRejected = item.status === "REJECTED";
                  const isRevoked = item.status === "REVOKED";

                  return (
                    <article
                      key={item.enrollmentId}
                      className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
                    >
                      <div>
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-bold text-slate-700">
                            {item.category.name} • {formatRupiah(item.price)}
                          </span>

                          {isPending && (
                            <span className="inline-flex items-center gap-1 rounded-full border border-accent-200 bg-accent-50 px-3 py-1 text-xs font-bold text-accent-700">
                              <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>Menunggu Unlock Admin</span>
                            </span>
                          )}

                          {isRejected && (
                            <span className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-xs font-bold text-amber-800">
                              <AlertTriangle
                                className="h-3.5 w-3.5"
                                aria-hidden="true"
                              />
                              <span>Perlu Pengajuan Ulang</span>
                            </span>
                          )}

                          {isRevoked && (
                            <span className="inline-flex items-center gap-1 rounded-full border border-red-200 bg-red-50 px-3 py-1 text-xs font-bold text-red-700">
                              <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>Akses Dikunci Admin</span>
                            </span>
                          )}
                        </div>

                        <Link
                          href={`/kelas/${encodeURIComponent(item.courseSlug)}`}
                          className="mt-3 block"
                        >
                          <h3 className="text-base font-bold text-slate-900 transition hover:text-brand-700">
                            {item.courseTitle}
                          </h3>
                        </Link>

                        <div className="mt-2 flex items-center gap-2 text-xs text-slate-500">
                          <AvatarBadge
                            name={item.teacher.name}
                            avatarUrl={item.teacher.avatarUrl}
                            size="xs"
                          />
                          <span>{item.teacher.name}</span>
                          <span>•</span>
                          <span>
                            {item.chapterCount} Bab • {item.totalLessons} Materi
                          </span>
                        </div>

                        {isPending && (
                          <p className="mt-3 rounded-xl border border-accent-100 bg-accent-50/70 px-3.5 py-2.5 text-xs leading-relaxed text-accent-700">
                            Permintaan akses kelas Anda telah tercatat. Jika belum
                            mengirim bukti konfirmasi pembayaran, silakan hubungi
                            Admin melalui tombol WhatsApp di bawah.
                          </p>
                        )}

                        {isRejected && (
                          <p className="mt-3 rounded-xl border border-amber-200 bg-amber-50/70 px-3.5 py-2.5 text-xs leading-relaxed text-amber-800">
                            Pengajuan sebelumnya belum dapat disetujui oleh Admin.
                            Silakan ajukan ulang permintaan unlock dan kirim kembali
                            bukti konfirmasi via WhatsApp.
                          </p>
                        )}

                        {isRevoked && (
                          <div
                            role="status"
                            className="mt-3 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs leading-relaxed text-red-700"
                          >
                            Akses kelas Anda dikunci oleh Admin. Pengajuan mandiri
                            dinonaktifkan — silakan hubungi Admin untuk informasi
                            lebih lanjut.
                          </div>
                        )}
                      </div>

                      <div className="mt-4 flex flex-col gap-2 border-t border-slate-100 pt-4 sm:flex-row sm:items-center">
                        {isPending && (
                          <a
                            href={item.whatsappUrl || adminWhatsappHref}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-success-600 px-4 py-2.5 text-xs font-bold text-white shadow-sm transition hover:bg-success-700"
                          >
                            <MessageCircle
                              className="h-4 w-4"
                              aria-hidden="true"
                            />
                            <span>Kirim Ulang Konfirmasi WA</span>
                          </a>
                        )}

                        {isRejected && (
                          <div className="flex-1">
                            <ResubmitUnlockButton
                              courseId={item.courseId}
                              courseSlug={item.courseSlug}
                              price={item.price}
                            />
                          </div>
                        )}

                        {isRevoked && (
                          <a
                            href={adminWhatsappHref}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-xs font-bold text-red-700 transition hover:bg-red-100"
                          >
                            <MessageCircle
                              className="h-4 w-4"
                              aria-hidden="true"
                            />
                            <span>Hubungi Admin via WA</span>
                          </a>
                        )}

                        <Link
                          href={`/kelas/${encodeURIComponent(item.courseSlug)}`}
                          className="inline-flex items-center justify-center rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-100"
                        >
                          Lihat Silabus
                        </Link>
                      </div>
                    </article>
                  );
                })}
              </div>
            </section>
          )}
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
