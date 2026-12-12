"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import {
  CheckCircle2,
  ExternalLink,
  Loader2,
  MessageCircle,
  Save,
  Settings,
} from "lucide-react";
import type { SiteSettingsData } from "@/lib/catalog";

interface AdminSettingsFormProps {
  initialSettings: SiteSettingsData;
}

function previewWhatsappLink(raw: string): string {
  const digits = raw.replace(/\D/g, "");
  if (!digits) {
    return "https://wa.me/6281234567890";
  }
  if (digits.startsWith("0062")) {
    return `https://wa.me/${digits.slice(2)}`;
  }
  if (digits.startsWith("0")) {
    return `https://wa.me/62${digits.slice(1)}`;
  }
  if (digits.startsWith("8")) {
    return `https://wa.me/62${digits}`;
  }
  return `https://wa.me/${digits}`;
}

async function parseJsonSafely<T>(response: Response): Promise<T | null> {
  try {
    return (await response.json()) as T;
  } catch {
    return null;
  }
}

export function AdminSettingsForm({ initialSettings }: AdminSettingsFormProps) {
  const router = useRouter();
  const [brandName, setBrandName] = useState(initialSettings.brandName);
  const [brandTagline, setBrandTagline] = useState(
    initialSettings.brandTagline,
  );
  const [whatsappNumber, setWhatsappNumber] = useState(
    initialSettings.whatsappNumber,
  );
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const whatsappPreviewUrl = previewWhatsappLink(whatsappNumber);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) {
      return;
    }

    setErrorMsg(null);
    setSuccessMsg(null);

    if (brandName.trim().length < 2) {
      setErrorMsg("Nama situs minimal 2 karakter.");
      return;
    }
    if (brandTagline.trim().length < 4) {
      setErrorMsg("Tagline situs minimal 4 karakter.");
      return;
    }
    const digits = whatsappNumber.replace(/\D/g, "");
    if (digits.length < 8 || digits.length > 16 || /[a-zA-Z]/.test(whatsappNumber)) {
      setErrorMsg("Nomor WhatsApp harus berisi 8 hingga 16 digit angka.");
      return;
    }

    setSaving(true);
    try {
      const response = await fetch("/api/admin/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          brandName: brandName.trim(),
          brandTagline: brandTagline.trim(),
          whatsappNumber: whatsappNumber.trim(),
        }),
      });
      const payload = await parseJsonSafely<{
        error?: string;
        settings?: SiteSettingsData;
      }>(response);

      if (!response.ok || !payload?.settings) {
        setErrorMsg(payload?.error || "Gagal menyimpan pengaturan situs.");
        return;
      }

      setBrandName(payload.settings.brandName);
      setBrandTagline(payload.settings.brandTagline);
      setWhatsappNumber(payload.settings.whatsappNumber);
      setSuccessMsg(
        "Pengaturan situs berhasil disimpan dan langsung aktif di seluruh halaman.",
      );
      router.refresh();
    } catch {
      setErrorMsg("Terjadi gangguan jaringan saat menyimpan pengaturan situs.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-brand-50 px-3 py-0.5 text-xs font-bold text-brand-700">
          <Settings className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Pengaturan Situs</span>
        </span>
        <h1 className="mt-2 text-2xl font-extrabold tracking-tight text-slate-900">
          Identitas Platform &amp; Kontak WhatsApp
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Ubah nama brand, tagline utama, serta nomor WhatsApp tujuan konfirmasi
          pembelian kelas berbayar dari siswa.
        </p>
      </div>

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

          <div>
            <label
              htmlFor="site-brand-name"
              className="mb-1.5 block text-sm font-semibold text-slate-700"
            >
              Nama Brand / Situs
            </label>
            <input
              id="site-brand-name"
              type="text"
              required
              minLength={2}
              maxLength={80}
              value={brandName}
              onChange={(e) => setBrandName(e.target.value)}
              placeholder="Contoh: BelajarYuk"
              className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
            />
          </div>

          <div>
            <label
              htmlFor="site-brand-tagline"
              className="mb-1.5 block text-sm font-semibold text-slate-700"
            >
              Tagline Platform
            </label>
            <input
              id="site-brand-tagline"
              type="text"
              required
              minLength={4}
              maxLength={200}
              value={brandTagline}
              onChange={(e) => setBrandTagline(e.target.value)}
              placeholder="Contoh: Belajar dari SD hingga Kuliah Lebih Terarah"
              className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
            />
          </div>

          <div>
            <label
              htmlFor="site-whatsapp-number"
              className="mb-1.5 block text-sm font-semibold text-slate-700"
            >
              Nomor WhatsApp Admin (Checkout Kelas Berbayar)
            </label>
            <div className="relative">
              <MessageCircle
                className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                aria-hidden="true"
              />
              <input
                id="site-whatsapp-number"
                type="text"
                required
                minLength={8}
                maxLength={30}
                value={whatsappNumber}
                onChange={(e) => setWhatsappNumber(e.target.value)}
                placeholder="Contoh: 6281234567890 atau 081234567890"
                className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-10 pr-3.5 text-sm text-slate-900 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
              />
            </div>
            <div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 px-3.5 py-2.5 text-xs text-slate-600">
              <span>
                Tautan tujuan konfirmasi:{" "}
                <strong className="font-mono text-slate-800">
                  {whatsappPreviewUrl}
                </strong>
              </span>
              <a
                href={whatsappPreviewUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 font-bold text-brand-700 hover:underline"
              >
                <span>Uji Tautan</span>
                <ExternalLink className="h-3 w-3" aria-hidden="true" />
              </a>
            </div>
          </div>

          <div className="flex justify-end border-t border-slate-100 pt-4">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 rounded-xl bg-brand-600 px-5 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-brand-700 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {saving ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <Save className="h-4 w-4" aria-hidden="true" />
              )}
              <span>{saving ? "Menyimpan..." : "Simpan Pengaturan"}</span>
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
