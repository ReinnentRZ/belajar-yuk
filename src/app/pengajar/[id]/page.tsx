import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, BookOpen, GraduationCap } from "lucide-react";
import { AvatarBadge } from "@/components/AvatarBadge";
import { CourseCard } from "@/components/CourseCard";
import { Footer } from "@/components/Footer";
import { Navbar } from "@/components/Navbar";
import { getCurrentUser } from "@/lib/auth";
import { getPublicTeacherProfile, getSiteSettings } from "@/lib/catalog";

export const dynamic = "force-dynamic";

interface TeacherProfilePageProps {
  params: Promise<{ id: string }>;
}

export async function generateMetadata({
  params,
}: TeacherProfilePageProps): Promise<Metadata> {
  const { id } = await params;
  const profile = await getPublicTeacherProfile(id);
  if (!profile) {
    return { title: "Pengajar Tidak Ditemukan" };
  }

  return {
    title: `${profile.name} — Profil Pengajar`,
    description:
      profile.teacherBio ||
      `Profil dan daftar kelas oleh ${profile.name}.`,
  };
}

export default async function TeacherProfilePage({
  params,
}: TeacherProfilePageProps) {
  const { id } = await params;
  const [siteSettings, currentUser, profile] = await Promise.all([
    getSiteSettings(),
    getCurrentUser(),
    getPublicTeacherProfile(id),
  ]);

  if (!profile) {
    notFound();
  }

  return (
    <div className="flex min-h-screen flex-col bg-slate-50">
      <Navbar
        brandName={siteSettings.brandName}
        user={currentUser}
        activePath="/pengajar-kami"
      />

      <main className="flex-1">
        <section className="bg-gradient-to-br from-brand-700 via-brand-600 to-cyan-500 text-white">
          <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
            <Link
              href="/pengajar-kami"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-brand-100 transition hover:text-white"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Kembali ke Daftar Pengajar</span>
            </Link>

            <div className="mt-5 flex flex-col items-start gap-5 sm:flex-row sm:items-center">
              <AvatarBadge
                name={profile.name}
                avatarUrl={profile.avatarUrl}
                size="lg"
              />

              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2.5">
                  <h1 className="text-2xl font-extrabold tracking-tight text-white sm:text-3xl">
                    {profile.name}
                  </h1>
                  <span className="inline-flex items-center gap-1 rounded-full bg-accent-400 px-3 py-1 text-xs font-bold text-slate-950">
                    <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{profile.publishedCourseCount} Kelas Terbit</span>
                  </span>
                </div>

                <p className="mt-1 text-sm font-semibold text-accent-200 sm:text-base">
                  {profile.teacherTitle || "Pengajar"}
                </p>

                <p className="mt-3 max-w-3xl whitespace-pre-line text-sm leading-relaxed text-brand-50">
                  {profile.teacherBio ||
                    "Membimbing siswa memahami konsep inti dan praktik soal secara bertahap."}
                </p>
              </div>
            </div>
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-4 pt-10 sm:px-6">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-xl font-extrabold tracking-tight text-slate-900">
              Kelas yang Diampu oleh {profile.name}
            </h2>
            <Link
              href="/kelas"
              className="text-sm font-bold text-brand-600 transition hover:text-brand-700"
            >
              Lihat Semua Kelas →
            </Link>
          </div>

          {profile.courses.length > 0 ? (
            <div className="mt-6 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {profile.courses.map((course) => (
                <CourseCard key={course.id} course={course} />
              ))}
            </div>
          ) : (
            <div className="mt-6 rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center">
              <GraduationCap
                className="mx-auto h-10 w-10 text-slate-400"
                aria-hidden="true"
              />
              <h3 className="mt-3 text-base font-bold text-slate-900">
                Belum ada kelas terbit
              </h3>
              <p className="mt-1 text-sm text-slate-600">
                Pengajar ini belum menerbitkan kelas di katalog publik.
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
