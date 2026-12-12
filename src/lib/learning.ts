export interface QuizQuestionInput {
  id: string;
  correctIndex: number;
  explanation: string;
}

export interface QuizQuestionResult {
  questionId: string;
  selectedIndex: number | null;
  correctIndex: number;
  isCorrect: boolean;
  explanation: string;
}

export interface QuizGradingResult {
  score: number;
  correctCount: number;
  totalQuestions: number;
  results: QuizQuestionResult[];
}

/**
 * Computes integer-rounded course completion percentage clamped to 0..100.
 */
export function calculateCourseProgress(
  completedCount: number,
  totalCount: number,
): number {
  if (
    !Number.isFinite(completedCount) ||
    !Number.isFinite(totalCount) ||
    totalCount <= 0 ||
    completedCount <= 0
  ) {
    return 0;
  }

  const percentage = Math.round((completedCount / totalCount) * 100);
  return Math.max(0, Math.min(100, percentage));
}

/**
 * Grades a multiple-choice quiz submission and returns per-question explanations.
 */
export function gradeQuizSubmission(
  questions: Array<QuizQuestionInput>,
  answers: Record<string, number>,
): QuizGradingResult {
  const totalQuestions = questions.length;
  let correctCount = 0;

  const results: QuizQuestionResult[] = questions.map((question) => {
    const hasOwn = Object.prototype.hasOwnProperty.call(answers, question.id);
    const rawSelection = hasOwn ? answers[question.id] : undefined;
    const selectedIndex =
      typeof rawSelection === "number" && Number.isInteger(rawSelection)
        ? rawSelection
        : null;
    const isCorrect =
      selectedIndex !== null && selectedIndex === question.correctIndex;

    if (isCorrect) {
      correctCount += 1;
    }

    return {
      questionId: question.id,
      selectedIndex,
      correctIndex: question.correctIndex,
      isCorrect,
      explanation: question.explanation,
    };
  });

  const score =
    totalQuestions === 0 ? 0 : Math.round((correctCount / totalQuestions) * 100);

  return {
    score,
    correctCount,
    totalQuestions,
    results,
  };
}
