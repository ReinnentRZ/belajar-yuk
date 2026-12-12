import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  deleteUploadFile,
  resolveSafeUploadPath,
  saveUploadFile,
  validateUploadBuffer,
} from "@/lib/storage";

describe("storage validation", () => {
  it("accepts real PDF magic bytes within 15 MB", () => {
    const buf = Buffer.from("%PDF-1.7\n1 0 obj\n");
    const res = validateUploadBuffer("pdfs", buf, "application/pdf");
    expect(res).toEqual({ ok: true, ext: "pdf", mime: "application/pdf" });
  });

  it("accepts real JPEG, PNG, and WEBP magic bytes for image buckets", () => {
    const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);
    expect(validateUploadBuffer("avatars", jpeg, "image/jpeg")).toEqual({
      ok: true,
      ext: "jpg",
      mime: "image/jpeg",
    });

    const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    expect(validateUploadBuffer("thumbnails", png, "image/png")).toEqual({
      ok: true,
      ext: "png",
      mime: "image/png",
    });

    const webp = Buffer.concat([
      Buffer.from("RIFF"),
      Buffer.from([0x24, 0x00, 0x00, 0x00]),
      Buffer.from("WEBP"),
    ]);
    expect(validateUploadBuffer("thumbnails", webp, "image/webp")).toEqual({
      ok: true,
      ext: "webp",
      mime: "image/webp",
    });
  });

  it("rejects HTML/script disguised as PDF, wrong bucket types, empty buffers, and oversized files", () => {
    const fake = Buffer.from("<html><script>alert(1)</script></html>");
    expect(validateUploadBuffer("pdfs", fake, "application/pdf").ok).toBe(false);

    const empty = Buffer.alloc(0);
    expect(validateUploadBuffer("pdfs", empty, "application/pdf").ok).toBe(false);

    const pngInPdfBucket = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    expect(validateUploadBuffer("pdfs", pngInPdfBucket, "image/png").ok).toBe(false);

    const oversizedPdf = Buffer.alloc(15 * 1024 * 1024 + 1, 0x25);
    expect(validateUploadBuffer("pdfs", oversizedPdf, "application/pdf").ok).toBe(false);

    const oversizedAvatar = Buffer.concat([
      Buffer.from([0xff, 0xd8, 0xff]),
      Buffer.alloc(2 * 1024 * 1024),
    ]);
    expect(validateUploadBuffer("avatars", oversizedAvatar, "image/jpeg").ok).toBe(false);
  });

  it("blocks path traversal and non-UUID filenames in resolveSafeUploadPath", () => {
    expect(resolveSafeUploadPath("pdfs", "../../etc/passwd")).toBeNull();
    expect(resolveSafeUploadPath("pdfs", "..\\..\\secret.pdf")).toBeNull();
    expect(resolveSafeUploadPath("pdfs", "not-a-uuid.pdf")).toBeNull();
    expect(
      resolveSafeUploadPath("pdfs", "a1b2c3d4-e5f6-4789-abcd-1234567890ef.jpg"),
    ).toBeNull();
    expect(
      resolveSafeUploadPath("pdfs", "a1b2c3d4-e5f6-4789-abcd-1234567890ef.pdf"),
    ).not.toBeNull();
  });
});

describe("storage file operations", () => {
  let tempRoot: string;
  const prevRoot = process.env.UPLOAD_ROOT;

  beforeEach(async () => {
    tempRoot = await fs.mkdtemp(path.join(os.tmpdir(), "belajaryuk-upload-"));
    process.env.UPLOAD_ROOT = tempRoot;
  });

  afterEach(async () => {
    if (prevRoot === undefined) {
      delete process.env.UPLOAD_ROOT;
    } else {
      process.env.UPLOAD_ROOT = prevRoot;
    }
    await fs.rm(tempRoot, { recursive: true, force: true });
  });

  it("saves valid upload files with UUID names and deletes them safely", async () => {
    const pdfBuf = Buffer.from("%PDF-1.7\n1 0 obj\n");
    const saved = await saveUploadFile("pdfs", pdfBuf, "application/pdf");
    expect(saved.mime).toBe("application/pdf");
    expect(saved.storedName).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.pdf$/,
    );

    const resolved = resolveSafeUploadPath("pdfs", saved.storedName);
    expect(resolved).not.toBeNull();
    const diskBytes = await fs.readFile(resolved!);
    expect(diskBytes.equals(pdfBuf)).toBe(true);

    await deleteUploadFile("pdfs", saved.storedName);
    await expect(fs.access(resolved!)).rejects.toThrow();

    // Deleting null/undefined/traversal/non-existent must not throw
    await expect(deleteUploadFile("pdfs", null)).resolves.toBeUndefined();
    await expect(deleteUploadFile("pdfs", "../../etc/passwd")).resolves.toBeUndefined();
    await expect(deleteUploadFile("pdfs", saved.storedName)).resolves.toBeUndefined();
  });

  it("throws when saving invalid upload buffers", async () => {
    const fake = Buffer.from("<script>alert(1)</script>");
    await expect(saveUploadFile("pdfs", fake, "application/pdf")).rejects.toThrow();
  });
});
