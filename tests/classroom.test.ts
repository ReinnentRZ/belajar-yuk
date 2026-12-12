import { NextResponse } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { POST as postLessonProgressRoute } from "@/app/api/lessons/[lessonId]/progress/route";
import { POST as postLessonQuizRoute } from "@/app/api/lessons/[lessonId]/quiz/route";
import * as authModule from "@/lib/auth";
import {
  getClassroomData,
  resolveLessonViewForUser,
} from "@/lib/classroom";
import { prisma } from "@/lib/db";

afterEach(() => {
  vi.restoreAllMocks();
});

const paidVideoLesson = {
  id: "l1",
  title: "Persamaan Kuadrat",
  type: "MATERIAL" as const,
  isPreview: false,
  youtubeUrl: "https://youtu.be/dQw4w9WgXcQ",
  contentText: "Materi **rahasia** lengkap",
  pdfPath: "11111111-1111-4111-8111-111111111103.pdf",
  pdfOriginalName: "modul.pdf",
  questions: [],
};

const quizLessonWithAnswers = {
  id: "l-quiz",
  title: "Kuis Persamaan Kuadrat",
  type: "QUIZ" as const,
  isPreview: true,
  youtubeUrl: null,
  contentText: null,
  pdfPath: null,
  pdfOriginalName: null,
  questions: [
    {
      id: "q2",
      order: 2,
      questionText: "Berapa 2 + 3?",
      optionsJson: ["4", "5", "6", "7"],
      correctIndex: 1,
      explanation: "2 + 3 = 5",
    },
    {
      id: "q1",
      order: 1,
      questionText: "Berapa 1 + 1?",
      optionsJson: ["1", "2", "3", "4"],
      correctIndex: 1,
      explanation: "1 + 1 = 2",
    },
  ],
};

