"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  BookOpen,
  ExternalLink,
  Loader2,
  Settings,
  Trash2,
  UserCheck,
  Users,
} from "lucide-react";
import { CurriculumEditor } from "@/components/CurriculumEditor";
import type { AdminTeacherSelectOption } from "@/lib/admin-service";
import { formatRupiah } from "@/lib/catalog";
import type { TeacherCourseEditorData } from "@/lib/teacher-service";
import {
  AdminCourseForm,
  type AdminCourseCategoryOption,
  type AdminEditableCourseInfo,
} from "./AdminCourseForm";

interface AdminCourseWorkspaceProps {
  initialData: TeacherCourseEditorData;
  categories: AdminCourseCategoryOption[];
  teachers: AdminTeacherSelectOption[];
}

type ActiveTab = "curriculum" | "info" | "students";

export function AdminCourseWorkspace({
  initialData,
  categories,
  teachers,
}: AdminCourseWorkspaceProps) {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<ActiveTab>("curriculum");
  const [chapters, setChapters] = useState(initialData.chapters);
  const [course, setCourse] = useState<AdminEditableCourseInfo>({
    id: initialData.course.id,
    title: initialData.course.title,
    slug: initialData.course.slug,
    summary: initialData.course.summary,
    description: initialData.course.description,
    thumbnailPath: initialData.course.thumbnailPath,
    thumbnailUrl: initialData.course.thumbnailUrl,
    price: initialData.course.price,
    status: initialData.course.status,
    categoryId: initialData.course.categoryId,
    teacherId: initialData.course.teacherId,
  });

  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const activeCategoryName =
    categories.find((cat) => cat.id === course.categoryId)?.name ??
    initialData.course.category.name;
  const activeTeacherName =
    teachers.find((t) => t.id === course.teacherId)?.name ??
    initialData.course.teacher.name;

  async function handleDeleteCourse() {
    if (deleting) {
      return;
    }

    setDeleting(true);
    setDeleteError(null);
    try {
      const response = await fetch(`/api/admin/courses/${course.id}`, {
        method: "DELETE",
      });

      if (!response.ok) {
        let message = "Gagal menghapus kelas.";
        try {
          const body = (await response.json()) as { error?: string };
          if (body.error) {
            message = body.error;
          }
        } catch {
          // ignore JSON parse failure
        }
        setDeleteError(message);
        return;
      }

      setDeleteDialogOpen(false);
      router.push("/admin/kelas");
      router.refresh();
    } catch {
      setDeleteError("Terjadi gangguan jaringan saat menghapus kelas.");
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <Link
          href="/admin/kelas"
          className="inline-flex items-center gap-1.5 text-xs font-bold text-brand-700 hover:underline"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Kembali ke Supervisi Kelas</span>
        </Link>

        <div className="mt-3 flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full bg-brand-50 px-2.5 py-0.5 text-xs font-bold text-brand-700">
                {activeCategoryName}
              </span>
              <span
                className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
                  course.status === "PUBLISHED"
                    ? "bg-success-100 text-success-700"
                    : "bg-amber-100 text-amber-800"
                }`}
              >
                {course.status === "PUBLISHED" ? "Terbit" : "Draft"}
              </span>
              <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-bold text-slate-700">
                {formatRupiah(course.price)}
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700">
                <UserCheck className="h-3 w-3" aria-hidden="true" />
                <span>Pengajar: {activeTeacherName}</span>
              </span>
            </div>

            <h1 className="mt-2.5 text-2xl font-extrabold tracking-tight text-slate-900">
              {course.title}
            </h1>
            <p className="mt-1 text-sm text-slate-600">{course.summary}</p>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2">
            {course.status === "PUBLISHED" && (
              <Link
                href={`/kelas/${course.slug}`}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 transition hover:bg-slate-50"
              >
                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Lihat Katalog</span>
              </Link>
            )}
            <Link
              href={`/belajar/${course.slug}`}
              className="inline-flex items-center gap-1.5 rounded-xl bg-brand-50 px-3.5 py-2 text-xs font-bold text-brand-700 transition hover:bg-brand-100"
            >
              <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Preview Ruang Belajar</span>
            </Link>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div
          role="tablist"
          aria-label="Menu supervisi kelas"
          className="mt-6 flex flex-wrap gap-2 border-t border-slate-100 pt-4"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "curriculum"}
            onClick={() => setActiveTab("curriculum")}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-bold transition ${
              activeTab === "curriculum"
                ? "bg-slate-900 text-white shadow-sm"
                : "bg-slate-100 text-slate-700 hover:bg-slate-200/70"
            }`}
          >
            <BookOpen className="h-4 w-4" aria-hidden="true" />
            <span>Kurikulum &amp; Materi</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "info"}
            onClick={() => setActiveTab("info")}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-bold transition ${
              activeTab === "info"
                ? "bg-slate-900 text-white shadow-sm"
                : "bg-slate-100 text-slate-700 hover:bg-slate-200/70"
            }`}
          >
            <Settings className="h-4 w-4" aria-hidden="true" />
            <span>Info, Pengajar &amp; Status</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "students"}
            onClick={() => setActiveTab("students")}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-bold transition ${
              activeTab === "students"
                ? "bg-slate-900 text-white shadow-sm"
                : "bg-slate-100 text-slate-700 hover:bg-slate-200/70"
            }`}
          >
            <Users className="h-4 w-4" aria-hidden="true" />
            <span>
              Siswa Aktif ({initialData.enrolledStudents.length})
            </span>
          </button>
        </div>
      </div>

      {activeTab === "curriculum" && (
        <CurriculumEditor
          courseId={course.id}
          coursePrice={course.price}
          initialChapters={chapters}
          onChaptersChange={setChapters}
        />
      )}

      {activeTab === "info" && (
        <div className="space-y-6">
          <AdminCourseForm
            mode="edit"
            categories={categories}
            teachers={teachers}
            initialCourse={course}
            onUpdated={setCourse}
          />

          <section className="rounded-2xl border border-red-200 bg-white p-6 shadow-sm">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="text-base font-extrabold text-red-700">
                  Hapus Kelas Permanen
                </h2>
                <p className="mt-1 text-sm text-slate-600">
                  Menghapus kelas akan menghapus seluruh bab, materi, soal
                  kuis, thumbnail, dan file PDF terkait. Saat ini ada{" "}
                  <strong className="text-slate-900">
                    {initialData.activeStudentCount} siswa aktif
                  </strong>{" "}
                  di kelas ini.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setDeleteError(null);
                  setDeleteDialogOpen(true);
                }}
                className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl border border-red-300 bg-red-50 px-4 py-2.5 text-sm font-bold text-red-700 transition hover:bg-red-600 hover:text-white"
              >
                <Trash2 className="h-4 w-4" aria-hidden="true" />
                <span>Hapus Kelas</span>
              </button>
            </div>
          </section>
        </div>
      )}

      {activeTab === "students" && (
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="flex flex-col gap-2 border-b border-slate-100 pb-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-base font-extrabold text-slate-900">
                Daftar Siswa Aktif di Kelas Ini
              </h2>
              <p className="text-xs text-slate-500">
                Untuk unlock manual atau mengunci akses siswa tertentu, buka
                menu{" "}
                <Link href="/admin" className="font-bold text-brand-700 hover:underline">
                  Unlock Akses
                </Link>
                .
              </p>
            </div>
            <span className="inline-flex items-center rounded-full bg-brand-50 px-3 py-1 text-xs font-bold text-brand-700">
              {initialData.enrolledStudents.length} Siswa Aktif
            </span>
          </div>

          {initialData.enrolledStudents.length === 0 ? (
            <div className="py-10 text-center text-sm text-slate-500">
              Belum ada siswa aktif yang terdaftar di kelas ini.
            </div>
          ) : (
            <div className="mt-4 overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
                <thead className="bg-slate-50 text-xs font-bold uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Nama Siswa</th>
                    <th className="px-4 py-3">Email</th>
                    <th className="px-4 py-3">Tanggal Aktif</th>
                    <th className="px-4 py-3">Progres Belajar</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 bg-white">
                  {initialData.enrolledStudents.map((student) => (
                    <tr key={student.id}>
                      <td className="whitespace-nowrap px-4 py-3 font-bold text-slate-900">
                        {student.name}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-slate-600">
                        {student.email}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-slate-600">
                        {student.approvedAt
                          ? new Intl.DateTimeFormat("id-ID", {
                              dateStyle: "medium",
                            }).format(new Date(student.approvedAt))
                          : "Aktif"}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex min-w-[140px] items-center gap-2.5">
                          <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-200">
                            <div
                              className="h-full rounded-full bg-brand-600"
                              style={{ width: `${student.progressPercent}%` }}
                            />
                          </div>
                          <span className="w-10 text-right text-xs font-bold text-slate-700">
                            {student.progressPercent}%
                          </span>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {deleteDialogOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label="Konfirmasi hapus kelas"
        >
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl">
            <div className="flex items-start gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-red-100 text-red-600">
                <AlertTriangle className="h-5 w-5" aria-hidden="true" />
              </span>
              <div>
                <h3 className="text-lg font-extrabold text-slate-900">
                  Hapus Kelas &ldquo;{course.title}&rdquo;?
                </h3>
                <p className="mt-2 text-sm text-slate-600">
                  Seluruh bab, materi, kuis, thumbnail, dan PDF akan dihapus
                  permanen.
                </p>
                <div className="mt-3 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs font-semibold text-amber-900">
                  Siswa aktif terdampak:{" "}
                  <strong>{initialData.activeStudentCount} siswa aktif</strong>.
                </div>
              </div>
            </div>

            {deleteError && (
              <div
                role="alert"
                className="mt-4 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700"
              >
                {deleteError}
              </div>
            )}

            <div className="mt-6 flex justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setDeleteDialogOpen(false)}
                disabled={deleting}
                className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleDeleteCourse}
                disabled={deleting}
                className="inline-flex items-center gap-2 rounded-xl bg-red-600 px-4 py-2 text-sm font-bold text-white hover:bg-red-700 disabled:opacity-60"
              >
                {deleting && (
                  <Loader2
                    className="h-4 w-4 animate-spin"
                    aria-hidden="true"
                  />
                )}
                <span>{deleting ? "Menghapus..." : "Ya, Hapus Kelas"}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
