import { NextResponse } from "next/server";
import { requireApiUser } from "@/lib/auth";
import { UPLOAD_LIMITS } from "@/lib/constants";
import { prisma } from "@/lib/db";
import {
  deleteUploadFile,
  saveUploadFile,
  validateUploadBuffer,
} from "@/lib/storage";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const auth = await requireApiUser();
  if (auth.response) {
    return auth.response;
  }

  let formData: FormData;
  try {
    formData = await req.formData();
  } catch {
    return NextResponse.json(
      { error: "Format unggahan file tidak valid." },
      { status: 400 },
    );
  }

  const file = formData.get("file") ?? formData.get("avatar");
  if (!file || typeof file === "string" || typeof file.arrayBuffer !== "function") {
    return NextResponse.json(
      { error: "File foto profil wajib diunggah." },
      { status: 400 },
    );
  }

  if (file.size === 0) {
    return NextResponse.json(
      { error: "File tidak boleh kosong." },
      { status: 400 },
    );
  }

  if (file.size > UPLOAD_LIMITS.avatar) {
    return NextResponse.json(
      { error: "Ukuran foto profil maksimal 2 MB." },
      { status: 400 },
    );
  }

  const buffer = Buffer.from(await file.arrayBuffer());
  const validation = validateUploadBuffer("avatars", buffer, file.type || "");
  if (!validation.ok) {
    return NextResponse.json({ error: validation.error }, { status: 400 });
  }

  const current = await prisma.user.findUnique({
    where: { id: auth.user.id },
    select: { avatarPath: true },
  });
  if (!current) {
    return NextResponse.json(
      { error: "Pengguna tidak ditemukan." },
      { status: 404 },
    );
  }

  const saved = await saveUploadFile("avatars", buffer, file.type || "");

  let updated;
  try {
    updated = await prisma.user.update({
      where: { id: auth.user.id },
      data: { avatarPath: saved.storedName },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        avatarPath: true,
      },
    });
  } catch (error) {
    await deleteUploadFile("avatars", saved.storedName).catch(() => {});
    throw error;
  }

  if (current.avatarPath && current.avatarPath !== saved.storedName) {
    await deleteUploadFile("avatars", current.avatarPath).catch((err) => {
      console.warn("[profile] Gagal menghapus foto profil lama:", err);
    });
  }

  return NextResponse.json(
    {
      user: updated,
      avatarPath: updated.avatarPath,
      avatarUrl: updated.avatarPath
        ? `/api/files/media/avatars/${updated.avatarPath}`
        : null,
    },
    { status: 200 },
  );
}
