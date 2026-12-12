"use client";

import { useEffect, useState, type ChangeEvent, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import type { CourseStatus } from "@prisma/client";
import {
  CheckCircle2,
  Image as ImageIcon,
  Loader2,
  Save,
  Trash2,
  Upload,
} from "lucide-react";
import type { AdminTeacherSelectOption } from "@/lib/admin-service";
import { formatRupiah } from "@/lib/catalog";
import { UPLOAD_LIMITS } from "@/lib/constants";

export interface AdminCourseCategoryOption {
  id: string;
  name: string;
  slug: string;
}

export interface AdminEditableCourseInfo {
  id: string;
  title: string;
  slug: string;
  summary: string;
  description: string;
  thumbnailPath: string | null;
  thumbnailUrl: string | null;
  price: number;
  status: CourseStatus;
  categoryId: string;
  teacherId: string;
}

interface AdminCourseFormProps {
  mode: "create" | "edit";
  categories: AdminCourseCategoryOption[];
  teachers: AdminTeacherSelectOption[];
  initialCourse?: AdminEditableCourseInfo;
  onCreated?: (course: AdminEditableCourseInfo) => void;
  onUpdated?: (course: AdminEditableCourseInfo) => void;
  onCancel?: () => void;
}

const ALLOWED_THUMB_MIMES = new Set([
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
]);

async function parseJsonSafely<T>(response: Response): Promise<T | null> {
  try {
    return (await response.json()) as T;
  } catch {
    return null;
  }
}

export function AdminCourseForm({
  mode,
  categories,
  teachers,
  initialCourse,
  onCreated,
  onUpdated,
  onCancel,
}: AdminCourseFormProps) {
  const router = useRouter();

  const [title, setTitle] = useState(initialCourse?.title ?? "");
  const [categoryId, setCategoryId] = useState(
    initialCourse?.categoryId ?? categories[0]?.id ?? "",
  );
  const [teacherId, setTeacherId] = useState(
    initialCourse?.teacherId ?? teachers[0]?.id ?? "",
  );
  const [priceInput, setPriceInput] = useState(
    initialCourse ? String(initialCourse.price) : "0",
  );
  const [status, setStatus] = useState<CourseStatus>(
    initialCourse?.status ?? "DRAFT",
  );
  const [summary, setSummary] = useState(initialCourse?.summary ?? "");
  const [description, setDescription] = useState(
    initialCourse?.description ?? "",
  );

  const [existingThumbnailUrl, setExistingThumbnailUrl] = useState<
    string | null
  >(initialCourse?.thumbnailUrl ?? null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewObjectUrl, setPreviewObjectUrl] = useState<string | null>(null);
  const [removeThumbnail, setRemoveThumbnail] = useState(false);

  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!selectedFile) {
      setPreviewObjectUrl(null);
      return;
    }
    const url = URL.createObjectURL(selectedFile);
    setPreviewObjectUrl(url);
    return () => {
      URL.revokeObjectURL(url);
    };
  }, [selectedFile]);

  const parsedPrice = Number(priceInput.trim() || "0");
  const isPriceValid =
    Number.isInteger(parsedPrice) &&
    parsedPrice >= 0 &&
    parsedPrice <= 100_000_000;

  const activeThumbnailPreview = previewObjectUrl
    ? previewObjectUrl
    : removeThumbnail
      ? null
      : existingThumbnailUrl;

  function handleThumbnailChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) {
      return;
    }

    setErrorMsg(null);
    if (!ALLOWED_THUMB_MIMES.has(file.type.toLowerCase())) {
      setErrorMsg("Format thumbnail harus JPG, PNG, atau WEBP.");
      return;
    }
    if (file.size === 0) {
      setErrorMsg("File thumbnail tidak boleh kosong.");
      return;
    }
    if (file.size > UPLOAD_LIMITS.thumbnail) {
      setErrorMsg("Ukuran thumbnail kelas maksimal 3 MB.");
      return;
    }

    setSelectedFile(file);
    setRemoveThumbnail(false);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) {
      return;
    }

    setErrorMsg(null);
    setSuccessMsg(null);

    const trimmedTitle = title.trim();
    const trimmedSummary = summary.trim();
    const trimmedDesc = description.trim();

    if (trimmedTitle.length < 3) {
      setErrorMsg("Judul kelas minimal 3 karakter.");
      return;
    }
    if (!categoryId) {
      setErrorMsg("Pilih kategori jenjang terlebih dahulu.");
      return;
    }
    if (!teacherId) {
      setErrorMsg("Pilih pengajar penanggung jawab kelas.");
      return;
    }
    if (!isPriceValid) {
      setErrorMsg("Harga kelas harus berupa bilangan bulat non-negatif.");
      return;
    }
    if (trimmedSummary.length < 10) {
      setErrorMsg("Ringkasan kelas minimal 10 karakter.");
      return;
    }
    if (trimmedDesc.length < 10) {
      setErrorMsg("Deskripsi lengkap kelas minimal 10 karakter.");
      return;
    }

    setBusy(true);
    try {
      const endpoint =
        mode === "create"
          ? "/api/admin/courses"
          : `/api/admin/courses/${initialCourse!.id}`;
      const method = mode === "create" ? "POST" : "PATCH";

      let response: Response;
      if (selectedFile) {
        const formData = new FormData();
        formData.append("title", trimmedTitle);
        formData.append("categoryId", categoryId);
        formData.append("teacherId", teacherId);
        formData.append("price", String(parsedPrice));
        formData.append("status", status);
        formData.append("summary", trimmedSummary);
        formData.append("description", trimmedDesc);
        formData.append("thumbnail", selectedFile);
        if (mode === "edit") {
          formData.append("removeThumbnail", String(removeThumbnail));
        }
        response = await fetch(endpoint, { method, body: formData });
      } else {
        response = await fetch(endpoint, {
          method,
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title: trimmedTitle,
            categoryId,
            teacherId,
            price: parsedPrice,
            status,
            summary: trimmedSummary,
            description: trimmedDesc,
            ...(mode === "edit" ? { removeThumbnail } : {}),
          }),
        });
      }

      const payload = await parseJsonSafely<{
        error?: string;
        course?: AdminEditableCourseInfo;
      }>(response);

      if (!response.ok || !payload?.course) {
        setErrorMsg(payload?.error || "Gagal menyimpan data kelas.");
        return;
      }

      if (mode === "create") {
        if (onCreated) {
          onCreated(payload.course);
        } else {
          router.push(`/admin/kelas/${payload.course.id}`);
        }
        router.refresh();
        return;
      }

      setSelectedFile(null);
      setRemoveThumbnail(false);
      setExistingThumbnailUrl(payload.course.thumbnailUrl);
      setSuccessMsg("Informasi kelas & pengajar berhasil diperbarui.");
      onUpdated?.(payload.course);
      router.refresh();
    } catch {
      setErrorMsg("Terjadi gangguan jaringan saat menyimpan kelas.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
    >
      <div className="space-y-5">
        {errorMsg && (
          <div
            role="alert"
            className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700"
          >
            {errorMsg}
          </div>
        )}

        {successMsg && (
          <div
            role="status"
            className="flex items-center gap-2 rounded-xl border border-success-100 bg-success-50 px-4 py-3 text-sm font-medium text-success-700"
          >
            <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{successMsg}</span>
          </div>
        )}

        <div className="grid gap-5 lg:grid-cols-3">
          <div className="space-y-4 lg:col-span-2">
            <div>
              <label
                htmlFor={`admin-course-title-${mode}`}
                className="mb-1.5 block text-sm font-semibold text-slate-700"
              >
                Judul Kelas
              </label>
              <input
                id={`admin-course-title-${mode}`}
                type="text"
                required
                minLength={3}
                maxLength={160}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Contoh: Persiapan UTBK Matematika Saintek"
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <div>
                <label
                  htmlFor={`admin-course-category-${mode}`}
                  className="mb-1.5 block text-sm font-semibold text-slate-700"
                >
                  Jenjang / Kategori
                </label>
                <select
                  id={`admin-course-category-${mode}`}
                  value={categoryId}
                  onChange={(e) => setCategoryId(e.target.value)}
                  required
                  className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
                >
                  {categories.length === 0 ? (
                    <option value="">Belum ada kategori</option>
                  ) : (
                    categories.map((cat) => (
                      <option key={cat.id} value={cat.id}>
                        {cat.name}
                      </option>
                    ))
                  )}
                </select>
              </div>

              <div>
                <label
                  htmlFor={`admin-course-teacher-${mode}`}
                  className="mb-1.5 block text-sm font-semibold text-slate-700"
                >
                  Pengajar Kelas
                </label>
                <select
                  id={`admin-course-teacher-${mode}`}
                  value={teacherId}
                  onChange={(e) => setTeacherId(e.target.value)}
                  required
                  className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
                >
                  {teachers.length === 0 ? (
                    <option value="">Tidak ada pengajar aktif</option>
                  ) : (
                    teachers.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name} ({t.role === "ADMIN" ? "Admin" : "Pengajar"})
                      </option>
                    ))
                  )}
                </select>
              </div>

              <div>
                <label
                  htmlFor={`admin-course-status-${mode}`}
                  className="mb-1.5 block text-sm font-semibold text-slate-700"
                >
                  Status Publikasi
                </label>
                <select
                  id={`admin-course-status-${mode}`}
                  value={status}
                  onChange={(e) => setStatus(e.target.value as CourseStatus)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
                >
                  <option value="DRAFT">Draft (Belum Tayang)</option>
                  <option value="PUBLISHED">Terbit (Tayang di Katalog)</option>
                </select>
              </div>
            </div>

            <div>
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <label
                  htmlFor={`admin-course-price-${mode}`}
                  className="text-sm font-semibold text-slate-700"
                >
                  Harga Kelas (IDR)
                </label>
                <button
                  type="button"
                  onClick={() => setPriceInput("0")}
                  className="text-xs font-bold text-brand-600 hover:underline"
                >
                  Set Gratis (Rp 0)
                </button>
              </div>
              <input
                id={`admin-course-price-${mode}`}
                type="number"
                min={0}
                max={100000000}
                step={1}
                value={priceInput}
                onChange={(e) => setPriceInput(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
              />
              <p className="mt-1 text-xs text-slate-500">
                Tampilan harga:{" "}
                <strong className="text-slate-800">
                  {isPriceValid ? formatRupiah(parsedPrice) : "Tidak valid"}
                </strong>
              </p>
            </div>

            <div>
              <label
                htmlFor={`admin-course-summary-${mode}`}
                className="mb-1.5 block text-sm font-semibold text-slate-700"
              >
                Ringkasan Singkat
              </label>
              <textarea
                id={`admin-course-summary-${mode}`}
                rows={2}
                required
                minLength={10}
                maxLength={500}
                value={summary}
                onChange={(e) => setSummary(e.target.value)}
                placeholder="Ringkasan singkat yang tampil di kartu katalog..."
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
              />
            </div>

            <div>
              <label
                htmlFor={`admin-course-description-${mode}`}
                className="mb-1.5 block text-sm font-semibold text-slate-700"
              >
                Deskripsi Lengkap Kelas
              </label>
              <textarea
                id={`admin-course-description-${mode}`}
                rows={4}
                required
                minLength={10}
                maxLength={10000}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Penjelasan lengkap target peserta dan materi kelas..."
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
              />
            </div>
          </div>

          <div className="space-y-3">
            <span className="block text-sm font-semibold text-slate-700">
              Thumbnail Kelas
            </span>
            <div className="overflow-hidden rounded-2xl border border-slate-200 bg-slate-50">
              <div className="aspect-video w-full bg-slate-100">
                {activeThumbnailPreview ? (
                  <img
                    src={activeThumbnailPreview}
                    alt="Preview thumbnail kelas"
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="flex h-full flex-col items-center justify-center gap-2 p-4 text-center text-slate-400">
                    <ImageIcon className="h-8 w-8" aria-hidden="true" />
                    <span className="text-xs font-medium">
                      Belum ada thumbnail
                    </span>
                  </div>
                )}
              </div>

              <div className="space-y-2.5 p-3.5">
                <p className="text-xs text-slate-500">
                  Format JPG, PNG, atau WEBP maksimal 3 MB.
                </p>

                <div className="flex flex-wrap gap-2">
                  <label
                    htmlFor={`admin-thumb-input-${mode}`}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-brand-200 bg-brand-50 px-3 py-2 text-xs font-bold text-brand-700 transition hover:bg-brand-100"
                  >
                    <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>
                      {activeThumbnailPreview
                        ? "Ganti Gambar"
                        : "Unggah Thumbnail"}
                    </span>
                  </label>
                  <input
                    id={`admin-thumb-input-${mode}`}
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={handleThumbnailChange}
                    className="sr-only"
                  />

                  {selectedFile && (
                    <button
                      type="button"
                      onClick={() => setSelectedFile(null)}
                      className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                    >
                      Batal Pilih
                    </button>
                  )}

                  {mode === "edit" &&
                    !selectedFile &&
                    existingThumbnailUrl &&
                    !removeThumbnail && (
                      <button
                        type="button"
                        onClick={() => setRemoveThumbnail(true)}
                        className="inline-flex items-center gap-1 rounded-xl border border-red-200 bg-white px-3 py-2 text-xs font-semibold text-red-600 hover:bg-red-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Hapus</span>
                      </button>
                    )}
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap justify-end gap-2.5 border-t border-slate-100 pt-4">
          {onCancel && (
            <button
              type="button"
              onClick={onCancel}
              disabled={busy}
              className="rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              Batal
            </button>
          )}
          <button
            type="submit"
            disabled={busy || categories.length === 0 || teachers.length === 0}
            className="inline-flex items-center gap-2 rounded-xl bg-brand-600 px-5 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-brand-700 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {busy ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <Save className="h-4 w-4" aria-hidden="true" />
            )}
            <span>
              {busy
                ? "Menyimpan..."
                : mode === "create"
                  ? "Buat Kelas & Kelola Kurikulum"
                  : "Simpan Perubahan Kelas"}
            </span>
          </button>
        </div>
      </div>
    </form>
  );
}
