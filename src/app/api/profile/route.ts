import type { Role } from "@prisma/client";
import { NextResponse } from "next/server";
import { z } from "zod";
import {
  hashPassword,
  parseJsonWithSchema,
  requireApiUser,
  verifyPassword,
} from "@/lib/auth";
import { prisma } from "@/lib/db";

export const dynamic = "force-dynamic";

const UpdateProfileSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Nama minimal 2 karakter.")
    .max(100, "Nama maksimal 100 karakter.")
    .optional(),
  teacherTitle: z
    .union([
      z.string().trim().max(120, "Gelar atau spesialisasi maksimal 120 karakter."),
      z.null(),
    ])
    .optional(),
  teacherBio: z
    .union([
      z.string().trim().max(2000, "Bio pengajar maksimal 2000 karakter."),
      z.null(),
    ])
    .optional(),
  currentPassword: z.string().max(128).optional(),
  newPassword: z
    .string()
    .min(8, "Password baru minimal 8 karakter.")
    .max(128, "Password maksimal 128 karakter.")
    .optional(),
});

function toProfilePayload(user: {
  id: string;
  name: string;
  email: string;
  role: Role;
  avatarPath: string | null;
  teacherTitle: string | null;
  teacherBio: string | null;
  passwordHash?: string | null;
  createdAt?: Date;
}) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    avatarPath: user.avatarPath,
    avatarUrl: user.avatarPath
      ? `/api/files/media/avatars/${user.avatarPath}`
      : null,
    teacherTitle: user.teacherTitle,
    teacherBio: user.teacherBio,
    hasPassword: Boolean(user.passwordHash),
    createdAt: user.createdAt ?? null,
  };
}

export async function GET() {
  const auth = await requireApiUser();
  if (auth.response) {
    return auth.response;
  }

  const user = await prisma.user.findUnique({
    where: { id: auth.user.id },
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      avatarPath: true,
      teacherTitle: true,
      teacherBio: true,
      passwordHash: true,
      createdAt: true,
    },
  });

  if (!user) {
    return NextResponse.json(
      { error: "Pengguna tidak ditemukan." },
      { status: 404 },
    );
  }

  return NextResponse.json({ profile: toProfilePayload(user) }, { status: 200 });
}

export async function PATCH(req: Request) {
  const auth = await requireApiUser();
  if (auth.response) {
    return auth.response;
  }

  const parsed = await parseJsonWithSchema(req, UpdateProfileSchema);
  if (!parsed.ok) {
    return parsed.response;
  }

  const { name, teacherTitle, teacherBio, currentPassword, newPassword } =
    parsed.data;

  const hasTeacherFields =
    teacherTitle !== undefined || teacherBio !== undefined;
  if (
    hasTeacherFields &&
    auth.user.role !== "TEACHER" &&
    auth.user.role !== "ADMIN"
  ) {
    return NextResponse.json(
      {
        error:
          "Hanya Pengajar atau Admin yang dapat mengubah gelar dan bio pengajar.",
      },
      { status: 403 },
    );
  }

  if (currentPassword !== undefined && newPassword === undefined) {
    return NextResponse.json(
      { error: "Password baru wajib diisi jika ingin mengganti password." },
      { status: 400 },
    );
  }

  const updateData: {
    name?: string;
    teacherTitle?: string | null;
    teacherBio?: string | null;
    passwordHash?: string;
  } = {};

  if (name !== undefined) {
    updateData.name = name;
  }
  if (teacherTitle !== undefined) {
    updateData.teacherTitle = teacherTitle?.trim() || null;
  }
  if (teacherBio !== undefined) {
    updateData.teacherBio = teacherBio?.trim() || null;
  }

  if (newPassword !== undefined) {
    const existing = await prisma.user.findUnique({
      where: { id: auth.user.id },
      select: { id: true, passwordHash: true },
    });

    if (!existing) {
      return NextResponse.json(
        { error: "Pengguna tidak ditemukan." },
        { status: 404 },
      );
    }

    if (existing.passwordHash) {
      if (!currentPassword) {
        return NextResponse.json(
          { error: "Password saat ini wajib diisi." },
          { status: 400 },
        );
      }

      const validCurrent = await verifyPassword(
        currentPassword,
        existing.passwordHash,
      );
      if (!validCurrent) {
        return NextResponse.json(
          { error: "Password saat ini tidak sesuai." },
          { status: 400 },
        );
      }
    }

    updateData.passwordHash = await hashPassword(newPassword);
  }

  if (Object.keys(updateData).length === 0) {
    return NextResponse.json(
      { error: "Tidak ada perubahan data yang dikirim." },
      { status: 400 },
    );
  }

  const updated = await prisma.user.update({
    where: { id: auth.user.id },
    data: updateData,
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      avatarPath: true,
      teacherTitle: true,
      teacherBio: true,
      passwordHash: true,
      createdAt: true,
    },
  });

  return NextResponse.json(
    { profile: toProfilePayload(updated) },
    { status: 200 },
  );
}
