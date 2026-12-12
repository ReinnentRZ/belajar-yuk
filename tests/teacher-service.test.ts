import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { NextResponse } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  DELETE as deleteChapterRoute,
  PATCH as patchChapterRoute,
} from "@/app/api/teacher/chapters/[chapterId]/route";
import { POST as postChapterLessonsRoute } from "@/app/api/teacher/chapters/[chapterId]/lessons/route";
import { POST as postCourseChaptersRoute } from "@/app/api/teacher/courses/[courseId]/chapters/route";
import {
  DELETE as deleteCourseRoute,
  GET as getCourseRoute,
  PATCH as patchCourseRoute,
} from "@/app/api/teacher/courses/[courseId]/route";
import { POST as postCoursesRoute } from "@/app/api/teacher/courses/route";
import {
  DELETE as deleteLessonRoute,
  PATCH as patchLessonRoute,
} from "@/app/api/teacher/lessons/[lessonId]/route";
import * as authModule from "@/lib/auth";
import { prisma } from "@/lib/db";
import { resolveSafeUploadPath } from "@/lib/storage";
import {
  assertCourseManagerAccess,
  computeReorderedItems,
  deleteCourseAndCleanupUploads,
  getTeacherCourseEditorData,
  normalizeLessonInput,
  TeacherCourseSchema,
} from "@/lib/teacher-service";

const ORIGINAL_ENV = { ...process.env };

afterEach(() => {
  vi.restoreAllMocks();
  process.env = { ...ORIGINAL_ENV };
});

describe("teacher authorization and lesson validation", () => {
  it("allows teacher only on own courses, blocks cross-teacher access, allows admin supervision", () => {
    expect(assertCourseManagerAccess("t1", { id: "t1", role: "TEACHER" })).toBe(true);
    expect(assertCourseManagerAccess("t1", { id: "t2", role: "TEACHER" })).toBe(false);
    expect(assertCourseManagerAccess("t1", { id: "s1", role: "STUDENT" })).toBe(false);
    expect(assertCourseManagerAccess("t1", { id: "a1", role: "ADMIN" })).toBe(true);
    expect(assertCourseManagerAccess("t1", null)).toBe(false);
  });

  it("forces isPreview=false on QUIZ lessons and rejects invalid YouTube URLs", () => {
    const quiz = normalizeLessonInput({
      title: "Kuis 1",
      type: "QUIZ",
      isPreview: true,
      questions: [
        {
          questionText: "1+1?",
          options: ["1", "2", "3", "4"],
          correctIndex: 1,
          explanation: "2",
        },
      ],
    });
    expect(quiz.ok).toBe(true);
    if (quiz.ok) {
      expect(quiz.data.isPreview).toBe(false);
      expect(quiz.data.youtubeUrl).toBeNull();
      expect(quiz.data.questions).toHaveLength(1);
    }

    const badVideo = normalizeLessonInput({
      title: "Video",
      type: "MATERIAL",
      isPreview: true,
      youtubeUrl: "https://notyoutube.com/watch?v=dQw4w9WgXcQ",
    });
    expect(badVideo.ok).toBe(false);

    const jsVideo = normalizeLessonInput({
      title: "Video XSS",
      type: "MATERIAL",
      isPreview: false,
      youtubeUrl: "javascript:alert(1)",
    });
    expect(jsVideo.ok).toBe(false);

    const goodMaterial = normalizeLessonInput({
      title: "Video Aljabar",
      type: "MATERIAL",
      isPreview: true,
      youtubeUrl: "https://youtu.be/dQw4w9WgXcQ?si=share",
      contentText: "Catatan materi",
    });
    expect(goodMaterial.ok).toBe(true);
    if (goodMaterial.ok) {
      expect(goodMaterial.data.isPreview).toBe(true);
      expect(goodMaterial.data.youtubeUrl).toBe("https://youtu.be/dQw4w9WgXcQ?si=share");
      expect(goodMaterial.data.contentText).toBe("Catatan materi");
    }
  });

  it("rejects QUIZ lessons without questions or with invalid options/correctIndex", () => {
    const emptyQuiz = normalizeLessonInput({
      title: "Kuis Kosong",
      type: "QUIZ",
      isPreview: false,
      questions: [],
    });
    expect(emptyQuiz.ok).toBe(false);

    const badIndexQuiz = normalizeLessonInput({
      title: "Kuis Salah Indeks",
      type: "QUIZ",
      isPreview: false,
      questions: [
        {
          questionText: "Ibu kota Indonesia?",
          options: ["Jakarta", "Bandung", "Surabaya", "Medan"],
          correctIndex: 5,
          explanation: "Jakarta",
        },
      ],
    });
    expect(badIndexQuiz.ok).toBe(false);
  });
});

