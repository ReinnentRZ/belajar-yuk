import { NextResponse } from "next/server";
import { parseJsonWithSchema, requireApiUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import {
  assertCourseManagerAccess,
  ChapterUpdateSchema,
  cleanupUploadFiles,
  computeReorderedItems,
} from "@/lib/teacher-service";

export const dynamic = "force-dynamic";

export async function PATCH(
  req: Request,
  context: { params: Promise<{ chapterId: string }> },
) {
  const auth = await requireApiUser(["TEACHER", "ADMIN"]);
  if (auth.response) {
    return auth.response;
  }

  const { chapterId } = await context.params;
  const trimmedId = chapterId?.trim();
  if (!trimmedId) {
    return NextResponse.json(
      { error: "ID bab tidak valid." },
      { status: 400 },
    );
  }

  const existing = await prisma.chapter.findUnique({
    where: { id: trimmedId },
    select: {
      id: true,
      courseId: true,
      title: true,
      order: true,
      course: {
        select: { id: true, teacherId: true },
      },
    },
  });

  if (!existing) {
    return NextResponse.json(
      { error: "Bab tidak ditemukan." },
      { status: 404 },
    );
  }

  if (!assertCourseManagerAccess(existing.course.teacherId, auth.user)) {
    return NextResponse.json(
      { error: "Anda tidak memiliki izin untuk mengubah bab ini." },
      { status: 403 },
    );
  }

  const parsed = await parseJsonWithSchema(req, ChapterUpdateSchema);
  if (!parsed.ok) {
    return parsed.response;
  }

  const result = await prisma.$transaction(async (tx) => {
    if (parsed.data.direction) {
      const siblings = await tx.chapter.findMany({
        where: { courseId: existing.courseId },
        orderBy: [{ order: "asc" }, { id: "asc" }],
        select: { id: true, order: true },
      });

      const updates = computeReorderedItems(
        siblings,
        existing.id,
        parsed.data.direction,
      );
      for (const item of updates) {
        await tx.chapter.update({
          where: { id: item.id },
          data: { order: item.order },
        });
      }
    }

    if (parsed.data.title !== undefined) {
      await tx.chapter.update({
        where: { id: existing.id },
        data: { title: parsed.data.title },
      });
    }

    return tx.chapter.findUnique({
      where: { id: existing.id },
      select: {
        id: true,
        courseId: true,
        title: true,
        order: true,
      },
    });
  });

  return NextResponse.json({ chapter: result }, { status: 200 });
}

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ chapterId: string }> },
) {
  const auth = await requireApiUser(["TEACHER", "ADMIN"]);
  if (auth.response) {
    return auth.response;
  }

  const { chapterId } = await context.params;
  const trimmedId = chapterId?.trim();
  if (!trimmedId) {
    return NextResponse.json(
      { error: "ID bab tidak valid." },
      { status: 400 },
    );
  }

  const existing = await prisma.chapter.findUnique({
    where: { id: trimmedId },
    select: {
      id: true,
      course: {
        select: { id: true, teacherId: true },
      },
      lessons: {
        select: { pdfPath: true },
      },
    },
  });

  if (!existing) {
    return NextResponse.json(
      { error: "Bab tidak ditemukan." },
      { status: 404 },
    );
  }

  if (!assertCourseManagerAccess(existing.course.teacherId, auth.user)) {
    return NextResponse.json(
      { error: "Anda tidak memiliki izin untuk menghapus bab ini." },
      { status: 403 },
    );
  }

  const pdfPaths = existing.lessons.map((lesson) => lesson.pdfPath);

  await prisma.chapter.delete({
    where: { id: existing.id },
  });

  await cleanupUploadFiles([], pdfPaths);

  return NextResponse.json(
    { deleted: true, chapterId: existing.id },
    { status: 200 },
  );
}
