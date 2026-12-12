import { NextResponse } from "next/server";
import { requireApiUser } from "@/lib/auth";
import { getMediaUrl } from "@/lib/catalog";
import { prisma } from "@/lib/db";
import {
  assertCourseManagerAccess,
  cleanupUploadFiles,
  deleteCourseAndCleanupUploads,
  extractOptionalFormFile,
  getTeacherCourseEditorData,
  parseBooleanInput,
  readMultipartOrJsonRequest,
  TeacherCoursePatchSchema,
  validateAndSaveTeacherUpload,
} from "@/lib/teacher-service";

export const dynamic = "force-dynamic";

export async function GET(
  _req: Request,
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

  const result = await getTeacherCourseEditorData(trimmedId, auth.user);
  if (!result.ok) {
    return NextResponse.json(
      { error: result.error },
      { status: result.status },
    );
  }

  return NextResponse.json(result.data, { status: 200 });
}

export async function PATCH(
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

  const existing = await prisma.course.findUnique({
    where: { id: trimmedId },
    select: {
      id: true,
      teacherId: true,
      thumbnailPath: true,
    },
  });

  if (!existing) {
    return NextResponse.json(
      { error: "Kelas tidak ditemukan." },
      { status: 404 },
    );
  }

  if (!assertCourseManagerAccess(existing.teacherId, auth.user)) {
    return NextResponse.json(
      { error: "Anda tidak memiliki izin untuk mengubah kelas ini." },
      { status: 403 },
    );
  }

  const parsedPayload = await readMultipartOrJsonRequest(req);
  if (!parsedPayload.ok) {
    return NextResponse.json({ error: parsedPayload.error }, { status: 400 });
  }

  let rawFields: Record<string, unknown> = {};
  let thumbnailFile: File | null = null;

  if (parsedPayload.kind === "form") {
    const { formData } = parsedPayload;
    const fileRes = extractOptionalFormFile(formData, ["thumbnail", "file"]);
    if (!fileRes.ok) {
      return NextResponse.json({ error: fileRes.error }, { status: 400 });
    }
    thumbnailFile = fileRes.file;

    for (const key of [
      "title",
      "summary",
      "description",
      "categoryId",
      "price",
      "status",
      "teacherId",
    ] as const) {
      if (formData.has(key)) {
        const value = formData.get(key);
        if (typeof value === "string") {
          rawFields[key] = value;
        }
      }
    }

    if (formData.has("removeThumbnail")) {
      rawFields.removeThumbnail = parseBooleanInput(
        formData.get("removeThumbnail"),
      );
    }
  } else {
    rawFields = parsedPayload.body;
  }

  const validated = TeacherCoursePatchSchema.safeParse(rawFields);
  if (!validated.success) {
    return NextResponse.json(
      {
        error:
          validated.error.issues[0]?.message ||
          "Data pembaruan kelas tidak valid.",
      },
      { status: 400 },
    );
  }

  if (
    auth.user.role === "TEACHER" &&
    validated.data.teacherId !== undefined &&
    validated.data.teacherId !== auth.user.id
  ) {
    return NextResponse.json(
      { error: "Pengajar tidak dapat mengalihkan kepemilikan kelas." },
      { status: 403 },
    );
  }

  if (validated.data.categoryId) {
    const category = await prisma.category.findUnique({
      where: { id: validated.data.categoryId },
      select: { id: true },
    });
    if (!category) {
      return NextResponse.json(
        { error: "Kategori kelas tidak ditemukan." },
        { status: 400 },
      );
    }
  }

  let nextTeacherId: string | undefined;
  if (auth.user.role === "ADMIN" && validated.data.teacherId) {
    const targetTeacher = await prisma.user.findUnique({
      where: { id: validated.data.teacherId },
      select: { id: true, role: true, isActive: true },
    });
    if (
      !targetTeacher ||
      !targetTeacher.isActive ||
      (targetTeacher.role !== "TEACHER" && targetTeacher.role !== "ADMIN")
    ) {
      return NextResponse.json(
        { error: "Pengajar yang dipilih tidak valid atau tidak aktif." },
        { status: 400 },
      );
    }
    nextTeacherId = targetTeacher.id;
  }

  let newThumbnailPath: string | null = null;
  if (thumbnailFile) {
    const uploaded = await validateAndSaveTeacherUpload(
      "thumbnails",
      thumbnailFile,
    );
    if (!uploaded.ok) {
      return NextResponse.json(
        { error: uploaded.error },
        { status: uploaded.status },
      );
    }
    newThumbnailPath = uploaded.storedName;
  }

  const shouldRemoveThumbnail = Boolean(validated.data.removeThumbnail);
  const nextThumbnailPath = newThumbnailPath
    ? newThumbnailPath
    : shouldRemoveThumbnail
      ? null
      : existing.thumbnailPath;

  const updateData: {
    title?: string;
    summary?: string;
    description?: string;
    categoryId?: string;
    price?: number;
    status?: "DRAFT" | "PUBLISHED";
    teacherId?: string;
    thumbnailPath?: string | null;
  } = {};

  if (validated.data.title !== undefined) {
    updateData.title = validated.data.title;
  }
  if (validated.data.summary !== undefined) {
    updateData.summary = validated.data.summary;
  }
  if (validated.data.description !== undefined) {
    updateData.description = validated.data.description;
  }
  if (validated.data.categoryId !== undefined) {
    updateData.categoryId = validated.data.categoryId;
  }
  if (validated.data.price !== undefined) {
    updateData.price = validated.data.price;
  }
  if (validated.data.status !== undefined) {
    updateData.status = validated.data.status;
  }
  if (nextTeacherId !== undefined) {
    updateData.teacherId = nextTeacherId;
  }
  if (newThumbnailPath !== null || shouldRemoveThumbnail) {
    updateData.thumbnailPath = nextThumbnailPath;
  }

  try {
    const updated = await prisma.course.update({
      where: { id: existing.id },
      data: updateData,
      include: {
        category: { select: { id: true, name: true, slug: true } },
      },
    });

    if (
      existing.thumbnailPath &&
      (newThumbnailPath !== null || shouldRemoveThumbnail) &&
      existing.thumbnailPath !== nextThumbnailPath
    ) {
      await cleanupUploadFiles([existing.thumbnailPath], []);
    }

    return NextResponse.json(
      {
        course: {
          ...updated,
          thumbnailUrl: getMediaUrl("thumbnails", updated.thumbnailPath),
          createdAt: updated.createdAt.toISOString(),
          updatedAt: updated.updatedAt.toISOString(),
        },
      },
      { status: 200 },
    );
  } catch (error) {
    if (newThumbnailPath) {
      await cleanupUploadFiles([newThumbnailPath], []);
    }
    throw error;
  }
}

export async function DELETE(
  _req: Request,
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

  const result = await deleteCourseAndCleanupUploads(trimmedId, auth.user);
  if (!result.ok) {
    return NextResponse.json(
      { error: result.error },
      { status: result.status },
    );
  }

  return NextResponse.json(
    { deleted: true, courseId: result.deletedCourseId },
    { status: 200 },
  );
}
