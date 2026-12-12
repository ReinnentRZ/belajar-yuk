import { NextResponse } from "next/server";
import { ensureSeededDatabase } from "@/lib/bootstrap";
import { prisma } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    await prisma.$queryRaw`SELECT 1`;
    await ensureSeededDatabase();
    return NextResponse.json({ ok: true, db: "up" }, { status: 200 });
  } catch {
    return NextResponse.json({ ok: false, db: "down" }, { status: 503 });
  }
}
