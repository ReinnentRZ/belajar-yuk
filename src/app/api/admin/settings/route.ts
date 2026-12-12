import { NextResponse } from "next/server";
import { parseJsonWithSchema, requireApiUser } from "@/lib/auth";
import { SiteSettingsSchema, updateSiteSettings } from "@/lib/admin-service";
import { getSiteSettings } from "@/lib/catalog";

export const dynamic = "force-dynamic";

export async function GET() {
  const auth = await requireApiUser(["ADMIN"]);
  if (auth.response) {
    return auth.response;
  }

  const settings = await getSiteSettings();
  return NextResponse.json({ settings }, { status: 200 });
}

export async function PATCH(req: Request) {
  const auth = await requireApiUser(["ADMIN"]);
  if (auth.response) {
    return auth.response;
  }

  const parsed = await parseJsonWithSchema(req, SiteSettingsSchema);
  if (!parsed.ok) {
    return parsed.response;
  }

  const result = await updateSiteSettings(parsed.data);
  if (!result.ok) {
    return NextResponse.json(
      { error: result.error },
      { status: result.status },
    );
  }

  return NextResponse.json({ settings: result.settings }, { status: 200 });
}