describe("deleteCourseAndCleanupUploads", () => {
  it("collects thumbnail and child PDFs before DB delete and cleans up disk files", async () => {
    const events: string[] = [];
    const deleteFileMock = vi.fn(async (bucket: string, storedName: string | null | undefined) => {
      events.push(`unlink:${bucket}:${storedName}`);
    });
    const fakeDb = {
      course: {
        findUnique: vi.fn(async () => ({
          id: "course-1",
          teacherId: "t1",
          thumbnailPath: "thumb-uuid.png",
          chapters: [
            {
              lessons: [
                { pdfPath: "pdf-1.pdf" },
                { pdfPath: null },
                { pdfPath: "pdf-2.pdf" },
              ],
            },
            {
              lessons: [{ pdfPath: "pdf-1.pdf" }],
            },
          ],
        })),
        delete: vi.fn(async () => {
          events.push("db:delete:course-1");
          return { id: "course-1" };
        }),
      },
    };

    const result = await deleteCourseAndCleanupUploads(
      "course-1",
      { id: "t1", role: "TEACHER" },
      { db: fakeDb as unknown as typeof prisma, deleteFile: deleteFileMock },
    );

    expect(result).toEqual({
      ok: true,
      deletedCourseId: "course-1",
      cleanedThumbnails: ["thumb-uuid.png"],
      cleanedPdfs: ["pdf-1.pdf", "pdf-2.pdf"],
    });
    expect(events[0]).toBe("db:delete:course-1");
    expect(deleteFileMock).toHaveBeenCalledWith("thumbnails", "thumb-uuid.png");
    expect(deleteFileMock).toHaveBeenCalledWith("pdfs", "pdf-1.pdf");
    expect(deleteFileMock).toHaveBeenCalledWith("pdfs", "pdf-2.pdf");
    expect(deleteFileMock).toHaveBeenCalledTimes(3);
  });

  it("blocks cross-teacher deletion with 403 without touching DB or disk", async () => {
    const deleteFileMock = vi.fn();
    const deleteDbMock = vi.fn();
    const fakeDb = {
      course: {
        findUnique: vi.fn(async () => ({
          id: "course-1",
          teacherId: "t1",
          thumbnailPath: "thumb-uuid.png",
          chapters: [],
        })),
        delete: deleteDbMock,
      },
    };

    const result = await deleteCourseAndCleanupUploads(
      "course-1",
      { id: "t2", role: "TEACHER" },
      { db: fakeDb as unknown as typeof prisma, deleteFile: deleteFileMock },
    );

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.status).toBe(403);
    }
    expect(deleteDbMock).not.toHaveBeenCalled();
    expect(deleteFileMock).not.toHaveBeenCalled();
  });
});

