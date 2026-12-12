import Link from "next/link";
import { GraduationCap, MessageCircle } from "lucide-react";
import { buildWhatsappContactUrl } from "@/lib/catalog";
import {
  DEFAULT_BRAND_NAME,
  DEFAULT_BRAND_TAGLINE,
  DEFAULT_WHATSAPP_NUMBER,
} from "@/lib/constants";

interface FooterProps {
  brandName?: string;
  brandTagline?: string;
  whatsappNumber?: string;
}

export function Footer({
  brandName = DEFAULT_BRAND_NAME,
  brandTagline = DEFAULT_BRAND_TAGLINE,
  whatsappNumber = DEFAULT_WHATSAPP_NUMBER,
}: FooterProps) {
  const whatsappHref = buildWhatsappContactUrl(whatsappNumber);

  return (
    <footer className="mt-16 border-t border-slate-200 bg-slate-900 text-slate-300">
      <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
        <div className="grid gap-8 md:grid-cols-4">
          <div className="md:col-span-2">
            <Link
              href="/"
              className="inline-flex items-center gap-2.5 text-lg font-extrabold tracking-tight text-white"
            >
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-600 text-white">
                <GraduationCap className="h-5 w-5 text-accent-300" aria-hidden="true" />
              </span>
              <span>{brandName}</span>
            </Link>
            <p className="mt-3 max-w-md text-sm leading-relaxed text-slate-400">
              {brandTagline}. Akses video materi terstruktur, modul PDF siap
              unduh, dan kuis latihan ber-pembahasan dari jenjang SD hingga
              Kuliah.
            </p>
            <a
              href={whatsappHref}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-4 inline-flex items-center gap-2 rounded-xl bg-success-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-success-700"
            >
              <MessageCircle className="h-4 w-4" aria-hidden="true" />
              <span>Hubungi Admin via WhatsApp</span>
            </a>
          </div>

          <div>
            <h2 className="text-sm font-bold uppercase tracking-wider text-white">
              Jelajahi
            </h2>
            <ul className="mt-3 space-y-2 text-sm">
              <li>
                <Link href="/" className="transition hover:text-brand-400">
                  Beranda
                </Link>
              </li>
              <li>
                <Link href="/kelas" className="transition hover:text-brand-400">
                  Katalog Kelas
                </Link>
              </li>
              <li>
                <Link
                  href="/pengajar-kami"
                  className="transition hover:text-brand-400"
                >
                  Pengajar Kami
                </Link>
              </li>
              <li>
                <Link
                  href="/kelas?harga=preview"
                  className="transition hover:text-brand-400"
                >
                  Ada Preview Gratis
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <h2 className="text-sm font-bold uppercase tracking-wider text-white">
              Jenjang & Akun
            </h2>
            <ul className="mt-3 space-y-2 text-sm">
              <li>
                <Link
                  href="/kelas?kategori=sd"
                  className="transition hover:text-brand-400"
                >
                  Kelas SD
                </Link>
              </li>
              <li>
                <Link
                  href="/kelas?kategori=smp"
                  className="transition hover:text-brand-400"
                >
                  Kelas SMP
                </Link>
              </li>
              <li>
                <Link
                  href="/kelas?kategori=sma"
                  className="transition hover:text-brand-400"
                >
                  Kelas SMA
                </Link>
              </li>
              <li>
                <Link
                  href="/kelas?kategori=kuliah"
                  className="transition hover:text-brand-400"
                >
                  Kelas Kuliah
                </Link>
              </li>
              <li className="pt-1">
                <Link
                  href="/masuk"
                  className="font-semibold text-accent-300 transition hover:text-accent-200"
                >
                  Masuk / Daftar Akun
                </Link>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-10 flex flex-col items-start justify-between gap-3 border-t border-slate-800 pt-6 text-xs text-slate-500 sm:flex-row sm:items-center">
          <p>
            © {new Date().getFullYear()} {brandName}. Seluruh hak cipta
            dilindungi.
          </p>
          <p>Platform Belajar Video, Modul PDF & Kuis Terstruktur.</p>
        </div>
      </div>
    </footer>
  );
}
