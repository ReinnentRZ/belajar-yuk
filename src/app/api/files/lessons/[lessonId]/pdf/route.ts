import type { EnrollmentStatus } from "@prisma/client";
import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import {
  buildPdfContentDisposition,
  canDownloadLessonPdf,
  openSafeFileStream,
} from "@/lib/file-access";
import { resolveSafeUploadPath } from "@/lib/storage";

export const dynamic = "force-dynamic";

export async function GET(
  _req: Request,
  context: { params: Promise<{ lessonId: string }> },
) {
  const { lessonId } = await context.params;
  const trimmedLessonId = lessonId?.trim();
  if (!trimmedLessonId) {
    return NextResponse.json(
      { error: "ID materi tidak valid." },
      { status: 400 },
    );
  }

  const lesson = await prisma.lesson.findUnique({
    where: { id: trimmedLessonId },
    select: {
      id: true,
      type: true,
      isPreview: true,
      pdfPath: true,
      pdfOriginalName: true,
      chapter: {
        select: {
          courseId: true,
          course: {
            select: {
              id: true,
              status: true,
              teacherId: true,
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

  const user = await getCurrentUser();
  let enrollmentStatus: EnrollmentStatus | null = null;

  if (
    user &&
    user.role !== "ADMIN" &&
    user.id !== lesson.chapter.course.teacherId
  ) {
    const enrollment = await prisma.enrollment.findUnique({
      where: {
        userId_courseId: {
          userId: user.id,
          courseId: lesson.chapter.course.id,
        },
      },
      select: { status: true },
    });
    enrollmentStatus = enrollment?.status ?? null;
  }

  const allowed = canDownloadLessonPdf({
    lessonType: lesson.type,
    isPreview: lesson.isPreview,
    courseStatus: lesson.chapter.course.status,
    courseTeacherId: lesson.chapter.course.teacherId,
    user: user ? { id: user.id, role: user.role } : null,
    enrollmentStatus,
  });

  if (!allowed) {
    return NextResponse.json(
      { error: "Anda tidak memiliki akses untuk mengunduh modul PDF ini." },
      { status: 403 },
    );
  }

  if (!lesson.pdfPath) {
    return NextResponse.json(
      { error: "File PDF tidak tersedia untuk materi ini." },
      { status: 404 },
    );
  }

  const filePath = resolveSafeUploadPath("pdfs", lesson.pdfPath);
  if (!filePath) {
    return NextResponse.json(
      { error: "File PDF tidak ditemukan." },
      { status: 404 },
    );
  }

  const opened = await openSafeFileStream(filePath);
  if (!opened) {
    return NextResponse.json(
      { error: "File PDF tidak ditemukan di penyimpanan." },
      { status: 404 },
    );
  }

  return new NextResponse(opened.stream, {
    status: 200,
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": buildPdfContentDisposition(lesson.pdfOriginalName),
      "Content-Length": String(opened.size),
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, no-store",
    },
  });
}
