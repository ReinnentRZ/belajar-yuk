"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { GoogleAuthSection } from "../_components/GoogleAuthSection";
import { PasswordInput } from "../_components/PasswordInput";

interface MasukFormProps {
  googleEnabled: boolean;
  initialError?: string | null;
  initialSuccess?: string | null;
}

export function MasukForm({
  googleEnabled,
  initialError = null,
  initialSuccess = null,
}: MasukFormProps) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(initialError);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });

      const data = (await response.json()) as {
        error?: string;
        redirectTo?: string;
      };

      if (!response.ok) {
        setError(data.error || "Gagal masuk. Periksa email dan password Anda.");
        return;
      }

      router.push(data.redirectTo || "/belajar");
      router.refresh();
    } catch {
      setError("Terjadi gangguan jaringan. Silakan coba lagi.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div>
      {initialSuccess && !error && (
        <div
          role="status"
          className="mb-4 rounded-xl border border-success-100 bg-success-50 px-3.5 py-2.5 text-sm text-success-700"
        >
          {initialSuccess}
        </div>
      )}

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
            htmlFor="masuk-email"
            className="mb-1.5 block text-sm font-medium text-slate-700"
          >
            Email
          </label>
          <input
            id="masuk-email"
            name="email"
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="nama@email.com"
            className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
          />
        </div>

        <div>
          <div className="mb-1.5 flex items-center justify-between">
            <label
              htmlFor="masuk-password"
              className="block text-sm font-medium text-slate-700"
            >
              Password
            </label>
            <Link
              href="/lupa-password"
              className="text-xs font-semibold text-brand-600 hover:text-brand-700"
            >
              Lupa password?
            </Link>
          </div>
          <PasswordInput
            id="masuk-password"
            name="password"
            value={password}
            onChange={setPassword}
            autoComplete="current-password"
            placeholder="Masukkan password"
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
          <span>{submitting ? "Memproses..." : "Masuk"}</span>
        </button>
      </form>

      <GoogleAuthSection
        googleEnabled={googleEnabled}
        mode="login"
        showUnavailableHint
      />

      <p className="mt-6 text-center text-sm text-slate-600">
        Belum punya akun?{" "}
        <Link
          href="/daftar"
          className="font-semibold text-brand-600 hover:text-brand-700"
        >
          Daftar Sekarang
        </Link>
      </p>
    </div>
  );
}
