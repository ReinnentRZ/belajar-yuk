import { NextResponse } from "next/server";
import { parseJsonWithSchema, requireApiUser } from "@/lib/auth";
import {
  AdminEnrollmentActionSchema,
  applyAdminEnrollmentAction,
} from "@/lib/admin-service";

export const dynamic = "force-dynamic";

export async function PATCH(
  req: Request,
  context: { params: Promise<{ enrollmentId: string }> },
) {
  const auth = await requireApiUser(["ADMIN"]);
  if (auth.response) {
    return auth.response;
  }

  const { enrollmentId } = await context.params;
  const parsed = await parseJsonWithSchema(req, AdminEnrollmentActionSchema);
  if (!parsed.ok) {
    return parsed.response;
  }

  const result = await applyAdminEnrollmentAction({
    enrollmentId,
    action: parsed.data.action,
    adminId: auth.user.id,
  });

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
