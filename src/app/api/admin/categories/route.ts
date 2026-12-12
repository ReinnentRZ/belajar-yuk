import { NextResponse } from "next/server";
import { parseJsonWithSchema, requireApiUser } from "@/lib/auth";
import {
  CategoryCreateSchema,
  createAdminCategory,
  listAdminCategories,
} from "@/lib/admin-service";

export const dynamic = "force-dynamic";

export async function GET() {
  const auth = await requireApiUser(["ADMIN"]);
  if (auth.response) {
    return auth.response;
  }

  const categories = await listAdminCategories();
  return NextResponse.json({ categories }, { status: 200 });
}

export async function POST(req: Request) {
  const auth = await requireApiUser(["ADMIN"]);
  if (auth.response) {
    return auth.response;
  }

  const parsed = await parseJsonWithSchema(req, CategoryCreateSchema);
  if (!parsed.ok) {
    return parsed.response;
  }

  const result = await createAdminCategory(parsed.data);
  if (!result.ok) {
    return NextResponse.json(
      { error: result.error },
      { status: result.status },
    );
  }

  return NextResponse.json({ category: result.category }, { status: 201 });
}
