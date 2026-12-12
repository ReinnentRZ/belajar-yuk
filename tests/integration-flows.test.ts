import { describe, expect, it } from "vitest";
import {
  mapAdminEnrollmentAction,
  validateCategoryDeletion,
} from "@/lib/admin-service";
import { getDashboardPathForRole } from "@/lib/auth";
import { resolveLessonViewForUser } from "@/lib/classroom";
import { decideEnrollmentTransition } from "@/lib/enrollment";
import { canDownloadLessonPdf } from "@/lib/file-access";
import { calculateCourseProgress, gradeQuizSubmission } from "@/lib/learning";
import { assertCourseManagerAccess } from "@/lib/teacher-service";

const paidMaterialLesson = {
  id: "lesson-mat-1",
  title: "Materi 1: Aljabar Dasar",
  type: "MATERIAL" as const,
  isPreview: false,
  youtubeUrl: "https://youtu.be/dQw4w9WgXcQ",
  contentText: "Pembahasan lengkap aljabar linear dan contoh soal.",
  pdfPath: "modul-aljabar.pdf",
  pdfOriginalName: "Modul Aljabar.pdf",
  questions: [],
};

const previewMaterialLesson = {
  ...paidMaterialLesson,
  id: "lesson-mat-preview",
  title: "Materi Pengantar (Gratis)",
  isPreview: true,
};

const quizLesson = {
  id: "lesson-quiz-1",
  title: "Kuis Evaluasi Bab 1",
  type: "QUIZ" as const,
  isPreview: false,
  youtubeUrl: null,
  contentText: null,
  pdfPath: null,
  pdfOriginalName: null,
  questions: [
    {
      id: "q1",
      order: 1,
      questionText: "Berapakah hasil 2x + 3 = 11?",
      options: ["x = 2", "x = 3", "x = 4", "x = 5"],
      correctIndex: 2,
      explanation: "Pembahasan C: 2x = 8 sehingga x = 4.",
    },
    {
      id: "q2",
      order: 2,
      questionText: "Nilai 3^2 adalah ...",
      options: ["6", "9", "12", "27"],
      correctIndex: 1,
      explanation: "Pembahasan B: 3 x 3 = 9.",
    },
  ],
};