describe("resolveLessonViewForUser", () => {
  it("gives VIDEO_TEASER (15s) without contentHtml or pdfUrl for unpaid paid-course video lessons", () => {
    const pendingView = resolveLessonViewForUser({
      lesson: paidVideoLesson,
      coursePrice: 150000,
      courseTeacherId: "t1",
      user: { id: "s1", role: "STUDENT" },
      enrollmentStatus: "PENDING",
    });
    expect(pendingView.accessMode).toBe("VIDEO_TEASER");
    expect(pendingView.youtubeVideoId).toBe("dQw4w9WgXcQ");
    expect(pendingView.previewLimitSeconds).toBe(15);
    expect(pendingView.contentHtml).toBeNull();
    expect(pendingView.pdfDownloadUrl).toBeNull();
    expect(pendingView.pdfOriginalName).toBeNull();
    expect(pendingView.quizQuestions).toEqual([]);

    const guestView = resolveLessonViewForUser({
      lesson: paidVideoLesson,
      coursePrice: 150000,
      courseTeacherId: "t1",
      user: null,
      enrollmentStatus: null,
    });
    expect(guestView.accessMode).toBe("VIDEO_TEASER");
    expect(guestView.previewLimitSeconds).toBe(15);
    expect(guestView.contentHtml).toBeNull();
    expect(guestView.pdfDownloadUrl).toBeNull();
  });

  it("locks non-preview video lessons on free courses and paid non-video lessons without active enrollment", () => {
    const freeLocked = resolveLessonViewForUser({
      lesson: paidVideoLesson,
      coursePrice: 0,
      courseTeacherId: "t1",
      user: null,
      enrollmentStatus: null,
    });
    expect(freeLocked.accessMode).toBe("LOCKED");
    expect(freeLocked.youtubeVideoId).toBeNull();
    expect(freeLocked.previewLimitSeconds).toBeNull();
    expect(freeLocked.contentHtml).toBeNull();
    expect(freeLocked.pdfDownloadUrl).toBeNull();

    const noVideoPaid = resolveLessonViewForUser({
      lesson: { ...paidVideoLesson, youtubeUrl: null },
      coursePrice: 150000,
      courseTeacherId: "t1",
      user: { id: "s1", role: "STUDENT" },
      enrollmentStatus: "REJECTED",
    });
    expect(noVideoPaid.accessMode).toBe("LOCKED");
    expect(noVideoPaid.youtubeVideoId).toBeNull();
    expect(noVideoPaid.contentHtml).toBeNull();
  });

  it("grants FULL access to MATERIAL preview lessons for guests on published courses", () => {
    const previewView = resolveLessonViewForUser({
      lesson: { ...paidVideoLesson, isPreview: true },
      coursePrice: 150000,
      courseTeacherId: "t1",
      user: null,
      enrollmentStatus: null,
    });
    expect(previewView.accessMode).toBe("FULL");
    expect(previewView.youtubeVideoId).toBe("dQw4w9WgXcQ");
    expect(previewView.previewLimitSeconds).toBeNull();
    expect(previewView.contentHtml).toContain("<strong>rahasia</strong>");
    expect(previewView.pdfDownloadUrl).toBe("/api/files/lessons/l1/pdf");
    expect(previewView.pdfOriginalName).toBe("modul.pdf");
  });

  it("locks QUIZ lessons completely for guests and un-unlocked students even if isPreview is true", () => {
    const view = resolveLessonViewForUser({
      lesson: quizLessonWithAnswers,
      coursePrice: 150000,
      courseTeacherId: "t1",
      user: { id: "s1", role: "STUDENT" },
      enrollmentStatus: null,
    });
    expect(view.accessMode).toBe("LOCKED");
    expect(view.quizQuestions).toEqual([]);
  });

  it("unlocks FULL material and quiz without leaking correctIndex or explanation when enrollment is ACTIVE, ADMIN, or owning TEACHER", () => {
    const activeMaterial = resolveLessonViewForUser({
      lesson: paidVideoLesson,
      coursePrice: 150000,
      courseTeacherId: "t1",
      user: { id: "s1", role: "STUDENT" },
      enrollmentStatus: "ACTIVE",
    });
    expect(activeMaterial.accessMode).toBe("FULL");
    expect(activeMaterial.previewLimitSeconds).toBeNull();
    expect(activeMaterial.contentHtml).toContain("Materi");
    expect(activeMaterial.pdfDownloadUrl).toBe("/api/files/lessons/l1/pdf");

    const activeQuiz = resolveLessonViewForUser({
      lesson: quizLessonWithAnswers,
      coursePrice: 150000,
      courseTeacherId: "t1",
      user: { id: "s1", role: "STUDENT" },
      enrollmentStatus: "ACTIVE",
    });
    expect(activeQuiz.accessMode).toBe("FULL");
    expect(activeQuiz.quizQuestions).toEqual([
      {
        id: "q1",
        order: 1,
        questionText: "Berapa 1 + 1?",
        options: ["1", "2", "3", "4"],
      },
      {
        id: "q2",
        order: 2,
        questionText: "Berapa 2 + 3?",
        options: ["4", "5", "6", "7"],
      },
    ]);
    for (const q of activeQuiz.quizQuestions) {
      expect("correctIndex" in q).toBe(false);
      expect("explanation" in q).toBe(false);
    }

    const draftTeacher = resolveLessonViewForUser({
      lesson: quizLessonWithAnswers,
      coursePrice: 150000,
      courseStatus: "DRAFT",
      courseTeacherId: "t1",
      user: { id: "t1", role: "TEACHER" },
      enrollmentStatus: null,
    });
    expect(draftTeacher.accessMode).toBe("FULL");

    const draftStudent = resolveLessonViewForUser({
      lesson: paidVideoLesson,
      coursePrice: 150000,
      courseStatus: "DRAFT",
      courseTeacherId: "t1",
      user: { id: "s1", role: "STUDENT" },
      enrollmentStatus: "ACTIVE",
    });
    expect(draftStudent.accessMode).toBe("LOCKED");

    const otherTeacher = resolveLessonViewForUser({
      lesson: paidVideoLesson,
      coursePrice: 150000,
      courseStatus: "DRAFT",
      courseTeacherId: "t1",
      user: { id: "t2", role: "TEACHER" },
      enrollmentStatus: null,
    });
    expect(otherTeacher.accessMode).toBe("LOCKED");

    const adminDraft = resolveLessonViewForUser({
      lesson: paidVideoLesson,
      coursePrice: 150000,
      courseStatus: "DRAFT",
      courseTeacherId: "t1",
      user: { id: "a1", role: "ADMIN" },
      enrollmentStatus: null,
    });
    expect(adminDraft.accessMode).toBe("FULL");
  });
});

