import { NextResponse } from "next/server";
import { requireApiUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import {
  assertCourseManagerAccess,
  cleanupUploadFiles,
  computeReorderedItems,
  extractLessonRequestPayload,
  normalizeLessonInput,
  readMultipartOrJsonRequest,
  toTeacherEditorLesson,
  validateAndSaveTeacherUpload,
} from "@/lib/teacher-service";

export const dynamic = "force-dynamic";

export async function PATCH(
  req: Request,
  context: { params: Promise<{ lessonId: string }> },
) {
  const auth = await requireApiUser(["TEACHER", "ADMIN"]);
  if (auth.response) {
    return auth.response;
  }

  const { lessonId } = await context.params;
  const trimmedId = lessonId?.trim();
  if (!trimmedId) {
    return NextResponse.json(
      { error: "ID materi tidak valid." },
      { status: 400 },
    );
  }

  const existing = await prisma.lesson.findUnique({
    where: { id: trimmedId },
    select: {
      id: true,
      chapterId: true,
      title: true,
      type: true,
      order: true,
      isPreview: true,
      youtubeUrl: true,
      contentText: true,
      pdfPath: true,
      pdfOriginalName: true,
      chapter: {
        select: {
          id: true,
          courseId: true,
          course: {
            select: { id: true, teacherId: true },
          },
        },
      },
      questions: {
        orderBy: [{ order: "asc" }, { id: "asc" }],
      },
    },
  });

  if (!existing) {
    return NextResponse.json(
      { error: "Materi tidak ditemukan." },
      { status: 404 },
    );
  }

  if (!assertCourseManagerAccess(existing.chapter.course.teacherId, auth.user)) {
    return NextResponse.json(
      { error: "Anda tidak memiliki izin untuk mengubah materi ini." },
      { status: 403 },
    );
  }

  const parsedPayload = await readMultipartOrJsonRequest(req);
  if (!parsedPayload.ok) {
    return NextResponse.json({ error: parsedPayload.error }, { status: 400 });
  }

  if (
    parsedPayload.kind === "json" &&
    (parsedPayload.body.direction === "up" ||
      parsedPayload.body.direction === "down")
  ) {
    const direction = parsedPayload.body.direction;
    const updatedLesson = await prisma.$transaction(async (tx) => {
      const siblings = await tx.lesson.findMany({
        where: { chapterId: existing.chapterId },
        orderBy: [{ order: "asc" }, { id: "asc" }],
        select: { id: true, order: true },
      });

      const updates = computeReorderedItems(siblings, existing.id, direction);
      for (const item of updates) {
        await tx.lesson.update({
          where: { id: item.id },
          data: { order: item.order },
        });
      }

      return tx.lesson.findUnique({
        where: { id: existing.id },
        include: {
          questions: {
            orderBy: [{ order: "asc" }, { id: "asc" }],
          },
        },
      });
    });

    return NextResponse.json(
      {
        lesson: updatedLesson ? toTeacherEditorLesson(updatedLesson) : null,
      },
      { status: 200 },
    );
  }

  const extracted = extractLessonRequestPayload(parsedPayload, existing.type);
  if (!extracted.ok) {
    return NextResponse.json({ error: extracted.error }, { status: 400 });
  }

  const normalized = normalizeLessonInput(extracted.rawInput);
  if (!normalized.ok) {
    return NextResponse.json({ error: normalized.error }, { status: 400 });
  }

  let uploadedPdfPath: string | null = null;
  let uploadedPdfOriginalName: string | null = null;

  if (normalized.data.type === "MATERIAL" && extracted.pdfFile) {
    const uploaded = await validateAndSaveTeacherUpload(
      "pdfs",
      extracted.pdfFile,
    );
    if (!uploaded.ok) {
      return NextResponse.json(
        { error: uploaded.error },
        { status: uploaded.status },
      );
    }
    uploadedPdfPath = uploaded.storedName;
    uploadedPdfOriginalName = uploaded.originalName;
  }

  let nextPdfPath: string | null = existing.pdfPath;
  let nextPdfOriginalName: string | null = existing.pdfOriginalName;
  let oldPdfToDelete: string | null = null;

  if (normalized.data.type === "QUIZ") {
    nextPdfPath = null;
    nextPdfOriginalName = null;
    oldPdfToDelete = existing.pdfPath;
  } else if (uploadedPdfPath) {
    nextPdfPath = uploadedPdfPath;
    nextPdfOriginalName = uploadedPdfOriginalName;
    oldPdfToDelete = existing.pdfPath;
  } else if (extracted.removePdf) {
    nextPdfPath = null;
    nextPdfOriginalName = null;
    oldPdfToDelete = existing.pdfPath;
  }

  try {
    const updated = await prisma.$transaction(async (tx) => {
      await tx.lesson.update({
        where: { id: existing.id },
        data: {
          title: normalized.data.title,
          type: normalized.data.type,
          isPreview: normalized.data.isPreview,
          youtubeUrl: normalized.data.youtubeUrl,
          contentText: normalized.data.contentText,
          pdfPath: nextPdfPath,
          pdfOriginalName: nextPdfOriginalName,
        },
      });

      await tx.quizQuestion.deleteMany({
        where: { lessonId: existing.id },
      });

      if (normalized.data.type === "QUIZ") {
        await tx.quizQuestion.createMany({
          data: normalized.data.questions.map((question, idx) => ({
            lessonId: existing.id,
            order: idx + 1,
            questionText: question.questionText,
            optionsJson: question.options,
            correctIndex: question.correctIndex,
            explanation: question.explanation,
          })),
        });
      }

      return tx.lesson.findUniqueOrThrow({
        where: { id: existing.id },
        include: {
          questions: {
            orderBy: [{ order: "asc" }, { id: "asc" }],
          },
        },
      });
    });

    if (oldPdfToDelete && oldPdfToDelete !== nextPdfPath) {
      await cleanupUploadFiles([], [oldPdfToDelete]);
    }

    return NextResponse.json(
      { lesson: toTeacherEditorLesson(updated) },
      { status: 200 },
    );
  } catch (error) {
    if (uploadedPdfPath) {
      await cleanupUploadFiles([], [uploadedPdfPath]);
    }
    throw error;
  }
}

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ lessonId: string }> },
) {
  const auth = await requireApiUser(["TEACHER", "ADMIN"]);
  if (auth.response) {
    return auth.response;
  }

  const { lessonId } = await context.params;
  const trimmedId = lessonId?.trim();
  if (!trimmedId) {
    return NextResponse.json(
      { error: "ID materi tidak valid." },
      { status: 400 },
    );
  }

  const existing = await prisma.lesson.findUnique({
    where: { id: trimmedId },
    select: {
      id: true,
      pdfPath: true,
      chapter: {
        select: {
          course: {
            select: { teacherId: true },
          },
        },
      },
    },
  });

  if (!existing) {
    return NextResponse.json(
      { error: "Materi tidak ditemukan." },
      { status: 404 },
    );
  }

  if (!assertCourseManagerAccess(existing.chapter.course.teacherId, auth.user)) {
    return NextResponse.json(
      { error: "Anda tidak memiliki izin untuk menghapus materi ini." },
      { status: 403 },
    );
  }

  await prisma.lesson.delete({
    where: { id: existing.id },
  });

  await cleanupUploadFiles([], [existing.pdfPath]);

  return NextResponse.json(
    { deleted: true, lessonId: existing.id },
    { status: 200 },
  );
}
