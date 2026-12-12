import type { ReactNode } from "react";
import { DashboardSidebar, type DashboardNavItem } from "@/components/DashboardSidebar";
import { requirePageUser } from "@/lib/auth";
import { getMediaUrl, getSiteSettings } from "@/lib/catalog";

export const dynamic = "force-dynamic";

const TEACHER_NAV_ITEMS: DashboardNavItem[] = [
  {
    href: "/pengajar",
    label: "Ringkasan & Kelas",
    icon: "dashboard",
    exact: true,
  },
  {
    href: "/pengajar/kelas/baru",
    label: "Buat Kelas Baru",
    icon: "plus",
    exact: true,
  },
  {
    href: "/pengajar/profil",
    label: "Profil Pengajar",
    icon: "profile",
    exact: true,
  },
];

export default async function TeacherDashboardLayout({
  children,
}: {
  children: ReactNode;
}) {
  const [user, siteSettings] = await Promise.all([
    requirePageUser(["TEACHER", "ADMIN"]),
    getSiteSettings(),
  ]);

  const navItems: DashboardNavItem[] =
    user.role === "ADMIN"
      ? [
          ...TEACHER_NAV_ITEMS,
          {
            href: "/admin",
            label: "Panel Admin",
            icon: "unlock",
            exact: false,
          },
        ]
      : TEACHER_NAV_ITEMS;

  return (
    <DashboardSidebar
      brandName={siteSettings.brandName}
      panelTitle="Panel Pengajar"
      roleBadge={user.role === "ADMIN" ? "Admin (Pengajar)" : "Pengajar"}
      accentTone="teacher"
      user={{
        name: user.name,
        email: user.email,
        avatarUrl: getMediaUrl("avatars", user.avatarPath),
      }}
      navItems={navItems}
    >
      {children}
    </DashboardSidebar>
  );
}
