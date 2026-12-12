import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { getDashboardPathForRole, requirePageUser } from "@/lib/auth";
import { listActiveCourseTeachers } from "@/lib/admin-service";
import {
  getTeacherCourseEditorData,
  listCategoriesForSelect,
} from "@/lib/teacher-service";
import { AdminCourseWorkspace } from "../../_components/AdminCourseWorkspace";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Panel Admin — Kelola Kelas & Kurikulum",
  description:
    "Edit kurikulum kelas, alihkan pengajar, ubah status publikasi, dan pantau progres siswa.",
};

interface AdminCourseDetailPageProps {
  params: Promise<{ courseId: string }>;
}

export default async function AdminCourseDetailPage({
  params,
}: AdminCourseDetailPageProps) {
  const { courseId } = await params;
  const user = await requirePageUser(["ADMIN"]);
  const result = await getTeacherCourseEditorData(courseId, user);

  if (!result.ok) {
    if (result.status === 404) {
      notFound();
    }
    redirect(getDashboardPathForRole(user.role));
  }

  const [categories, teachers] = await Promise.all([
    listCategoriesForSelect(),
    listActiveCourseTeachers(),
  ]);

  return (
    <AdminCourseWorkspace
      initialData={result.data}
      categories={categories}
      teachers={teachers}
    />
  );
}
