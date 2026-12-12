"use client";

import { useMemo, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import type { Role } from "@prisma/client";
import {
  ArrowLeftRight,
  CheckCircle2,
  KeyRound,
  Loader2,
  Power,
  Search,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import { AvatarBadge } from "@/components/AvatarBadge";
import type { AdminUserItem, AdminUserRoleCounts } from "@/lib/admin-service";

interface AdminUsersClientProps {
  initialUsers: AdminUserItem[];
  initialCounts: AdminUserRoleCounts;
  currentAdminId: string;
}

type RoleFilter = "ALL" | Role;

const ROLE_TABS: Array<{ key: RoleFilter; label: string }> = [
  { key: "ALL", label: "Semua" },
  { key: "STUDENT", label: "Siswa" },
  { key: "TEACHER", label: "Pengajar" },
  { key: "ADMIN", label: "Admin" },
];

const ROLE_BADGE: Record<Role, { label: string; className: string }> = {
  STUDENT: {
    label: "Siswa",
    className: "bg-slate-100 text-slate-700",
  },
  TEACHER: {
    label: "Pengajar",
    className: "bg-brand-50 text-brand-700",
  },
  ADMIN: {
    label: "Admin",
    className: "bg-amber-100 text-amber-800",
  },
};

async function parseJsonSafely<T>(response: Response): Promise<T | null> {
  try {
    return (await response.json()) as T;
  } catch {
    return null;
  }
}

export function AdminUsersClient({
  initialUsers,
  initialCounts,
  currentAdminId,
}: AdminUsersClientProps) {
  const router = useRouter();
  const [users, setUsers] = useState<AdminUserItem[]>(initialUsers);
  const [counts, setCounts] = useState<AdminUserRoleCounts>(initialCounts);
  const [roleFilter, setRoleFilter] = useState<RoleFilter>("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [busyUserId, setBusyUserId] = useState<string | null>(null);

  // Create Teacher Modal / Panel
  const [showCreateTeacher, setShowCreateTeacher] = useState(false);
  const [teacherName, setTeacherName] = useState("");
  const [teacherEmail, setTeacherEmail] = useState("");
  const [teacherPassword, setTeacherPassword] = useState("");
  const [teacherTitle, setTeacherTitle] = useState("");
  const [teacherBio, setTeacherBio] = useState("");
  const [creatingTeacher, setCreatingTeacher] = useState(false);

  // Emergency Password Reset Modal
  const [resetTarget, setResetTarget] = useState<AdminUserItem | null>(null);
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [resettingPassword, setResettingPassword] = useState(false);
  const [resetError, setResetError] = useState<string | null>(null);

  const [banner, setBanner] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  const filteredUsers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return users.filter((u) => {
      if (roleFilter !== "ALL" && u.role !== roleFilter) {
        return false;
      }
      if (!q) {
        return true;
      }
      return (
        u.name.toLowerCase().includes(q) || u.email.toLowerCase().includes(q)
      );
    });
  }, [users, roleFilter, searchQuery]);

  async function refreshFromServer() {
    const response = await fetch("/api/admin/users", { cache: "no-store" });
    if (response.ok) {
      const payload = await parseJsonSafely<{
        users: AdminUserItem[];
        counts: AdminUserRoleCounts;
      }>(response);
      if (payload?.users && payload?.counts) {
        setUsers(payload.users);
        setCounts(payload.counts);
      }
    }
    router.refresh();
  }

  async function handleCreateTeacher(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (creatingTeacher) {
      return;
    }

    if (teacherPassword.length < 8) {
      setBanner({
        type: "error",
        message: "Password akun pengajar minimal 8 karakter.",
      });
      return;
    }

    setCreatingTeacher(true);
    setBanner(null);

    try {
      const response = await fetch("/api/admin/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: teacherName.trim(),
          email: teacherEmail.trim(),
          password: teacherPassword,
          teacherTitle: teacherTitle.trim() || null,
          teacherBio: teacherBio.trim() || null,
        }),
      });
      const payload = await parseJsonSafely<{
        error?: string;
        user?: AdminUserItem;
      }>(response);

      if (!response.ok || !payload?.user) {
        setBanner({
          type: "error",
          message: payload?.error || "Gagal membuat akun pengajar.",
        });
        return;
      }

      setTeacherName("");
      setTeacherEmail("");
      setTeacherPassword("");
      setTeacherTitle("");
      setTeacherBio("");
      setShowCreateTeacher(false);
      setBanner({
        type: "success",
        message: `Akun Pengajar "${payload.user.name}" (${payload.user.email}) berhasil dibuat.`,
      });
      await refreshFromServer();
    } catch {
      setBanner({
        type: "error",
        message: "Terjadi gangguan jaringan saat membuat akun pengajar.",
      });
    } finally {
      setCreatingTeacher(false);
    }
  }

  async function handleSwitchRole(user: AdminUserItem) {
    if (busyUserId || user.role === "ADMIN" || user.id === currentAdminId) {
      return;
    }
    const nextRole = user.role === "TEACHER" ? "STUDENT" : "TEACHER";

    setBusyUserId(user.id);
    setBanner(null);
    try {
      const response = await fetch(`/api/admin/users/${user.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ role: nextRole }),
      });
      const payload = await parseJsonSafely<{ error?: string }>(response);

      if (!response.ok) {
        setBanner({
          type: "error",
          message: payload?.error || "Gagal mengubah peran pengguna.",
        });
        return;
      }

      setBanner({
        type: "success",
        message: `Peran ${user.name} berhasil diubah menjadi ${nextRole === "TEACHER" ? "Pengajar" : "Siswa"}.`,
      });
      await refreshFromServer();
    } catch {
      setBanner({
        type: "error",
        message: "Terjadi gangguan jaringan saat mengubah peran pengguna.",
      });
    } finally {
      setBusyUserId(null);
    }
  }

  async function handleToggleActive(user: AdminUserItem) {
    if (busyUserId || user.id === currentAdminId) {
      return;
    }

    const nextIsActive = !user.isActive;
    setBusyUserId(user.id);
    setBanner(null);

    try {
      const response = await fetch(`/api/admin/users/${user.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isActive: nextIsActive }),
      });
      const payload = await parseJsonSafely<{ error?: string }>(response);

      if (!response.ok) {
        setBanner({
          type: "error",
          message: payload?.error || "Gagal mengubah status aktif pengguna.",
        });
        return;
      }

      setBanner({
        type: "success",
        message: `Akun ${user.name} sekarang berstatus ${nextIsActive ? "Aktif" : "Nonaktif"}.`,
      });
      await refreshFromServer();
    } catch {
      setBanner({
        type: "error",
        message: "Terjadi gangguan jaringan saat memperbarui status akun.",
      });
    } finally {
      setBusyUserId(null);
    }
  }

  async function handleSubmitPasswordReset(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!resetTarget || resettingPassword) {
      return;
    }

    setResetError(null);
    if (newPassword.length < 8) {
      setResetError("Password baru minimal 8 karakter.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setResetError("Konfirmasi password tidak cocok.");
      return;
    }

    setResettingPassword(true);
    try {
      const response = await fetch(`/api/admin/users/${resetTarget.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ newPassword }),
      });
      const payload = await parseJsonSafely<{ error?: string }>(response);

      if (!response.ok) {
        setResetError(payload?.error || "Gagal mereset password pengguna.");
        return;
      }

      const targetName = resetTarget.name;
      setResetTarget(null);
      setNewPassword("");
      setConfirmPassword("");
      setBanner({
        type: "success",
        message: `Password baru untuk ${targetName} berhasil diterapkan.`,
      });
      await refreshFromServer();
    } catch {
      setResetError("Terjadi gangguan jaringan saat mereset password.");
    } finally {
      setResettingPassword(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:flex-row sm:items-center">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-brand-50 px-3 py-0.5 text-xs font-bold text-brand-700">
            <Users className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Manajemen Pengguna</span>
          </span>
          <h1 className="mt-2 text-2xl font-extrabold tracking-tight text-slate-900">
            Kelola Akun Siswa &amp; Pengajar
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Buat akun pengajar baru, ubah peran antara Siswa dan Pengajar,
            nonaktifkan akun bermasalah, atau lakukan reset password darurat.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowCreateTeacher((prev) => !prev)}
          className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-brand-600 px-4 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-brand-700"
        >
          {showCreateTeacher ? (
            <X className="h-4 w-4" aria-hidden="true" />
          ) : (
            <UserPlus className="h-4 w-4" aria-hidden="true" />
          )}
          <span>
            {showCreateTeacher ? "Tutup Form" : "Tambah Akun Pengajar"}
          </span>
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

      {/* Create Teacher Form */}
      {showCreateTeacher && (
        <form
          onSubmit={handleCreateTeacher}
          className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
        >
          <h2 className="text-base font-extrabold text-slate-900">
            Buat Akun Pengajar Baru
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Akun langsung aktif dengan peran TEACHER dan dapat login ke Panel
            Pengajar.
          </p>

          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="teacher-create-name"
                className="mb-1 block text-xs font-bold text-slate-700"
              >
                Nama Lengkap
              </label>
              <input
                id="teacher-create-name"
                type="text"
                required
                minLength={2}
                maxLength={100}
                value={teacherName}
                onChange={(e) => setTeacherName(e.target.value)}
                placeholder="Contoh: Ibu Sinta Pratiwi"
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
              />
            </div>

            <div>
              <label
                htmlFor="teacher-create-email"
                className="mb-1 block text-xs font-bold text-slate-700"
              >
                Email Pengajar
              </label>
              <input
                id="teacher-create-email"
                type="email"
                required
                value={teacherEmail}
                onChange={(e) => setTeacherEmail(e.target.value)}
                placeholder="sinta@belajaryuk.id"
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
              />
            </div>

            <div>
              <label
                htmlFor="teacher-create-password"
                className="mb-1 block text-xs font-bold text-slate-700"
              >
                Password Awal (Min. 8 karakter)
              </label>
              <input
                id="teacher-create-password"
                type="password"
                required
                minLength={8}
                maxLength={128}
                value={teacherPassword}
                onChange={(e) => setTeacherPassword(e.target.value)}
                placeholder="Minimal 8 karakter"
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
              />
            </div>

            <div>
              <label
                htmlFor="teacher-create-title"
                className="mb-1 block text-xs font-bold text-slate-700"
              >
                Gelar / Spesialisasi (Opsional)
              </label>
              <input
                id="teacher-create-title"
                type="text"
                maxLength={120}
                value={teacherTitle}
                onChange={(e) => setTeacherTitle(e.target.value)}
                placeholder="Contoh: Pengajar Fisika SMA & UTBK"
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
              />
            </div>

            <div className="sm:col-span-2">
              <label
                htmlFor="teacher-create-bio"
                className="mb-1 block text-xs font-bold text-slate-700"
              >
                Bio Singkat (Opsional)
              </label>
              <textarea
                id="teacher-create-bio"
                rows={2}
                maxLength={2000}
                value={teacherBio}
                onChange={(e) => setTeacherBio(e.target.value)}
                placeholder="Pengalaman mengajar atau latar belakang pengajar..."
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
              />
            </div>
          </div>

          <div className="mt-4 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowCreateTeacher(false)}
              className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={creatingTeacher}
              className="inline-flex items-center gap-2 rounded-xl bg-brand-600 px-4 py-2 text-sm font-bold text-white hover:bg-brand-700 disabled:opacity-60"
            >
              {creatingTeacher ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <UserPlus className="h-4 w-4" aria-hidden="true" />
              )}
              <span>
                {creatingTeacher ? "Menyimpan..." : "Simpan Akun Pengajar"}
              </span>
            </button>
          </div>
        </form>
      )}

      {/* Filter & Table */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex flex-col gap-4 border-b border-slate-100 pb-5 lg:flex-row lg:items-center lg:justify-between">
          <div
            role="tablist"
            aria-label="Filter peran pengguna"
            className="flex flex-wrap gap-2"
          >
            {ROLE_TABS.map((tab) => {
              const active = roleFilter === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setRoleFilter(tab.key)}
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
                    {counts[tab.key]}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="relative w-full lg:w-72">
            <Search
              className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari nama atau email..."
              aria-label="Cari pengguna"
              className="w-full rounded-xl border border-slate-300 bg-white py-2 pl-10 pr-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
            />
          </div>
        </div>

        {filteredUsers.length === 0 ? (
          <div className="py-10 text-center text-sm text-slate-500">
            Tidak ada pengguna yang cocok dengan filter.
          </div>
        ) : (
          <div className="mt-5 overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
              <thead className="bg-slate-50 text-xs font-bold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-4 py-3">Pengguna</th>
                  <th className="px-4 py-3">Peran</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Aktivitas</th>
                  <th className="px-4 py-3 text-right">Aksi Akun</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {filteredUsers.map((user) => {
                  const isSelf = user.id === currentAdminId;
                  const isAdminRole = user.role === "ADMIN";
                  const isBusy = busyUserId === user.id;
                  const roleBadge = ROLE_BADGE[user.role];

                  return (
                    <tr key={user.id} className="hover:bg-slate-50/60">
                      <td className="px-4 py-3.5">
                        <div className="flex items-center gap-3">
                          <AvatarBadge
                            name={user.name}
                            avatarUrl={user.avatarUrl}
                            size="sm"
                          />
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <p className="truncate font-bold text-slate-900">
                                {user.name}
                              </p>
                              {isSelf && (
                                <span className="rounded-full bg-brand-100 px-2 py-0.5 text-[10px] font-extrabold text-brand-800">
                                  Anda
                                </span>
                              )}
                            </div>
                            <p className="truncate text-xs text-slate-600">
                              {user.email}
                            </p>
                            {user.teacherTitle && (
                              <p className="truncate text-[11px] text-slate-500">
                                {user.teacherTitle}
                              </p>
                            )}
                          </div>
                        </div>
                      </td>

                      <td className="px-4 py-3.5">
                        <span
                          className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-bold ${roleBadge.className}`}
                        >
                          {roleBadge.label}
                        </span>
                      </td>

                      <td className="px-4 py-3.5">
                        <span
                          className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-bold ${
                            user.isActive
                              ? "bg-success-100 text-success-700"
                              : "bg-red-100 text-red-700"
                          }`}
                        >
                          {user.isActive ? "Aktif" : "Nonaktif"}
                        </span>
                      </td>

                      <td className="whitespace-nowrap px-4 py-3.5 text-xs text-slate-600">
                        {user.role === "TEACHER" || user.taughtCourseCount > 0 ? (
                          <span>{user.taughtCourseCount} kelas diampu</span>
                        ) : (
                          <span>{user.enrollmentCount} kelas diikuti</span>
                        )}
                      </td>

                      <td className="px-4 py-3.5 text-right">
                        <div className="flex flex-wrap justify-end gap-1.5">
                          {!isAdminRole && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleSwitchRole(user)}
                              className="inline-flex items-center gap-1 rounded-xl border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-bold text-slate-700 transition hover:bg-slate-100 disabled:opacity-60"
                            >
                              <ArrowLeftRight
                                className="h-3.5 w-3.5"
                                aria-hidden="true"
                              />
                              <span>
                                {user.role === "TEACHER"
                                  ? "Jadikan Siswa"
                                  : "Jadikan Pengajar"}
                              </span>
                            </button>
                          )}

                          {!isSelf && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleToggleActive(user)}
                              className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-xs font-bold transition disabled:opacity-60 ${
                                user.isActive
                                  ? "border-red-200 bg-red-50 text-red-700 hover:bg-red-600 hover:text-white"
                                  : "border-success-100 bg-success-50 text-success-700 hover:bg-success-600 hover:text-white"
                              }`}
                            >
                              <Power
                                className="h-3.5 w-3.5"
                                aria-hidden="true"
                              />
                              <span>
                                {user.isActive ? "Nonaktifkan" : "Aktifkan"}
                              </span>
                            </button>
                          )}

                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => {
                              setResetTarget(user);
                              setNewPassword("");
                              setConfirmPassword("");
                              setResetError(null);
                            }}
                            className="inline-flex items-center gap-1 rounded-xl border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-xs font-bold text-amber-800 transition hover:bg-amber-600 hover:text-white disabled:opacity-60"
                          >
                            <KeyRound
                              className="h-3.5 w-3.5"
                              aria-hidden="true"
                            />
                            <span>Reset Password</span>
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
      </section>

      {/* Emergency Password Reset Modal */}
      {resetTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label="Reset password darurat"
        >
          <form
            onSubmit={handleSubmitPasswordReset}
            className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-lg font-extrabold text-slate-900">
                  Reset Password Darurat
                </h3>
                <p className="mt-1 text-xs text-slate-600">
                  Tetapkan password baru untuk{" "}
                  <strong className="text-slate-900">{resetTarget.name}</strong>{" "}
                  ({resetTarget.email}).
                </p>
              </div>
              <button
                type="button"
                onClick={() => setResetTarget(null)}
                aria-label="Tutup modal"
                className="rounded-lg p-1 text-slate-500 hover:bg-slate-100"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            {resetError && (
              <div
                role="alert"
                className="mt-4 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700"
              >
                {resetError}
              </div>
            )}

            <div className="mt-4 space-y-3">
              <div>
                <label
                  htmlFor="emergency-new-password"
                  className="mb-1 block text-xs font-bold text-slate-700"
                >
                  Password Baru (Min. 8 karakter)
                </label>
                <input
                  id="emergency-new-password"
                  type="password"
                  required
                  minLength={8}
                  maxLength={128}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
                />
              </div>

              <div>
                <label
                  htmlFor="emergency-confirm-password"
                  className="mb-1 block text-xs font-bold text-slate-700"
                >
                  Konfirmasi Password Baru
                </label>
                <input
                  id="emergency-confirm-password"
                  type="password"
                  required
                  minLength={8}
                  maxLength={128}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
                />
              </div>
            </div>

            <div className="mt-6 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setResetTarget(null)}
                disabled={resettingPassword}
                className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={resettingPassword}
                className="inline-flex items-center gap-2 rounded-xl bg-brand-600 px-4 py-2 text-sm font-bold text-white hover:bg-brand-700 disabled:opacity-60"
              >
                {resettingPassword && (
                  <Loader2
                    className="h-4 w-4 animate-spin"
                    aria-hidden="true"
                  />
                )}
                <span>
                  {resettingPassword ? "Menyimpan..." : "Simpan Password Baru"}
                </span>
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