describe("getTeacherCourseEditorData", () => {
  it("computes read-only enrolled student progress and blocks cross-teacher access", async () => {
    const fakeDb = {
      course: {
        findUnique: vi.fn(async () => ({
          id: "c1",
          title: "Aljabar",
          slug: "aljabar",
          summary: "Ringkasan kelas",
          description: "Deskripsi lengkap",
          thumbnailPath: null,
          price: 150000,
          status: "PUBLISHED" as const,
          categoryId: "cat-sma",
          teacherId: "t1",
          createdAt: new Date("2026-01-01T00:00:00.000Z"),
          updatedAt: new Date("2026-01-02T00:00:00.000Z"),
          category: { id: "cat-sma", name: "SMA", slug: "sma" },
          teacher: { id: "t1", name: "Kak Raka", email: "raka@mail.com", teacherTitle: "Pengajar" },
          chapters: [
            {
              id: "ch1",
              title: "Bab 1",
              order: 1,
              lessons: [
                {
                  id: "l1",
                  title: "Materi 1",
                  type: "MATERIAL" as const,
                  order: 1,
                  isPreview: true,
                  youtubeUrl: "https://youtu.be/dQw4w9WgXcQ",
                  contentText: "Teks",
                  pdfPath: null,
                  pdfOriginalName: null,
                  questions: [],
                },
                {
                  id: "l2",
                  title: "Kuis 1",
                  type: "QUIZ" as const,
                  order: 2,
                  isPreview: false,
                  youtubeUrl: null,
                  contentText: null,
                  pdfPath: null,
                  pdfOriginalName: null,
                  questions: [
                    {
                      id: "q1",
                      order: 1,
                      questionText: "2+2?",
                      optionsJson: ["3", "4", "5", "6"],
                      correctIndex: 1,
                      explanation: "4",
                    },
                  ],
                },
              ],
            },
          ],
          enrollments: [
            {
              id: "e1",
              approvedAt: new Date("2026-01-03T10:00:00.000Z"),
              user: {
                id: "s1",
                name: "Andi",
                email: "andi@mail.com",
                avatarPath: null,
              },
            },
          ],
        })),
      },
      lessonProgress: {
        findMany: vi.fn(async () => [{ userId: "s1", lessonId: "l1" }]),
      },
    };

    const forbidden = await getTeacherCourseEditorData(
      "c1",
      { id: "t2", role: "TEACHER" },
      fakeDb as unknown as typeof prisma,
    );
    expect(forbidden).toMatchObject({ ok: false, status: 403 });

    const allowed = await getTeacherCourseEditorData(
      "c1",
      { id: "t1", role: "TEACHER" },
      fakeDb as unknown as typeof prisma,
    );
    expect(allowed.ok).toBe(true);
    if (allowed.ok) {
      expect(allowed.data.activeStudentCount).toBe(1);
      expect(allowed.data.enrolledStudents).toEqual([
        {
          id: "s1",
          name: "Andi",
          email: "andi@mail.com",
          progressPercent: 50,
          approvedAt: "2026-01-03T10:00:00.000Z",
        },
      ]);
    }
  });
});

