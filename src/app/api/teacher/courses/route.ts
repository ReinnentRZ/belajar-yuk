import { NextResponse } from "next/server";
import { requireApiUser } from "@/lib/auth";
import { getMediaUrl } from "@/lib/catalog";
import { prisma } from "@/lib/db";
import {
  cleanupUploadFiles,
  extractOptionalFormFile,
  generateUniqueCourseSlug,
  listTeacherDashboardCourses,
  readMultipartOrJsonRequest,
  TeacherCourseSchema,
  validateAndSaveTeacherUpload,
} from "@/lib/teacher-service";

export const dynamic = "force-dynamic";

export async function GET() {
  const auth = await requireApiUser(["TEACHER", "ADMIN"]);
  if (auth.response) {
    return auth.response;
  }

  const dashboard = await listTeacherDashboardCourses(auth.user.id);
  return NextResponse.json(dashboard, { status: 200 });
}

export async function POST(req: Request) {
  const auth = await requireApiUser(["TEACHER", "ADMIN"]);
  if (auth.response) {
    return auth.response;
  }

  const parsedPayload = await readMultipartOrJsonRequest(req);
  if (!parsedPayload.ok) {
    return NextResponse.json({ error: parsedPayload.error }, { status: 400 });
  }

  let rawFields: Record<string, unknown>;
  let thumbnailFile: File | null = null;

  if (parsedPayload.kind === "form") {
    const { formData } = parsedPayload;
    const fileRes = extractOptionalFormFile(formData, ["thumbnail", "file"]);
    if (!fileRes.ok) {
      return NextResponse.json({ error: fileRes.error }, { status: 400 });
    }
    thumbnailFile = fileRes.file;

    rawFields = {
      title: formData.get("title"),
      summary: formData.get("summary"),
      description: formData.get("description"),
      categoryId: formData.get("categoryId"),
      price: formData.get("price"),
      status: formData.get("status") || "DRAFT",
      teacherId:
        typeof formData.get("teacherId") === "string" &&
        String(formData.get("teacherId")).trim().length > 0
          ? String(formData.get("teacherId")).trim()
          : undefined,
    };
  } else {
    rawFields = parsedPayload.body;
  }

  const validated = TeacherCourseSchema.safeParse(rawFields);
  if (!validated.success) {
    return NextResponse.json(
      {
        error:
          validated.error.issues[0]?.message || "Data kelas tidak valid.",
      },
      { status: 400 },
    );
  }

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

  let effectiveTeacherId = auth.user.id;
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
    effectiveTeacherId = targetTeacher.id;
  }

  let thumbnailPath: string | null = null;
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
    thumbnailPath = uploaded.storedName;
  }

  const slug = await generateUniqueCourseSlug(validated.data.title);

  try {
    const created = await prisma.course.create({
      data: {
        title: validated.data.title,
        slug,
        summary: validated.data.summary,
        description: validated.data.description,
        categoryId: validated.data.categoryId,
        price: validated.data.price,
        status: validated.data.status,
        teacherId: effectiveTeacherId,
        thumbnailPath,
      },
    });

    return NextResponse.json(
      {
        course: {
          ...created,
          thumbnailUrl: getMediaUrl("thumbnails", created.thumbnailPath),
          createdAt: created.createdAt.toISOString(),
          updatedAt: created.updatedAt.toISOString(),
        },
      },
      { status: 201 },
    );
  } catch (error) {
    if (thumbnailPath) {
      await cleanupUploadFiles([thumbnailPath], []);
    }
    throw error;
  }
}
