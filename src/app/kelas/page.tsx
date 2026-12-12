import type { Metadata } from "next";
import Link from "next/link";
import { RotateCcw, Search, SlidersHorizontal, Sparkles } from "lucide-react";
import { CourseCard } from "@/components/CourseCard";
import { Footer } from "@/components/Footer";
import { Navbar } from "@/components/Navbar";
import { getCurrentUser } from "@/lib/auth";
import {
  buildCatalogHref,
  getCatalogCategories,
  getPublishedCatalog,
  getSiteSettings,
  normalizeCatalogPriceType,
  type CatalogPriceType,
} from "@/lib/catalog";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Katalog Kelas",
  description:
    "Cari dan saring kelas online dari jenjang SD, SMP, SMA, hingga Kuliah beserta materi Preview Gratis.",
};

interface KelasPageProps {
  searchParams: Promise<{
    q?: string;
    kategori?: string;
    category?: string;
    harga?: string;
    priceType?: string;
  }>;
}

const PRICE_OPTIONS: Array<{ value: CatalogPriceType; label: string }> = [
  { value: "all", label: "Semua" },
  { value: "free", label: "Gratis" },
  { value: "paid", label: "Berbayar" },
  { value: "preview", label: "Ada Preview Gratis" },
];

export default async function KelasCatalogPage({
  searchParams,
}: KelasPageProps) {
  const params = await searchParams;
  const q = (params.q ?? "").trim();
  const categorySlug = (params.kategori ?? params.category ?? "").trim();
  const priceType = normalizeCatalogPriceType(params.harga ?? params.priceType);

  const [siteSettings, currentUser, categories, courses] = await Promise.all([
    getSiteSettings(),
    getCurrentUser(),
    getCatalogCategories(),
    getPublishedCatalog({ q, categorySlug, priceType }),
  ]);

  const hasActiveFilter = Boolean(
    q || (categorySlug && categorySlug !== "all") || priceType !== "all",
  );

  return (
    <div className="flex min-h-screen flex-col bg-slate-50">
      <Navbar
        brandName={siteSettings.brandName}
        user={currentUser}
        activePath="/kelas"
      />

      <main className="flex-1">
        <section className="bg-gradient-to-r from-brand-700 via-brand-600 to-cyan-500 text-white">
          <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
            <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">
              Katalog Kelas {siteSettings.brandName}
            </h1>
            <p className="mt-1.5 max-w-2xl text-sm text-brand-50 sm:text-base">
              Temukan kelas terstruktur sesuai jenjang belajar Anda, mulai dari
              kelas gratis hingga kelas intensif lengkap.
            </p>

            <form
              action="/kelas"
              method="GET"
              role="search"
              className="mt-6 flex flex-col gap-2.5 rounded-2xl bg-white p-2 shadow-lg sm:flex-row sm:items-center"
            >
              {categorySlug && categorySlug !== "all" && (
                <input type="hidden" name="kategori" value={categorySlug} />
              )}
              {priceType !== "all" && (
                <input type="hidden" name="harga" value={priceType} />
              )}

              <div className="flex flex-1 items-center gap-2.5 px-3">
                <Search
                  className="h-5 w-5 shrink-0 text-slate-400"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  name="q"
                  defaultValue={q}
                  aria-label="Cari judul kelas, topik, atau nama pengajar"
                  placeholder="Cari judul kelas, topik, atau nama pengajar..."
                  className="w-full bg-transparent py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none"
                />
              </div>

              <button
                type="submit"
                className="rounded-xl bg-accent-500 px-6 py-2.5 text-sm font-bold text-slate-950 transition hover:bg-accent-400"
              >
                Cari
              </button>
            </form>
          </div>
        </section>

        <section className="border-b border-slate-200 bg-white">
          <div className="mx-auto max-w-6xl space-y-3 px-4 py-4 sm:px-6">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 text-xs font-bold uppercase tracking-wider text-slate-500">
                <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Jenjang:</span>
              </span>

              <Link
                href={buildCatalogHref({ q, categorySlug: "all", priceType })}
                className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                  !categorySlug || categorySlug === "all"
                    ? "bg-brand-600 text-white shadow-sm"
                    : "border border-slate-200 bg-slate-50 text-slate-700 hover:border-brand-300 hover:bg-brand-50 hover:text-brand-700"
                }`}
              >
                Semua
              </Link>

              {categories.map((cat) => {
                const active = categorySlug === cat.slug;
                return (
                  <Link
                    key={cat.id}
                    href={buildCatalogHref({
                      q,
                      categorySlug: cat.slug,
                      priceType,
                    })}
                    className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                      active
                        ? "bg-brand-600 text-white shadow-sm"
                        : "border border-slate-200 bg-slate-50 text-slate-700 hover:border-brand-300 hover:bg-brand-50 hover:text-brand-700"
                    }`}
                  >
                    {cat.name}
                  </Link>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Akses:
                </span>
                {PRICE_OPTIONS.map((option) => {
                  const active = priceType === option.value;
                  const isPreview = option.value === "preview";
                  return (
                    <Link
                      key={option.value}
                      href={buildCatalogHref({
                        q,
                        categorySlug,
                        priceType: option.value,
                      })}
                      className={`inline-flex items-center gap-1 rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                        active
                          ? isPreview
                            ? "bg-accent-500 text-slate-950 shadow-sm"
                            : "bg-brand-600 text-white shadow-sm"
                          : isPreview
                            ? "border border-accent-200 bg-accent-50 text-accent-700 hover:bg-accent-100"
                            : "border border-slate-200 bg-slate-50 text-slate-700 hover:border-brand-300 hover:bg-brand-50 hover:text-brand-700"
                      }`}
                    >
                      {isPreview && (
                        <Sparkles className="h-3 w-3" aria-hidden="true" />
                      )}
                      <span>{option.label}</span>
                    </Link>
                  );
                })}
              </div>

              {hasActiveFilter && (
                <Link
                  href="/kelas"
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-brand-600 transition hover:text-brand-700"
                >
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Reset Filter</span>
                </Link>
              )}
            </div>
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-4 pt-8 sm:px-6">
          <div className="flex items-center justify-between gap-3">
            <p className="text-sm text-slate-600">
              Menampilkan{" "}
              <span className="font-bold text-slate-900">
                {courses.length}
              </span>{" "}
              kelas
              {q ? (
                <>
                  {" "}
                  untuk kata kunci{" "}
                  <span className="font-semibold text-brand-700">
                    &ldquo;{q}&rdquo;
                  </span>
                </>
              ) : null}
            </p>
          </div>

          {courses.length > 0 ? (
            <div className="mt-6 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {courses.map((course) => (
                <CourseCard key={course.id} course={course} />
              ))}
            </div>
          ) : (
            <div className="mt-8 rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center shadow-sm">
              <Search
                className="mx-auto h-10 w-10 text-slate-400"
                aria-hidden="true"
              />
              <h2 className="mt-3 text-lg font-bold text-slate-900">
                Belum ada kelas yang cocok
              </h2>
              <p className="mx-auto mt-1 max-w-md text-sm text-slate-600">
                Coba ubah kata kunci pencarian atau atur ulang filter jenjang
                dan akses kelas untuk melihat lebih banyak pilihan.
              </p>
              <Link
                href="/kelas"
                className="mt-5 inline-flex items-center gap-2 rounded-xl bg-brand-600 px-5 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-brand-700"
              >
                <RotateCcw className="h-4 w-4" aria-hidden="true" />
                <span>Tampilkan Semua Kelas</span>
              </Link>
            </div>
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
