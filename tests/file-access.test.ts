import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GET as getLessonPdfRoute } from "@/app/api/files/lessons/[lessonId]/pdf/route";
import { GET as getMediaRoute } from "@/app/api/files/media/[bucket]/[filename]/route";
import * as authModule from "@/lib/auth";
import { prisma } from "@/lib/db";
import {
  buildPdfContentDisposition,
  canDownloadLessonPdf,
  resolvePublicMediaAccess,
  sanitizePdfDownloadFilename,
} from "@/lib/file-access";
import { saveUploadFile } from "@/lib/storage";

const ORIGINAL_ENV = { ...process.env };

afterEach(() => {
  vi.restoreAllMocks();
  process.env = { ...ORIGINAL_ENV };
});

describe("canDownloadLessonPdf", () => {
  it("allows guest only for MATERIAL lessons with isPreview=true on PUBLISHED courses", () => {
    expect(
      canDownloadLessonPdf({
        lessonType: "MATERIAL",
        isPreview: true,
        courseTeacherId: "t1",
        user: null,
        enrollmentStatus: null,
      }),
    ).toBe(true);

    expect(
      canDownloadLessonPdf({
        lessonType: "MATERIAL",
        isPreview: false,
        courseTeacherId: "t1",
        user: null,
        enrollmentStatus: null,
      }),
    ).toBe(false);

    expect(
      canDownloadLessonPdf({
        lessonType: "QUIZ",
        isPreview: true,
        courseTeacherId: "t1",
        user: null,
        enrollmentStatus: null,
      }),
    ).toBe(false);

    expect(
      canDownloadLessonPdf({
        lessonType: "MATERIAL",
        isPreview: true,
        courseStatus: "DRAFT",
        courseTeacherId: "t1",
        user: null,
        enrollmentStatus: null,
      }),
    ).toBe(false);
  });

  it("blocks PENDING/REJECTED/REVOKED students, DRAFT courses for students, and unrelated teachers; allows ACTIVE, ADMIN, and owning TEACHER", () => {
    expect(
      canDownloadLessonPdf({
        lessonType: "MATERIAL",
        isPreview: false,
        courseTeacherId: "t1",
        user: { id: "s1", role: "STUDENT" },
        enrollmentStatus: "PENDING",
      }),
    ).toBe(false);

    expect(
      canDownloadLessonPdf({
        lessonType: "MATERIAL",
        isPreview: false,
        courseTeacherId: "t1",
        user: { id: "s1", role: "STUDENT" },
        enrollmentStatus: "REJECTED",
      }),
    ).toBe(false);

    expect(
      canDownloadLessonPdf({
        lessonType: "MATERIAL",
        isPreview: false,
        courseTeacherId: "t1",
        user: { id: "s1", role: "STUDENT" },
        enrollmentStatus: "REVOKED",
      }),
    ).toBe(false);

    expect(
      canDownloadLessonPdf({
        lessonType: "MATERIAL",
        isPreview: false,
        courseTeacherId: "t1",
        user: { id: "t2", role: "TEACHER" },
        enrollmentStatus: null,
      }),
    ).toBe(false);

    expect(
      canDownloadLessonPdf({
        lessonType: "MATERIAL",
        isPreview: false,
        courseStatus: "DRAFT",
        courseTeacherId: "t1",
        user: { id: "s1", role: "STUDENT" },
        enrollmentStatus: "ACTIVE",
      }),
    ).toBe(false);

    expect(
      canDownloadLessonPdf({
        lessonType: "MATERIAL",
        isPreview: false,
        courseTeacherId: "t1",
        user: { id: "s1", role: "STUDENT" },
        enrollmentStatus: "ACTIVE",
      }),
    ).toBe(true);

    expect(
      canDownloadLessonPdf({
        lessonType: "MATERIAL",
        isPreview: false,
        courseStatus: "DRAFT",
        courseTeacherId: "t1",
        user: { id: "t1", role: "TEACHER" },
        enrollmentStatus: null,
      }),
    ).toBe(true);

    expect(
      canDownloadLessonPdf({
        lessonType: "MATERIAL",
        isPreview: false,
        courseStatus: "DRAFT",
        courseTeacherId: "t1",
        user: { id: "a1", role: "ADMIN" },
        enrollmentStatus: null,
      }),
    ).toBe(true);
  });
});

