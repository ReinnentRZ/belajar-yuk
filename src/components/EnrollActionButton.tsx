"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { EnrollmentStatus } from "@prisma/client";
import {
  ArrowRight,
  Clock,
  ExternalLink,
  Loader2,
  Lock,
  LogIn,
  MessageCircle,
  Unlock,
} from "lucide-react";

interface EnrollActionButtonProps {
  courseId: string;
  courseSlug: string;
  price: number;
  isLoggedIn: boolean;
  enrollmentStatus: EnrollmentStatus | null;
  hasStaffAccess?: boolean;
}

export function EnrollActionButton({
  courseId,
  courseSlug,
  price,
  isLoggedIn,
  enrollmentStatus,
  hasStaffAccess = false,
}: EnrollActionButtonProps) {
  const router = useRouter();
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fallbackWhatsappUrl, setFallbackWhatsappUrl] = useState<string | null>(
    null,
  );

  if (!isLoggedIn) {
    return (
      <Link
        href={`/masuk?next=/kelas/${encodeURIComponent(courseSlug)}`}
        className="flex w-full items-center justify-center gap-2 rounded-xl bg-brand-600 px-5 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-brand-700 focus:outline-none focus:ring-2 focus:ring-brand-500 focus:ring-offset-2"
      >
        <LogIn className="h-4 w-4" aria-hidden="true" />
        <span>Masuk untuk Daftar</span>
      </Link>
    );
  }

  if (enrollmentStatus === "ACTIVE") {
    return (
      <Link
        href={`/belajar/${encodeURIComponent(courseSlug)}`}
        className="flex w-full items-center justify-center gap-2 rounded-xl bg-success-600 px-5 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-success-700 focus:outline-none focus:ring-2 focus:ring-success-500 focus:ring-offset-2"
      >
        <Unlock className="h-4 w-4" aria-hidden="true" />
        <span>Lanjut Belajar</span>
        <ArrowRight className="h-4 w-4" aria-hidden="true" />
      </Link>
    );
  }

  if (hasStaffAccess) {
    return (
      <div className="space-y-2">
        <Link
          href={`/belajar/${encodeURIComponent(courseSlug)}`}
          className="flex w-full items-center justify-center gap-2 rounded-xl bg-brand-600 px-5 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-brand-700"
        >
          <Unlock className="h-4 w-4" aria-hidden="true" />
          <span>Buka Ruang Belajar</span>
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </Link>
        <p className="text-center text-xs text-slate-500">
          Akses penuh aktif untuk pengajar pengampu / admin.
        </p>
      </div>
    );
  }

  if (enrollmentStatus === "REVOKED") {
    return (
      <div
        role="status"
        className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
      >
        <div className="flex items-start gap-2.5">
          <Lock className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <div>
            <p className="font-bold">Akses Dikunci Admin</p>
            <p className="mt-0.5 text-xs leading-relaxed">
              Akses kelas dikunci oleh Admin. Hubungi Admin untuk bantuan.
            </p>
          </div>
        </div>
      </div>
    );
  }

  const isFree = price <= 0;
  const isPending = enrollmentStatus === "PENDING";
  const isRejected = enrollmentStatus === "REJECTED";

  const buttonLabel = isFree
    ? "Daftar Gratis"
    : isPending
      ? "Kirim Ulang Konfirmasi WhatsApp"
      : "Buka Akses / Unlock Kelas via WhatsApp";

  async function handleEnroll() {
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
            "Gagal memproses pendaftaran kelas. Silakan coba lagi.",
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
    <div className="space-y-3">
      {isPending && (
        <div
          role="status"
          className="flex items-start gap-2.5 rounded-xl border border-accent-200 bg-accent-50 px-3.5 py-2.5 text-xs text-accent-700"
        >
          <Clock className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <div>
            <p className="font-bold">Menunggu Unlock Admin</p>
            <p className="mt-0.5">
              Permintaan akses Anda tercatat. Konfirmasi via WhatsApp jika belum
              mengirim bukti transfer.
            </p>
          </div>
        </div>
      )}

      {isRejected && (
        <div
          role="status"
          className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-800"
        >
          Pengajuan sebelumnya belum dapat disetujui. Silakan ajukan ulang dan
          konfirmasi kembali via WhatsApp.
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700"
        >
          {error}
        </div>
      )}

      <button
        type="button"
        onClick={handleEnroll}
        disabled={submitting}
        className={`flex w-full items-center justify-center gap-2 rounded-xl px-5 py-3 text-sm font-bold shadow-sm transition focus:outline-none focus:ring-2 focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60 ${
          isFree
            ? "bg-success-600 text-white hover:bg-success-700 focus:ring-success-500"
            : "bg-accent-500 text-slate-950 hover:bg-accent-400 focus:ring-accent-400"
        }`}
      >
        {submitting ? (
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
        ) : isFree ? (
          <Unlock className="h-4 w-4" aria-hidden="true" />
        ) : (
          <MessageCircle className="h-4 w-4" aria-hidden="true" />
        )}
        <span>{submitting ? "Memproses..." : buttonLabel}</span>
      </button>

      {fallbackWhatsappUrl && (
        <a
          href={fallbackWhatsappUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-success-200 bg-success-50 px-4 py-2 text-xs font-semibold text-success-700 transition hover:bg-success-100"
        >
          <span>Buka Chat Konfirmasi WhatsApp</span>
          <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
        </a>
      )}
    </div>
  );
}
