import { NextResponse } from "next/server";
import { z } from "zod";
import { requireApiUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { calculateCourseProgress } from "@/lib/learning";

export const dynamic = "force-dynamic";

const ProgressBodySchema = z.object({
  completed: z.boolean().optional(),
});

export async function POST(
  req: Request,
  context: { params: Promise<{ lessonId: string }> },
) {
  const auth = await requireApiUser();
  if (auth.response) {
    return auth.response;
  }

  const { lessonId } = await context.params;
  const trimmedLessonId = lessonId?.trim();
  if (!trimmedLessonId) {
    return NextResponse.json(
      { error: "ID materi tidak valid." },
      { status: 400 },
    );
  }

  let desiredCompleted: boolean | undefined;
  const rawBody = await req.text();
  if (rawBody.trim().length > 0) {
    let parsedJson: unknown;
    try {
      parsedJson = JSON.parse(rawBody);
    } catch {
      return NextResponse.json(
        { error: "Format permintaan JSON tidak valid." },
        { status: 400 },
      );
    }

    const parsed = ProgressBodySchema.safeParse(parsedJson);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Data progres tidak valid." },
        { status: 400 },
      );
    }
    desiredCompleted = parsed.data.completed;
  }

  const lesson = await prisma.lesson.findUnique({
    where: { id: trimmedLessonId },
    select: {
      id: true,
      type: true,
      chapter: {
        select: {
          courseId: true,
          course: {
            select: {
              id: true,
              status: true,
            },
          },
        },
      },
    },
  });

  if (!lesson) {
    return NextResponse.json(
      { error: "Materi tidak ditemukan." },
      { status: 404 },
    );
  }

  if (lesson.chapter.course.status !== "PUBLISHED") {
    return NextResponse.json(
      { error: "Progres hanya dapat dicatat pada kelas yang telah dipublikasikan." },
      { status: 403 },
    );
  }

  const enrollment = await prisma.enrollment.findUnique({
    where: {
      userId_courseId: {
        userId: auth.user.id,
        courseId: lesson.chapter.course.id,
      },
    },
    select: { status: true },
  });

  if (!enrollment || enrollment.status !== "ACTIVE") {
    return NextResponse.json(
      { error: "Anda harus memiliki akses kelas aktif untuk menyimpan progres." },
      { status: 403 },
    );
  }

  if (lesson.type !== "MATERIAL") {
    return NextResponse.json(
      { error: "Status selesai kuis dicatat otomatis saat kuis dikirim." },
      { status: 400 },
    );
  }

  const result = await prisma.$transaction(async (tx) => {
    const existing = await tx.lessonProgress.findUnique({
      where: {
        userId_lessonId: {
          userId: auth.user.id,
          lessonId: lesson.id,
        },
      },
      select: { id: true },
    });

    const targetCompleted =
      desiredCompleted !== undefined ? desiredCompleted : !existing;

    if (targetCompleted) {
      await tx.lessonProgress.upsert({
        where: {
          userId_lessonId: {
            userId: auth.user.id,
            lessonId: lesson.id,
          },
        },
        create: {
          userId: auth.user.id,
          lessonId: lesson.id,
        },
        update: {
          completedAt: new Date(),
        },
      });
    } else if (existing) {
      await tx.lessonProgress.deleteMany({
        where: {
          userId: auth.user.id,
          lessonId: lesson.id,
        },
      });
    }

    const [totalLessons, completedLessons] = await Promise.all([
      tx.lesson.count({
        where: { chapter: { courseId: lesson.chapter.course.id } },
      }),
      tx.lessonProgress.count({
        where: {
          userId: auth.user.id,
          lesson: { chapter: { courseId: lesson.chapter.course.id } },
        },
      }),
    ]);

    return {
      completed: targetCompleted,
      progressPercent: calculateCourseProgress(completedLessons, totalLessons),
    };
  });

  return NextResponse.json(result, { status: 200 });
}
