import { NextResponse } from "next/server";
import { clearSessionCookie } from "@/lib/auth";

export async function POST(req: Request) {
  const response = NextResponse.json({ ok: true }, { status: 200 });
  clearSessionCookie(response, req);
  return response;
}
