import { NextResponse } from "next/server";
import {
  openSafeFileStream,
  resolvePublicMediaAccess,
} from "@/lib/file-access";

export const dynamic = "force-dynamic";

export async function GET(
  _req: Request,
  context: { params: Promise<{ bucket: string; filename: string }> },
) {
  const { bucket, filename } = await context.params;
  const access = resolvePublicMediaAccess(bucket, filename);
  if (!access.ok) {
    return NextResponse.json(
      { error: access.error },
      { status: access.status },
    );
  }

  const opened = await openSafeFileStream(access.filePath);
  if (!opened) {
    return NextResponse.json(
      { error: "File media tidak ditemukan." },
      { status: 404 },
    );
  }

  return new NextResponse(opened.stream, {
    status: 200,
    headers: {
      "Content-Type": access.contentType,
      "Content-Length": String(opened.size),
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "public, max-age=86400",
    },
  });
}