describe("getClassroomData", () => {
  const sampleCourseRecord = {
    id: "c1",
    title: "Aljabar SMA",
    slug: "aljabar-sma",
    summary: "Ringkasan kelas",
    price: 149000,
    status: "PUBLISHED" as const,
    teacherId: "t1",
    category: { id: "cat-sma", name: "SMA", slug: "sma" },
    teacher: {
      id: "t1",
      name: "Kak Raka",
      avatarPath: "raka.png",
      teacherTitle: "Pengajar Matematika",
    },
    chapters: [
      {
        id: "ch1",
        title: "Bab 1",
        order: 1,
        lessons: [
          {
            id: "l1",
            title: "Preview Materi",
            type: "MATERIAL" as const,
            order: 1,
            isPreview: true,
            youtubeUrl: "https://youtu.be/M7lc1UVf-VE",
            contentText: "Konten bab 1",
            pdfPath: "11111111-1111-4111-8111-111111111102.pdf",
            pdfOriginalName: "Preview.pdf",
            questions: [],
          },
          {
            id: "l2",
            title: "Materi Inti",
            type: "MATERIAL" as const,
            order: 2,
            isPreview: false,
            youtubeUrl: "https://youtu.be/dQw4w9WgXcQ",
            contentText: "Konten rahasia",
            pdfPath: "11111111-1111-4111-8111-111111111103.pdf",
            pdfOriginalName: "Inti.pdf",
            questions: [],
          },
          {
            id: "l3",
            title: "Kuis Evaluasi",
            type: "QUIZ" as const,
            order: 3,
            isPreview: false,
            youtubeUrl: null,
            contentText: null,
            pdfPath: null,
            pdfOriginalName: null,
            questions: [
              {
                id: "q1",
                order: 1,
                questionText: "1+1=?",
                optionsJson: ["1", "2", "3", "4"],
              },
            ],
          },
        ],
      },
    ],
  };

  it("hides DRAFT courses from guests/students and exposes them to ADMIN or owning TEACHER", async () => {
    const draftCourse = { ...sampleCourseRecord, status: "DRAFT" as const };
    const fakeDb = {
      course: { findUnique: vi.fn().mockResolvedValue(draftCourse) },
      enrollment: { findUnique: vi.fn().mockResolvedValue({ status: "ACTIVE" }) },
      lessonProgress: { findMany: vi.fn().mockResolvedValue([]) },
      quizAttempt: { findMany: vi.fn().mockResolvedValue([]) },
    };

    const guestDraft = await getClassroomData("aljabar-sma", null, undefined, fakeDb as never);
    expect(guestDraft).toBeNull();

    const studentDraft = await getClassroomData(
      "aljabar-sma",
      { id: "s1", name: "Siswa", email: "s@mail.com", role: "STUDENT", avatarPath: null },
      undefined,
      fakeDb as never,
    );
    expect(studentDraft).toBeNull();

    const ownerDraft = await getClassroomData(
      "aljabar-sma",
      { id: "t1", name: "Kak Raka", email: "raka@mail.com", role: "TEACHER", avatarPath: null },
      "l3",
      fakeDb as never,
    );
    expect(ownerDraft).not.toBeNull();
    expect(ownerDraft?.activeLesson?.id).toBe("l3");
    expect(ownerDraft?.activeLesson?.accessMode).toBe("FULL");
    expect(ownerDraft?.canPersistProgress).toBe(false);
  });

  it("returns sanitized syllabus, prev/next links, progress, and quiz history for active student", async () => {
    const fakeDb = {
      course: { findUnique: vi.fn().mockResolvedValue(sampleCourseRecord) },
      enrollment: { findUnique: vi.fn().mockResolvedValue({ status: "ACTIVE" }) },
      lessonProgress: { findMany: vi.fn().mockResolvedValue([{ lessonId: "l1" }]) },
      quizAttempt: {
        findMany: vi.fn().mockResolvedValue([
          { id: "att-2", score: 80, createdAt: new Date("2026-12-12T03:00:00Z") },
          { id: "att-1", score: 100, createdAt: new Date("2026-12-12T02:00:00Z") },
        ]),
      },
    };

    const data = await getClassroomData(
      "aljabar-sma",
      { id: "s1", name: "Siswa", email: "s@mail.com", role: "STUDENT", avatarPath: null },
      "l3",
      fakeDb as never,
    );

    expect(data).not.toBeNull();
    expect(data?.progressPercent).toBe(33);
    expect(data?.completedCount).toBe(1);
    expect(data?.totalLessons).toBe(3);
    expect(data?.canPersistProgress).toBe(true);
    expect(data?.prevLesson).toEqual({ id: "l2", title: "Materi Inti" });
    expect(data?.nextLesson).toBeNull();
    expect(data?.activeLesson?.accessMode).toBe("FULL");
    expect(data?.quizHistory).toEqual({
      attemptCount: 2,
      bestScore: 100,
      latestScore: 80,
      recentAttempts: [
        { id: "att-2", score: 80, createdAt: "2026-12-12T03:00:00.000Z" },
        { id: "att-1", score: 100, createdAt: "2026-12-12T02:00:00.000Z" },
      ],
    });

    const sidebarLesson = data?.chapters[0]?.lessons[1] as unknown as Record<string, unknown>;
    expect("contentText" in sidebarLesson).toBe(false);
    expect("youtubeUrl" in sidebarLesson).toBe(false);
    expect("pdfPath" in sidebarLesson).toBe(false);
    expect("questions" in sidebarLesson).toBe(false);
  });
});

