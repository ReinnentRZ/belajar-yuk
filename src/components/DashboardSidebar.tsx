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
  panelTitle = "Panel pengelolaan",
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
  const badgeClass = isAdminTone
    ? "border-slate-200 bg-slate-100 text-slate-700"
    : "border-brand-200 bg-brand-50 text-brand-700";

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
    } catch {
      setDrawerOpen(false);
    } finally {
      setLoggingOut(false);
    }
  }

  function renderSidebarBody(onNavigate?: () => void) {
    return (
      <div className="flex h-full flex-col bg-white text-slate-900">
        {/* Brand & Role Header */}
        <div className="border-b border-slate-200 px-5 py-4">
          <div className="flex items-center justify-between gap-2">
            <Link
              href="/"
              onClick={onNavigate}
              className="inline-flex min-w-0 items-center gap-2.5 text-slate-900 transition-colors hover:text-brand-700"
            >
              <span
                className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-white ${
                  isAdminTone ? "bg-slate-900" : "bg-brand-600"
                }`}
              >
                <GraduationCap className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold tracking-tight text-slate-900">
                  {brandName}
                </p>
                <p className="truncate text-xs text-slate-500">
                  {panelTitle}
                </p>
              </div>
            </Link>

            {onNavigate && (
              <button
                type="button"
                onClick={onNavigate}
                aria-label="Tutup menu samping"
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100 lg:hidden"
              >
                <X className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
              </button>
            )}
          </div>

          <div className="mt-3">
            <span
              className={`inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-medium ${badgeClass}`}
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
                className={`flex items-center justify-between gap-2 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                  active
                    ? "bg-slate-100 text-slate-900"
                    : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                }`}
              >
                <span className="flex min-w-0 items-center gap-2.5">
                  <Icon
                    className={`h-4 w-4 shrink-0 ${
                      active ? "text-brand-600" : "text-slate-400"
                    }`}
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                  <span className="truncate">{item.label}</span>
                </span>
                {typeof item.badgeCount === "number" && item.badgeCount > 0 && (
                  <span className="rounded-md bg-cta-50 px-1.5 py-0.5 text-xs font-semibold tabular-nums text-cta-700">
                    {item.badgeCount}
                  </span>
                )}
              </Link>
            );
          })}

          <div className="my-3 border-t border-slate-200 pt-3">
            <Link
              href="/"
              onClick={onNavigate}
              className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-900"
            >
              <ExternalLink
                className="h-4 w-4 shrink-0 text-slate-400"
                strokeWidth={1.75}
                aria-hidden="true"
              />
              <span>Lihat katalog publik</span>
            </Link>
          </div>
        </nav>

        {/* User Footer & Logout */}
        <div className="border-t border-slate-200 p-4">
          <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 p-2.5">
            <AvatarBadge
              name={user.name}
              avatarUrl={user.avatarUrl}
              size="sm"
            />
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-semibold text-slate-900">
                {user.name}
              </p>
              <p className="truncate text-xs text-slate-500">{user.email}</p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleLogout}
            disabled={loggingOut}
            className="mt-2.5 inline-flex w-full items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 hover:text-slate-900 disabled:cursor-not-allowed disabled:opacity-60"
          >
            <LogOut className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
            <span>{loggingOut ? "Keluar..." : "Keluar dari akun"}</span>
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 lg:flex">
      {/* Desktop Left Sidebar */}
      <aside className="hidden border-r border-slate-200 bg-white lg:sticky lg:top-0 lg:flex lg:h-screen lg:w-64 lg:shrink-0 lg:flex-col">
        {renderSidebarBody()}
      </aside>

      {/* Mobile Top Bar */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 lg:hidden">
          <div className="flex min-w-0 items-center gap-2.5">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label="Buka menu navigasi"
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 transition-colors hover:bg-slate-100"
            >
              <Menu className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
            </button>
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-slate-900">
                {brandName}
              </p>
              <p className="truncate text-xs text-slate-500">
                {panelTitle}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span
              className={`rounded-md border px-2 py-0.5 text-xs font-medium ${badgeClass}`}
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
              className="fixed inset-0 bg-slate-950/40 backdrop-blur-sm"
              onClick={() => setDrawerOpen(false)}
            />
            <div className="relative z-10 flex h-full w-72 max-w-[85vw] flex-col border-r border-slate-200 bg-white shadow-xl">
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
