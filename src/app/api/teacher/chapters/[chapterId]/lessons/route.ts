import { NextResponse } from "next/server";
import { requireApiUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import {
  assertCourseManagerAccess,
  cleanupUploadFiles,
  extractLessonRequestPayload,
  normalizeLessonInput,
  readMultipartOrJsonRequest,
  toTeacherEditorLesson,
  validateAndSaveTeacherUpload,
} from "@/lib/teacher-service";

export const dynamic = "force-dynamic";

export async function POST(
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

  const chapter = await prisma.chapter.findUnique({
    where: { id: trimmedId },
    select: {
      id: true,
      courseId: true,
      course: {
        select: { id: true, teacherId: true },
      },
    },
  });

  if (!chapter) {
    return NextResponse.json(
      { error: "Bab tidak ditemukan." },
      { status: 404 },
    );
  }

  if (!assertCourseManagerAccess(chapter.course.teacherId, auth.user)) {
    return NextResponse.json(
      { error: "Anda tidak memiliki izin untuk menambah materi pada bab ini." },
      { status: 403 },
    );
  }

  const parsedPayload = await readMultipartOrJsonRequest(req);
  if (!parsedPayload.ok) {
    return NextResponse.json({ error: parsedPayload.error }, { status: 400 });
  }

  const extracted = extractLessonRequestPayload(parsedPayload, "MATERIAL");
  if (!extracted.ok) {
    return NextResponse.json({ error: extracted.error }, { status: 400 });
  }

  const normalized = normalizeLessonInput(extracted.rawInput);
  if (!normalized.ok) {
    return NextResponse.json({ error: normalized.error }, { status: 400 });
  }

  let pdfPath: string | null = null;
  let pdfOriginalName: string | null = null;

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
    pdfPath = uploaded.storedName;
    pdfOriginalName = uploaded.originalName;
  }

  try {
    const created = await prisma.$transaction(async (tx) => {
      const agg = await tx.lesson.aggregate({
        where: { chapterId: chapter.id },
        _max: { order: true },
      });

      return tx.lesson.create({
        data: {
          chapterId: chapter.id,
          title: normalized.data.title,
          type: normalized.data.type,
          order: (agg._max.order ?? 0) + 1,
          isPreview: normalized.data.isPreview,
          youtubeUrl: normalized.data.youtubeUrl,
          contentText: normalized.data.contentText,
          pdfPath,
          pdfOriginalName,
          questions:
            normalized.data.type === "QUIZ"
              ? {
                  create: normalized.data.questions.map((question, idx) => ({
                    order: idx + 1,
                    questionText: question.questionText,
                    optionsJson: question.options,
                    correctIndex: question.correctIndex,
                    explanation: question.explanation,
                  })),
                }
              : undefined,
        },
        include: {
          questions: {
            orderBy: [{ order: "asc" }, { id: "asc" }],
          },
        },
      });
    });

    return NextResponse.json(
      { lesson: toTeacherEditorLesson(created) },
      { status: 201 },
    );
  } catch (error) {
    if (pdfPath) {
      await cleanupUploadFiles([], [pdfPath]);
    }
    throw error;
  }
}
