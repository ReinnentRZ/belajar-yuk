import { NextResponse } from "next/server";
import { parseJsonWithSchema, requireApiUser } from "@/lib/auth";
import {
  listAdminEnrollments,
  manualUnlockEnrollment,
  ManualUnlockSchema,
} from "@/lib/admin-service";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const auth = await requireApiUser(["ADMIN"]);
  if (auth.response) {
    return auth.response;
  }

  const { searchParams } = new URL(req.url);
  const status = searchParams.get("status") ?? "ALL";
  const q = searchParams.get("q") ?? "";

  const result = await listAdminEnrollments({ status, q });
  return NextResponse.json(result, { status: 200 });
}

export async function POST(req: Request) {
  const auth = await requireApiUser(["ADMIN"]);
  if (auth.response) {
    return auth.response;
  }

  const parsed = await parseJsonWithSchema(req, ManualUnlockSchema);
  if (!parsed.ok) {
    return parsed.response;
  }

  const result = await manualUnlockEnrollment(
    parsed.data.studentEmail,
    parsed.data.courseId,
    auth.user.id,
  );

  if (!result.ok) {
    return NextResponse.json(
      { error: result.error },
      { status: result.status },
    );
  }

  return NextResponse.json(
    { enrollment: result.enrollment },
    { status: 200 },
  );
}
