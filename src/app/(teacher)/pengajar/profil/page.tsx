import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ExternalLink } from "lucide-react";
import { ProfileForm } from "@/components/ProfileForm";
import { requirePageUser } from "@/lib/auth";
import { getMediaUrl } from "@/lib/catalog";
import { prisma } from "@/lib/db";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Profil Pengajar",
  description:
    "Perbarui foto profil, gelar pengajar, bio publik, dan keamanan password akun Anda.",
};

export default async function TeacherProfileSettingsPage() {
  const sessionUser = await requirePageUser(["TEACHER", "ADMIN"]);

  const user = await prisma.user.findUnique({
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
  });

  if (!user) {
    redirect("/masuk");
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:flex-row sm:items-center">
        <div>
          <span className="inline-flex items-center rounded-full bg-brand-50 px-3 py-0.5 text-xs font-bold text-brand-700">
            Profil Publik Pengajar
          </span>
          <h1 className="mt-2 text-2xl font-extrabold tracking-tight text-slate-900">
            Pengaturan Profil &amp; Akun
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Informasi nama, foto, gelar, dan bio singkat Anda tampil pada
            halaman direktori dan silabus kelas.
          </p>
        </div>

        <Link
          href={`/pengajar/${user.id}`}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-xs font-bold text-slate-700 transition hover:bg-slate-50"
        >
          <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Lihat Profil Publik</span>
        </Link>
      </div>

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
    </div>
  );
}
