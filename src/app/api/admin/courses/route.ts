import { NextResponse } from "next/server";
import { requireApiUser } from "@/lib/auth";
import { createCourseAsAdmin, listAdminCourses } from "@/lib/admin-service";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const auth = await requireApiUser(["ADMIN"]);
  if (auth.response) {
    return auth.response;
  }

  const { searchParams } = new URL(req.url);
  const q = searchParams.get("q") ?? "";
  const status = searchParams.get("status") ?? "ALL";
  const categoryId = searchParams.get("categoryId") ?? "ALL";

  const data = await listAdminCourses({ q, status, categoryId });
  return NextResponse.json(data, { status: 200 });
}

export async function POST(req: Request) {
  const auth = await requireApiUser(["ADMIN"]);
  if (auth.response) {
    return auth.response;
  }

  const result = await createCourseAsAdmin(req, auth.user.id);
  if (!result.ok) {
    return NextResponse.json(
      { error: result.error },
      { status: result.status },
    );
  }

  return NextResponse.json({ course: result.course }, { status: 201 });
}
