import type { Metadata } from "next";
import { requirePageUser } from "@/lib/auth";
import { getSiteSettings } from "@/lib/catalog";
import { AdminSettingsForm } from "../_components/AdminSettingsForm";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Panel Admin — Pengaturan Situs",
  description:
    "Atur nama brand, tagline platform, dan nomor WhatsApp Admin untuk konfirmasi unlock kelas.",
};

export default async function AdminSettingsPage() {
  await requirePageUser(["ADMIN"]);
  const settings = await getSiteSettings();

  return <AdminSettingsForm initialSettings={settings} />;
}
