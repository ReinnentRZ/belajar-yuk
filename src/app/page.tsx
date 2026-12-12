import Link from "next/link";
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  FileText,
  GraduationCap,
  PlayCircle,
  Search,
  Sparkles,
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

  return (
    <div className="flex min-h-screen flex-col bg-slate-50">
      <Navbar
        brandName={siteSettings.brandName}
        user={currentUser}
        activePath="/"
      />

      <main className="flex-1">
        {/* Hero Banner — Gaya Visual A (Ruangguru Modern) */}
        <section className="relative overflow-hidden bg-gradient-to-br from-brand-700 via-brand-600 to-cyan-500 text-white">
          <div className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-white/10 blur-2xl" />
          <div className="pointer-events-none absolute -bottom-24 -left-16 h-64 w-64 rounded-full bg-accent-400/20 blur-2xl" />

          <div className="relative mx-auto max-w-6xl px-4 py-12 sm:px-6 sm:py-16 lg:py-20">
            <div className="grid items-center gap-10 lg:grid-cols-12">
              <div className="lg:col-span-7">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3.5 py-1 text-xs font-bold tracking-wide text-accent-200 ring-1 ring-white/25 backdrop-blur-sm">
                  <Sparkles className="h-3.5 w-3.5 text-accent-300" aria-hidden="true" />
                  <span>{siteSettings.brandTagline}</span>
                </span>

                <h1 className="mt-4 text-3xl font-extrabold leading-tight tracking-tight text-white sm:text-4xl lg:text-5xl">
                  Belajar Jadi Seru &amp; Terarah dari SD hingga Kuliah
                </h1>

                <p className="mt-4 max-w-2xl text-base leading-relaxed text-brand-50 sm:text-lg">
                  Tonton materi video terstruktur, unduh modul PDF ringkas, dan
                  uji pemahaman dengan kuis interaktif ber-pembahasan langsung
                  dari HP maupun laptop.
                </p>

                <form
                  action="/kelas"
                  method="GET"
                  role="search"
                  className="mt-7 flex flex-col gap-2.5 rounded-2xl bg-white p-2 shadow-xl sm:flex-row sm:items-center"
                >
                  <div className="flex flex-1 items-center gap-2.5 px-3">
                    <Search
                      className="h-5 w-5 shrink-0 text-slate-400"
                      aria-hidden="true"
                    />
                    <input
                      type="search"
                      name="q"
                      aria-label="Cari kelas, topik, atau pengajar"
                      placeholder="Cari kelas, topik materi, atau nama pengajar..."
                      className="w-full bg-transparent py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none"
                    />
                  </div>
                  <button
                    type="submit"
                    className="inline-flex items-center justify-center gap-2 rounded-xl bg-accent-500 px-6 py-3 text-sm font-bold text-slate-950 shadow-sm transition hover:bg-accent-400"
                  >
                    <span>Cari Kelas</span>
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </button>
                </form>

                <div className="mt-6 flex flex-wrap items-center gap-3">
                  <Link
                    href="/kelas"
                    className="inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2.5 text-sm font-bold text-brand-700 shadow-sm transition hover:bg-brand-50"
                  >
                    <BookOpen className="h-4 w-4" aria-hidden="true" />
                    <span>Jelajahi Semua Kelas</span>
                  </Link>
                  <Link
                    href="/kelas?harga=preview"
                    className="inline-flex items-center gap-2 rounded-xl border border-white/30 bg-white/10 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-white/20"
                  >
                    <PlayCircle className="h-4 w-4 text-accent-300" aria-hidden="true" />
                    <span>Coba Preview Gratis</span>
                  </Link>
                </div>
              </div>

              <div className="lg:col-span-5">
                <div className="rounded-3xl border border-white/20 bg-white/10 p-5 backdrop-blur-md sm:p-6">
                  <p className="text-xs font-bold uppercase tracking-wider text-accent-200">
                    Kenapa Belajar di {siteSettings.brandName}?
                  </p>
                  <ul className="mt-4 space-y-3.5 text-sm text-white">
                    <li className="flex items-start gap-3 rounded-2xl bg-white/10 p-3">
                      <PlayCircle
                        className="mt-0.5 h-5 w-5 shrink-0 text-accent-300"
                        aria-hidden="true"
                      />
                      <div>
                        <p className="font-bold">
                          Preview Gratis &amp; Cuplikan Video 15 Detik
                        </p>
                        <p className="mt-0.5 text-xs text-brand-100">
                          Coba materi pembuka dan tonton cuplikan video sebelum
                          membuka akses penuh.
                        </p>
                      </div>
                    </li>
                    <li className="flex items-start gap-3 rounded-2xl bg-white/10 p-3">
                      <FileText
                        className="mt-0.5 h-5 w-5 shrink-0 text-accent-300"
                        aria-hidden="true"
                      />
                      <div>
                        <p className="font-bold">Modul PDF &amp; Ringkasan Teks</p>
                        <p className="mt-0.5 text-xs text-brand-100">
                          Bacaan terstruktur dan modul PDF yang mudah diunduh
                          untuk belajar ulang.
                        </p>
                      </div>
                    </li>
                    <li className="flex items-start gap-3 rounded-2xl bg-white/10 p-3">
                      <CheckCircle2
                        className="mt-0.5 h-5 w-5 shrink-0 text-accent-300"
                        aria-hidden="true"
                      />
                      <div>
                        <p className="font-bold">Kuis Interaktif &amp; Progress Bar</p>
                        <p className="mt-0.5 text-xs text-brand-100">
                          Latihan soal pilihan ganda lengkap dengan pembahasan
                          dan pelacak progres belajar.
                        </p>
                      </div>
                    </li>
                  </ul>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Category Chips */}
        <section
          aria-label="Filter jenjang kelas"
          className="border-b border-slate-200 bg-white"
        >
          <div className="mx-auto flex max-w-6xl items-center gap-2.5 overflow-x-auto px-4 py-4 sm:px-6">
            <Link
              href="/kelas"
              className="shrink-0 rounded-full bg-brand-600 px-4 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-brand-700"
            >
              Semua Kelas
            </Link>

            {categories.map((cat) => (
              <Link
                key={cat.id}
                href={buildCatalogHref({ categorySlug: cat.slug })}
                className="shrink-0 rounded-full border border-slate-200 bg-slate-50 px-4 py-2 text-xs font-semibold text-slate-700 transition hover:border-brand-300 hover:bg-brand-50 hover:text-brand-700"
              >
                {cat.name}
                {cat.publishedCourseCount > 0
                  ? ` (${cat.publishedCourseCount})`
                  : ""}
              </Link>
            ))}

            <Link
              href={buildCatalogHref({ priceType: "preview" })}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-accent-200 bg-accent-50 px-4 py-2 text-xs font-bold text-accent-700 transition hover:bg-accent-100"
            >
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Ada Preview Gratis</span>
            </Link>
          </div>
        </section>

        {/* Featured Courses */}
        <section className="mx-auto max-w-6xl px-4 pt-12 sm:px-6">
          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
            <div>
              <span className="text-xs font-bold uppercase tracking-wider text-brand-600">
                Katalog Pilihan
              </span>
              <h2 className="mt-1 text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
                Kelas Unggulan Siap Dipelajari
              </h2>
              <p className="mt-1 text-sm text-slate-600">
                Pilih jenjang dari SD hingga Kuliah, coba materi gratis, dan
                lanjutkan ke ruang belajar interaktif.
              </p>
            </div>
            <Link
              href="/kelas"
              className="inline-flex items-center gap-1.5 text-sm font-bold text-brand-600 transition hover:text-brand-700"
            >
              <span>Lihat Semua Kelas</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>

          {featuredCourses.length > 0 ? (
            <div className="mt-7 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {featuredCourses.map((course) => (
                <CourseCard key={course.id} course={course} />
              ))}
            </div>
          ) : (
            <div className="mt-7 rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center">
              <GraduationCap
                className="mx-auto h-10 w-10 text-brand-500"
                aria-hidden="true"
              />
              <h3 className="mt-3 text-base font-bold text-slate-900">
                Kelas sedang disiapkan
              </h3>
              <p className="mt-1 text-sm text-slate-600">
                Belum ada kelas terbit saat ini. Cek kembali beberapa saat lagi.
              </p>
            </div>
          )}
        </section>

        {/* Featured Teachers Strip */}
        <section className="mx-auto max-w-6xl px-4 pt-14 sm:px-6">
          <div className="rounded-3xl border border-brand-100 bg-gradient-to-br from-brand-50 via-white to-accent-50/40 p-6 sm:p-8">
            <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
              <div>
                <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-brand-700">
                  <Users className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Tim Pengajar</span>
                </span>
                <h2 className="mt-1 text-2xl font-extrabold tracking-tight text-slate-900">
                  Belajar Langsung Bersama Pengajar Berpengalaman
                </h2>
              </div>
              <Link
                href="/pengajar-kami"
                className="inline-flex items-center gap-1.5 text-sm font-bold text-brand-600 transition hover:text-brand-700"
              >
                <span>Semua Pengajar</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </div>

            {teachers.length > 0 ? (
              <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {teachers.map((teacher) => (
                  <Link
                    key={teacher.id}
                    href={`/pengajar/${teacher.id}`}
                    className="group flex flex-col rounded-2xl border border-slate-200 bg-white p-4 shadow-sm transition hover:-translate-y-0.5 hover:border-brand-300 hover:shadow-md"
                  >
                    <div className="flex items-center gap-3">
                      <AvatarBadge
                        name={teacher.name}
                        avatarUrl={teacher.avatarUrl}
                        size="md"
                      />
                      <div className="min-w-0">
                        <h3 className="truncate text-sm font-bold text-slate-900 group-hover:text-brand-700">
                          {teacher.name}
                        </h3>
                        <p className="truncate text-xs font-medium text-brand-600">
                          {teacher.teacherTitle || "Pengajar"}
                        </p>
                      </div>
                    </div>

                    <p className="mt-3 line-clamp-2 flex-1 text-xs leading-relaxed text-slate-600">
                      {teacher.teacherBio ||
                        "Membimbing materi terstruktur sesuai jenjang belajar Anda."}
                    </p>

                    <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-2.5 text-xs font-semibold text-slate-500">
                      <span>{teacher.publishedCourseCount} Kelas Terbit</span>
                      <span className="text-brand-600 group-hover:translate-x-0.5 transition">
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
