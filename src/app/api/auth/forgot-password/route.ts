import { NextResponse } from "next/server";
import { z } from "zod";
import {
  createPasswordReset,
  parseJsonWithSchema,
  resolvePublicBaseUrl,
} from "@/lib/auth";

const ForgotPasswordBodySchema = z.object({
  email: z.string().trim().email("Format email tidak valid.").max(255),
});

export async function POST(req: Request) {
  const parsed = await parseJsonWithSchema(req, ForgotPasswordBodySchema);
  if (!parsed.ok) {
    return parsed.response;
  }

  await createPasswordReset(parsed.data.email, {
    appUrl: resolvePublicBaseUrl(req),
  });

  return NextResponse.json(
    {
      ok: true,
      message:
        "Jika email tersebut terdaftar, tautan reset password telah dikirim.",
    },
    { status: 200 },
  );
}
