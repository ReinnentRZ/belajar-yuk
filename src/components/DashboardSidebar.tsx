"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  BookOpen,
  ExternalLink,
  FolderKanban,
  GraduationCap,
  LayoutDashboard,
  LogOut,
  Menu,
  PlusCircle,
  Settings,
  ShieldCheck,
  UserCog,
  Users,
  X,
} from "lucide-react";
import { AvatarBadge } from "@/components/AvatarBadge";

export type DashboardNavIconKey =
  | "dashboard"
  | "courses"
  | "plus"
  | "profile"
  | "unlock"
  | "categories"
  | "users"
  | "settings";

export interface DashboardNavItem {
  href: string;
  label: string;
  icon: DashboardNavIconKey;
  exact?: boolean;
  badgeCount?: number;
}

export interface DashboardSidebarProps {
  brandName: string;
  panelTitle?: string;
  roleBadge: string;
  accentTone?: "teacher" | "admin";
  user: {
    name: string;
    email: string;
    avatarUrl: string | null;
  };
  navItems: DashboardNavItem[];
  children: ReactNode;
}

const ICON_MAP = {
  dashboard: LayoutDashboard,
  courses: BookOpen,
  plus: PlusCircle,
  profile: UserCog,
  unlock: ShieldCheck,
  categories: FolderKanban,
  users: Users,
  settings: Settings,
} as const;

function isNavItemActive(pathname: string, item: DashboardNavItem): boolean {
  if (item.exact) {
    return pathname === item.href;
  }
  return pathname === item.href || pathname.startsWith(`${item.href}/`);
}

