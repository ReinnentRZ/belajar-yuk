import { NextResponse } from "next/server";
import { z } from "zod";
import { consumePasswordReset, parseJsonWithSchema } from "@/lib/auth";

const ResetPasswordBodySchema = z.object({
  token: z.string().trim().min(1, "Token reset password wajib diisi."),
  password: z
    .string()
    .min(8, "Password baru minimal 8 karakter.")
    .max(128, "Password maksimal 128 karakter."),
});

export async function POST(req: Request) {
  const parsed = await parseJsonWithSchema(req, ResetPasswordBodySchema);
  if (!parsed.ok) {
    return parsed.response;
  }

  const result = await consumePasswordReset({
    token: parsed.data.token,
    newPassword: parsed.data.password,
  });

  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: result.status });
  }

  return NextResponse.json(
    {
      ok: true,
      message: "Password berhasil diperbarui. Silakan masuk dengan password baru.",
    },
    { status: 200 },
  );
}