describe("teacher API route 403 boundaries and teacherId forcing", () => {
  it("forces teacherId = auth.user.id when TEACHER creates a course", async () => {
    vi.spyOn(authModule, "requireApiUser").mockResolvedValue({
      user: {
        id: "t1",
        name: "Kak Raka",
        email: "raka@mail.com",
        role: "TEACHER",
        avatarPath: null,
      },
    });

    vi.spyOn(prisma.category, "findUnique").mockResolvedValue({
      id: "cat-sd",
      name: "SD",
      slug: "sd",
      order: 1,
    });
    vi.spyOn(prisma.course, "findUnique").mockResolvedValue(null);

    let createdTeacherId: string | undefined;
    vi.spyOn(prisma.course, "create").mockImplementation((async (args: { data: { teacherId: string; title: string; slug: string; summary: string; description: string; price: number; status: "DRAFT" | "PUBLISHED"; categoryId: string; thumbnailPath: string | null } }) => {
      createdTeacherId = args.data.teacherId;
      return {
        id: "course-new",
        ...args.data,
        createdAt: new Date(),
        updatedAt: new Date(),
      };
    }) as unknown as typeof prisma.course.create);

    const req = new Request("http://localhost/api/teacher/courses", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: "Matematika SD Kelas 5",
        summary: "Ringkasan materi kelas 5 SD yang lengkap.",
        description: "Deskripsi lengkap pembelajaran matematika kelas 5 SD.",
        categoryId: "cat-sd",
        price: 0,
        status: "DRAFT",
        teacherId: "other-teacher-id",
      }),
    });

    const res = await postCoursesRoute(req);
    expect(res.status).toBe(201);
    expect(createdTeacherId).toBe("t1");
  });

  it("returns 403 across all course, chapter, and lesson routes when Teacher B accesses Teacher A's course", async () => {
    vi.spyOn(authModule, "requireApiUser").mockResolvedValue({
      user: {
        id: "t2",
        name: "Teacher B",
        email: "b@mail.com",
        role: "TEACHER",
        avatarPath: null,
      },
    });

    vi.spyOn(prisma.course, "findUnique").mockResolvedValue({
      id: "c1",
      title: "Kelas A",
      slug: "kelas-a",
      summary: "Summary",
      description: "Desc",
      thumbnailPath: null,
      price: 100000,
      status: "DRAFT",
      categoryId: "cat-1",
      teacherId: "t1",
      createdAt: new Date(),
      updatedAt: new Date(),
    } as never);

    vi.spyOn(prisma.chapter, "findUnique").mockResolvedValue({
      id: "ch1",
      courseId: "c1",
      title: "Bab 1",
      order: 1,
      course: { id: "c1", teacherId: "t1" },
      lessons: [],
    } as never);

    vi.spyOn(prisma.lesson, "findUnique").mockResolvedValue({
      id: "l1",
      chapterId: "ch1",
      title: "Materi 1",
      type: "MATERIAL",
      order: 1,
      isPreview: false,
      youtubeUrl: null,
      contentText: null,
      pdfPath: null,
      pdfOriginalName: null,
      questions: [],
      chapter: {
        id: "ch1",
        courseId: "c1",
        course: { id: "c1", teacherId: "t1" },
      },
    } as never);

    const r1 = await getCourseRoute(new Request("http://localhost"), {
      params: Promise.resolve({ courseId: "c1" }),
    });
    expect(r1.status).toBe(403);

    const r2 = await patchCourseRoute(
      new Request("http://localhost", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: "Hijacked" }),
      }),
      { params: Promise.resolve({ courseId: "c1" }) },
    );
    expect(r2.status).toBe(403);

    const r3 = await deleteCourseRoute(new Request("http://localhost", { method: "DELETE" }), {
      params: Promise.resolve({ courseId: "c1" }),
    });
    expect(r3.status).toBe(403);

    const r4 = await postCourseChaptersRoute(
      new Request("http://localhost", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: "Bab Ilegal" }),
      }),
      { params: Promise.resolve({ courseId: "c1" }) },
    );
    expect(r4.status).toBe(403);

    const r5 = await patchChapterRoute(
      new Request("http://localhost", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: "Bab Hijack" }),
      }),
      { params: Promise.resolve({ chapterId: "ch1" }) },
    );
    expect(r5.status).toBe(403);

    const r6 = await deleteChapterRoute(new Request("http://localhost", { method: "DELETE" }), {
      params: Promise.resolve({ chapterId: "ch1" }),
    });
    expect(r6.status).toBe(403);

    const r7 = await postChapterLessonsRoute(
      new Request("http://localhost", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: "Materi Hijack",
          type: "MATERIAL",
          isPreview: false,
        }),
      }),
      { params: Promise.resolve({ chapterId: "ch1" }) },
    );
    expect(r7.status).toBe(403);

    const r8 = await patchLessonRoute(
      new Request("http://localhost", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: "Materi Hijack",
          type: "MATERIAL",
          isPreview: false,
        }),
      }),
      { params: Promise.resolve({ lessonId: "l1" }) },
    );
    expect(r8.status).toBe(403);

    const r9 = await deleteLessonRoute(new Request("http://localhost", { method: "DELETE" }), {
      params: Promise.resolve({ lessonId: "l1" }),
    });
    expect(r9.status).toBe(403);
  });

  it("blocks STUDENT from teacher endpoints via requireApiUser guard", async () => {
    vi.spyOn(authModule, "requireApiUser").mockResolvedValue({
      response: NextResponse.json({ error: "Forbidden" }, { status: 403 }),
    });

    const res = await postCoursesRoute(
      new Request("http://localhost/api/teacher/courses", { method: "POST" }),
    );
    expect(res.status).toBe(403);
  });

  it("blocks TEACHER from reassigning course teacherId on PATCH", async () => {
    vi.spyOn(authModule, "requireApiUser").mockResolvedValue({
      user: {
        id: "t1",
        name: "Kak Raka",
        email: "raka@mail.com",
        role: "TEACHER",
        avatarPath: null,
      },
    });
    vi.spyOn(prisma.course, "findUnique").mockResolvedValue({
      id: "c1",
      teacherId: "t1",
      thumbnailPath: null,
    } as never);

    const res = await patchCourseRoute(
      new Request("http://localhost/api/teacher/courses/c1", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ teacherId: "t2" }),
      }),
      { params: Promise.resolve({ courseId: "c1" }) },
    );
    expect(res.status).toBe(403);
  });
});

