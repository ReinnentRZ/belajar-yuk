import { NextResponse } from "next/server";
import { requireApiUser } from "@/lib/auth";
import { updateCourseAsAdmin } from "@/lib/admin-service";
import {
  deleteCourseAndCleanupUploads,
  getTeacherCourseEditorData,
} from "@/lib/teacher-service";

export const dynamic = "force-dynamic";

export async function GET(
  _req: Request,
  context: { params: Promise<{ courseId: string }> },
) {
  const auth = await requireApiUser(["ADMIN"]);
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
  const auth = await requireApiUser(["ADMIN"]);
  if (auth.response) {
    return auth.response;
  }

  const { courseId } = await context.params;
  const result = await updateCourseAsAdmin(courseId, req);
  if (!result.ok) {
    return NextResponse.json(
      { error: result.error },
      { status: result.status },
    );
  }

  return NextResponse.json({ course: result.course }, { status: 200 });
}

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ courseId: string }> },
) {
  const auth = await requireApiUser(["ADMIN"]);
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
