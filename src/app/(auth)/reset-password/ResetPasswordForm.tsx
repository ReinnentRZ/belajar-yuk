"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { PasswordInput } from "../_components/PasswordInput";

interface ResetPasswordFormProps {
  token: string | null;
}

export function ResetPasswordForm({ token }: ResetPasswordFormProps) {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  if (!token) {
    return (
      <div className="space-y-4">
        <div
          role="alert"
          className="rounded-xl border border-amber-200 bg-accent-50 px-3.5 py-3 text-sm leading-relaxed text-accent-700"
        >
          Tautan reset password tidak lengkap atau tidak valid. Silakan ajukan
          ulang permintaan reset password.
        </div>
        <Link
          href="/lupa-password"
          className="flex w-full items-center justify-center rounded-xl bg-brand-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-brand-700"
        >
          Minta Tautan Reset Baru
        </Link>
      </div>
    );
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    if (password !== confirmPassword) {
      setError("Konfirmasi password tidak cocok.");
      return;
    }

    setSubmitting(true);
    try {
      const response = await fetch("/api/auth/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, password }),
      });

      const data = (await response.json()) as { error?: string };

      if (!response.ok) {
        setError(
          data.error ||
            "Tautan reset password tidak valid atau sudah kedaluwarsa.",
        );
        return;
      }

      router.push("/masuk?reset=berhasil");
      router.refresh();
    } catch {
      setError("Terjadi gangguan jaringan. Silakan coba lagi.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div>
      {error && (
        <div
          role="alert"
          className="mb-4 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700"
        >
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label
            htmlFor="reset-password"
            className="mb-1.5 block text-sm font-medium text-slate-700"
          >
            Password Baru
          </label>
          <PasswordInput
            id="reset-password"
            name="password"
            value={password}
            onChange={setPassword}
            autoComplete="new-password"
            placeholder="Minimal 8 karakter"
            minLength={8}
          />
        </div>

        <div>
          <label
            htmlFor="reset-confirm"
            className="mb-1.5 block text-sm font-medium text-slate-700"
          >
            Konfirmasi Password Baru
          </label>
          <PasswordInput
            id="reset-confirm"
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
          disabled={submitting}
          className="flex w-full items-center justify-center gap-2 rounded-xl bg-brand-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-brand-700 focus:outline-none focus:ring-2 focus:ring-brand-500 focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {submitting && (
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
          )}
          <span>{submitting ? "Menyimpan..." : "Simpan Password Baru"}</span>
        </button>
      </form>

      <p className="mt-6 text-center text-sm text-slate-600">
        <Link
          href="/masuk"
          className="font-semibold text-brand-600 hover:text-brand-700"
        >
          Kembali ke Masuk
        </Link>
      </p>
    </div>
  );
}