describe("POST /api/lessons/[lessonId]/progress", () => {
  it("returns 401 when unauthenticated and 403 when user lacks ACTIVE enrollment or course is DRAFT", async () => {
    vi.spyOn(authModule, "requireApiUser").mockResolvedValueOnce({
      response: NextResponse.json({ error: "Unauth" }, { status: 401 }),
    });
    const unauth = await postLessonProgressRoute(
      new Request("http://localhost:3000/api/lessons/l1/progress", { method: "POST" }),
      { params: Promise.resolve({ lessonId: "l1" }) },
    );
    expect(unauth.status).toBe(401);

    vi.spyOn(authModule, "requireApiUser").mockResolvedValue({
      user: {
        id: "s1",
        name: "Budi",
        email: "budi@mail.com",
        role: "STUDENT",
        avatarPath: null,
      },
    });
    vi.spyOn(prisma.lesson, "findUnique").mockResolvedValueOnce({
      id: "l1",
      type: "MATERIAL",
      chapter: {
        courseId: "c1",
        course: { id: "c1", status: "PUBLISHED" },
      },
    } as never);
    vi.spyOn(prisma.enrollment, "findUnique").mockResolvedValueOnce({
      status: "PENDING",
    } as never);

    const pendingRes = await postLessonProgressRoute(
      new Request("http://localhost:3000/api/lessons/l1/progress", { method: "POST" }),
      { params: Promise.resolve({ lessonId: "l1" }) },
    );
    expect(pendingRes.status).toBe(403);

    vi.spyOn(prisma.lesson, "findUnique").mockResolvedValueOnce({
      id: "l-draft",
      type: "MATERIAL",
      chapter: {
        courseId: "c-draft",
        course: { id: "c-draft", status: "DRAFT" },
      },
    } as never);
    const draftRes = await postLessonProgressRoute(
      new Request("http://localhost:3000/api/lessons/l-draft/progress", { method: "POST" }),
      { params: Promise.resolve({ lessonId: "l-draft" }) },
    );
    expect(draftRes.status).toBe(403);
  });

  it("rejects QUIZ lessons with 400 and toggles MATERIAL lesson progress with updated progressPercent", async () => {
    vi.spyOn(authModule, "requireApiUser").mockResolvedValue({
      user: {
        id: "s1",
        name: "Budi",
        email: "budi@mail.com",
        role: "STUDENT",
        avatarPath: null,
      },
    });
    vi.spyOn(prisma.lesson, "findUnique").mockResolvedValueOnce({
      id: "l-quiz",
      type: "QUIZ",
      chapter: {
        courseId: "c1",
        course: { id: "c1", status: "PUBLISHED" },
      },
    } as never);
    vi.spyOn(prisma.enrollment, "findUnique").mockResolvedValueOnce({
      status: "ACTIVE",
    } as never);

    const quizProgressRes = await postLessonProgressRoute(
      new Request("http://localhost:3000/api/lessons/l-quiz/progress", { method: "POST" }),
      { params: Promise.resolve({ lessonId: "l-quiz" }) },
    );
    expect(quizProgressRes.status).toBe(400);

    vi.spyOn(prisma.lesson, "findUnique").mockResolvedValueOnce({
      id: "l1",
      type: "MATERIAL",
      chapter: {
        courseId: "c1",
        course: { id: "c1", status: "PUBLISHED" },
      },
    } as never);
    vi.spyOn(prisma.enrollment, "findUnique").mockResolvedValueOnce({
      status: "ACTIVE",
    } as never);

    const upsertSpy = vi.fn().mockResolvedValue({ id: "lp-1" });
    const deleteManySpy = vi.fn().mockResolvedValue({ count: 1 });
    vi.spyOn(prisma, "$transaction").mockImplementationOnce(async (cb) =>
      cb({
        lessonProgress: {
          findUnique: vi.fn().mockResolvedValue(null),
          upsert: upsertSpy,
          deleteMany: deleteManySpy,
          count: vi.fn().mockResolvedValue(2),
        },
        lesson: {
          count: vi.fn().mockResolvedValue(3),
        },
      } as never),
    );

    const toggleOnRes = await postLessonProgressRoute(
      new Request("http://localhost:3000/api/lessons/l1/progress", { method: "POST" }),
      { params: Promise.resolve({ lessonId: "l1" }) },
    );
    expect(toggleOnRes.status).toBe(200);
    expect(await toggleOnRes.json()).toEqual({
      completed: true,
      progressPercent: 67,
    });
    expect(upsertSpy).toHaveBeenCalledTimes(1);
    expect(deleteManySpy).not.toHaveBeenCalled();

    // Explicit completed: false deletes LessonProgress and returns updated progressPercent
    vi.spyOn(prisma.lesson, "findUnique").mockResolvedValueOnce({
      id: "l1",
      type: "MATERIAL",
      chapter: {
        courseId: "c1",
        course: { id: "c1", status: "PUBLISHED" },
      },
    } as never);
    vi.spyOn(prisma.enrollment, "findUnique").mockResolvedValueOnce({
      status: "ACTIVE",
    } as never);

    const deleteSpy2 = vi.fn().mockResolvedValue({ count: 1 });
    vi.spyOn(prisma, "$transaction").mockImplementationOnce(async (cb) =>
      cb({
        lessonProgress: {
          findUnique: vi.fn().mockResolvedValue({ id: "lp-1" }),
          upsert: vi.fn(),
          deleteMany: deleteSpy2,
          count: vi.fn().mockResolvedValue(1),
        },
        lesson: {
          count: vi.fn().mockResolvedValue(3),
        },
      } as never),
    );

    const toggleOffRes = await postLessonProgressRoute(
      new Request("http://localhost:3000/api/lessons/l1/progress", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ completed: false }),
      }),
      { params: Promise.resolve({ lessonId: "l1" }) },
    );
    expect(toggleOffRes.status).toBe(200);
    expect(await toggleOffRes.json()).toEqual({
      completed: false,
      progressPercent: 33,
    });
    expect(deleteSpy2).toHaveBeenCalledTimes(1);
  });
});

