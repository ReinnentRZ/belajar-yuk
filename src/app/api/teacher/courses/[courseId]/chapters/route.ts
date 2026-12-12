import { NextResponse } from "next/server";
import { parseJsonWithSchema, requireApiUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import {
  assertCourseManagerAccess,
  ChapterCreateSchema,
} from "@/lib/teacher-service";

export const dynamic = "force-dynamic";

export async function POST(
  req: Request,
  context: { params: Promise<{ courseId: string }> },
) {
  const auth = await requireApiUser(["TEACHER", "ADMIN"]);
  if (auth.response) {
    return auth.response;
  }

  const { courseId } = await context.params;
  const trimmedId = courseId?.trim();
  if (!trimmedId) {
    return NextResponse.json(
      { error: "ID kelas tidak valid." },
      { status: 400 },
    );
  }

  const course = await prisma.course.findUnique({
    where: { id: trimmedId },
    select: { id: true, teacherId: true },
  });

  if (!course) {
    return NextResponse.json(
      { error: "Kelas tidak ditemukan." },
      { status: 404 },
    );
  }

  if (!assertCourseManagerAccess(course.teacherId, auth.user)) {
    return NextResponse.json(
      { error: "Anda tidak memiliki izin untuk menambah bab pada kelas ini." },
      { status: 403 },
    );
  }

  const parsed = await parseJsonWithSchema(req, ChapterCreateSchema);
  if (!parsed.ok) {
    return parsed.response;
  }

  const chapter = await prisma.$transaction(async (tx) => {
    const agg = await tx.chapter.aggregate({
      where: { courseId: course.id },
      _max: { order: true },
    });

    return tx.chapter.create({
      data: {
        courseId: course.id,
        title: parsed.data.title,
        order: (agg._max.order ?? 0) + 1,
      },
    });
  });

  return NextResponse.json(
    {
      chapter: {
        id: chapter.id,
        title: chapter.title,
        order: chapter.order,
        lessons: [],
      },
    },
    { status: 201 },
  );
}
