import type { Metadata } from "next";
import { requirePageUser } from "@/lib/auth";
import { listAdminCourses } from "@/lib/admin-service";
import { AdminCoursesClient } from "../_components/AdminCoursesClient";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Panel Admin — Supervisi Kelas",
  description:
    "Pantau seluruh kelas dari semua pengajar, buat kelas baru, alihkan pengajar, terbitkan atau arsipkan kelas.",
};

export default async function AdminCoursesPage() {
  await requirePageUser(["ADMIN"]);
  const { courses, categories, teachers } = await listAdminCourses();

  return (
    <AdminCoursesClient
      initialCourses={courses}
      categories={categories}
      teachers={teachers}
    />
  );
}
