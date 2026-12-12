import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { requirePageUser } from "@/lib/auth";
import { listCategoriesForSelect } from "@/lib/teacher-service";
import { CourseMetadataForm } from "../../_components/CourseMetadataForm";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Buat Kelas Baru",
  description: "Tambahkan kelas baru ke dashboard pengajar BelajarYuk.",
};

export default async function NewTeacherCoursePage() {
  await requirePageUser(["TEACHER", "ADMIN"]);
  const categories = await listCategoriesForSelect();

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <Link
          href="/pengajar"
          className="inline-flex items-center gap-1.5 text-xs font-bold text-brand-700 hover:underline"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Kembali ke Daftar Kelas</span>
        </Link>
        <h1 className="mt-2.5 text-2xl font-extrabold tracking-tight text-slate-900">
          Buat Kelas Baru
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Lengkapi informasi dasar kelas terlebih dahulu, lalu Anda dapat
          langsung menyusun bab, materi YouTube, modul PDF, dan kuis.
        </p>
      </div>

      <CourseMetadataForm mode="create" categories={categories} />
    </div>
  );
}
