import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, BookOpen, Users } from "lucide-react";
import { AvatarBadge } from "@/components/AvatarBadge";
import { Footer } from "@/components/Footer";
import { Navbar } from "@/components/Navbar";
import { getCurrentUser } from "@/lib/auth";
import { getPublicTeachers, getSiteSettings } from "@/lib/catalog";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Pengajar Kami",
  description:
    "Kenali profil pengajar dan praktisi yang menyusun kelas serta materi belajar terstruktur.",
};

export default async function PengajarKamiPage() {
  const [siteSettings, currentUser, teachers] = await Promise.all([
    getSiteSettings(),
    getCurrentUser(),
    getPublicTeachers(),
  ]);

  return (
    <div className="flex min-h-screen flex-col bg-slate-50">
      <Navbar
        brandName={siteSettings.brandName}
        user={currentUser}
        activePath="/pengajar-kami"
      />

      <main className="flex-1">
        <section className="bg-gradient-to-r from-brand-700 via-brand-600 to-cyan-500 text-white">
          <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-bold text-accent-200">
              <Users className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Direktori Pengajar</span>
            </span>
            <h1 className="mt-3 text-2xl font-extrabold tracking-tight sm:text-3xl">
              Pengajar Kami
            </h1>
            <p className="mt-1.5 max-w-2xl text-sm text-brand-50 sm:text-base">
              Kenali latar belakang pengajar dan temukan kelas terbit yang
              mereka ampu dari jenjang SD hingga Kuliah.
            </p>
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-4 pt-8 sm:px-6">
          {teachers.length > 0 ? (
            <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {teachers.map((teacher) => (
                <article
                  key={teacher.id}
                  className="group flex flex-col rounded-2xl border border-slate-200 bg-white p-6 shadow-sm transition hover:-translate-y-0.5 hover:border-brand-300 hover:shadow-md"
                >
                  <div className="flex items-center gap-4">
                    <AvatarBadge
                      name={teacher.name}
                      avatarUrl={teacher.avatarUrl}
                      size="md"
                    />
                    <div className="min-w-0">
                      <h2 className="truncate text-base font-bold text-slate-900 group-hover:text-brand-700">
                        {teacher.name}
                      </h2>
                      <p className="truncate text-xs font-semibold text-brand-600">
                        {teacher.teacherTitle || "Pengajar"}
                      </p>
                    </div>
                  </div>

                  <p className="mt-4 line-clamp-3 flex-1 text-sm leading-relaxed text-slate-600">
                    {teacher.teacherBio ||
                      "Pengajar aktif yang menyusun materi video, bacaan, modul PDF, dan latihan soal secara sistematis."}
                  </p>

                  <div className="mt-5 flex items-center justify-between border-t border-slate-100 pt-4">
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500">
                      <BookOpen
                        className="h-4 w-4 text-brand-500"
                        aria-hidden="true"
                      />
                      <span>{teacher.publishedCourseCount} Kelas Terbit</span>
                    </span>

                    <Link
                      href={`/pengajar/${teacher.id}`}
                      className="inline-flex items-center gap-1 rounded-xl bg-brand-50 px-3.5 py-2 text-xs font-bold text-brand-700 transition hover:bg-brand-600 hover:text-white"
                    >
                      <span>Lihat Profil</span>
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </Link>
                  </div>
                </article>
              ))}
            </div>
          ) : (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center">
              <Users
                className="mx-auto h-10 w-10 text-slate-400"
                aria-hidden="true"
              />
              <h2 className="mt-3 text-base font-bold text-slate-900">
                Belum ada pengajar terdaftar
              </h2>
              <p className="mt-1 text-sm text-slate-600">
                Profil pengajar akan tampil di halaman ini setelah akun pengajar
                dibuat.
              </p>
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
