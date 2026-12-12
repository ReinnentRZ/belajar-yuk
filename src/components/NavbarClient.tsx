"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import type { Role } from "@prisma/client";
import {
  GraduationCap,
  LayoutDashboard,
  LogOut,
  Menu,
  X,
} from "lucide-react";
import { AvatarBadge } from "./AvatarBadge";

interface NavbarUserSummary {
  name: string;
  role: Role;
  avatarUrl: string | null;
  dashboardPath: string;
}

interface NavbarClientProps {
  brandName: string;
  user: NavbarUserSummary | null;
  activePath?: "/" | "/kelas" | "/pengajar-kami";
}

const NAV_LINKS = [
  { href: "/", label: "Beranda" },
  { href: "/kelas", label: "Kelas" },
  { href: "/pengajar-kami", label: "Pengajar" },
] as const;

const ROLE_LABELS: Record<Role, string> = {
  STUDENT: "Siswa",
  TEACHER: "Pengajar",
  ADMIN: "Admin",
};

function isLinkActive(pathname: string, href: string): boolean {
  if (href === "/") {
    return pathname === "/";
  }
  if (href === "/pengajar-kami") {
    return pathname === "/pengajar-kami" || pathname.startsWith("/pengajar/");
  }
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function NavbarClient({
  brandName,
  user,
  activePath,
}: NavbarClientProps) {
  const pathname = usePathname() || activePath || "/";
  const router = useRouter();
  const [menuOpen, setMenuOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  async function handleLogout() {
    if (loggingOut) {
      return;
    }
    setLoggingOut(true);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
      setMenuOpen(false);
      router.push("/");
      router.refresh();
    } finally {
      setLoggingOut(false);
    }
  }

  return (
    <header className="sticky top-0 z-40 border-b border-brand-500/30 bg-gradient-to-r from-brand-700 via-brand-600 to-brand-500 text-white shadow-sm">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
        <Link
          href="/"
          className="inline-flex items-center gap-2.5 text-lg font-extrabold tracking-tight text-white transition hover:opacity-95"
        >
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/15 ring-1 ring-white/25 backdrop-blur-sm">
            <GraduationCap className="h-5 w-5 text-accent-300" aria-hidden="true" />
          </span>
          <span className="truncate">{brandName}</span>
        </Link>

        <nav aria-label="Navigasi utama" className="hidden items-center gap-1 md:flex">
          {NAV_LINKS.map((item) => {
            const active = isLinkActive(pathname, item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`rounded-lg px-3.5 py-2 text-sm font-semibold transition ${
                  active
                    ? "bg-white/20 text-white shadow-inner"
                    : "text-brand-50 hover:bg-white/10 hover:text-white"
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="hidden items-center gap-2.5 md:flex">
          {user ? (
            <>
              <Link
                href={user.dashboardPath}
                className="inline-flex items-center gap-1.5 rounded-xl bg-accent-400 px-3.5 py-2 text-sm font-bold text-slate-950 shadow-sm transition hover:bg-accent-300"
              >
                <LayoutDashboard className="h-4 w-4" aria-hidden="true" />
                <span>Dashboard</span>
              </Link>

              <div className="inline-flex items-center gap-2 rounded-xl bg-white/15 px-2.5 py-1.5 ring-1 ring-white/20">
                <AvatarBadge
                  name={user.name}
                  avatarUrl={user.avatarUrl}
                  size="xs"
                />
                <div className="flex items-center gap-1.5 text-xs">
                  <span className="max-w-[120px] truncate font-semibold text-white">
                    {user.name}
                  </span>
                  <span className="rounded-md bg-brand-900/40 px-1.5 py-0.5 text-[10px] font-semibold text-brand-100">
                    {ROLE_LABELS[user.role]}
                  </span>
                </div>
              </div>

              <button
                type="button"
                onClick={handleLogout}
                disabled={loggingOut}
                title="Keluar dari akun"
                className="inline-flex items-center gap-1.5 rounded-xl border border-white/25 bg-white/10 px-3 py-2 text-xs font-semibold text-white transition hover:bg-white/20 disabled:opacity-60"
              >
                <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{loggingOut ? "Keluar..." : "Keluar"}</span>
              </button>
            </>
          ) : (
            <>
              <Link
                href="/masuk"
                className="rounded-xl border border-white/30 bg-white/10 px-4 py-2 text-sm font-semibold text-white transition hover:bg-white/20"
              >
                Masuk
              </Link>
              <Link
                href="/daftar"
                className="rounded-xl bg-accent-400 px-4 py-2 text-sm font-bold text-slate-950 shadow-sm transition hover:bg-accent-300"
              >
                Daftar
              </Link>
            </>
          )}
        </div>

        <button
          type="button"
          onClick={() => setMenuOpen((prev) => !prev)}
          aria-expanded={menuOpen}
          aria-controls="mobile-nav-drawer"
          aria-label={menuOpen ? "Tutup menu navigasi" : "Buka menu navigasi"}
          className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-white/15 text-white ring-1 ring-white/25 transition hover:bg-white/25 md:hidden"
        >
          {menuOpen ? (
            <X className="h-5 w-5" aria-hidden="true" />
          ) : (
            <Menu className="h-5 w-5" aria-hidden="true" />
          )}
        </button>
      </div>

      {menuOpen && (
        <div
          id="mobile-nav-drawer"
          className="border-t border-white/15 bg-brand-700 px-4 pb-5 pt-3 shadow-lg md:hidden"
        >
          <nav aria-label="Menu navigasi mobile" className="space-y-1">
            {NAV_LINKS.map((item) => {
              const active = isLinkActive(pathname, item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMenuOpen(false)}
                  className={`block rounded-xl px-3.5 py-2.5 text-sm font-semibold transition ${
                    active
                      ? "bg-white/20 text-white"
                      : "text-brand-50 hover:bg-white/10"
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>

          <div className="mt-4 border-t border-white/15 pt-4">
            {user ? (
              <div className="space-y-3">
                <div className="flex items-center gap-3 rounded-xl bg-white/10 px-3 py-2.5">
                  <AvatarBadge
                    name={user.name}
                    avatarUrl={user.avatarUrl}
                    size="sm"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-white">
                      {user.name}
                    </p>
                    <p className="text-xs text-brand-100">
                      {ROLE_LABELS[user.role]}
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <Link
                    href={user.dashboardPath}
                    onClick={() => setMenuOpen(false)}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-accent-400 px-3 py-2.5 text-sm font-bold text-slate-950 transition hover:bg-accent-300"
                  >
                    <LayoutDashboard className="h-4 w-4" aria-hidden="true" />
                    <span>Dashboard</span>
                  </Link>
                  <button
                    type="button"
                    onClick={handleLogout}
                    disabled={loggingOut}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-white/25 bg-white/10 px-3 py-2.5 text-sm font-semibold text-white transition hover:bg-white/20 disabled:opacity-60"
                  >
                    <LogOut className="h-4 w-4" aria-hidden="true" />
                    <span>{loggingOut ? "Keluar..." : "Keluar"}</span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2">
                <Link
                  href="/masuk"
                  onClick={() => setMenuOpen(false)}
                  className="inline-flex items-center justify-center rounded-xl border border-white/30 bg-white/10 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-white/20"
                >
                  Masuk
                </Link>
                <Link
                  href="/daftar"
                  onClick={() => setMenuOpen(false)}
                  className="inline-flex items-center justify-center rounded-xl bg-accent-400 px-4 py-2.5 text-sm font-bold text-slate-950 transition hover:bg-accent-300"
                >
                  Daftar
                </Link>
              </div>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
