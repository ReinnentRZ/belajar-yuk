"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  CheckCircle2,
  FolderKanban,
  Loader2,
  Pencil,
  Plus,
  Save,
  Trash2,
  X,
} from "lucide-react";
import type { AdminCategoryItem } from "@/lib/admin-service";

interface AdminCategoriesClientProps {
  initialCategories: AdminCategoryItem[];
}

async function parseJsonSafely<T>(response: Response): Promise<T | null> {
  try {
    return (await response.json()) as T;
  } catch {
    return null;
  }
}

export function AdminCategoriesClient({
  initialCategories,
}: AdminCategoriesClientProps) {
  const router = useRouter();
  const [categories, setCategories] =
    useState<AdminCategoryItem[]>(initialCategories);

  // Create form state
  const [newName, setNewName] = useState("");
  const [newSlug, setNewSlug] = useState("");
  const [newOrder, setNewOrder] = useState("");
  const [creating, setCreating] = useState(false);

  // Inline edit state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [editSlug, setEditSlug] = useState("");
  const [editOrder, setEditOrder] = useState("0");
  const [savingEdit, setSavingEdit] = useState(false);

  // Delete confirmation modal
  const [deleteTarget, setDeleteTarget] = useState<AdminCategoryItem | null>(
    null,
  );
  const [deleting, setDeleting] = useState(false);

  const [banner, setBanner] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  async function refreshFromServer() {
    const response = await fetch("/api/admin/categories", {
      cache: "no-store",
    });
    if (response.ok) {
      const payload = await parseJsonSafely<{
        categories: AdminCategoryItem[];
      }>(response);
      if (payload?.categories) {
        setCategories(payload.categories);
      }
    }
    router.refresh();
  }

  async function handleCreateCategory(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (creating) {
      return;
    }

    const trimmedName = newName.trim();
    if (trimmedName.length < 2) {
      setBanner({
        type: "error",
        message: "Nama kategori minimal 2 karakter.",
      });
      return;
    }

    setCreating(true);
    setBanner(null);

    try {
      const bodyPayload: Record<string, unknown> = { name: trimmedName };
      if (newSlug.trim().length > 0) {
        bodyPayload.slug = newSlug.trim();
      }
      if (newOrder.trim().length > 0) {
        bodyPayload.order = Number(newOrder.trim());
      }

      const response = await fetch("/api/admin/categories", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(bodyPayload),
      });
      const payload = await parseJsonSafely<{
        error?: string;
        category?: AdminCategoryItem;
      }>(response);

      if (!response.ok || !payload?.category) {
        setBanner({
          type: "error",
          message: payload?.error || "Gagal menambahkan kategori baru.",
        });
        return;
      }

      setNewName("");
      setNewSlug("");
      setNewOrder("");
      setBanner({
        type: "success",
        message: `Kategori "${payload.category.name}" berhasil ditambahkan.`,
      });
      await refreshFromServer();
    } catch {
      setBanner({
        type: "error",
        message: "Terjadi gangguan jaringan saat menambah kategori.",
      });
    } finally {
      setCreating(false);
    }
  }

  function startEditing(cat: AdminCategoryItem) {
    setEditingId(cat.id);
    setEditName(cat.name);
    setEditSlug(cat.slug);
    setEditOrder(String(cat.order));
    setBanner(null);
  }

  async function handleSaveEdit(categoryId: string) {
    if (savingEdit) {
      return;
    }

    const trimmedName = editName.trim();
    const trimmedSlug = editSlug.trim();
    if (trimmedName.length < 2) {
      setBanner({
        type: "error",
        message: "Nama kategori minimal 2 karakter.",
      });
      return;
    }
    if (!trimmedSlug) {
      setBanner({
        type: "error",
        message: "Slug kategori tidak boleh kosong.",
      });
      return;
    }

    setSavingEdit(true);
    setBanner(null);
    try {
      const response = await fetch(`/api/admin/categories/${categoryId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: trimmedName,
          slug: trimmedSlug,
          order: Number(editOrder.trim() || "0"),
        }),
      });
      const payload = await parseJsonSafely<{ error?: string }>(response);

      if (!response.ok) {
        setBanner({
          type: "error",
          message: payload?.error || "Gagal memperbarui kategori.",
        });
        return;
      }

      setEditingId(null);
      setBanner({
        type: "success",
        message: `Kategori "${trimmedName}" berhasil diperbarui.`,
      });
      await refreshFromServer();
    } catch {
      setBanner({
        type: "error",
        message: "Terjadi gangguan jaringan saat memperbarui kategori.",
      });
    } finally {
      setSavingEdit(false);
    }
  }

  async function handleDeleteConfirmed() {
    if (!deleteTarget || deleting) {
      return;
    }

    setDeleting(true);
    setBanner(null);
    const target = deleteTarget;
    try {
      const response = await fetch(`/api/admin/categories/${target.id}`, {
        method: "DELETE",
      });
      const payload = await parseJsonSafely<{ error?: string }>(response);

      if (!response.ok) {
        setDeleteTarget(null);
        setBanner({
          type: "error",
          message: payload?.error || "Gagal menghapus kategori.",
        });
        return;
      }

      setDeleteTarget(null);
      setBanner({
        type: "success",
        message: `Kategori "${target.name}" berhasil dihapus.`,
      });
      await refreshFromServer();
    } catch {
      setDeleteTarget(null);
      setBanner({
        type: "error",
        message: "Terjadi gangguan jaringan saat menghapus kategori.",
      });
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-brand-50 px-3 py-0.5 text-xs font-bold text-brand-700">
          <FolderKanban className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Kategori Jenjang Belajar</span>
        </span>
        <h1 className="mt-2 text-2xl font-extrabold tracking-tight text-slate-900">
          Kelola Kategori Jenjang &amp; Topik
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Atur kategori katalog seperti SD, SMP, SMA, Kuliah, atau tambahkan
          kategori khusus baru. Kategori yang masih digunakan oleh kelas tidak
          dapat dihapus.
        </p>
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

      {/* Create Form */}
      <form
        onSubmit={handleCreateCategory}
        className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
      >
        <h2 className="text-base font-extrabold text-slate-900">
          Tambah Kategori Baru
        </h2>
        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-12">
          <div className="sm:col-span-5">
            <label
              htmlFor="new-category-name"
              className="mb-1 block text-xs font-bold text-slate-700"
            >
              Nama Kategori
            </label>
            <input
              id="new-category-name"
              type="text"
              required
              minLength={2}
              maxLength={60}
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="Contoh: Persiapan UTBK"
              className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
            />
          </div>

          <div className="sm:col-span-3">
            <label
              htmlFor="new-category-slug"
              className="mb-1 block text-xs font-bold text-slate-700"
            >
              Slug (Opsional)
            </label>
            <input
              id="new-category-slug"
              type="text"
              maxLength={80}
              value={newSlug}
              onChange={(e) => setNewSlug(e.target.value)}
              placeholder="otomatis dari nama"
              className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
            />
          </div>

          <div className="sm:col-span-2">
            <label
              htmlFor="new-category-order"
              className="mb-1 block text-xs font-bold text-slate-700"
            >
              Urutan
            </label>
            <input
              id="new-category-order"
              type="number"
              min={0}
              max={10000}
              value={newOrder}
              onChange={(e) => setNewOrder(e.target.value)}
              placeholder="Otomatis"
              className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
            />
          </div>

          <div className="flex items-end sm:col-span-2">
            <button
              type="submit"
              disabled={creating}
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-brand-600 px-4 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-brand-700 disabled:opacity-60"
            >
              {creating ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <Plus className="h-4 w-4" aria-hidden="true" />
              )}
              <span>{creating ? "Menyimpan..." : "Tambah"}</span>
            </button>
          </div>
        </div>
      </form>

      {/* Categories Table */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex items-center justify-between border-b border-slate-100 pb-4">
          <h2 className="text-base font-extrabold text-slate-900">
            Daftar Kategori ({categories.length})
          </h2>
        </div>

        {categories.length === 0 ? (
          <div className="py-10 text-center text-sm text-slate-500">
            Belum ada kategori jenjang yang dibuat.
          </div>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
              <thead className="bg-slate-50 text-xs font-bold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-4 py-3">Urutan</th>
                  <th className="px-4 py-3">Nama Kategori</th>
                  <th className="px-4 py-3">Slug URL</th>
                  <th className="px-4 py-3">Jumlah Kelas</th>
                  <th className="px-4 py-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {categories.map((cat) => {
                  const isEditing = editingId === cat.id;
                  return (
                    <tr key={cat.id} className="hover:bg-slate-50/60">
                      <td className="px-4 py-3.5">
                        {isEditing ? (
                          <input
                            type="number"
                            min={0}
                            max={10000}
                            value={editOrder}
                            onChange={(e) => setEditOrder(e.target.value)}
                            aria-label="Urutan kategori"
                            className="w-20 rounded-lg border border-brand-300 px-2.5 py-1.5 text-sm text-slate-900 focus:border-brand-500 focus:outline-none"
                          />
                        ) : (
                          <span className="inline-flex h-7 min-w-[28px] items-center justify-center rounded-lg bg-slate-100 px-2 text-xs font-bold text-slate-700">
                            {cat.order}
                          </span>
                        )}
                      </td>

                      <td className="px-4 py-3.5">
                        {isEditing ? (
                          <input
                            type="text"
                            minLength={2}
                            maxLength={60}
                            value={editName}
                            onChange={(e) => setEditName(e.target.value)}
                            aria-label="Nama kategori"
                            className="w-full min-w-[160px] rounded-lg border border-brand-300 px-2.5 py-1.5 text-sm font-semibold text-slate-900 focus:border-brand-500 focus:outline-none"
                          />
                        ) : (
                          <span className="font-bold text-slate-900">
                            {cat.name}
                          </span>
                        )}
                      </td>

                      <td className="px-4 py-3.5">
                        {isEditing ? (
                          <input
                            type="text"
                            maxLength={80}
                            value={editSlug}
                            onChange={(e) => setEditSlug(e.target.value)}
                            aria-label="Slug kategori"
                            className="w-full min-w-[140px] rounded-lg border border-brand-300 px-2.5 py-1.5 font-mono text-xs text-slate-900 focus:border-brand-500 focus:outline-none"
                          />
                        ) : (
                          <code className="rounded-md bg-slate-100 px-2 py-0.5 text-xs text-slate-700">
                            {cat.slug}
                          </code>
                        )}
                      </td>

                      <td className="px-4 py-3.5 text-xs">
                        <span
                          className={`inline-flex rounded-full px-2.5 py-0.5 font-bold ${
                            cat.courseCount > 0
                              ? "bg-brand-50 text-brand-700"
                              : "bg-slate-100 text-slate-600"
                          }`}
                        >
                          {cat.courseCount} kelas ({cat.publishedCourseCount}{" "}
                          terbit)
                        </span>
                      </td>

                      <td className="px-4 py-3.5 text-right">
                        {isEditing ? (
                          <div className="flex justify-end gap-1.5">
                            <button
                              type="button"
                              disabled={savingEdit}
                              onClick={() => handleSaveEdit(cat.id)}
                              className="inline-flex items-center gap-1 rounded-lg bg-brand-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-brand-700 disabled:opacity-60"
                            >
                              {savingEdit ? (
                                <Loader2
                                  className="h-3.5 w-3.5 animate-spin"
                                  aria-hidden="true"
                                />
                              ) : (
                                <Save
                                  className="h-3.5 w-3.5"
                                  aria-hidden="true"
                                />
                              )}
                              <span>Simpan</span>
                            </button>
                            <button
                              type="button"
                              disabled={savingEdit}
                              onClick={() => setEditingId(null)}
                              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                            >
                              Batal
                            </button>
                          </div>
                        ) : (
                          <div className="flex justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => startEditing(cat)}
                              className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 transition hover:bg-slate-100"
                            >
                              <Pencil
                                className="h-3.5 w-3.5"
                                aria-hidden="true"
                              />
                              <span>Edit</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(cat)}
                              className="inline-flex items-center gap-1 rounded-xl border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-bold text-red-700 transition hover:bg-red-600 hover:text-white"
                            >
                              <Trash2
                                className="h-3.5 w-3.5"
                                aria-hidden="true"
                              />
                              <span>Hapus</span>
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Delete Confirmation Dialog */}
      {deleteTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label="Konfirmasi hapus kategori"
        >
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl">
            <div className="flex items-start gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-red-100 text-red-600">
                <AlertTriangle className="h-5 w-5" aria-hidden="true" />
              </span>
              <div>
                <h3 className="text-lg font-extrabold text-slate-900">
                  Hapus Kategori &ldquo;{deleteTarget.name}&rdquo;?
                </h3>
                {deleteTarget.courseCount > 0 ? (
                  <p className="mt-2 text-sm text-amber-800">
                    Kategori ini masih digunakan oleh{" "}
                    <strong>{deleteTarget.courseCount} kelas</strong>. Sistem
                    akan menolak penghapusan sampai kelas dipindahkan ke
                    kategori lain.
                  </p>
                ) : (
                  <p className="mt-2 text-sm text-slate-600">
                    Kategori ini belum memiliki kelas dan aman untuk dihapus.
                  </p>
                )}
              </div>
            </div>

            <div className="mt-6 flex justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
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
                <span>{deleting ? "Menghapus..." : "Ya, Hapus"}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
