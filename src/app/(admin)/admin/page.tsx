import type { Metadata } from "next";
import { requirePageUser } from "@/lib/auth";
import { getAdminOverviewData } from "@/lib/admin-service";
import { AdminOverviewClient } from "./_components/AdminOverviewClient";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Panel Admin — Unlock Akses Kelas",
  description:
    "Kelola antrean unlock kelas berbayar, unlock manual berdasarkan email siswa, dan pantau ringkasan platform.",
};

export default async function AdminOverviewPage() {
  await requirePageUser(["ADMIN"]);
  const overviewData = await getAdminOverviewData();

  return <AdminOverviewClient initialData={overviewData} />;
}
