import { NextResponse } from "next/server";
import { parseJsonWithSchema, requireApiUser } from "@/lib/auth";
import { AdminUserPatchSchema, updateAdminUser } from "@/lib/admin-service";

export const dynamic = "force-dynamic";

export async function PATCH(
  req: Request,
  context: { params: Promise<{ userId: string }> },
) {
  const auth = await requireApiUser(["ADMIN"]);
  if (auth.response) {
    return auth.response;
  }

  const { userId } = await context.params;
  const parsed = await parseJsonWithSchema(req, AdminUserPatchSchema);
  if (!parsed.ok) {
    return parsed.response;
  }

  const result = await updateAdminUser(userId, parsed.data, auth.user.id);
  if (!result.ok) {
    return NextResponse.json(
      { error: result.error },
      { status: result.status },
    );
  }

  return NextResponse.json({ user: result.user }, { status: 200 });
}
