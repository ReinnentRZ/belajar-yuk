import { NextResponse } from "next/server";
import { parseJsonWithSchema, requireApiUser } from "@/lib/auth";
import {
  CategoryUpdateSchema,
  deleteAdminCategory,
  updateAdminCategory,
} from "@/lib/admin-service";

export const dynamic = "force-dynamic";

export async function PATCH(
  req: Request,
  context: { params: Promise<{ categoryId: string }> },
) {
  const auth = await requireApiUser(["ADMIN"]);
  if (auth.response) {
    return auth.response;
  }

  const { categoryId } = await context.params;
  const parsed = await parseJsonWithSchema(req, CategoryUpdateSchema);
  if (!parsed.ok) {
    return parsed.response;
  }

  const result = await updateAdminCategory(categoryId, parsed.data);
  if (!result.ok) {
    return NextResponse.json(
      { error: result.error },
      { status: result.status },
    );
  }

  return NextResponse.json({ category: result.category }, { status: 200 });
}

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ categoryId: string }> },
) {
  const auth = await requireApiUser(["ADMIN"]);
  if (auth.response) {
    return auth.response;
  }

  const { categoryId } = await context.params;
  const result = await deleteAdminCategory(categoryId);
  if (!result.ok) {
    return NextResponse.json(
      { ok: false, error: result.error },
      { status: result.status },
    );
  }

  return NextResponse.json(
    { ok: true, deletedCategoryId: result.deletedCategoryId },
    { status: 200 },
  );
}
