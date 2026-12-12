"use client";

import { useState, type ChangeEvent, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import type { Role } from "@prisma/client";
import {
  Camera,
  CheckCircle2,
  KeyRound,
  Loader2,
  Save,
  User,
} from "lucide-react";
import { PasswordInput } from "@/app/(auth)/_components/PasswordInput";
import { AvatarBadge } from "@/components/AvatarBadge";
import { UPLOAD_LIMITS } from "@/lib/constants";

export interface ProfileFormInitialData {
  id: string;
  name: string;
  email: string;
  role: Role;
  avatarUrl: string | null;
  teacherTitle: string | null;
  teacherBio: string | null;
  hasPassword: boolean;
}

interface ProfileFormProps {
  initialProfile: ProfileFormInitialData;
}

const ROLE_LABELS: Record<Role, string> = {
  STUDENT: "Siswa",
  TEACHER: "Pengajar",
  ADMIN: "Admin",
};

const ALLOWED_AVATAR_MIMES = new Set([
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

export function ProfileForm({ initialProfile }: ProfileFormProps) {
  const router = useRouter();
  const isTeacherOrAdmin =
    initialProfile.role === "TEACHER" || initialProfile.role === "ADMIN";

  // Avatar upload state
  const [avatarUrl, setAvatarUrl] = useState<string | null>(
    initialProfile.avatarUrl,
  );
  const [avatarBusy, setAvatarBusy] = useState(false);
  const [avatarError, setAvatarError] = useState<string | null>(null);
  const [avatarSuccess, setAvatarSuccess] = useState<string | null>(null);

  // Profile info state
  const [displayName, setDisplayName] = useState(initialProfile.name);
  const [name, setName] = useState(initialProfile.name);
  const [teacherTitle, setTeacherTitle] = useState(
    initialProfile.teacherTitle ?? "",
  );
  const [teacherBio, setTeacherBio] = useState(
    initialProfile.teacherBio ?? "",
  );
  const [profileBusy, setProfileBusy] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [profileSuccess, setProfileSuccess] = useState<string | null>(null);

  // Password state
  const [hasPassword, setHasPassword] = useState(initialProfile.hasPassword);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [passwordBusy, setPasswordBusy] = useState(false);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [passwordSuccess, setPasswordSuccess] = useState<string | null>(null);

  async function handleAvatarChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file || avatarBusy) {
      return;
    }

    setAvatarError(null);
    setAvatarSuccess(null);

    if (!ALLOWED_AVATAR_MIMES.has(file.type.toLowerCase())) {
      setAvatarError("Format foto harus JPG, PNG, atau WEBP.");
      return;
    }

    if (file.size === 0) {
      setAvatarError("File foto tidak boleh kosong.");
      return;
    }

    if (file.size > UPLOAD_LIMITS.avatar) {
      setAvatarError("Ukuran foto profil maksimal 2 MB.");
      return;
    }

    const formData = new FormData();
    formData.append("file", file);

    setAvatarBusy(true);
    try {
      const response = await fetch("/api/profile/avatar", {
        method: "POST",
        body: formData,
      });

      const payload =
        (await parseJsonSafely<{
          error?: string;
          avatarUrl?: string | null;
        }>(response)) ?? {};

      if (!response.ok) {
        setAvatarError(payload.error || "Gagal mengunggah foto profil.");
        return;
      }

      if (payload.avatarUrl) {
        setAvatarUrl(payload.avatarUrl);
      }
      setAvatarSuccess("Foto profil berhasil diperbarui.");
      router.refresh();
    } catch {
      setAvatarError("Terjadi gangguan jaringan saat mengunggah foto.");
    } finally {
      setAvatarBusy(false);
    }
  }

  async function handleProfileSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (profileBusy) {
      return;
    }

    setProfileError(null);
    setProfileSuccess(null);

    const trimmedName = name.trim();
    if (trimmedName.length < 2) {
      setProfileError("Nama lengkap minimal 2 karakter.");
      return;
    }

    const body: {
      name: string;
      teacherTitle?: string | null;
      teacherBio?: string | null;
    } = {
      name: trimmedName,
    };

    if (isTeacherOrAdmin) {
      body.teacherTitle = teacherTitle.trim() || null;
      body.teacherBio = teacherBio.trim() || null;
    }

    setProfileBusy(true);
    try {
      const response = await fetch("/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });

      const payload =
        (await parseJsonSafely<{
          error?: string;
          profile?: {
            name: string;
            teacherTitle: string | null;
            teacherBio: string | null;
          };
        }>(response)) ?? {};

      if (!response.ok) {
        setProfileError(payload.error || "Gagal menyimpan perubahan profil.");
        return;
      }

      const updatedName = payload.profile?.name ?? trimmedName;
      setDisplayName(updatedName);
      setName(updatedName);
      if (isTeacherOrAdmin && payload.profile) {
        setTeacherTitle(payload.profile.teacherTitle ?? "");
        setTeacherBio(payload.profile.teacherBio ?? "");
      }
      setProfileSuccess("Informasi profil berhasil disimpan.");
      router.refresh();
    } catch {
      setProfileError("Terjadi gangguan jaringan. Silakan coba lagi.");
    } finally {
      setProfileBusy(false);
    }
  }

  async function handlePasswordSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (passwordBusy) {
      return;
    }

    setPasswordError(null);
    setPasswordSuccess(null);

    if (hasPassword && !currentPassword) {
      setPasswordError("Password saat ini wajib diisi.");
      return;
    }

    if (newPassword.length < 8) {
      setPasswordError("Password baru minimal 8 karakter.");
      return;
    }

    if (newPassword !== confirmPassword) {
      setPasswordError("Konfirmasi password baru tidak cocok.");
      return;
    }

    const body: { currentPassword?: string; newPassword: string } = {
      newPassword,
    };
    if (hasPassword) {
      body.currentPassword = currentPassword;
    }

    setPasswordBusy(true);
    try {
      const response = await fetch("/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });

      const payload =
        (await parseJsonSafely<{
          error?: string;
          profile?: { hasPassword?: boolean };
        }>(response)) ?? {};

      if (!response.ok) {
        setPasswordError(payload.error || "Gagal memperbarui password.");
        return;
      }

      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setHasPassword(payload.profile?.hasPassword ?? true);
      setPasswordSuccess("Password berhasil diperbarui.");
      router.refresh();
    } catch {
      setPasswordError("Terjadi gangguan jaringan. Silakan coba lagi.");
    } finally {
      setPasswordBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Avatar Card */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-4">
            <AvatarBadge
              name={displayName}
              avatarUrl={avatarUrl}
              size="lg"
            />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="truncate text-lg font-extrabold text-slate-900">
                  {displayName}
                </h2>
                <span className="rounded-full bg-brand-50 px-2.5 py-0.5 text-xs font-bold text-brand-700 ring-1 ring-brand-200">
                  {ROLE_LABELS[initialProfile.role]}
                </span>
              </div>
              <p className="mt-0.5 truncate text-sm text-slate-500">
                {initialProfile.email}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Foto JPG, PNG, atau WEBP maksimal 2 MB.
              </p>
            </div>
          </div>

          <div className="shrink-0">
            <label
              htmlFor="profile-avatar-input"
              className={`inline-flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-brand-200 bg-brand-50 px-4 py-2.5 text-sm font-bold text-brand-700 transition hover:bg-brand-100 ${
                avatarBusy ? "pointer-events-none opacity-60" : ""
              }`}
            >
              {avatarBusy ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <Camera className="h-4 w-4" aria-hidden="true" />
              )}
              <span>{avatarBusy ? "Mengunggah..." : "Ganti Foto Profil"}</span>
            </label>
            <input
              id="profile-avatar-input"
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={handleAvatarChange}
              disabled={avatarBusy}
              className="sr-only"
            />
          </div>
        </div>

        {avatarError && (
          <div
            role="alert"
            className="mt-4 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700"
          >
            {avatarError}
          </div>
        )}

        {avatarSuccess && (
          <div
            role="status"
            className="mt-4 flex items-center gap-2 rounded-xl border border-success-200 bg-success-50 px-3.5 py-2.5 text-sm text-success-700"
          >
            <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{avatarSuccess}</span>
          </div>
        )}
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Account Info Form */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="flex items-center gap-2.5 border-b border-slate-100 pb-4">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-50 text-brand-600">
              <User className="h-4 w-4" aria-hidden="true" />
            </span>
            <div>
              <h2 className="text-base font-extrabold text-slate-900">
                Informasi Profil
              </h2>
              <p className="text-xs text-slate-500">
                Perbarui nama tampilan yang terlihat di platform.
              </p>
            </div>
          </div>

          <form onSubmit={handleProfileSubmit} className="mt-5 space-y-4">
            {profileError && (
              <div
                role="alert"
                className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700"
              >
                {profileError}
              </div>
            )}

            {profileSuccess && (
              <div
                role="status"
                className="flex items-center gap-2 rounded-xl border border-success-200 bg-success-50 px-3.5 py-2.5 text-sm text-success-700"
              >
                <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{profileSuccess}</span>
              </div>
            )}

            <div>
              <label
                htmlFor="profile-name"
                className="mb-1.5 block text-sm font-medium text-slate-700"
              >
                Nama Lengkap
              </label>
              <input
                id="profile-name"
                name="name"
                type="text"
                required
                minLength={2}
                maxLength={100}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Nama lengkap Anda"
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
              />
            </div>

            <div>
              <label
                htmlFor="profile-email"
                className="mb-1.5 block text-sm font-medium text-slate-700"
              >
                Email Akun
              </label>
              <input
                id="profile-email"
                type="email"
                disabled
                readOnly
                value={initialProfile.email}
                className="w-full cursor-not-allowed rounded-xl border border-slate-200 bg-slate-100 px-3.5 py-2.5 text-sm text-slate-500"
              />
            </div>

            {isTeacherOrAdmin && (
              <>
                <div>
                  <label
                    htmlFor="profile-teacher-title"
                    className="mb-1.5 block text-sm font-medium text-slate-700"
                  >
                    Gelar / Spesialisasi Pengajar
                  </label>
                  <input
                    id="profile-teacher-title"
                    name="teacherTitle"
                    type="text"
                    maxLength={120}
                    value={teacherTitle}
                    onChange={(e) => setTeacherTitle(e.target.value)}
                    placeholder="Contoh: Pengajar Matematika SMA"
                    className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
                  />
                </div>

                <div>
                  <label
                    htmlFor="profile-teacher-bio"
                    className="mb-1.5 block text-sm font-medium text-slate-700"
                  >
                    Bio Singkat Pengajar
                  </label>
                  <textarea
                    id="profile-teacher-bio"
                    name="teacherBio"
                    rows={4}
                    maxLength={2000}
                    value={teacherBio}
                    onChange={(e) => setTeacherBio(e.target.value)}
                    placeholder="Ceritakan pengalaman mengajar Anda..."
                    className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
                  />
                </div>
              </>
            )}

            <button
              type="submit"
              disabled={profileBusy}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-brand-600 px-4 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-brand-700 focus:outline-none focus:ring-2 focus:ring-brand-500 focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {profileBusy ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <Save className="h-4 w-4" aria-hidden="true" />
              )}
              <span>
                {profileBusy ? "Menyimpan..." : "Simpan Perubahan Profil"}
              </span>
            </button>
          </form>
        </section>

        {/* Password Change Form */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="flex items-center gap-2.5 border-b border-slate-100 pb-4">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-accent-50 text-accent-600">
              <KeyRound className="h-4 w-4" aria-hidden="true" />
            </span>
            <div>
              <h2 className="text-base font-extrabold text-slate-900">
                {hasPassword ? "Ubah Password" : "Buat Password Lokal"}
              </h2>
              <p className="text-xs text-slate-500">
                Gunakan minimal 8 karakter dengan kombinasi huruf &amp; angka.
              </p>
            </div>
          </div>

          <form onSubmit={handlePasswordSubmit} className="mt-5 space-y-4">
            {!hasPassword && (
              <div className="rounded-xl border border-brand-200 bg-brand-50 px-3.5 py-2.5 text-xs leading-relaxed text-brand-800">
                Akun Anda belum memiliki password lokal (masuk melalui Google).
                Anda dapat mengatur password baru untuk login menggunakan email.
              </div>
            )}

            {passwordError && (
              <div
                role="alert"
                className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700"
              >
                {passwordError}
              </div>
            )}

            {passwordSuccess && (
              <div
                role="status"
                className="flex items-center gap-2 rounded-xl border border-success-200 bg-success-50 px-3.5 py-2.5 text-sm text-success-700"
              >
                <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{passwordSuccess}</span>
              </div>
            )}

            {hasPassword && (
              <div>
                <label
                  htmlFor="profile-current-password"
                  className="mb-1.5 block text-sm font-medium text-slate-700"
                >
                  Password Saat Ini
                </label>
                <PasswordInput
                  id="profile-current-password"
                  name="currentPassword"
                  value={currentPassword}
                  onChange={setCurrentPassword}
                  autoComplete="current-password"
                  placeholder="Masukkan password saat ini"
                />
              </div>
            )}

            <div>
              <label
                htmlFor="profile-new-password"
                className="mb-1.5 block text-sm font-medium text-slate-700"
              >
                Password Baru
              </label>
              <PasswordInput
                id="profile-new-password"
                name="newPassword"
                value={newPassword}
                onChange={setNewPassword}
                autoComplete="new-password"
                placeholder="Minimal 8 karakter"
                minLength={8}
              />
            </div>

            <div>
              <label
                htmlFor="profile-confirm-password"
                className="mb-1.5 block text-sm font-medium text-slate-700"
              >
                Konfirmasi Password Baru
              </label>
              <PasswordInput
                id="profile-confirm-password"
                name="confirmPassword"
                value={confirmPassword}
                onChange={setConfirmPassword}
                autoComplete="new-password"
                placeholder="Ulangi password baru"
                minLength={8}
              />
            </div>

            <button
              type="submit"
              disabled={passwordBusy}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-slate-500 focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {passwordBusy ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <KeyRound className="h-4 w-4" aria-hidden="true" />
              )}
              <span>
                {passwordBusy
                  ? "Memperbarui..."
                  : hasPassword
                    ? "Perbarui Password"
                    : "Simpan Password Baru"}
              </span>
            </button>
          </form>
        </section>
      </div>
    </div>
  );
}