describe("PDF filename sanitization and media bucket access", () => {
  it("sanitizes unsafe characters in Content-Disposition filenames", () => {
    expect(sanitizePdfDownloadFilename("Modul Aljabar.pdf")).toBe(
      "Modul Aljabar.pdf",
    );
    const sanitized = sanitizePdfDownloadFilename(
      '../../secret"\r\nX-Inject: evil\\file.exe',
    );
    expect(sanitized).not.toContain("/");
    expect(sanitized).not.toContain("\\");
    expect(sanitized).not.toContain('"');
    expect(sanitized).not.toContain("\r");
    expect(sanitized).not.toContain("\n");
    expect(sanitized.endsWith(".pdf")).toBe(true);

    const header = buildPdfContentDisposition('bad"\r\nname.pdf');
    expect(header.startsWith('attachment; filename="')).toBe(true);
    expect(header).not.toContain("\r");
    expect(header).not.toContain("\n");
  });

  it("restricts public media access strictly to avatars and thumbnails", () => {
    expect(
      resolvePublicMediaAccess(
        "pdfs",
        "11111111-1111-4111-8111-111111111101.pdf",
      ),
    ).toEqual({
      ok: false,
      status: 403,
      error: "Akses langsung ke folder PDF tidak diizinkan.",
    });

    expect(
      resolvePublicMediaAccess(
        "unknown",
        "11111111-1111-4111-8111-111111111101.png",
      ),
    ).toMatchObject({ ok: false, status: 404 });

    expect(
      resolvePublicMediaAccess("avatars", "../../etc/passwd"),
    ).toMatchObject({ ok: false, status: 404 });

    const valid = resolvePublicMediaAccess(
      "avatars",
      "11111111-1111-4111-8111-111111111101.webp",
    );
    expect(valid.ok).toBe(true);
    if (valid.ok) {
      expect(valid.contentType).toBe("image/webp");
    }
  });
});

