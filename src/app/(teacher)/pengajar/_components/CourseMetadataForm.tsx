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
import { formatRupiah } from "@/lib/catalog";
import { UPLOAD_LIMITS } from "@/lib/constants";

export interface CourseCategoryOption {
  id: string;
  name: string;
  slug: string;
}

export interface EditableCourseInfo {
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
}

interface CourseMetadataFormProps {
  mode: "create" | "edit";
  categories: CourseCategoryOption[];
  initialCourse?: EditableCourseInfo;
  onUpdated?: (course: EditableCourseInfo) => void;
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

export function CourseMetadataForm({
  mode,
  categories,
  initialCourse,
  onUpdated,
}: CourseMetadataFormProps) {
  const router = useRouter();

  const [title, setTitle] = useState(initialCourse?.title ?? "");
  const [categoryId, setCategoryId] = useState(
    initialCourse?.categoryId ?? categories[0]?.id ?? "",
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
      setErrorMsg("Pilih kategori jenjang kelas terlebih dahulu.");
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
          ? "/api/teacher/courses"
          : `/api/teacher/courses/${initialCourse!.id}`;
      const method = mode === "create" ? "POST" : "PATCH";

      let response: Response;
      if (selectedFile) {
        const formData = new FormData();
        formData.append("title", trimmedTitle);
        formData.append("categoryId", categoryId);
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
        course?: EditableCourseInfo;
      }>(response);

      if (!response.ok || !payload?.course) {
        setErrorMsg(payload?.error || "Gagal menyimpan data kelas.");
        return;
      }

      if (mode === "create") {
        router.push(`/pengajar/kelas/${payload.course.id}`);
        router.refresh();
        return;
      }

      setSelectedFile(null);
      setRemoveThumbnail(false);
      setExistingThumbnailUrl(payload.course.thumbnailUrl);
      setSuccessMsg("Informasi kelas berhasil disimpan.");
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
          {/* Left 2 Columns: Text & Metadata */}
          <div className="space-y-4 lg:col-span-2">
            <div>
              <label
                htmlFor="course-title"
                className="mb-1.5 block text-sm font-semibold text-slate-700"
              >
                Judul Kelas
              </label>
              <input
                id="course-title"
                type="text"
                required
                minLength={3}
                maxLength={160}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Contoh: Matematika SMA: Persamaan Kuadrat & Fungsi"
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="course-category"
                  className="mb-1.5 block text-sm font-semibold text-slate-700"
                >
                  Jenjang / Kategori
                </label>
                <select
                  id="course-category"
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
                  htmlFor="course-status"
                  className="mb-1.5 block text-sm font-semibold text-slate-700"
                >
                  Status Publikasi
                </label>
                <select
                  id="course-status"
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
                  htmlFor="course-price"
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
                id="course-price"
                type="number"
                min={0}
                max={100000000}
                step={1000}
                value={priceInput}
                onChange={(e) => setPriceInput(e.target.value)}
                placeholder="0 untuk gratis, atau nominal contoh: 149000"
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
              />
              <p className="mt-1 text-xs text-slate-500">
                Tampilan harga di katalog:{" "}
                <strong className="text-slate-800">
                  {isPriceValid ? formatRupiah(parsedPrice) : "Tidak valid"}
                </strong>
                . Kelas berbayar otomatis mengaktifkan pratinjau video 15 detik
                pada materi non-preview.
              </p>
            </div>

            <div>
              <label
                htmlFor="course-summary"
                className="mb-1.5 block text-sm font-semibold text-slate-700"
              >
                Ringkasan Singkat
              </label>
              <textarea
                id="course-summary"
                rows={2}
                required
                minLength={10}
                maxLength={500}
                value={summary}
                onChange={(e) => setSummary(e.target.value)}
                placeholder="Ringkasan 1–2 kalimat yang tampil pada kartu katalog kelas..."
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
              />
            </div>

            <div>
              <label
                htmlFor="course-description"
                className="mb-1.5 block text-sm font-semibold text-slate-700"
              >
                Deskripsi Lengkap Kelas
              </label>
              <textarea
                id="course-description"
                rows={5}
                required
                minLength={10}
                maxLength={10000}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Jelaskan target peserta, manfaat belajar, dan cakupan materi kelas ini..."
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
              />
            </div>
          </div>

          {/* Right Column: Thumbnail Upload */}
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
                  Format JPG, PNG, atau WEBP maksimal 3 MB (rasio 16:9
                  disarankan).
                </p>

                <div className="flex flex-wrap gap-2">
                  <label
                    htmlFor="course-thumbnail-input"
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
                    id="course-thumbnail-input"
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

                {removeThumbnail && !selectedFile && (
                  <p className="text-xs font-medium text-amber-700">
                    Thumbnail akan dihapus setelah Anda menyimpan perubahan.
                  </p>
                )}
              </div>
            </div>
          </div>
        </div>

        <div className="flex justify-end border-t border-slate-100 pt-4">
          <button
            type="submit"
            disabled={busy || categories.length === 0}
            className="inline-flex items-center gap-2 rounded-xl bg-brand-600 px-5 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-brand-700 focus:outline-none focus:ring-2 focus:ring-brand-500 focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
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
                  ? "Buat Kelas & Lanjut Isi Kurikulum"
                  : "Simpan Perubahan Kelas"}
            </span>
          </button>
        </div>
      </div>
    </form>
  );
}
