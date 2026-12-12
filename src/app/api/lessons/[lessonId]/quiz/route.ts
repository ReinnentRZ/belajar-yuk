import { NextResponse } from "next/server";
import { z } from "zod";
import { parseJsonWithSchema, requireApiUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { calculateCourseProgress, gradeQuizSubmission } from "@/lib/learning";

export const dynamic = "force-dynamic";

const QuizSubmissionSchema = z.object({
  answers: z.record(z.string().min(1), z.number().int().min(0).max(50)),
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
      { error: "ID kuis tidak valid." },
      { status: 400 },
    );
  }

  const parsed = await parseJsonWithSchema(req, QuizSubmissionSchema);
  if (!parsed.ok) {
    return parsed.response;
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
      questions: {
        orderBy: { order: "asc" },
        select: {
          id: true,
          correctIndex: true,
          explanation: true,
        },
      },
    },
  });

  if (!lesson) {
    return NextResponse.json(
      { error: "Kuis tidak ditemukan." },
      { status: 404 },
    );
  }

  if (lesson.chapter.course.status !== "PUBLISHED") {
    return NextResponse.json(
      { error: "Kuis hanya dapat dikerjakan pada kelas yang telah dipublikasikan." },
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
      { error: "Anda harus memiliki akses kelas aktif untuk mengerjakan kuis." },
      { status: 403 },
    );
  }

  if (lesson.type !== "QUIZ") {
    return NextResponse.json(
      { error: "Materi ini bukan merupakan kuis evaluasi." },
      { status: 400 },
    );
  }

  const sanitizedAnswers: Record<string, number> = {};
  for (const question of lesson.questions) {
    if (Object.prototype.hasOwnProperty.call(parsed.data.answers, question.id)) {
      sanitizedAnswers[question.id] = parsed.data.answers[question.id];
    }
  }

  const grading = gradeQuizSubmission(lesson.questions, sanitizedAnswers);

  const txResult = await prisma.$transaction(async (tx) => {
    await tx.quizAttempt.create({
      data: {
        userId: auth.user.id,
        lessonId: lesson.id,
        answersJson: sanitizedAnswers,
        score: grading.score,
      },
    });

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

    const [aggregateBest, totalLessons, completedLessons] = await Promise.all([
      tx.quizAttempt.aggregate({
        where: {
          userId: auth.user.id,
          lessonId: lesson.id,
        },
        _max: {
          score: true,
        },
      }),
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
      bestScore: Math.max(grading.score, aggregateBest._max.score ?? 0),
      progressPercent: calculateCourseProgress(completedLessons, totalLessons),
    };
  });

  return NextResponse.json(
    {
      score: grading.score,
      correctCount: grading.correctCount,
      totalQuestions: grading.totalQuestions,
      results: grading.results,
      bestScore: txResult.bestScore,
      progressPercent: txResult.progressPercent,
    },
    { status: 200 },
  );
}
