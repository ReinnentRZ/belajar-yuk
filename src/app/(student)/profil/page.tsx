import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { Footer } from "@/components/Footer";
import { Navbar } from "@/components/Navbar";
import { ProfileForm } from "@/components/ProfileForm";
import { getDashboardPathForRole, requirePageUser } from "@/lib/auth";
import { getMediaUrl, getSiteSettings } from "@/lib/catalog";
import { prisma } from "@/lib/db";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Profil Saya",
  description: "Kelola nama tampilan, foto profil, dan keamanan password akun.",
};

export default async function ProfilePage() {
  const sessionUser = await requirePageUser();
  const [siteSettings, user] = await Promise.all([
    getSiteSettings(),
    prisma.user.findUnique({
      where: { id: sessionUser.id },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        avatarPath: true,
        teacherTitle: true,
        teacherBio: true,
        passwordHash: true,
      },
    }),
  ]);

  if (!user) {
    redirect("/masuk");
  }

  const dashboardPath = getDashboardPathForRole(user.role);

  return (
    <div className="flex min-h-screen flex-col bg-slate-50">
      <Navbar brandName={siteSettings.brandName} user={sessionUser} />

      <main className="flex-1">
        <section className="bg-gradient-to-br from-brand-800 via-brand-700 to-brand-600 text-white">
          <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
            <Link
              href={dashboardPath}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-brand-100 transition hover:text-white"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Kembali ke Dashboard</span>
            </Link>
            <h1 className="mt-3 text-2xl font-extrabold tracking-tight text-white sm:text-3xl">
              Pengaturan Profil &amp; Akun
            </h1>
            <p className="mt-1 text-sm text-brand-100">
              Ubah foto profil, nama lengkap, dan keamanan password akun Anda.
            </p>
          </div>
        </section>

        <section className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
          <ProfileForm
            initialProfile={{
              id: user.id,
              name: user.name,
              email: user.email,
              role: user.role,
              avatarUrl: getMediaUrl("avatars", user.avatarPath),
              teacherTitle: user.teacherTitle,
              teacherBio: user.teacherBio,
              hasPassword: Boolean(user.passwordHash),
            }}
          />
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
