import { NextResponse } from "next/server";
import { z } from "zod";
import {
  parseJsonWithSchema,
  registerStudent,
  setSessionCookie,
} from "@/lib/auth";

const RegisterBodySchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Nama minimal 2 karakter.")
    .max(100, "Nama maksimal 100 karakter."),
  email: z.string().trim().email("Format email tidak valid.").max(255),
  password: z
    .string()
    .min(8, "Password minimal 8 karakter.")
    .max(128, "Password maksimal 128 karakter."),
});

export async function POST(req: Request) {
  const parsed = await parseJsonWithSchema(req, RegisterBodySchema);
  if (!parsed.ok) {
    return parsed.response;
  }

  const result = await registerStudent(parsed.data);
  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: result.status });
  }

  const response = NextResponse.json(
    {
      user: result.user,
      redirectTo: result.redirectTo,
    },
    { status: 201 },
  );
  setSessionCookie(response, result.token, req);
  return response;
}
