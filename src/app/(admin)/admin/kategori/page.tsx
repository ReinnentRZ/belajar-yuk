import type { Metadata } from "next";
import { requirePageUser } from "@/lib/auth";
import { listAdminCategories } from "@/lib/admin-service";
import { AdminCategoriesClient } from "../_components/AdminCategoriesClient";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Panel Admin — Kategori Jenjang",
  description:
    "Kelola kategori jenjang belajar SD, SMP, SMA, Kuliah, dan kategori khusus katalog.",
};

export default async function AdminCategoriesPage() {
  await requirePageUser(["ADMIN"]);
  const categories = await listAdminCategories();

  return <AdminCategoriesClient initialCategories={categories} />;
}
