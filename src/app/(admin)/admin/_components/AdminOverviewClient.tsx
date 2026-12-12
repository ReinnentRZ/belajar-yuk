"use client";

import { useMemo, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import type { EnrollmentStatus } from "@prisma/client";
import {
  BookOpen,
  CheckCircle2,
  Clock,
  KeyRound,
  Loader2,
  Lock,
  Search,
  ShieldCheck,
  Unlock,
  UserCheck,
  Users,
  X,
  XCircle,
} from "lucide-react";
import type {
  AdminEnrollmentAction,
  AdminEnrollmentItem,
  AdminEnrollmentStatusCounts,
  AdminOverviewData,
} from "@/lib/admin-service";
import { formatRupiah } from "@/lib/catalog";

interface AdminOverviewClientProps {
  initialData: AdminOverviewData;
}

type FilterStatus = "ALL" | EnrollmentStatus;

const STATUS_TABS: Array<{ key: FilterStatus; label: string }> = [
  { key: "ALL", label: "Semua" },
  { key: "PENDING", label: "PENDING" },
  { key: "ACTIVE", label: "ACTIVE" },
  { key: "REJECTED", label: "REJECTED" },
  { key: "REVOKED", label: "REVOKED" },
];

const STATUS_BADGE: Record<
  EnrollmentStatus,
  { label: string; className: string }
> = {
  PENDING: {
    label: "Menunggu Unlock",
    className: "bg-amber-100 text-amber-800 border border-amber-200",
  },
  ACTIVE: {
    label: "Aktif",
    className: "bg-success-100 text-success-700 border border-success-100",
  },
  REJECTED: {
    label: "Ditolak",
    className: "bg-red-100 text-red-700 border border-red-200",
  },
  REVOKED: {
    label: "Dikunci",
    className: "bg-slate-200 text-slate-700 border border-slate-300",
  },
};

function formatDateTimeId(iso: string | null): string {
  if (!iso) {
    return "-";
  }
  return new Intl.DateTimeFormat("id-ID", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(iso));
}

async function parseJsonSafely<T>(response: Response): Promise<T | null> {
  try {
    return (await response.json()) as T;
  } catch {
    return null;
  }
}

export function AdminOverviewClient({ initialData }: AdminOverviewClientProps) {
  const router = useRouter();
  const [enrollments, setEnrollments] = useState<AdminEnrollmentItem[]>(
    initialData.enrollments,
  );
  const [statusCounts, setStatusCounts] = useState<AdminEnrollmentStatusCounts>(
    initialData.statusCounts,
  );
  const [activeTab, setActiveTab] = useState<FilterStatus>("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [busyEnrollmentId, setBusyEnrollmentId] = useState<string | null>(null);

  // Manual Unlock state
  const [manualEmail, setManualEmail] = useState("");
  const [manualCourseId, setManualCourseId] = useState(
    initialData.courses[0]?.id ?? "",
  );
  const [manualBusy, setManualBusy] = useState(false);

  const [banner, setBanner] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  const filteredEnrollments = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return enrollments.filter((item) => {
      if (activeTab !== "ALL" && item.status !== activeTab) {
        return false;
      }
      if (!q) {
        return true;
      }
      return (
        item.student.name.toLowerCase().includes(q) ||
        item.student.email.toLowerCase().includes(q) ||
        item.course.title.toLowerCase().includes(q)
      );
    });
  }, [enrollments, activeTab, searchQuery]);

  async function refreshEnrollmentsFromServer() {
    const response = await fetch("/api/admin/enrollments", {
      cache: "no-store",
    });
    if (response.ok) {
      const payload = await parseJsonSafely<{
        enrollments: AdminEnrollmentItem[];
        statusCounts: AdminEnrollmentStatusCounts;
      }>(response);
      if (payload?.enrollments && payload?.statusCounts) {
        setEnrollments(payload.enrollments);
        setStatusCounts(payload.statusCounts);
      }
    }
    router.refresh();
  }

  async function handleEnrollmentAction(
    enrollment: AdminEnrollmentItem,
    action: AdminEnrollmentAction,
  ) {
    if (busyEnrollmentId) {
      return;
    }
    setBusyEnrollmentId(enrollment.id);
    setBanner(null);

    try {
      const response = await fetch(`/api/admin/enrollments/${enrollment.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
      const payload = await parseJsonSafely<{ error?: string }>(response);

      if (!response.ok) {
        setBanner({
          type: "error",
          message: payload?.error || "Gagal memperbarui status akses kelas.",
        });
        return;
      }

      const actionLabel =
        action === "UNLOCK"
          ? "di-unlock dan diaktifkan"
          : action === "REJECT"
            ? "ditolak"
            : "dikunci kembali";
      setBanner({
        type: "success",
        message: `Akses kelas "${enrollment.course.title}" untuk ${enrollment.student.name} berhasil ${actionLabel}.`,
      });
      await refreshEnrollmentsFromServer();
    } catch {
      setBanner({
        type: "error",
        message: "Terjadi gangguan jaringan saat memperbarui akses kelas.",
      });
    } finally {
      setBusyEnrollmentId(null);
    }
  }

  async function handleManualUnlock(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (manualBusy) {
      return;
    }

    const trimmedEmail = manualEmail.trim();
    if (!trimmedEmail) {
      setBanner({
        type: "error",
        message: "Masukkan alamat email siswa terlebih dahulu.",
      });
      return;
    }
    if (!manualCourseId) {
      setBanner({
        type: "error",
        message: "Pilih kelas yang akan dibuka aksesnya.",
      });
      return;
    }

    setManualBusy(true);
    setBanner(null);

    try {
      const response = await fetch("/api/admin/enrollments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          studentEmail: trimmedEmail,
          courseId: manualCourseId,
        }),
      });
      const payload = await parseJsonSafely<{
        error?: string;
        enrollment?: {
          studentName: string;
          studentEmail: string;
          courseTitle: string;
        };
      }>(response);

      if (!response.ok || !payload?.enrollment) {
        setBanner({
          type: "error",
          message: payload?.error || "Gagal melakukan unlock manual.",
        });
        return;
      }

      setManualEmail("");
      setBanner({
        type: "success",
        message: `Akses kelas "${payload.enrollment.courseTitle}" berhasil diaktifkan untuk ${payload.enrollment.studentName} (${payload.enrollment.studentEmail}).`,
      });
      await refreshEnrollmentsFromServer();
    } catch {
      setBanner({
        type: "error",
        message: "Terjadi gangguan jaringan saat melakukan unlock manual.",
      });
    } finally {
      setManualBusy(false);
    }
  }

  const pendingDisplay = statusCounts.PENDING;

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-100 px-3 py-0.5 text-xs font-bold text-amber-800">
          <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Pusat Kontrol Admin</span>
        </span>
        <h1 className="mt-2 text-2xl font-extrabold tracking-tight text-slate-900">
          Unlock Akses Kelas &amp; Ringkasan Platform
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Verifikasi permintaan kelas berbayar dari siswa, buka atau kunci akses
          dalam 1 klik, atau aktifkan akses manual berdasarkan email siswa.
        </p>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Menunggu Unlock
            </span>
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-100 text-amber-700">
              <Clock className="h-4 w-4" aria-hidden="true" />
            </span>
          </div>
          <p className="mt-2 text-3xl font-extrabold text-slate-900">
            {pendingDisplay}
          </p>
          <p className="mt-0.5 text-xs text-slate-500">
            {pendingDisplay > 0
              ? "Perlu tinjauan & aktivasi Admin"
              : "Semua antrean sudah tertangani"}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Siswa Aktif
            </span>
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-success-50 text-success-600">
              <Users className="h-4 w-4" aria-hidden="true" />
            </span>
          </div>
          <p className="mt-2 text-3xl font-extrabold text-slate-900">
            {initialData.stats.activeStudentsCount}
          </p>
          <p className="mt-0.5 text-xs text-slate-500">
            {statusCounts.ACTIVE} pendaftaran berstatus aktif
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Total Kelas
            </span>
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-50 text-brand-600">
              <BookOpen className="h-4 w-4" aria-hidden="true" />
            </span>
          </div>
          <p className="mt-2 text-3xl font-extrabold text-slate-900">
            {initialData.stats.totalCoursesCount}
          </p>
          <p className="mt-0.5 text-xs text-slate-500">
            {initialData.stats.publishedCoursesCount} Terbit •{" "}
            {initialData.stats.draftCoursesCount} Draft
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Total Pengajar
            </span>
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-100 text-slate-700">
              <UserCheck className="h-4 w-4" aria-hidden="true" />
            </span>
          </div>
          <p className="mt-2 text-3xl font-extrabold text-slate-900">
            {initialData.stats.totalTeachersCount}
          </p>
          <p className="mt-0.5 text-xs text-slate-500">
            {initialData.stats.activeTeachersCount} Pengajar aktif mengajar
          </p>
        </div>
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

      {/* Unlock Manual Card */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex items-start gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-700">
            <KeyRound className="h-5 w-5" aria-hidden="true" />
          </span>
          <div>
            <h2 className="text-base font-extrabold text-slate-900">
              Unlock Manual Akses Kelas
            </h2>
            <p className="text-xs text-slate-600">
              Aktifkan akses kelas langsung untuk akun siswa yang sudah
              terdaftar tanpa perlu menunggu permintaan siswa.
            </p>
          </div>
        </div>

        <form
          onSubmit={handleManualUnlock}
          className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-12"
        >
          <div className="md:col-span-5">
            <label
              htmlFor="manual-unlock-email"
              className="mb-1 block text-xs font-bold text-slate-700"
            >
              Email Siswa
            </label>
            <input
              id="manual-unlock-email"
              type="email"
              required
              value={manualEmail}
              onChange={(e) => setManualEmail(e.target.value)}
              placeholder="Contoh: siswa@mail.com"
              className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
            />
          </div>

          <div className="md:col-span-5">
            <label
              htmlFor="manual-unlock-course"
              className="mb-1 block text-xs font-bold text-slate-700"
            >
              Pilih Kelas
            </label>
            <select
              id="manual-unlock-course"
              value={manualCourseId}
              onChange={(e) => setManualCourseId(e.target.value)}
              required
              className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
            >
              {initialData.courses.length === 0 ? (
                <option value="">Belum ada kelas tersedia</option>
              ) : (
                initialData.courses.map((course) => (
                  <option key={course.id} value={course.id}>
                    {course.title} ({formatRupiah(course.price)}
                    {course.status === "DRAFT" ? " • Draft" : ""})
                  </option>
                ))
              )}
            </select>
          </div>

          <div className="flex items-end md:col-span-2">
            <button
              type="submit"
              disabled={manualBusy || initialData.courses.length === 0}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-brand-600 px-4 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-brand-700 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {manualBusy ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <Unlock className="h-4 w-4" aria-hidden="true" />
              )}
              <span>{manualBusy ? "Memproses..." : "Unlock"}</span>
            </button>
          </div>
        </form>
      </section>

      {/* Enrollment Queue */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex flex-col gap-4 border-b border-slate-100 pb-5 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h2 className="text-lg font-extrabold text-slate-900">
              Antrean &amp; Daftar Akses Kelas
            </h2>
            <p className="text-xs text-slate-500">
              Permintaan berstatus PENDING otomatis diprioritaskan paling atas.
            </p>
          </div>

          <div className="relative w-full lg:w-80">
            <Search
              className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari nama siswa, email, atau kelas..."
              aria-label="Cari pendaftaran kelas"
              className="w-full rounded-xl border border-slate-300 bg-white py-2 pl-10 pr-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
            />
          </div>
        </div>

        {/* Status Tabs */}
        <div
          role="tablist"
          aria-label="Filter status akses kelas"
          className="mt-4 flex flex-wrap gap-2"
        >
          {STATUS_TABS.map((tab) => {
            const count = statusCounts[tab.key];
            const active = activeTab === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveTab(tab.key)}
                className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-bold transition ${
                  active
                    ? "bg-slate-900 text-white shadow-sm"
                    : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`rounded-full px-2 py-0.5 text-[11px] ${
                    active
                      ? "bg-white/20 text-white"
                      : "bg-white text-slate-700"
                  }`}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>

        {/* Table */}
        {filteredEnrollments.length === 0 ? (
          <div className="mt-6 rounded-2xl border border-dashed border-slate-300 bg-slate-50/70 p-10 text-center">
            <ShieldCheck
              className="mx-auto h-10 w-10 text-slate-400"
              aria-hidden="true"
            />
            <h3 className="mt-3 text-base font-bold text-slate-900">
              Tidak ada data akses kelas yang cocok
            </h3>
            <p className="mt-1 text-sm text-slate-600">
              Coba ubah tab status atau kata kunci pencarian Anda.
            </p>
          </div>
        ) : (
          <div className="mt-5 overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
              <thead className="bg-slate-50 text-xs font-bold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-4 py-3">Siswa</th>
                  <th className="px-4 py-3">Kelas &amp; Harga</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Pembaruan</th>
                  <th className="px-4 py-3 text-right">Aksi 1-Klik</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {filteredEnrollments.map((item) => {
                  const badge = STATUS_BADGE[item.status];
                  const isBusy = busyEnrollmentId === item.id;
                  return (
                    <tr key={item.id} className="align-top hover:bg-slate-50/60">
                      <td className="px-4 py-3.5">
                        <p className="font-bold text-slate-900">
                          {item.student.name}
                        </p>
                        <p className="text-xs text-slate-600">
                          {item.student.email}
                        </p>
                        {!item.student.isActive && (
                          <span className="mt-1 inline-block rounded-full bg-red-100 px-2 py-0.5 text-[10px] font-bold text-red-700">
                            Akun Nonaktif
                          </span>
                        )}
                      </td>

                      <td className="px-4 py-3.5">
                        <p className="font-bold text-slate-900">
                          {item.course.title}
                        </p>
                        <p className="mt-0.5 text-xs text-slate-600">
                          {item.course.category.name} • Pengajar:{" "}
                          {item.course.teacher.name}
                        </p>
                        <span className="mt-1 inline-block rounded-md bg-slate-100 px-2 py-0.5 text-xs font-bold text-slate-800">
                          {formatRupiah(item.course.price)}
                        </span>
                      </td>

                      <td className="px-4 py-3.5">
                        <span
                          className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-bold ${badge.className}`}
                        >
                          {badge.label}
                        </span>
                        {item.status === "ACTIVE" && item.approvedBy && (
                          <p className="mt-1 text-[11px] text-slate-500">
                            Oleh: {item.approvedBy.name}
                          </p>
                        )}
                      </td>

                      <td className="whitespace-nowrap px-4 py-3.5 text-xs text-slate-600">
                        <p>{formatDateTimeId(item.updatedAt)}</p>
                        {item.approvedAt && item.status === "ACTIVE" && (
                          <p className="mt-0.5 text-[11px] text-slate-400">
                            Aktif: {formatDateTimeId(item.approvedAt)}
                          </p>
                        )}
                      </td>

                      <td className="px-4 py-3.5 text-right">
                        <div className="flex flex-wrap justify-end gap-2">
                          {item.status !== "ACTIVE" && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() =>
                                handleEnrollmentAction(item, "UNLOCK")
                              }
                              className="inline-flex items-center gap-1.5 rounded-xl bg-success-600 px-3 py-1.5 text-xs font-bold text-white shadow-sm transition hover:bg-success-700 disabled:cursor-not-allowed disabled:opacity-60"
                            >
                              {isBusy ? (
                                <Loader2
                                  className="h-3.5 w-3.5 animate-spin"
                                  aria-hidden="true"
                                />
                              ) : (
                                <Unlock
                                  className="h-3.5 w-3.5"
                                  aria-hidden="true"
                                />
                              )}
                              <span>Unlock Akses</span>
                            </button>
                          )}

                          {item.status === "PENDING" && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() =>
                                handleEnrollmentAction(item, "REJECT")
                              }
                              className="inline-flex items-center gap-1.5 rounded-xl border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-bold text-red-700 transition hover:bg-red-600 hover:text-white disabled:cursor-not-allowed disabled:opacity-60"
                            >
                              <XCircle
                                className="h-3.5 w-3.5"
                                aria-hidden="true"
                              />
                              <span>Tolak</span>
                            </button>
                          )}

                          {item.status === "ACTIVE" && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() =>
                                handleEnrollmentAction(item, "LOCK")
                              }
                              className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-bold text-amber-800 transition hover:bg-amber-600 hover:text-white disabled:cursor-not-allowed disabled:opacity-60"
                            >
                              {isBusy ? (
                                <Loader2
                                  className="h-3.5 w-3.5 animate-spin"
                                  aria-hidden="true"
                                />
                              ) : (
                                <Lock
                                  className="h-3.5 w-3.5"
                                  aria-hidden="true"
                                />
                              )}
                              <span>Kunci Kembali</span>
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
