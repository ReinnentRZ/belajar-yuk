import fs from "node:fs";
import fsPromises from "node:fs/promises";
import path from "node:path";
import { Readable } from "node:stream";
import type {
  CourseStatus,
  EnrollmentStatus,
  LessonType,
  Role,
} from "@prisma/client";
import { resolveSafeUploadPath } from "@/lib/storage";

export interface CanDownloadLessonPdfParams {
  lessonType: LessonType;
  isPreview: boolean;
  courseStatus?: CourseStatus;
  courseTeacherId: string;
  user: { id: string; role: Role } | null;
  enrollmentStatus: EnrollmentStatus | null;
}

const PUBLIC_MEDIA_MIME_BY_EXT: Record<string, string> = {
  jpg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
};

/**
 * Determines whether the caller is authorized to download a lesson's PDF module.
 * ADMIN and owning TEACHER retain access for both DRAFT and PUBLISHED courses;
 * guests and students only have access on PUBLISHED courses when the lesson is
 * a MATERIAL preview or the user holds an ACTIVE enrollment.
 */
export function canDownloadLessonPdf(params: CanDownloadLessonPdfParams): boolean {
  const {
    lessonType,
    isPreview,
    courseStatus = "PUBLISHED",
    courseTeacherId,
    user,
    enrollmentStatus,
  } = params;

  if (user?.role === "ADMIN") {
    return true;
  }

  if (user?.role === "TEACHER" && user.id === courseTeacherId) {
    return true;
  }

  if (courseStatus !== "PUBLISHED") {
    return false;
  }

  if (lessonType === "MATERIAL" && isPreview) {
    return true;
  }

  if (user !== null && enrollmentStatus === "ACTIVE") {
    return true;
  }

  return false;
}

/**
 * Sanitizes an arbitrary original PDF filename so it is safe inside HTTP
 * `Content-Disposition` headers without path traversal, quotes, or CRLF injection.
 */
export function sanitizePdfDownloadFilename(
  originalName: string | null | undefined,
  fallback = "modul-pembelajaran.pdf",
): string {
  const raw = (originalName ?? "").trim();
  const lastSegment = raw.split(/[\\/]/).pop() ?? "";

  let cleaned = lastSegment
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[\x00-\x1f\x7f]/g, "")
    .replace(/["\\;<>:|?*]/g, "")
    .replace(/[^\x20-\x7e]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^[.\s]+|[.\s]+$/g, "");

  if (!cleaned) {
    return fallback;
  }

  if (!cleaned.toLowerCase().endsWith(".pdf")) {
    cleaned = `${cleaned}.pdf`;
  }

  if (cleaned.length > 120) {
    const stem = cleaned.slice(0, 116).trimEnd();
    cleaned = `${stem || "modul"}.pdf`;
  }

  return cleaned;
}

/**
 * Formats an attachment `Content-Disposition` header value for PDF downloads.
 */
export function buildPdfContentDisposition(
  originalName: string | null | undefined,
): string {
  const safeName = sanitizePdfDownloadFilename(originalName);
  return `attachment; filename="${safeName}"`;
}

/**
 * Validates public media requests (`avatars` and `thumbnails` only) and resolves
 * the safe on-disk path and MIME Content-Type. Explicitly forbids `pdfs`.
 */
export function resolvePublicMediaAccess(
  bucket: string,
  filename: string,
):
  | { ok: true; filePath: string; contentType: string }
  | { ok: false; status: 403 | 404; error: string } {
  if (bucket === "pdfs") {
    return {
      ok: false,
      status: 403,
      error: "Akses langsung ke folder PDF tidak diizinkan.",
    };
  }

  if (bucket !== "avatars" && bucket !== "thumbnails") {
    return {
      ok: false,
      status: 404,
      error: "Kategori media tidak ditemukan.",
    };
  }

  const filePath = resolveSafeUploadPath(bucket, filename);
  if (!filePath) {
    return {
      ok: false,
      status: 404,
      error: "File media tidak ditemukan.",
    };
  }

  const ext = path.extname(filename).slice(1).toLowerCase();
  const contentType = PUBLIC_MEDIA_MIME_BY_EXT[ext];
  if (!contentType) {
    return {
      ok: false,
      status: 404,
      error: "Format file media tidak didukung.",
    };
  }

  return { ok: true, filePath, contentType };
}

/**
 * Opens an existing regular file on disk as a Web `ReadableStream` along with
 * its byte length, returning `null` if the file does not exist.
 */
export async function openSafeFileStream(filePath: string): Promise<{
  size: number;
  stream: ReadableStream<Uint8Array>;
} | null> {
  let stat: Awaited<ReturnType<typeof fsPromises.stat>>;
  try {
    stat = await fsPromises.stat(filePath);
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code === "ENOENT" || code === "ENOTDIR") {
      return null;
    }
    throw error;
  }

  if (!stat.isFile()) {
    return null;
  }

  const nodeStream = fs.createReadStream(filePath);
  const stream = Readable.toWeb(
    nodeStream,
  ) as unknown as ReadableStream<Uint8Array>;
  return { size: stat.size, stream };
}