describe("end-to-end 4-role lifecycle & paid course lock/unlock flow", () => {
  it("runs GUEST -> STUDENT paid teaser & WhatsApp PENDING -> ADMIN UNLOCK -> FULL study, PDF, quiz & 100% progress", () => {
    // 0. Role dashboard landing paths
    expect(getDashboardPathForRole("STUDENT")).toBe("/belajar");
    expect(getDashboardPathForRole("TEACHER")).toBe("/pengajar");
    expect(getDashboardPathForRole("ADMIN")).toBe("/admin");

    // 1. GUEST: teaser 15s on paid non-preview lesson, PDF blocked, preview lesson unlocked, quiz locked
    const guestPaidView = resolveLessonViewForUser({
      lesson: paidMaterialLesson,
      coursePrice: 199000,
      courseStatus: "PUBLISHED",
      courseTeacherId: "teacher-1",
      user: null,
      enrollmentStatus: null,
    });
    expect(guestPaidView.accessMode).toBe("VIDEO_TEASER");
    expect(guestPaidView.previewLimitSeconds).toBe(15);
    expect(guestPaidView.youtubeVideoId).toBe("dQw4w9WgXcQ");
    expect(guestPaidView.contentHtml).toBeNull();
    expect(guestPaidView.pdfDownloadUrl).toBeNull();
    expect(
      canDownloadLessonPdf({
        lessonType: "MATERIAL",
        isPreview: false,
        courseStatus: "PUBLISHED",
        courseTeacherId: "teacher-1",
        user: null,
        enrollmentStatus: null,
      }),
    ).toBe(false);

    const guestPreviewView = resolveLessonViewForUser({
      lesson: previewMaterialLesson,
      coursePrice: 199000,
      courseStatus: "PUBLISHED",
      courseTeacherId: "teacher-1",
      user: null,
      enrollmentStatus: null,
    });
    expect(guestPreviewView.accessMode).toBe("FULL");
    expect(guestPreviewView.pdfDownloadUrl).toBe(
      "/api/files/lessons/lesson-mat-preview/pdf",
    );
    expect(
      canDownloadLessonPdf({
        lessonType: "MATERIAL",
        isPreview: true,
        courseStatus: "PUBLISHED",
        courseTeacherId: "teacher-1",
        user: null,
        enrollmentStatus: null,
      }),
    ).toBe(true);

    const guestQuizView = resolveLessonViewForUser({
      lesson: quizLesson,
      coursePrice: 199000,
      courseStatus: "PUBLISHED",
      courseTeacherId: "teacher-1",
      user: null,
      enrollmentStatus: null,
    });
    expect(guestQuizView.accessMode).toBe("LOCKED");
    expect(guestQuizView.quizQuestions).toEqual([]);

    // 2. STUDENT requests paid course -> WhatsApp checkout PENDING, teaser only & PDF blocked
    const student = { id: "student-1", role: "STUDENT" as const };
    const enrollDecision = decideEnrollmentTransition(199000, null);
    expect(enrollDecision).toEqual({ allowed: true, nextStatus: "PENDING" });

    const pendingView = resolveLessonViewForUser({
      lesson: paidMaterialLesson,
      coursePrice: 199000,
      courseStatus: "PUBLISHED",
      courseTeacherId: "teacher-1",
      user: student,
      enrollmentStatus: enrollDecision.allowed ? enrollDecision.nextStatus : null,
    });
    expect(pendingView.accessMode).toBe("VIDEO_TEASER");
    expect(pendingView.previewLimitSeconds).toBe(15);
    expect(pendingView.contentHtml).toBeNull();
    expect(pendingView.pdfDownloadUrl).toBeNull();
    expect(
      canDownloadLessonPdf({
        lessonType: "MATERIAL",
        isPreview: false,
        courseStatus: "PUBLISHED",
        courseTeacherId: "teacher-1",
        user: student,
        enrollmentStatus: "PENDING",
      }),
    ).toBe(false);

    // 3. ADMIN clicks 1-click UNLOCK -> ACTIVE
    const unlockedStatus = mapAdminEnrollmentAction("UNLOCK");
    expect(unlockedStatus).toBe("ACTIVE");

    // 4. STUDENT now gets FULL video/text/PDF + quiz grading + 100% progress
    const activeView = resolveLessonViewForUser({
      lesson: paidMaterialLesson,
      coursePrice: 199000,
      courseStatus: "PUBLISHED",
      courseTeacherId: "teacher-1",
      user: student,
      enrollmentStatus: unlockedStatus,
    });
    expect(activeView.accessMode).toBe("FULL");
    expect(activeView.previewLimitSeconds).toBeNull();
    expect(activeView.contentHtml).toContain("Pembahasan lengkap aljabar linear");
    expect(activeView.pdfDownloadUrl).toBe(
      "/api/files/lessons/lesson-mat-1/pdf",
    );
    expect(
      canDownloadLessonPdf({
        lessonType: "MATERIAL",
        isPreview: false,
        courseStatus: "PUBLISHED",
        courseTeacherId: "teacher-1",
        user: student,
        enrollmentStatus: unlockedStatus,
      }),
    ).toBe(true);

    const activeQuizView = resolveLessonViewForUser({
      lesson: quizLesson,
      coursePrice: 199000,
      courseStatus: "PUBLISHED",
      courseTeacherId: "teacher-1",
      user: student,
      enrollmentStatus: unlockedStatus,
    });
    expect(activeQuizView.accessMode).toBe("FULL");
    expect(activeQuizView.quizQuestions).toHaveLength(2);
    expect(activeQuizView.quizQuestions[0]).not.toHaveProperty("correctIndex");

    const quizResult = gradeQuizSubmission(
      quizLesson.questions.map(({ id, correctIndex, explanation }) => ({
        id,
        correctIndex,
        explanation,
      })),
      { q1: 2, q2: 1 },
    );
    expect(quizResult.score).toBe(100);
    expect(quizResult.correctCount).toBe(2);
    expect(quizResult.results.map((r) => r.explanation)).toEqual([
      "Pembahasan C: 2x = 8 sehingga x = 4.",
      "Pembahasan B: 3 x 3 = 9.",
    ]);
    expect(calculateCourseProgress(2, 2)).toBe(100);

    // Re-enrolling while ACTIVE is blocked as ALREADY_ACTIVE
    expect(decideEnrollmentTransition(199000, unlockedStatus)).toEqual({
      allowed: false,
      reason: "ALREADY_ACTIVE",
    });

    // Free course auto-activates immediately
    expect(decideEnrollmentTransition(0, null)).toEqual({
      allowed: true,
      nextStatus: "ACTIVE",
    });
  });

  it("enforces REVOKED re-enroll block, TEACHER cross-ownership denial, and ADMIN oversight/category guard", () => {
    const student = { id: "student-1", role: "STUDENT" as const };
    const owningTeacher = { id: "teacher-1", role: "TEACHER" as const };
    const otherTeacher = { id: "teacher-2", role: "TEACHER" as const };
    const admin = { id: "admin-1", role: "ADMIN" as const };

    // ADMIN locks enrollment -> REVOKED blocks re-enroll for both paid and free courses
    const revokedStatus = mapAdminEnrollmentAction("LOCK");
    expect(revokedStatus).toBe("REVOKED");
    expect(decideEnrollmentTransition(199000, revokedStatus)).toEqual({
      allowed: false,
      reason: "REVOKED",
    });
    expect(decideEnrollmentTransition(0, revokedStatus)).toEqual({
      allowed: false,
      reason: "REVOKED",
    });

    const revokedView = resolveLessonViewForUser({
      lesson: paidMaterialLesson,
      coursePrice: 199000,
      courseStatus: "PUBLISHED",
      courseTeacherId: "teacher-1",
      user: student,
      enrollmentStatus: revokedStatus,
    });
    expect(revokedView.accessMode).toBe("VIDEO_TEASER");
    expect(
      canDownloadLessonPdf({
        lessonType: "MATERIAL",
        isPreview: false,
        courseStatus: "PUBLISHED",
        courseTeacherId: "teacher-1",
        user: student,
        enrollmentStatus: revokedStatus,
      }),
    ).toBe(false);

    // TEACHER ownership vs cross-ownership
    expect(assertCourseManagerAccess("teacher-1", owningTeacher)).toBe(true);
    expect(assertCourseManagerAccess("teacher-1", otherTeacher)).toBe(false);
    expect(
      canDownloadLessonPdf({
        lessonType: "MATERIAL",
        isPreview: false,
        courseStatus: "DRAFT",
        courseTeacherId: "teacher-1",
        user: owningTeacher,
        enrollmentStatus: null,
      }),
    ).toBe(true);
    expect(
      canDownloadLessonPdf({
        lessonType: "MATERIAL",
        isPreview: false,
        courseStatus: "PUBLISHED",
        courseTeacherId: "teacher-1",
        user: otherTeacher,
        enrollmentStatus: null,
      }),
    ).toBe(false);
    expect(
      resolveLessonViewForUser({
        lesson: paidMaterialLesson,
        coursePrice: 199000,
        courseStatus: "DRAFT",
        courseTeacherId: "teacher-1",
        user: otherTeacher,
        enrollmentStatus: null,
      }).accessMode,
    ).toBe("LOCKED");

    // ADMIN retains full oversight & category deletion protection
    expect(assertCourseManagerAccess("teacher-1", admin)).toBe(true);
    expect(
      canDownloadLessonPdf({
        lessonType: "MATERIAL",
        isPreview: false,
        courseStatus: "DRAFT",
        courseTeacherId: "teacher-1",
        user: admin,
        enrollmentStatus: null,
      }),
    ).toBe(true);
    expect(validateCategoryDeletion(3).ok).toBe(false);
    expect(validateCategoryDeletion(0)).toEqual({ ok: true });
  });
});
