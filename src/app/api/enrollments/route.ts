import { NextResponse } from "next/server";
import { z } from "zod";
import { parseJsonWithSchema, requireApiUser } from "@/lib/auth";
import { requestCourseEnrollment } from "@/lib/enrollment";

export const dynamic = "force-dynamic";

const CreateEnrollmentSchema = z.object({
  courseId: z.string().trim().min(1, "ID kelas wajib diisi.").max(100),
});

export async function POST(req: Request) {
  const auth = await requireApiUser();
  if (auth.response) {
    return auth.response;
  }

  const parsed = await parseJsonWithSchema(req, CreateEnrollmentSchema);
  if (!parsed.ok) {
    return parsed.response;
  }

  const result = await requestCourseEnrollment(
    auth.user.id,
    parsed.data.courseId,
  );

  if (!result.ok) {
    return NextResponse.json(
      { error: result.error },
      { status: result.status },
    );
  }

  return NextResponse.json(
    {
      status: result.status,
      whatsappUrl: result.whatsappUrl,
    },
    { status: result.httpStatus },
  );
}