describe("protected file delivery routes", () => {
  let tempRoot: string;

  beforeEach(async () => {
    tempRoot = await fs.mkdtemp(path.join(os.tmpdir(), "belajaryuk-files-"));
    process.env.UPLOAD_ROOT = tempRoot;
  });

  afterEach(async () => {
    await fs.rm(tempRoot, { recursive: true, force: true });
  });

  it("blocks unauthorized PDF downloads with 403 and streams authorized PDFs with security headers", async () => {
    const pdfBytes = Buffer.from("%PDF-1.4\n1 0 obj\n<<>>\nendobj\n%%EOF\n");
    const saved = await saveUploadFile("pdfs", pdfBytes, "application/pdf");

    vi.spyOn(prisma.lesson, "findUnique").mockResolvedValue({
      id: "lesson-1",
      type: "MATERIAL",
      isPreview: false,
      pdfPath: saved.storedName,
      pdfOriginalName: 'Modul "Rahasia"\r\nSMA.pdf',
      chapter: {
        courseId: "course-1",
        course: {
          id: "course-1",
          status: "PUBLISHED",
          teacherId: "teacher-1",
        },
      },
    } as never);

    vi.spyOn(authModule, "getCurrentUser").mockResolvedValueOnce(null);
    const guestRes = await getLessonPdfRoute(
      new Request("http://localhost:3000/api/files/lessons/lesson-1/pdf"),
      { params: Promise.resolve({ lessonId: "lesson-1" }) },
    );
    expect(guestRes.status).toBe(403);

    vi.spyOn(authModule, "getCurrentUser").mockResolvedValueOnce({
      id: "student-1",
      name: "Siswa",
      email: "siswa@test.local",
      role: "STUDENT",
      avatarPath: null,
    });
    vi.spyOn(prisma.enrollment, "findUnique").mockResolvedValueOnce({
      status: "ACTIVE",
    } as never);

    const activeRes = await getLessonPdfRoute(
      new Request("http://localhost:3000/api/files/lessons/lesson-1/pdf"),
      { params: Promise.resolve({ lessonId: "lesson-1" }) },
    );
    expect(activeRes.status).toBe(200);
    expect(activeRes.headers.get("content-type")).toBe("application/pdf");
    expect(activeRes.headers.get("x-content-type-options")).toBe("nosniff");
    expect(activeRes.headers.get("cache-control")).toBe("private, no-store");
    const disposition = activeRes.headers.get("content-disposition") ?? "";
    expect(disposition.startsWith('attachment; filename="')).toBe(true);
    expect(disposition).not.toContain("\r");
    expect(disposition).not.toContain("\n");

    const downloaded = Buffer.from(await activeRes.arrayBuffer());
    expect(downloaded.equals(pdfBytes)).toBe(true);

    // DRAFT course PDF must be denied for ACTIVE student, allowed for owning TEACHER
    vi.spyOn(prisma.lesson, "findUnique").mockResolvedValue({
      id: "lesson-draft",
      type: "MATERIAL",
      isPreview: true,
      pdfPath: saved.storedName,
      pdfOriginalName: "Draft.pdf",
      chapter: {
        courseId: "course-draft",
        course: {
          id: "course-draft",
          status: "DRAFT",
          teacherId: "teacher-1",
        },
      },
    } as never);

    vi.spyOn(authModule, "getCurrentUser").mockResolvedValueOnce({
      id: "student-1",
      name: "Siswa",
      email: "siswa@test.local",
      role: "STUDENT",
      avatarPath: null,
    });
    vi.spyOn(prisma.enrollment, "findUnique").mockResolvedValueOnce({
      status: "ACTIVE",
    } as never);
    const draftStudentRes = await getLessonPdfRoute(
      new Request("http://localhost:3000/api/files/lessons/lesson-draft/pdf"),
      { params: Promise.resolve({ lessonId: "lesson-draft" }) },
    );
    expect(draftStudentRes.status).toBe(403);

    vi.spyOn(authModule, "getCurrentUser").mockResolvedValueOnce({
      id: "teacher-1",
      name: "Kak Raka",
      email: "raka@test.local",
      role: "TEACHER",
      avatarPath: null,
    });
    const draftTeacherRes = await getLessonPdfRoute(
      new Request("http://localhost:3000/api/files/lessons/lesson-draft/pdf"),
      { params: Promise.resolve({ lessonId: "lesson-draft" }) },
    );
    expect(draftTeacherRes.status).toBe(200);
    await draftTeacherRes.arrayBuffer();

    // Missing lesson returns 404
    vi.spyOn(prisma.lesson, "findUnique").mockResolvedValueOnce(null);
    const missingLessonRes = await getLessonPdfRoute(
      new Request("http://localhost:3000/api/files/lessons/missing/pdf"),
      { params: Promise.resolve({ lessonId: "missing" }) },
    );
    expect(missingLessonRes.status).toBe(404);
  });

  it("blocks pdfs bucket on /api/files/media and serves valid images with nosniff", async () => {
    const pngBytes = Buffer.from([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00,
    ]);
    const saved = await saveUploadFile("thumbnails", pngBytes, "image/png");

    const pdfBucketRes = await getMediaRoute(
      new Request(
        "http://localhost:3000/api/files/media/pdfs/11111111-1111-4111-8111-111111111101.pdf",
      ),
      {
        params: Promise.resolve({
          bucket: "pdfs",
          filename: "11111111-1111-4111-8111-111111111101.pdf",
        }),
      },
    );
    expect(pdfBucketRes.status).toBe(403);

    const traversalRes = await getMediaRoute(
      new Request("http://localhost:3000/api/files/media/avatars/../../etc/passwd"),
      {
        params: Promise.resolve({
          bucket: "avatars",
          filename: "../../etc/passwd",
        }),
      },
    );
    expect(traversalRes.status).toBe(404);

    const imageRes = await getMediaRoute(
      new Request(
        `http://localhost:3000/api/files/media/thumbnails/${saved.storedName}`,
      ),
      {
        params: Promise.resolve({
          bucket: "thumbnails",
          filename: saved.storedName,
        }),
      },
    );
    expect(imageRes.status).toBe(200);
    expect(imageRes.headers.get("content-type")).toBe("image/png");
    expect(imageRes.headers.get("x-content-type-options")).toBe("nosniff");
    expect(imageRes.headers.get("cache-control")).toContain("max-age=");
    const received = Buffer.from(await imageRes.arrayBuffer());
    expect(received.equals(pngBytes)).toBe(true);
  });
});
