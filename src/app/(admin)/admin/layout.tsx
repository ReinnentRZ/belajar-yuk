import type { ReactNode } from "react";
import {
  DashboardSidebar,
  type DashboardNavItem,
} from "@/components/DashboardSidebar";
import { requirePageUser } from "@/lib/auth";
import { getMediaUrl, getSiteSettings } from "@/lib/catalog";
import { prisma } from "@/lib/db";

export const dynamic = "force-dynamic";

export default async function AdminDashboardLayout({
  children,
}: {
  children: ReactNode;
}) {
  const [user, siteSettings, pendingCount] = await Promise.all([
    requirePageUser(["ADMIN"]),
    getSiteSettings(),
    prisma.enrollment.count({ where: { status: "PENDING" } }),
  ]);

  const navItems: DashboardNavItem[] = [
    {
      href: "/admin",
      label: "Unlock Akses",
      icon: "unlock",
      exact: true,
      badgeCount: pendingCount,
    },
    {
      href: "/admin/kelas",
      label: "Supervisi Kelas",
      icon: "courses",
    },
    {
      href: "/admin/kategori",
      label: "Kategori Jenjang",
      icon: "categories",
    },
    {
      href: "/admin/pengguna",
      label: "Pengguna",
      icon: "users",
    },
    {
      href: "/admin/pengaturan",
      label: "Pengaturan Situs",
      icon: "settings",
    },
  ];

  return (
    <DashboardSidebar
      brandName={siteSettings.brandName}
      panelTitle="Panel Admin"
      roleBadge="Administrator"
      accentTone="admin"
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
