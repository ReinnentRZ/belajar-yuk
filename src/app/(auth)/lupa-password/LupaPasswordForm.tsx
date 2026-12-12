"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { Loader2 } from "lucide-react";

export function LupaPasswordForm() {
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setSuccessMessage(null);
    setSubmitting(true);

    try {
      const response = await fetch("/api/auth/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });

      const data = (await response.json()) as {
        error?: string;
        message?: string;
      };

      if (!response.ok) {
        setError(data.error || "Gagal memproses permintaan reset password.");
        return;
      }

      setSuccessMessage(
        data.message ||
          "Jika email tersebut terdaftar, tautan reset password telah dikirim.",
      );
      setEmail("");
    } catch {
      setError("Terjadi gangguan jaringan. Silakan coba lagi.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div>
      {successMessage && (
        <div
          role="status"
          className="mb-4 rounded-xl border border-success-100 bg-success-50 px-3.5 py-3 text-sm leading-relaxed text-success-700"
        >
          {successMessage}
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
            htmlFor="lupa-email"
            className="mb-1.5 block text-sm font-medium text-slate-700"
          >
            Email Terdaftar
          </label>
          <input
            id="lupa-email"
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

        <button
          type="submit"
          disabled={submitting}
          className="flex w-full items-center justify-center gap-2 rounded-xl bg-brand-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-brand-700 focus:outline-none focus:ring-2 focus:ring-brand-500 focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {submitting && (
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
          )}
          <span>{submitting ? "Mengirim..." : "Kirim Tautan Reset"}</span>
        </button>
      </form>

      <p className="mt-6 text-center text-sm text-slate-600">
        Ingat password Anda?{" "}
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