describe("course schema & sibling reordering helpers", () => {
  it("validates free and paid integer course prices and rejects negative/null prices", () => {
    expect(
      TeacherCourseSchema.safeParse({
        title: "Matematika SD",
        summary: "Ringkasan materi matematika SD lengkap.",
        description: "Deskripsi lengkap materi matematika SD.",
        categoryId: "cat-sd",
        price: 0,
      }).success,
    ).toBe(true);

    expect(
      TeacherCourseSchema.safeParse({
        title: "Matematika SD",
        summary: "Ringkasan materi matematika SD lengkap.",
        description: "Deskripsi lengkap materi matematika SD.",
        categoryId: "cat-sd",
        price: -1000,
      }).success,
    ).toBe(false);

    expect(
      TeacherCourseSchema.safeParse({
        title: "Matematika SD",
        summary: "Ringkasan materi matematika SD lengkap.",
        description: "Deskripsi lengkap materi matematika SD.",
        categoryId: "cat-sd",
        price: null,
      }).success,
    ).toBe(false);
  });

  it("computes deterministic 1-based sibling reorder updates", () => {
    const list = [
      { id: "a", order: 1 },
      { id: "b", order: 2 },
      { id: "c", order: 3 },
    ];
    expect(computeReorderedItems(list, "b", "up")).toEqual([
      { id: "b", order: 1 },
      { id: "a", order: 2 },
      { id: "c", order: 3 },
    ]);
    expect(computeReorderedItems(list, "b", "down")).toEqual([
      { id: "a", order: 1 },
      { id: "c", order: 2 },
      { id: "b", order: 3 },
    ]);
    expect(computeReorderedItems(list, "a", "up")).toEqual([
      { id: "a", order: 1 },
      { id: "b", order: 2 },
      { id: "c", order: 3 },
    ]);
  });
});