export function DashboardSidebar({
  brandName,
  panelTitle = "Panel Pengelolaan",
  roleBadge,
  accentTone = "teacher",
  user,
  navItems,
  children,
}: DashboardSidebarProps) {
  const pathname = usePathname() || "";
  const router = useRouter();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  const isAdminTone = accentTone === "admin";
  const sidebarShellClass = isAdminTone
    ? "bg-slate-900 text-slate-100 border-r border-slate-800"
    : "bg-brand-900 text-white border-r border-brand-800";
  const headerAccentClass = isAdminTone
    ? "bg-amber-400/15 text-amber-300 ring-1 ring-amber-400/30"
    : "bg-accent-400 text-slate-950";
  const activeLinkClass = isAdminTone
    ? "bg-brand-600 text-white shadow-sm"
    : "bg-white/15 text-white shadow-sm ring-1 ring-white/20";
  const inactiveLinkClass = isAdminTone
    ? "text-slate-300 hover:bg-slate-800 hover:text-white"
    : "text-brand-100 hover:bg-white/10 hover:text-white";
  const dividerClass = isAdminTone ? "border-slate-800" : "border-brand-800";
  const cardBgClass = isAdminTone
    ? "bg-slate-800/80 border-slate-700"
    : "bg-brand-800/70 border-brand-700";

  async function handleLogout() {
    if (loggingOut) {
      return;
    }
    setLoggingOut(true);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
      setDrawerOpen(false);
      router.push("/");
      router.refresh();
    } finally {
      setLoggingOut(false);
    }
  }

  function renderSidebarBody(onNavigate?: () => void) {
    return (
      <div className="flex h-full flex-col">
        {/* Brand & Role Header */}
        <div className={`border-b px-5 py-5 ${dividerClass}`}>
          <div className="flex items-center justify-between gap-2">
            <Link
              href="/"
              onClick={onNavigate}
              className="inline-flex min-w-0 items-center gap-2.5 text-white transition hover:opacity-90"
            >
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/15 ring-1 ring-white/20">
                <GraduationCap
                  className="h-5 w-5 text-accent-300"
                  aria-hidden="true"
                />
              </span>
              <div className="min-w-0">
                <p className="truncate text-sm font-extrabold tracking-tight text-white">
                  {brandName}
                </p>
                <p className="truncate text-[11px] font-medium text-brand-200">
                  {panelTitle}
                </p>
              </div>
            </Link>

            {onNavigate && (
              <button
                type="button"
                onClick={onNavigate}
                aria-label="Tutup menu samping"
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-white/10 text-white hover:bg-white/20 lg:hidden"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            )}
          </div>

          <div className="mt-3">
            <span
              className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-bold ${headerAccentClass}`}
            >
              {roleBadge}
            </span>
          </div>
        </div>

        {/* Navigation */}
        <nav
          aria-label="Navigasi panel"
          className="flex-1 space-y-1 overflow-y-auto px-3 py-4"
        >
          {navItems.map((item) => {
            const Icon = ICON_MAP[item.icon] ?? LayoutDashboard;
            const active = isNavItemActive(pathname, item);
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={onNavigate}
                className={`flex items-center justify-between gap-2 rounded-xl px-3.5 py-2.5 text-sm font-semibold transition ${
                  active ? activeLinkClass : inactiveLinkClass
                }`}
              >
                <span className="flex min-w-0 items-center gap-2.5">
                  <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span className="truncate">{item.label}</span>
                </span>
                {typeof item.badgeCount === "number" && item.badgeCount > 0 && (
                  <span className="rounded-full bg-accent-400 px-2 py-0.5 text-[11px] font-extrabold text-slate-950">
                    {item.badgeCount}
                  </span>
                )}
              </Link>
            );
          })}

          <div className={`my-3 border-t pt-3 ${dividerClass}`}>
            <Link
              href="/"
              onClick={onNavigate}
              className={`flex items-center gap-2.5 rounded-xl px-3.5 py-2.5 text-sm font-medium transition ${inactiveLinkClass}`}
            >
              <ExternalLink className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Lihat Katalog Publik</span>
            </Link>
          </div>
        </nav>

        {/* User Footer & Logout */}
        <div className={`border-t p-4 ${dividerClass}`}>
          <div
            className={`flex items-center gap-3 rounded-xl border p-2.5 ${cardBgClass}`}
          >
            <AvatarBadge
              name={user.name}
              avatarUrl={user.avatarUrl}
              size="sm"
            />
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-bold text-white">
                {user.name}
              </p>
              <p className="truncate text-[11px] text-brand-200">{user.email}</p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleLogout}
            disabled={loggingOut}
            className="mt-2.5 inline-flex w-full items-center justify-center gap-2 rounded-xl border border-white/20 bg-white/10 px-3 py-2 text-xs font-bold text-white transition hover:bg-white/20 disabled:cursor-not-allowed disabled:opacity-60"
          >
            <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{loggingOut ? "Keluar..." : "Keluar dari Akun"}</span>
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 lg:flex">
      {/* Desktop Left Sidebar */}
      <aside
        className={`hidden lg:sticky lg:top-0 lg:flex lg:h-screen lg:w-64 lg:shrink-0 lg:flex-col ${sidebarShellClass}`}
      >
        {renderSidebarBody()}
      </aside>

      {/* Mobile Top Bar */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header
          className={`sticky top-0 z-30 flex h-14 items-center justify-between gap-3 border-b px-4 shadow-sm lg:hidden ${
            isAdminTone
              ? "border-slate-800 bg-slate-900 text-white"
              : "border-brand-700 bg-brand-700 text-white"
          }`}
        >
          <div className="flex min-w-0 items-center gap-2.5">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label="Buka menu navigasi"
              className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-white/15 text-white ring-1 ring-white/20 transition hover:bg-white/25"
            >
              <Menu className="h-5 w-5" aria-hidden="true" />
            </button>
            <div className="min-w-0">
              <p className="truncate text-sm font-extrabold text-white">
                {brandName}
              </p>
              <p className="truncate text-[11px] text-brand-100">
                {panelTitle}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span
              className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${headerAccentClass}`}
            >
              {roleBadge}
            </span>
            <AvatarBadge
              name={user.name}
              avatarUrl={user.avatarUrl}
              size="xs"
            />
          </div>
        </header>

        {/* Mobile Slide-Over Drawer */}
        {drawerOpen && (
          <div
            className="fixed inset-0 z-50 flex lg:hidden"
            role="dialog"
            aria-modal="true"
            aria-label="Menu navigasi panel"
          >
            <div
              className="fixed inset-0 bg-slate-950/60 backdrop-blur-sm"
              onClick={() => setDrawerOpen(false)}
            />
            <div
              className={`relative z-10 flex h-full w-72 max-w-[85vw] flex-col shadow-2xl ${sidebarShellClass}`}
            >
              {renderSidebarBody(() => setDrawerOpen(false))}
            </div>
          </div>
        )}

        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          {children}
        </main>
      </div>
    </div>
  );
}
