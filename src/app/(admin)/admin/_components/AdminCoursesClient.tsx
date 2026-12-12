"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { CourseStatus } from "@prisma/client";
import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  ExternalLink,
  Eye,
  EyeOff,
  Loader2,
  Plus,
  Search,
  Trash2,
  X,
} from "lucide-react";
import type {
  AdminCourseListItem,
  AdminTeacherSelectOption,
} from "@/lib/admin-service";
import { formatRupiah } from "@/lib/catalog";
import {
  AdminCourseForm,
  type AdminCourseCategoryOption,
} from "./AdminCourseForm";

interface AdminCoursesClientProps {
  initialCourses: AdminCourseListItem[];
  categories: AdminCourseCategoryOption[];
  teachers: AdminTeacherSelectOption[];
}

async function parseJsonSafely<T>(response: Response): Promise<T | null> {
  try {
    return (await response.json()) as T;
  } catch {
    return null;
  }
}

export function AdminCoursesClient({
  initialCourses,
  categories,
  teachers,
}: AdminCoursesClientProps) {
  const router = useRouter();
  const [courses, setCourses] = useState<AdminCourseListItem[]>(initialCourses);
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<"ALL" | CourseStatus>("ALL");
  const [categoryFilter, setCategoryFilter] = useState<string>("ALL");

  const [showCreateForm, setShowCreateForm] = useState(false);
  const [busyCourseId, setBusyCourseId] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] =
    useState<AdminCourseListItem | null>(null);
  const [deleting, setDeleting] = useState(false);

  const [banner, setBanner] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  const filteredCourses = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return courses.filter((course) => {
      if (statusFilter !== "ALL" && course.status !== statusFilter) {
        return false;
      }
      if (categoryFilter !== "ALL" && course.categoryId !== categoryFilter) {
        return false;
      }
      if (!q) {
        return true;
      }
      return (
        course.title.toLowerCase().includes(q) ||
        course.summary.toLowerCase().includes(q) ||
        course.teacher.name.toLowerCase().includes(q)
      );
    });
  }, [courses, searchQuery, statusFilter, categoryFilter]);

  async function refreshCoursesFromServer() {
    const response = await fetch("/api/admin/courses", { cache: "no-store" });
    if (response.ok) {
      const payload = await parseJsonSafely<{ courses: AdminCourseListItem[] }>(
        response,
      );
      if (payload?.courses) {
        setCourses(payload.courses);
      }
    }
    router.refresh();
  }

  async function handleToggleStatus(course: AdminCourseListItem) {
    if (busyCourseId) {
      return;
    }
    const nextStatus: CourseStatus =
      course.status === "PUBLISHED" ? "DRAFT" : "PUBLISHED";

    setBusyCourseId(course.id);
    setBanner(null);
    try {
      const response = await fetch(`/api/admin/courses/${course.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: nextStatus }),
      });
      const payload = await parseJsonSafely<{ error?: string }>(response);
      if (!response.ok) {
        setBanner({
          type: "error",
          message: payload?.error || "Gagal mengubah status publikasi kelas.",
        });
        return;
      }
      setBanner({
        type: "success",
        message: `Status kelas "${course.title}" diubah menjadi ${nextStatus === "PUBLISHED" ? "Terbit" : "Draft"}.`,
      });
      await refreshCoursesFromServer();
    } catch {
      setBanner({
        type: "error",
        message: "Terjadi gangguan jaringan saat mengubah status kelas.",
      });
    } finally {
      setBusyCourseId(null);
    }
  }

  async function handleReassignTeacher(
    course: AdminCourseListItem,
    nextTeacherId: string,
  ) {
    if (!nextTeacherId || nextTeacherId === course.teacherId || busyCourseId) {
      return;
    }

    setBusyCourseId(course.id);
    setBanner(null);
    try {
      const response = await fetch(`/api/admin/courses/${course.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ teacherId: nextTeacherId }),
      });
      const payload = await parseJsonSafely<{ error?: string }>(response);
      if (!response.ok) {
        setBanner({
          type: "error",
          message: payload?.error || "Gagal mengalihkan pengajar kelas.",
        });
        return;
      }

      const assignedName =
        teachers.find((t) => t.id === nextTeacherId)?.name ?? "Pengajar baru";
      setBanner({
        type: "success",
        message: `Pengajar kelas "${course.title}" dialihkan ke ${assignedName}.`,
      });
      await refreshCoursesFromServer();
    } catch {
      setBanner({
        type: "error",
        message: "Terjadi gangguan jaringan saat mengalihkan pengajar.",
      });
    } finally {
      setBusyCourseId(null);
    }
  }

  async function handleDeleteConfirmed() {
    if (!confirmDelete || deleting) {
      return;
    }

    setDeleting(true);
    setBanner(null);
    const target = confirmDelete;
    try {
      const response = await fetch(`/api/admin/courses/${target.id}`, {
        method: "DELETE",
      });
      const payload = await parseJsonSafely<{ error?: string }>(response);
      if (!response.ok) {
        setBanner({
          type: "error",
          message: payload?.error || "Gagal menghapus kelas.",
        });
        return;
      }
      setConfirmDelete(null);
      setBanner({
        type: "success",
        message: `Kelas "${target.title}" dan seluruh file terkait berhasil dihapus.`,
      });
      await refreshCoursesFromServer();
    } catch {
      setBanner({
        type: "error",
        message: "Terjadi gangguan jaringan saat menghapus kelas.",
      });
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:flex-row sm:items-center">
        <div>
          <span className="inline-flex items-center rounded-full bg-brand-50 px-3 py-0.5 text-xs font-bold text-brand-700">
            Supervisi Semua Kelas
          </span>
          <h1 className="mt-2 text-2xl font-extrabold tracking-tight text-slate-900">
            Kelola Seluruh Kelas Pengajar
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Buat kelas atas nama pengajar, alihkan kepemilikan pengajar, ubah
            status Terbit/Draft, edit kurikulum, atau hapus kelas.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowCreateForm((prev) => !prev)}
          className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-brand-600 px-4 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-brand-700"
        >
          {showCreateForm ? (
            <X className="h-4 w-4" aria-hidden="true" />
          ) : (
            <Plus className="h-4 w-4" aria-hidden="true" />
          )}
          <span>{showCreateForm ? "Tutup Form" : "Buat Kelas Baru"}</span>
        </button>
      </div>

      {banner && (
        <div
          role={banner.type === "error" ? "alert" : "status"}
          className={`flex items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-sm font-medium ${
            banner.type === "error"
              ? "border-red-200 bg-red-50 text-red-700"
              : "border-success-100 bg-success-50 text-success-700"
          }`}
        >
          <span className="flex items-center gap-2">
            {banner.type === "success" && (
              <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
            )}
            <span>{banner.message}</span>
          </span>
          <button
            type="button"
            onClick={() => setBanner(null)}
            aria-label="Tutup pesan"
            className="rounded-lg p-1 hover:bg-black/5"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      )}

      {showCreateForm && (
        <section aria-label="Form buat kelas baru">
          <AdminCourseForm
            mode="create"
            categories={categories}
            teachers={teachers}
            onCancel={() => setShowCreateForm(false)}
            onCreated={(created) => {
              setShowCreateForm(false);
              router.push(`/admin/kelas/${created.id}`);
              router.refresh();
            }}
          />
        </section>
      )}

      {/* Search & Filters */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
          <div className="relative md:col-span-6">
            <Search
              className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari judul kelas atau nama pengajar..."
              aria-label="Cari kelas"
              className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-10 pr-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
            />
          </div>

          <div className="md:col-span-3">
            <select
              value={statusFilter}
              onChange={(e) =>
                setStatusFilter(e.target.value as "ALL" | CourseStatus)
              }
              aria-label="Filter status publikasi"
              className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
            >
              <option value="ALL">Semua Status ({courses.length})</option>
              <option value="PUBLISHED">Terbit (PUBLISHED)</option>
              <option value="DRAFT">Draft (DRAFT)</option>
            </select>
          </div>

          <div className="md:col-span-3">
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              aria-label="Filter kategori jenjang"
              className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
            >
              <option value="ALL">Semua Kategori</option>
              {categories.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Courses Table */}
        {filteredCourses.length === 0 ? (
          <div className="mt-6 rounded-2xl border border-dashed border-slate-300 bg-slate-50/70 p-10 text-center">
            <BookOpen
              className="mx-auto h-10 w-10 text-slate-400"
              aria-hidden="true"
            />
            <h3 className="mt-3 text-base font-bold text-slate-900">
              Tidak ada kelas yang ditemukan
            </h3>
            <p className="mt-1 text-sm text-slate-600">
              Ubah filter pencarian atau buat kelas baru di atas.
            </p>
          </div>
        ) : (
          <div className="mt-5 overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
              <thead className="bg-slate-50 text-xs font-bold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-4 py-3">Kelas &amp; Jenjang</th>
                  <th className="px-4 py-3">Pengajar</th>
                  <th className="px-4 py-3">Harga &amp; Kurikulum</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Aksi Supervisi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {filteredCourses.map((course) => {
                  const isBusy = busyCourseId === course.id;
                  return (
                    <tr
                      key={course.id}
                      className="align-top hover:bg-slate-50/60"
                    >
                      <td className="px-4 py-3.5">
                        <div className="flex items-start gap-3">
                          <div className="h-12 w-20 shrink-0 overflow-hidden rounded-lg bg-slate-100">
                            {course.thumbnailUrl ? (
                              <img
                                src={course.thumbnailUrl}
                                alt={course.title}
                                className="h-full w-full object-cover"
                              />
                            ) : (
                              <div className="flex h-full items-center justify-center bg-brand-50 text-[10px] font-bold text-brand-700">
                                {course.category.name}
                              </div>
                            )}
                          </div>
                          <div className="min-w-0">
                            <p className="font-bold text-slate-900">
                              {course.title}
                            </p>
                            <span className="mt-1 inline-block rounded-full bg-brand-50 px-2 py-0.5 text-[11px] font-bold text-brand-700">
                              {course.category.name}
                            </span>
                          </div>
                        </div>
                      </td>

                      <td className="px-4 py-3.5">
                        <select
                          aria-label={`Ubah pengajar untuk ${course.title}`}
                          value={course.teacherId}
                          disabled={isBusy}
                          onChange={(e) =>
                            handleReassignTeacher(course, e.target.value)
                          }
                          className="max-w-[200px] rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800 focus:border-brand-500 focus:outline-none disabled:opacity-60"
                        >
                          {!teachers.some((t) => t.id === course.teacherId) && (
                            <option value={course.teacherId}>
                              {course.teacher.name} (Nonaktif)
                            </option>
                          )}
                          {teachers.map((teacher) => (
                            <option key={teacher.id} value={teacher.id}>
                              {teacher.name}
                            </option>
                          ))}
                        </select>
                        <p className="mt-1 text-[11px] text-slate-500">
                          {course.teacher.email}
                        </p>
                      </td>

                      <td className="px-4 py-3.5 text-xs text-slate-600">
                        <p className="font-extrabold text-slate-900">
                          {formatRupiah(course.price)}
                        </p>
                        <p className="mt-0.5">
                          {course.chapterCount} Bab • {course.lessonCount}{" "}
                          Materi
                        </p>
                        <p className="mt-0.5 font-semibold text-slate-700">
                          {course.activeStudentCount} Siswa Aktif
                          {course.pendingStudentCount > 0
                            ? ` • ${course.pendingStudentCount} Pending`
                            : ""}
                        </p>
                      </td>

                      <td className="px-4 py-3.5">
                        <span
                          className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-bold ${
                            course.status === "PUBLISHED"
                              ? "bg-success-100 text-success-700"
                              : "bg-amber-100 text-amber-800"
                          }`}
                        >
                          {course.status === "PUBLISHED" ? "Terbit" : "Draft"}
                        </span>
                      </td>

                      <td className="px-4 py-3.5 text-right">
                        <div className="flex flex-wrap justify-end gap-1.5">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleToggleStatus(course)}
                            title={
                              course.status === "PUBLISHED"
                                ? "Turunkan ke Draft"
                                : "Terbitkan ke Katalog"
                            }
                            className="inline-flex items-center gap-1 rounded-xl border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-bold text-slate-700 transition hover:bg-slate-100 disabled:opacity-60"
                          >
                            {isBusy ? (
                              <Loader2
                                className="h-3.5 w-3.5 animate-spin"
                                aria-hidden="true"
                              />
                            ) : course.status === "PUBLISHED" ? (
                              <EyeOff
                                className="h-3.5 w-3.5"
                                aria-hidden="true"
                              />
                            ) : (
                              <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                            )}
                            <span>
                              {course.status === "PUBLISHED"
                                ? "Set Draft"
                                : "Terbitkan"}
                            </span>
                          </button>

                          <Link
                            href={`/admin/kelas/${course.id}`}
                            className="inline-flex items-center gap-1 rounded-xl bg-brand-600 px-3 py-1.5 text-xs font-bold text-white transition hover:bg-brand-700"
                          >
                            <span>Edit &amp; Kurikulum</span>
                            <ArrowRight
                              className="h-3.5 w-3.5"
                              aria-hidden="true"
                            />
                          </Link>

                          {course.status === "PUBLISHED" && (
                            <Link
                              href={`/kelas/${course.slug}`}
                              aria-label={`Lihat ${course.title} di katalog`}
                              className="inline-flex items-center justify-center rounded-xl border border-slate-200 bg-white p-1.5 text-slate-600 transition hover:bg-slate-100"
                            >
                              <ExternalLink
                                className="h-3.5 w-3.5"
                                aria-hidden="true"
                              />
                            </Link>
                          )}

                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => setConfirmDelete(course)}
                            aria-label={`Hapus kelas ${course.title}`}
                            className="inline-flex items-center gap-1 rounded-xl border border-red-200 bg-red-50 px-2.5 py-1.5 text-xs font-bold text-red-700 transition hover:bg-red-600 hover:text-white disabled:opacity-60"
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Hapus</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Delete Confirmation Dialog */}
      {confirmDelete && (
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
                  Hapus Kelas &ldquo;{confirmDelete.title}&rdquo;?
                </h3>
                <p className="mt-2 text-sm text-slate-600">
                  Semua bab, materi, soal kuis, thumbnail, dan lampiran PDF
                  pada kelas ini akan dihapus permanen.
                </p>
                <div className="mt-3 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs font-semibold text-amber-900">
                  Siswa aktif terdampak:{" "}
                  <strong>{confirmDelete.activeStudentCount} siswa aktif</strong>
                  .
                </div>
              </div>
            </div>

            <div className="mt-6 flex justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setConfirmDelete(null)}
                disabled={deleting}
                className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleDeleteConfirmed}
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
