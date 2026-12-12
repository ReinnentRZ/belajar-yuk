import { NextResponse } from "next/server";
import { z } from "zod";
import {
  loginWithPassword,
  parseJsonWithSchema,
  setSessionCookie,
} from "@/lib/auth";

const LoginBodySchema = z.object({
  email: z.string().trim().email("Format email tidak valid.").max(255),
  password: z.string().min(1, "Password wajib diisi.").max(128),
});

export async function POST(req: Request) {
  const parsed = await parseJsonWithSchema(req, LoginBodySchema);
  if (!parsed.ok) {
    return parsed.response;
  }

  const result = await loginWithPassword(parsed.data);
  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: result.status });
  }

  const response = NextResponse.json(
    {
      user: result.user,
      redirectTo: result.redirectTo,
    },
    { status: 200 },
  );
  setSessionCookie(response, result.token, req);
  return response;
}