describe("teacher route multipart upload security & sanitization", () => {
  let tempRoot: string;

  beforeEach(async () => {
    tempRoot = await fs.mkdtemp(path.join(os.tmpdir(), "belajaryuk-teacher-"));
    process.env.UPLOAD_ROOT = tempRoot;
  });

  afterEach(async () => {
    await fs.rm(tempRoot, { recursive: true, force: true });
  });

  function mockOwningTeacher() {
    vi.spyOn(authModule, "requireApiUser").mockResolvedValue({
      user: {
        id: "t1",
        name: "Kak Raka",
        email: "raka@mail.com",
        role: "TEACHER",
        avatarPath: null,
      },
    });
  }

  it("rejects disguised and oversized thumbnails with 400 on POST /api/teacher/courses", async () => {
    mockOwningTeacher();
    vi.spyOn(prisma.category, "findUnique").mockResolvedValue({
      id: "cat-sd",
      name: "SD",
      slug: "sd",
      order: 1,
    });
    const createCourseSpy = vi.spyOn(prisma.course, "create");

    // 1. Disguised HTML payload labeled as image/png
    const disguisedForm = new FormData();
    disguisedForm.append("title", "Kelas Matematika SD");
    disguisedForm.append("summary", "Ringkasan materi matematika SD lengkap.");
    disguisedForm.append("description", "Deskripsi lengkap matematika SD.");
    disguisedForm.append("categoryId", "cat-sd");
    disguisedForm.append("price", "49900");
    disguisedForm.append("status", "DRAFT");
    disguisedForm.append(
      "thumbnail",
      new File(
        [Buffer.from("<html><script>alert(1)</script></html>")],
        "cover.png",
        { type: "image/png" },
      ),
    );

    const disguisedRes = await postCoursesRoute(
      new Request("http://localhost/api/teacher/courses", {
        method: "POST",
        body: disguisedForm,
      }),
    );
    expect(disguisedRes.status).toBe(400);

    // 2. Oversized > 3 MB thumbnail with PNG magic bytes
    const oversizedPng = Buffer.alloc(3 * 1024 * 1024 + 1, 0);
    oversizedPng[0] = 0x89;
    oversizedPng[1] = 0x50;
    oversizedPng[2] = 0x4e;
    oversizedPng[3] = 0x47;

    const oversizedForm = new FormData();
    oversizedForm.append("title", "Kelas Matematika SD");
    oversizedForm.append("summary", "Ringkasan materi matematika SD lengkap.");
    oversizedForm.append("description", "Deskripsi lengkap matematika SD.");
    oversizedForm.append("categoryId", "cat-sd");
    oversizedForm.append("price", "49900");
    oversizedForm.append("status", "DRAFT");
    oversizedForm.append(
      "thumbnail",
      new File([oversizedPng], "huge.png", { type: "image/png" }),
    );

    const oversizedRes = await postCoursesRoute(
      new Request("http://localhost/api/teacher/courses", {
        method: "POST",
        body: oversizedForm,
      }),
    );
    expect(oversizedRes.status).toBe(400);
    expect(createCourseSpy).not.toHaveBeenCalled();
  });

  it("rejects disguised and oversized PDFs with 400 on POST /api/teacher/chapters/[chapterId]/lessons", async () => {
    mockOwningTeacher();
    vi.spyOn(prisma.chapter, "findUnique").mockResolvedValue({
      id: "ch1",
      courseId: "c1",
      course: { id: "c1", teacherId: "t1" },
    } as never);
    const txSpy = vi.spyOn(prisma, "$transaction");

    // 1. Disguised PNG bytes labeled as application/pdf
    const pngBytes = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    const disguisedPdfForm = new FormData();
    disguisedPdfForm.append("title", "Modul Palsu");
    disguisedPdfForm.append("type", "MATERIAL");
    disguisedPdfForm.append("isPreview", "false");
    disguisedPdfForm.append(
      "pdf",
      new File([pngBytes], "modul.pdf", { type: "application/pdf" }),
    );

    const disguisedRes = await postChapterLessonsRoute(
      new Request("http://localhost/api/teacher/chapters/ch1/lessons", {
        method: "POST",
        body: disguisedPdfForm,
      }),
      { params: Promise.resolve({ chapterId: "ch1" }) },
    );
    expect(disguisedRes.status).toBe(400);

    // 2. Oversized > 15 MB PDF starting with %PDF-
    const oversizedPdf = Buffer.alloc(15 * 1024 * 1024 + 1, 0x20);
    Buffer.from("%PDF-1.7\n").copy(oversizedPdf);
    const oversizedPdfForm = new FormData();
    oversizedPdfForm.append("title", "Modul Terlalu Besar");
    oversizedPdfForm.append("type", "MATERIAL");
    oversizedPdfForm.append("isPreview", "false");
    oversizedPdfForm.append(
      "pdf",
      new File([oversizedPdf], "oversized.pdf", { type: "application/pdf" }),
    );

    const oversizedRes = await postChapterLessonsRoute(
      new Request("http://localhost/api/teacher/chapters/ch1/lessons", {
        method: "POST",
        body: oversizedPdfForm,
      }),
      { params: Promise.resolve({ chapterId: "ch1" }) },
    );
    expect(oversizedRes.status).toBe(400);
    expect(txSpy).not.toHaveBeenCalled();
  });

  it("stores valid PDF under UUID filename and sanitizes path-traversal pdfOriginalName", async () => {
    mockOwningTeacher();
    vi.spyOn(prisma.chapter, "findUnique").mockResolvedValue({
      id: "ch1",
      courseId: "c1",
      course: { id: "c1", teacherId: "t1" },
    } as never);

    vi.spyOn(prisma, "$transaction").mockImplementation((async (
      fn: (tx: unknown) => Promise<unknown>,
    ) => {
      const fakeTx = {
        lesson: {
          aggregate: vi.fn(async () => ({ _max: { order: 0 } })),
          create: vi.fn(
            async ({
              data,
            }: {
              data: {
                chapterId: string;
                title: string;
                type: "MATERIAL" | "QUIZ";
                order: number;
                isPreview: boolean;
                youtubeUrl: string | null;
                contentText: string | null;
                pdfPath: string | null;
                pdfOriginalName: string | null;
              };
            }) => ({
              id: "lesson-uuid-1",
              ...data,
              questions: [],
            }),
          ),
        },
      };
      return fn(fakeTx);
    }) as never);

    const validPdf = Buffer.from("%PDF-1.7\n1 0 obj\n<< /Type /Catalog >>\nendobj\n");
    const form = new FormData();
    form.append("title", "Modul Aljabar Aman");
    form.append("type", "MATERIAL");
    form.append("isPreview", "true");
    form.append(
      "pdf",
      new File([validPdf], "../../evil.pdf", { type: "application/pdf" }),
    );

    const res = await postChapterLessonsRoute(
      new Request("http://localhost/api/teacher/chapters/ch1/lessons", {
        method: "POST",
        body: form,
      }),
      { params: Promise.resolve({ chapterId: "ch1" }) },
    );

    expect(res.status).toBe(201);
    const body = (await res.json()) as {
      lesson: {
        pdfPath: string | null;
        pdfOriginalName: string | null;
      };
    };

    expect(body.lesson.pdfPath).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.pdf$/,
    );
    expect(body.lesson.pdfOriginalName).toBe("evil.pdf");

    const diskPath = resolveSafeUploadPath("pdfs", body.lesson.pdfPath!);
    expect(diskPath).not.toBeNull();
    expect(diskPath!.startsWith(path.resolve(tempRoot, "pdfs"))).toBe(true);
    const savedBytes = await fs.readFile(diskPath!);
    expect(savedBytes.equals(validPdf)).toBe(true);
  });
});
