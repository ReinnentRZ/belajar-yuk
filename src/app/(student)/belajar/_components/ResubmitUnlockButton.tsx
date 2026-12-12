"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ExternalLink, Loader2, RefreshCw } from "lucide-react";

interface ResubmitUnlockButtonProps {
  courseId: string;
  courseSlug: string;
  price: number;
}

export function ResubmitUnlockButton({
  courseId,
  courseSlug,
  price,
}: ResubmitUnlockButtonProps) {
  const router = useRouter();
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fallbackWhatsappUrl, setFallbackWhatsappUrl] = useState<string | null>(
    null,
  );

  const isFree = price <= 0;

  async function handleResubmit() {
    if (submitting) {
      return;
    }

    setError(null);
    setSubmitting(true);

    try {
      const response = await fetch("/api/enrollments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ courseId }),
      });

      let payload: { error?: string; whatsappUrl?: string | null } = {};
      try {
        payload = (await response.json()) as {
          error?: string;
          whatsappUrl?: string | null;
        };
      } catch {
        payload = {};
      }

      if (!response.ok) {
        setError(
          payload.error ||
            "Gagal mengajukan ulang akses kelas. Silakan coba lagi.",
        );
        return;
      }

      if (
        payload.whatsappUrl &&
        typeof payload.whatsappUrl === "string" &&
        payload.whatsappUrl.startsWith("https://")
      ) {
        setFallbackWhatsappUrl(payload.whatsappUrl);
        window.open(payload.whatsappUrl, "_blank", "noopener,noreferrer");
        router.refresh();
        return;
      }

      router.push(`/belajar/${encodeURIComponent(courseSlug)}`);
      router.refresh();
    } catch {
      setError("Terjadi gangguan jaringan. Silakan coba lagi.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-2">
      {error && (
        <p
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700"
        >
          {error}
        </p>
      )}

      <button
        type="button"
        onClick={handleResubmit}
        disabled={submitting}
        className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-accent-500 px-4 py-2.5 text-xs font-bold text-slate-950 shadow-sm transition hover:bg-accent-400 focus:outline-none focus:ring-2 focus:ring-accent-400 focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
      >
        {submitting ? (
          <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
        ) : (
          <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
        )}
        <span>
          {submitting
            ? "Mengajukan ulang..."
            : isFree
              ? "Daftar Gratis Ulang"
              : "Ajukan Ulang Unlock via WA"}
        </span>
      </button>

      {fallbackWhatsappUrl && (
        <a
          href={fallbackWhatsappUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-success-200 bg-success-50 px-3 py-2 text-xs font-semibold text-success-700 transition hover:bg-success-100"
        >
          <span>Buka Chat Konfirmasi WA</span>
          <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
        </a>
      )}
    </div>
  );
}
