import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ClassroomShell } from "@/components/ClassroomShell";
import { getCurrentUser } from "@/lib/auth";
import { getSiteSettings } from "@/lib/catalog";
import { getClassroomData } from "@/lib/classroom";

export const dynamic = "force-dynamic";

interface ClassroomPageProps {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ lesson?: string }>;
}

export async function generateMetadata({
  params,
}: ClassroomPageProps): Promise<Metadata> {
  const { slug } = await params;
  const user = await getCurrentUser();
  const data = await getClassroomData(slug, user);

  if (!data) {
    return { title: "Kelas Tidak Ditemukan" };
  }

  return {
    title: `Belajar: ${data.course.title}`,
    description: data.course.summary,
  };
}

export default async function ClassroomPage({
  params,
  searchParams,
}: ClassroomPageProps) {
  const [{ slug }, resolvedSearchParams, siteSettings, user] =
    await Promise.all([
      params,
      searchParams,
      getSiteSettings(),
      getCurrentUser(),
    ]);

  const requestedLessonId =
    typeof resolvedSearchParams.lesson === "string"
      ? resolvedSearchParams.lesson
      : undefined;

  const classroomData = await getClassroomData(slug, user, requestedLessonId);
  if (!classroomData) {
    notFound();
  }

  return (
    <ClassroomShell
      brandName={siteSettings.brandName}
      data={classroomData}
    />
  );
}