describe("POST /api/lessons/[lessonId]/quiz", () => {
  it("returns 401 when unauthenticated, 400 on invalid payload, and 403 when enrollment is not ACTIVE", async () => {
    vi.spyOn(authModule, "requireApiUser").mockResolvedValueOnce({
      response: NextResponse.json({ error: "Unauth" }, { status: 401 }),
    });
    const unauth = await postLessonQuizRoute(
      new Request("http://localhost:3000/api/lessons/l-quiz/quiz", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ answers: { q1: 1 } }),
      }),
      { params: Promise.resolve({ lessonId: "l-quiz" }) },
    );
    expect(unauth.status).toBe(401);

    vi.spyOn(authModule, "requireApiUser").mockResolvedValue({
      user: {
        id: "s1",
        name: "Budi",
        email: "budi@mail.com",
        role: "STUDENT",
        avatarPath: null,
      },
    });
    const badPayload = await postLessonQuizRoute(
      new Request("http://localhost:3000/api/lessons/l-quiz/quiz", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ answers: { q1: "invalid" } }),
      }),
      { params: Promise.resolve({ lessonId: "l-quiz" }) },
    );
    expect(badPayload.status).toBe(400);

    vi.spyOn(prisma.lesson, "findUnique").mockResolvedValueOnce({
      id: "l-quiz",
      type: "QUIZ",
      chapter: {
        courseId: "c1",
        course: { id: "c1", status: "PUBLISHED" },
      },
      questions: [],
    } as never);
    vi.spyOn(prisma.enrollment, "findUnique").mockResolvedValueOnce(null);

    const notEnrolled = await postLessonQuizRoute(
      new Request("http://localhost:3000/api/lessons/l-quiz/quiz", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ answers: { q1: 1 } }),
      }),
      { params: Promise.resolve({ lessonId: "l-quiz" }) },
    );
    expect(notEnrolled.status).toBe(403);

    // Rejects MATERIAL lesson on quiz endpoint with 400
    vi.spyOn(prisma.lesson, "findUnique").mockResolvedValueOnce({
      id: "l1",
      type: "MATERIAL",
      chapter: {
        courseId: "c1",
        course: { id: "c1", status: "PUBLISHED" },
      },
      questions: [],
    } as never);
    vi.spyOn(prisma.enrollment, "findUnique").mockResolvedValueOnce({
      status: "ACTIVE",
    } as never);

    const wrongType = await postLessonQuizRoute(
      new Request("http://localhost:3000/api/lessons/l1/quiz", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ answers: {} }),
      }),
      { params: Promise.resolve({ lessonId: "l1" }) },
    );
    expect(wrongType.status).toBe(400);
  });

  it("grades server-side, saves QuizAttempt + LessonProgress in transaction, and returns bestScore & progressPercent", async () => {
    vi.spyOn(authModule, "requireApiUser").mockResolvedValue({
      user: {
        id: "s1",
        name: "Budi",
        email: "budi@mail.com",
        role: "STUDENT",
        avatarPath: null,
      },
    });
    vi.spyOn(prisma.lesson, "findUnique").mockResolvedValueOnce({
      id: "l-quiz",
      type: "QUIZ",
      chapter: {
        courseId: "c1",
        course: { id: "c1", status: "PUBLISHED" },
      },
      questions: [
        { id: "q1", correctIndex: 1, explanation: "1+1=2" },
        { id: "q2", correctIndex: 2, explanation: "2+2=4" },
      ],
    } as never);
    vi.spyOn(prisma.enrollment, "findUnique").mockResolvedValueOnce({
      status: "ACTIVE",
    } as never);

    const createAttemptSpy = vi.fn().mockResolvedValue({ id: "att-new" });
    const upsertProgressSpy = vi.fn().mockResolvedValue({ id: "lp-quiz" });
    vi.spyOn(prisma, "$transaction").mockImplementationOnce(async (cb) =>
      cb({
        quizAttempt: {
          create: createAttemptSpy,
          aggregate: vi.fn().mockResolvedValue({ _max: { score: 100 } }),
        },
        lessonProgress: {
          upsert: upsertProgressSpy,
          count: vi.fn().mockResolvedValue(3),
        },
        lesson: {
          count: vi.fn().mockResolvedValue(3),
        },
      } as never),
    );

    const res = await postLessonQuizRoute(
      new Request("http://localhost:3000/api/lessons/l-quiz/quiz", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ answers: { q1: 1, q2: 0 } }),
      }),
      { params: Promise.resolve({ lessonId: "l-quiz" }) },
    );

    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toEqual({
      score: 50,
      correctCount: 1,
      totalQuestions: 2,
      results: [
        {
          questionId: "q1",
          selectedIndex: 1,
          correctIndex: 1,
          isCorrect: true,
          explanation: "1+1=2",
        },
        {
          questionId: "q2",
          selectedIndex: 0,
          correctIndex: 2,
          isCorrect: false,
          explanation: "2+2=4",
        },
      ],
      bestScore: 100,
      progressPercent: 100,
    });
    expect(createAttemptSpy).toHaveBeenCalledWith({
      data: {
        userId: "s1",
        lessonId: "l-quiz",
        answersJson: { q1: 1, q2: 0 },
        score: 50,
      },
    });
    expect(upsertProgressSpy).toHaveBeenCalledTimes(1);
  });
});
