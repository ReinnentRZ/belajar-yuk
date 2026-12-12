import Link from "next/link";
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  FileText,
  GraduationCap,
  PlayCircle,
  Search,
  Users,
} from "lucide-react";
import { AvatarBadge } from "@/components/AvatarBadge";
import { CourseCard } from "@/components/CourseCard";
import { Footer } from "@/components/Footer";
import { Navbar } from "@/components/Navbar";
import { getCurrentUser } from "@/lib/auth";
import {
  buildCatalogHref,
  getCatalogCategories,
  getPublicTeachers,
  getPublishedCatalog,
  getSiteSettings,
} from "@/lib/catalog";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const [siteSettings, currentUser, categories, featuredCourses, teachers] =
    await Promise.all([
      getSiteSettings(),
      getCurrentUser(),
      getCatalogCategories(),
      getPublishedCatalog({ limit: 6 }),
      getPublicTeachers({ limit: 4 }),
    ]);

  const spotlightCourse = featuredCourses[0] ?? null;

  return (
    <div className="flex min-h-screen flex-col bg-slate-50 text-slate-900">
      <Navbar
        brandName={siteSettings.brandName}
        user={currentUser}
        activePath="/"
      />

      <main className="flex-1">
        {/* Asymmetric Split Hero on Calm Paper Surface */}
        <section className="border-b border-slate-900/10 bg-slate-50">
          <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 sm:py-16 lg:py-20">
            <div className="grid items-center gap-10 lg:grid-cols-12">
              <div className="lg:col-span-7">
                <p className="text-sm font-medium text-progress-700">
                  SD · SMP · SMA · Kuliah
                </p>

                <h1 className="mt-3 text-3xl font-semibold leading-[1.12] tracking-[-0.02em] text-slate-900 sm:text-4xl lg:text-5xl">
                  Belajar terarah dengan video, modul PDF, dan kuis pembahasan
                </h1>

                <p className="mt-4 max-w-xl text-base leading-relaxed text-slate-600 sm:text-lg">
                  {siteSettings.brandTagline}. Coba materi pembuka gratis
                  sebelum mendaftar, pantau progres tiap bab, dan belajar nyaman
                  dari HP maupun laptop.
                </p>

                <form
                  action="/kelas"
                  method="GET"
                  role="search"
                  className="mt-7 flex flex-col gap-2 sm:max-w-lg sm:flex-row sm:items-center"
                >
                  <div className="flex flex-1 items-center gap-2.5 rounded-xl border border-slate-900/15 bg-white px-3.5 py-1 transition-colors focus-within:border-brand-600 focus-within:ring-2 focus-within:ring-brand-500/20">
                    <Search
                      className="h-4 w-4 shrink-0 text-slate-400"
                      strokeWidth={1.75}
                      aria-hidden="true"
                    />
                    <input
                      type="search"
                      name="q"
                      aria-label="Cari kelas, topik, atau pengajar"
                      placeholder="Cari kelas atau topik belajar"
                      className="w-full bg-transparent py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none"
                    />
                  </div>
                  <button
                    type="submit"
                    className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-cta-600 px-5 text-sm font-medium text-white transition-colors hover:bg-cta-700"
                  >
                    <span>Cari kelas</span>
                    <ArrowRight className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                  </button>
                </form>

                <div className="mt-5 flex flex-wrap items-center gap-5 text-sm">
                  <Link
                    href="/kelas"
                    className="inline-flex items-center gap-1.5 font-medium text-brand-700 underline decoration-brand-300 underline-offset-4 transition-colors hover:text-brand-800"
                  >
                    <BookOpen className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                    <span>Jelajahi semua kelas</span>
                  </Link>
                  <Link
                    href="/kelas?harga=preview"
                    className="inline-flex items-center gap-1.5 font-medium text-slate-600 transition-colors hover:text-slate-900"
                  >
                    <PlayCircle className="h-4 w-4 text-progress-600" strokeWidth={1.75} aria-hidden="true" />
                    <span>Coba preview gratis</span>
                  </Link>
                </div>
              </div>

              {/* Signature Moment: Live Classroom Preview Card */}
              <div className="lg:col-span-5">
                <div className="rounded-2xl border border-slate-900/10 bg-white p-5 shadow-[0_8px_24px_rgba(15,23,42,0.06)]">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="truncate font-medium text-slate-900">
                      {spotlightCourse
                        ? spotlightCourse.title
                        : "Ruang belajar terstruktur"}
                    </span>
                    <span className="shrink-0 font-medium tabular-nums text-progress-700">
                      65% selesai
                    </span>
                  </div>

                  <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
                    <div
                      className="h-full rounded-full bg-progress-600"
                      style={{ width: "65%" }}
                    />
                  </div>

                  <Link
                    href={
                      spotlightCourse ? `/kelas/${spotlightCourse.slug}` : "/kelas"
                    }
                    className="group mt-4 flex items-center justify-between gap-4 rounded-xl bg-slate-900 p-4 text-white transition-colors hover:bg-slate-800"
                  >
                    <div className="min-w-0">
                      <p className="text-xs text-slate-400">
                        {spotlightCourse
                          ? `Jenjang ${spotlightCourse.category.name} · Video materi`
                          : "Bab 1 · Video materi"}
                      </p>
                      <p className="mt-1 truncate text-sm font-medium text-white">
                        {spotlightCourse
                          ? `Bersama ${spotlightCourse.teacher.name}`
                          : "Preview gratis & cuplikan 15 detik"}
                      </p>
                    </div>
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-cta-600 text-white transition-colors group-hover:bg-cta-500">
                      <PlayCircle className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
                    </span>
                  </Link>

                  <div className="mt-3 space-y-2 text-xs">
                    <div className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2.5">
                      <span className="inline-flex items-center gap-2 text-slate-700">
                        <CheckCircle2
                          className="h-4 w-4 text-progress-600"
                          strokeWidth={1.75}
                          aria-hidden="true"
                        />
                        <span>Materi pembuka &amp; modul PDF</span>
                      </span>
                      <span className="font-medium text-progress-700">
                        Preview gratis
                      </span>
                    </div>
                    <div className="flex items-center justify-between rounded-lg border border-brand-200 bg-brand-50/70 px-3 py-2.5">
                      <span className="inline-flex items-center gap-2 font-medium text-brand-800">
                        <FileText
                          className="h-4 w-4 text-brand-600"
                          strokeWidth={1.75}
                          aria-hidden="true"
                        />
                        <span>Kuis pilihan ganda &amp; pembahasan</span>
                      </span>
                      <span className="tabular-nums text-brand-700">
                        Skor otomatis
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Category Filter Bar */}
        <section
          aria-label="Filter jenjang kelas"
          className="border-b border-slate-900/10 bg-white"
        >
          <div className="mx-auto flex max-w-6xl items-center gap-2 overflow-x-auto px-4 py-3.5 sm:px-6">
            <Link
              href="/kelas"
              className="shrink-0 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-medium text-white transition-colors hover:bg-slate-800"
            >
              Semua kelas
            </Link>

            {categories.map((cat) => (
              <Link
                key={cat.id}
                href={buildCatalogHref({ categorySlug: cat.slug })}
                className="shrink-0 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 transition-colors hover:border-brand-300 hover:bg-brand-50 hover:text-brand-700"
              >
                <span>{cat.name}</span>
                {cat.publishedCourseCount > 0 ? (
                  <span className="ml-1.5 tabular-nums text-slate-400">
                    {cat.publishedCourseCount}
                  </span>
                ) : null}
              </Link>
            ))}

            <Link
              href={buildCatalogHref({ priceType: "preview" })}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-progress-200 bg-progress-50 px-3.5 py-2 text-xs font-medium text-progress-700 transition-colors hover:bg-progress-100"
            >
              <PlayCircle className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
              <span>Ada preview gratis</span>
            </Link>
          </div>
        </section>

        {/* Featured Courses */}
        <section className="mx-auto max-w-6xl px-4 pt-12 sm:px-6">
          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
            <div>
              <p className="text-xs font-medium text-brand-700">
                Katalog pilihan
              </p>
              <h2 className="mt-1 text-2xl font-semibold tracking-tight text-slate-900">
                Kelas unggulan siap dipelajari
              </h2>
              <p className="mt-1 text-sm text-slate-600">
                Pilih jenjang dari SD hingga Kuliah, coba materi gratis, dan
                lanjutkan ke ruang belajar interaktif.
              </p>
            </div>
            <Link
              href="/kelas"
              className="inline-flex items-center gap-1.5 text-sm font-medium text-brand-700 transition-colors hover:text-brand-800"
            >
              <span>Lihat semua kelas</span>
              <ArrowRight className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
            </Link>
          </div>

          {featuredCourses.length > 0 ? (
            <div className="mt-6 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {featuredCourses.map((course) => (
                <CourseCard key={course.id} course={course} />
              ))}
            </div>
          ) : (
            <div className="mt-6 rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center">
              <GraduationCap
                className="mx-auto h-9 w-9 text-slate-400"
                strokeWidth={1.5}
                aria-hidden="true"
              />
              <h3 className="mt-3 text-base font-semibold text-slate-900">
                Kelas sedang disiapkan
              </h3>
              <p className="mt-1 text-sm text-slate-600">
                Belum ada kelas terbit saat ini. Cek kembali beberapa saat lagi.
              </p>
            </div>
          )}
        </section>

        {/* Featured Teachers Strip */}
        <section className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
          <div className="rounded-2xl border border-slate-900/10 bg-white p-6 sm:p-8">
            <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
              <div>
                <p className="inline-flex items-center gap-1.5 text-xs font-medium text-progress-700">
                  <Users className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                  <span>Tim pengajar</span>
                </p>
                <h2 className="mt-1 text-2xl font-semibold tracking-tight text-slate-900">
                  Belajar langsung bersama pengajar berpengalaman
                </h2>
              </div>
              <Link
                href="/pengajar-kami"
                className="inline-flex items-center gap-1.5 text-sm font-medium text-brand-700 transition-colors hover:text-brand-800"
              >
                <span>Semua pengajar</span>
                <ArrowRight className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
              </Link>
            </div>

            {teachers.length > 0 ? (
              <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {teachers.map((teacher) => (
                  <Link
                    key={teacher.id}
                    href={`/pengajar/${teacher.id}`}
                    className="group flex flex-col rounded-xl border border-slate-200 bg-slate-50/50 p-4 transition-colors hover:border-brand-300 hover:bg-white"
                  >
                    <div className="flex items-center gap-3">
                      <AvatarBadge
                        name={teacher.name}
                        avatarUrl={teacher.avatarUrl}
                        size="md"
                      />
                      <div className="min-w-0">
                        <h3 className="truncate text-sm font-semibold text-slate-900 transition-colors group-hover:text-brand-700">
                          {teacher.name}
                        </h3>
                        <p className="truncate text-xs text-slate-500">
                          {teacher.teacherTitle || "Pengajar"}
                        </p>
                      </div>
                    </div>

                    <p className="mt-3 line-clamp-2 flex-1 text-xs leading-relaxed text-slate-600">
                      {teacher.teacherBio ||
                        "Membimbing materi terstruktur sesuai jenjang belajar Anda."}
                    </p>

                    <div className="mt-3 flex items-center justify-between border-t border-slate-200/70 pt-2.5 text-xs text-slate-500">
                      <span className="tabular-nums">
                        {teacher.publishedCourseCount} kelas terbit
                      </span>
                      <span className="font-medium text-brand-700">
                        Profil →
                      </span>
                    </div>
                  </Link>
                ))}
              </div>
            ) : (
              <p className="mt-4 text-sm text-slate-600">
                Daftar pengajar akan muncul di sini setelah akun pengajar
                aktif.
              </p>
            )}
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
