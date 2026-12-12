import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { UPLOAD_LIMITS } from "@/lib/constants";

export type UploadBucket = "avatars" | "thumbnails" | "pdfs";

interface BucketConfig {
  maxBytes: number;
  allowedMimes: ReadonlySet<string>;
  allowedExts: ReadonlySet<string>;
}

const IMAGE_MIMES = new Set(["image/jpeg", "image/jpg", "image/png", "image/webp"]);
const IMAGE_EXTS = new Set(["jpg", "png", "webp"]);

const BUCKET_CONFIG: Record<UploadBucket, BucketConfig> = {
  avatars: {
    maxBytes: UPLOAD_LIMITS.avatar,
    allowedMimes: IMAGE_MIMES,
    allowedExts: IMAGE_EXTS,
  },
  thumbnails: {
    maxBytes: UPLOAD_LIMITS.thumbnail,
    allowedMimes: IMAGE_MIMES,
    allowedExts: IMAGE_EXTS,
  },
  pdfs: {
    maxBytes: UPLOAD_LIMITS.pdf,
    allowedMimes: new Set(["application/pdf"]),
    allowedExts: new Set(["pdf"]),
  },
};

const UUID_FILENAME_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(pdf|jpg|png|webp)$/;

function getUploadRoot(): string {
  return process.env.UPLOAD_ROOT || path.join(process.cwd(), "uploads");
}

function detectMagicType(buffer: Buffer): { ext: string; mime: string } | null {
  // PDF: %PDF-
  if (buffer.length >= 5 && buffer.subarray(0, 5).toString("ascii") === "%PDF-") {
    return { ext: "pdf", mime: "application/pdf" };
  }

  // JPEG: FF D8 FF
  if (
    buffer.length >= 3 &&
    buffer[0] === 0xff &&
    buffer[1] === 0xd8 &&
    buffer[2] === 0xff
  ) {
    return { ext: "jpg", mime: "image/jpeg" };
  }

  // PNG: 89 50 4E 47
  if (
    buffer.length >= 4 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47
  ) {
    return { ext: "png", mime: "image/png" };
  }

  // WEBP: RIFF....WEBP
  if (
    buffer.length >= 12 &&
    buffer.subarray(0, 4).toString("ascii") === "RIFF" &&
    buffer.subarray(8, 12).toString("ascii") === "WEBP"
  ) {
    return { ext: "webp", mime: "image/webp" };
  }

  return null;
}

/**
 * Validates an uploaded file buffer against bucket size limits, declared MIME type,
 * and header magic bytes.
 */
export function validateUploadBuffer(
  bucket: UploadBucket,
  buffer: Buffer,
  declaredMime: string,
): { ok: true; ext: string; mime: string } | { ok: false; error: string } {
  const config = BUCKET_CONFIG[bucket];
  if (!config) {
    return { ok: false, error: "Bucket upload tidak valid." };
  }

  if (buffer.length === 0) {
    return { ok: false, error: "File tidak boleh kosong." };
  }

  if (buffer.length > config.maxBytes) {
    return {
      ok: false,
      error: `Ukuran file melebihi batas maksimal (${Math.round(config.maxBytes / (1024 * 1024))} MB).`,
    };
  }

  const normalizedMime = declaredMime.split(";")[0]?.trim().toLowerCase() ?? "";
  if (!config.allowedMimes.has(normalizedMime)) {
    return { ok: false, error: "Tipe MIME file tidak diizinkan." };
  }

  const detected = detectMagicType(buffer);
  if (!detected || !config.allowedExts.has(detected.ext)) {
    return { ok: false, error: "Isi file tidak cocok dengan format yang diizinkan." };
  }

  return { ok: true, ext: detected.ext, mime: detected.mime };
}

/**
 * Resolves a strict UUID-formatted stored filename within the target upload bucket,
 * returning null on any traversal attempt or format mismatch.
 */
export function resolveSafeUploadPath(
  bucket: UploadBucket,
  storedName: string,
): string | null {
  const config = BUCKET_CONFIG[bucket];
  if (!config) {
    return null;
  }

  const match = UUID_FILENAME_REGEX.exec(storedName);
  if (!match) {
    return null;
  }

  const ext = match[1];
  if (!ext || !config.allowedExts.has(ext)) {
    return null;
  }

  const bucketDir = path.resolve(getUploadRoot(), bucket);
  const resolvedPath = path.resolve(bucketDir, storedName);

  if (!resolvedPath.startsWith(bucketDir + path.sep)) {
    return null;
  }

  return resolvedPath;
}

/**
 * Validates and persists an uploaded buffer to disk under a generated UUID filename.
 */
export async function saveUploadFile(
  bucket: UploadBucket,
  buffer: Buffer,
  declaredMime: string,
): Promise<{ storedName: string; mime: string }> {
  const validation = validateUploadBuffer(bucket, buffer, declaredMime);
  if (!validation.ok) {
    throw new Error(validation.error);
  }

  const storedName = `${crypto.randomUUID()}.${validation.ext}`;
  const targetPath = resolveSafeUploadPath(bucket, storedName);
  if (!targetPath) {
    throw new Error("Gagal menentukan lokasi penyimpanan file.");
  }

  await fs.mkdir(path.dirname(targetPath), { recursive: true });
  await fs.writeFile(targetPath, buffer);

  return { storedName, mime: validation.mime };
}

/**
 * Safely deletes a stored upload file if the filename is valid and exists.
 */
export async function deleteUploadFile(
  bucket: UploadBucket,
  storedName: string | null | undefined,
): Promise<void> {
  if (!storedName) {
    return;
  }

  const targetPath = resolveSafeUploadPath(bucket, storedName);
  if (!targetPath) {
    return;
  }

  try {
    await fs.unlink(targetPath);
  } catch (err) {
    const code = (err as NodeJS.ErrnoException).code;
    if (code !== "ENOENT") {
      throw err;
    }
  }
}
