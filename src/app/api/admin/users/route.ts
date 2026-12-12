import { NextResponse } from "next/server";
import { parseJsonWithSchema, requireApiUser } from "@/lib/auth";
import {
  AdminCreateTeacherSchema,
  createTeacherAccount,
  listAdminUsers,
} from "@/lib/admin-service";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const auth = await requireApiUser(["ADMIN"]);
  if (auth.response) {
    return auth.response;
  }

  const { searchParams } = new URL(req.url);
  const q = searchParams.get("q") ?? "";
  const role = searchParams.get("role") ?? "ALL";

  const data = await listAdminUsers({ q, role });
  return NextResponse.json(data, { status: 200 });
}

export async function POST(req: Request) {
  const auth = await requireApiUser(["ADMIN"]);
  if (auth.response) {
    return auth.response;
  }

  const parsed = await parseJsonWithSchema(req, AdminCreateTeacherSchema);
  if (!parsed.ok) {
    return parsed.response;
  }

  const result = await createTeacherAccount(parsed.data);
  if (!result.ok) {
    return NextResponse.json(
      { error: result.error },
      { status: result.status },
    );
  }

  return NextResponse.json({ user: result.user }, { status: 201 });
}
