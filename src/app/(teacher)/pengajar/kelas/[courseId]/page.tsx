import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { getDashboardPathForRole, requirePageUser } from "@/lib/auth";
import {
  getTeacherCourseEditorData,
  listCategoriesForSelect,
} from "@/lib/teacher-service";
import { TeacherCourseWorkspace } from "../../_components/TeacherCourseWorkspace";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Kelola Kelas & Kurikulum",
  description:
    "Edit informasi kelas, susun bab materi, unggah modul PDF, kelola kuis, dan lihat progres siswa aktif.",
};

interface TeacherCourseEditorPageProps {
  params: Promise<{ courseId: string }>;
}

export default async function TeacherCourseEditorPage({
  params,
}: TeacherCourseEditorPageProps) {
  const { courseId } = await params;
  const user = await requirePageUser(["TEACHER", "ADMIN"]);
  const result = await getTeacherCourseEditorData(courseId, user);

  if (!result.ok) {
    if (result.status === 404) {
      notFound();
    }
    redirect(getDashboardPathForRole(user.role));
  }

  const categories = await listCategoriesForSelect();

  return (
    <TeacherCourseWorkspace
      initialData={result.data}
      categories={categories}
    />
  );
}
