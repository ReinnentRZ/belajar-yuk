import { describe, expect, it } from "vitest";
import { calculateCourseProgress, gradeQuizSubmission } from "@/lib/learning";

describe("learning math", () => {
  it("handles zero lessons, clamping, and rounding percentages", () => {
    expect(calculateCourseProgress(0, 0)).toBe(0);
    expect(calculateCourseProgress(3, 0)).toBe(0);
    expect(calculateCourseProgress(-1, 5)).toBe(0);
    expect(calculateCourseProgress(1, 3)).toBe(33);
    expect(calculateCourseProgress(2, 3)).toBe(67);
    expect(calculateCourseProgress(4, 4)).toBe(100);
    expect(calculateCourseProgress(6, 4)).toBe(100);
  });

  it("grades MCQ answers, handles missing answers, and returns explanations", () => {
    const out = gradeQuizSubmission(
      [
        { id: "q1", correctIndex: 1, explanation: "2x=8 -> x=4" },
        { id: "q2", correctIndex: 0, explanation: "Benar opsi A" },
        { id: "q3", correctIndex: 2, explanation: "Opsi C" },
      ],
      { q1: 1, q2: 2 },
    );
    expect(out.score).toBe(33);
    expect(out.correctCount).toBe(1);
    expect(out.totalQuestions).toBe(3);
    expect(out.results[0]).toMatchObject({
      questionId: "q1",
      selectedIndex: 1,
      correctIndex: 1,
      isCorrect: true,
      explanation: "2x=8 -> x=4",
    });
    expect(out.results[1]).toMatchObject({
      questionId: "q2",
      selectedIndex: 2,
      correctIndex: 0,
      isCorrect: false,
      explanation: "Benar opsi A",
    });
    expect(out.results[2]).toMatchObject({
      questionId: "q3",
      selectedIndex: null,
      correctIndex: 2,
      isCorrect: false,
      explanation: "Opsi C",
    });
  });

  it("handles zero-question quizzes without division by zero", () => {
    const out = gradeQuizSubmission([], {});
    expect(out).toEqual({
      score: 0,
      correctCount: 0,
      totalQuestions: 0,
      results: [],
    });
  });
});
