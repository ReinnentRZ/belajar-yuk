import type { Metadata } from "next";
import { requirePageUser } from "@/lib/auth";
import { listAdminUsers } from "@/lib/admin-service";
import { AdminUsersClient } from "../_components/AdminUsersClient";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Panel Admin — Manajemen Pengguna",
  description:
    "Kelola akun siswa dan pengajar, buat akun pengajar baru, ubah peran, dan reset password darurat.",
};

export default async function AdminUsersPage() {
  const admin = await requirePageUser(["ADMIN"]);
  const { users, counts } = await listAdminUsers();

  return (
    <AdminUsersClient
      initialUsers={users}
      initialCounts={counts}
      currentAdminId={admin.id}
    />
  );
}
