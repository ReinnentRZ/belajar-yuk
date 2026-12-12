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
    } catch {
      setMenuOpen(false);
    } finally {
      setLoggingOut(false);
    }
  }

  return (
    <header className="sticky top-0 z-40 border-b border-slate-900/10 bg-white/95 text-slate-900 backdrop-blur-sm">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
        <Link
          href="/"
          className="inline-flex min-w-0 items-center gap-2.5 text-base font-semibold tracking-tight text-slate-900 transition-colors hover:text-brand-700"
        >
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-brand-600 text-white">
            <GraduationCap className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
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
                className={`rounded-lg px-3.5 py-2 text-sm font-medium transition-colors ${
                  active
                    ? "bg-slate-100 text-slate-900"
                    : "text-slate-600 hover:bg-slate-100/70 hover:text-slate-900"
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
                className="inline-flex items-center gap-1.5 rounded-lg bg-brand-600 px-3.5 py-2 text-sm font-medium text-white transition-colors hover:bg-brand-700"
              >
                <LayoutDashboard className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                <span>Dashboard</span>
              </Link>

              <div className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5">
                <AvatarBadge
                  name={user.name}
                  avatarUrl={user.avatarUrl}
                  size="xs"
                />
                <div className="flex items-center gap-1.5 text-xs">
                  <span className="max-w-[120px] truncate font-medium text-slate-900">
                    {user.name}
                  </span>
                  <span className="rounded-md bg-slate-200/80 px-1.5 py-0.5 text-[11px] font-medium text-slate-700">
                    {ROLE_LABELS[user.role]}
                  </span>
                </div>
              </div>

              <button
                type="button"
                onClick={handleLogout}
                disabled={loggingOut}
                title="Keluar dari akun"
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 hover:text-slate-900 disabled:opacity-60"
              >
                <LogOut className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                <span>{loggingOut ? "Keluar..." : "Keluar"}</span>
              </button>
            </>
          ) : (
            <>
              <Link
                href="/masuk"
                className="rounded-lg px-3.5 py-2 text-sm font-medium text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900"
              >
                Masuk
              </Link>
              <Link
                href="/daftar"
                className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-slate-800"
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
          className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 transition-colors hover:bg-slate-100 md:hidden"
        >
          {menuOpen ? (
            <X className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
          ) : (
            <Menu className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
          )}
        </button>
      </div>

      {menuOpen && (
        <div
          id="mobile-nav-drawer"
          className="border-t border-slate-200 bg-white px-4 pb-5 pt-3 shadow-sm md:hidden"
        >
          <nav aria-label="Menu navigasi mobile" className="space-y-1">
            {NAV_LINKS.map((item) => {
              const active = isLinkActive(pathname, item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMenuOpen(false)}
                  className={`block rounded-lg px-3.5 py-2.5 text-sm font-medium transition-colors ${
                    active
                      ? "bg-slate-100 text-slate-900"
                      : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>

          <div className="mt-4 border-t border-slate-200 pt-4">
            {user ? (
              <div className="space-y-3">
                <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5">
                  <AvatarBadge
                    name={user.name}
                    avatarUrl={user.avatarUrl}
                    size="sm"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-slate-900">
                      {user.name}
                    </p>
                    <p className="text-xs text-slate-500">
                      {ROLE_LABELS[user.role]}
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <Link
                    href={user.dashboardPath}
                    onClick={() => setMenuOpen(false)}
                    className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-brand-600 px-3 py-2.5 text-sm font-medium text-white transition-colors hover:bg-brand-700"
                  >
                    <LayoutDashboard className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                    <span>Dashboard</span>
                  </Link>
                  <button
                    type="button"
                    onClick={handleLogout}
                    disabled={loggingOut}
                    className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-100 disabled:opacity-60"
                  >
                    <LogOut className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                    <span>{loggingOut ? "Keluar..." : "Keluar"}</span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2">
                <Link
                  href="/masuk"
                  onClick={() => setMenuOpen(false)}
                  className="inline-flex items-center justify-center rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50"
                >
                  Masuk
                </Link>
                <Link
                  href="/daftar"
                  onClick={() => setMenuOpen(false)}
                  className="inline-flex items-center justify-center rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-slate-800"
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
