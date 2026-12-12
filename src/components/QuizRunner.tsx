"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  Award,
  CheckCircle2,
  ClipboardCheck,
  History,
  Info,
  Loader2,
  RotateCcw,
  Send,
  XCircle,
} from "lucide-react";
import type {
  ClassroomQuizAttemptSummary,
  ClassroomQuizQuestion,
} from "@/lib/classroom";
import type { QuizQuestionResult } from "@/lib/learning";

interface QuizSubmissionResponse {
  score: number;
  correctCount: number;
  totalQuestions: number;
  results: QuizQuestionResult[];
  bestScore: number;
  progressPercent: number;
}

export interface QuizRunnerProps {
  lessonId: string;
  lessonTitle: string;
  questions: ClassroomQuizQuestion[];
  canSubmit: boolean;
  isStaffPreview?: boolean;
  initialBestScore: number | null;
  initialLatestScore: number | null;
  initialAttemptCount: number;
  initialRecentAttempts: ClassroomQuizAttemptSummary[];
  onProgressUpdated?: (progressPercent: number) => void;
}

const OPTION_LETTERS = ["A", "B", "C", "D", "E", "F"];

function formatAttemptDate(iso: string): string {
  try {
    return new Intl.DateTimeFormat("id-ID", {
      day: "numeric",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export function QuizRunner({
  lessonId,
  lessonTitle,
  questions,
  canSubmit,
  isStaffPreview = false,
  initialBestScore,
  initialLatestScore,
  initialAttemptCount,
  initialRecentAttempts,
  onProgressUpdated,
}: QuizRunnerProps) {
  const router = useRouter();
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submission, setSubmission] = useState<QuizSubmissionResponse | null>(
    null,
  );
  const [bestScore, setBestScore] = useState<number | null>(initialBestScore);
  const [latestScore, setLatestScore] = useState<number | null>(
    initialLatestScore,
  );
  const [attemptCount, setAttemptCount] = useState<number>(initialAttemptCount);
  const [recentAttempts, setRecentAttempts] = useState<
    ClassroomQuizAttemptSummary[]
  >(initialRecentAttempts);

  const answeredCount = questions.reduce(
    (count, question) =>
      Object.prototype.hasOwnProperty.call(answers, question.id)
        ? count + 1
        : count,
    0,
  );

  const resultByQuestionId = new Map<string, QuizQuestionResult>();
  if (submission) {
    for (const item of submission.results) {
      resultByQuestionId.set(item.questionId, item);
    }
  }

  function handleSelectOption(questionId: string, optionIndex: number) {
    if (submission || !canSubmit) {
      return;
    }
    setAnswers((prev) => ({
      ...prev,
      [questionId]: optionIndex,
    }));
  }

  async function handleSubmitQuiz() {
    if (submitting || !canSubmit || questions.length === 0) {
      return;
    }

    setError(null);
    setSubmitting(true);

    try {
      const response = await fetch(
        `/api/lessons/${encodeURIComponent(lessonId)}/quiz`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ answers }),
        },
      );

      let payload: Partial<QuizSubmissionResponse> & { error?: string } = {};
      try {
        payload = (await response.json()) as Partial<QuizSubmissionResponse> & {
          error?: string;
        };
      } catch {
        payload = {};
      }

      if (!response.ok || typeof payload.score !== "number") {
        setError(
          payload.error || "Gagal memeriksa jawaban kuis. Silakan coba lagi.",
        );
        return;
      }

      const confirmed: QuizSubmissionResponse = {
        score: payload.score,
        correctCount: payload.correctCount ?? 0,
        totalQuestions: payload.totalQuestions ?? questions.length,
        results: Array.isArray(payload.results) ? payload.results : [],
        bestScore: payload.bestScore ?? payload.score,
        progressPercent: payload.progressPercent ?? 0,
      };

      setSubmission(confirmed);
      setLatestScore(confirmed.score);
      setBestScore(confirmed.bestScore);
      setAttemptCount((prev) => prev + 1);
      setRecentAttempts((prev) => [
        {
          id: `local-${Date.now()}`,
          score: confirmed.score,
          createdAt: new Date().toISOString(),
        },
        ...prev.slice(0, 4),
      ]);

      onProgressUpdated?.(confirmed.progressPercent);
      router.refresh();
    } catch {
      setError("Terjadi gangguan jaringan saat mengirim kuis. Coba lagi.");
    } finally {
      setSubmitting(false);
    }
  }

  function handleRetake() {
    setAnswers({});
    setSubmission(null);
    setError(null);
  }

  if (questions.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center shadow-sm">
        <ClipboardCheck
          className="mx-auto h-10 w-10 text-slate-400"
          aria-hidden="true"
        />
        <h2 className="mt-3 text-base font-bold text-slate-900">
          Soal Kuis Belum Tersedia
        </h2>
        <p className="mt-1 text-sm text-slate-600">
          Pengajar sedang menyusun pertanyaan untuk kuis {lessonTitle}.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Best & Latest Score Summary Bar */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-accent-50 text-accent-600 ring-1 ring-accent-200">
              <ClipboardCheck className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <p className="text-sm font-extrabold text-slate-900">
                Latihan Evaluasi • {questions.length} Soal
              </p>
              <p className="text-xs text-slate-500">
                Pilih satu jawaban terbaik pada setiap nomor, lalu lihat
                pembahasan lengkapnya.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-center">
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                Skor Terbaik
              </p>
              <p className="text-sm font-extrabold text-brand-700">
                {bestScore !== null ? `${bestScore}/100` : "—"}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-center">
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                Skor Terakhir
              </p>
              <p className="text-sm font-extrabold text-slate-900">
                {latestScore !== null ? `${latestScore}/100` : "—"}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-center">
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                Percobaan
              </p>
              <p className="text-sm font-extrabold text-slate-700">
                {attemptCount}x
              </p>
            </div>
          </div>
        </div>

        {recentAttempts.length > 0 && (
          <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3 text-xs text-slate-500">
            <span className="inline-flex items-center gap-1 font-semibold text-slate-600">
              <History className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Riwayat terakhir:</span>
            </span>
            {recentAttempts.map((attempt) => (
              <span
                key={attempt.id}
                className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2 py-0.5 font-semibold text-slate-700"
              >
                <span>{attempt.score}</span>
                <span className="text-[11px] font-normal text-slate-500">
                  ({formatAttemptDate(attempt.createdAt)})
                </span>
              </span>
            ))}
          </div>
        )}
      </div>

      {!canSubmit && isStaffPreview && (
        <div
          role="status"
          className="flex items-start gap-2.5 rounded-2xl border border-brand-200 bg-brand-50 px-4 py-3 text-xs text-brand-800 sm:text-sm"
        >
          <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>
            <strong>Mode Pratinjau Pengajar/Admin:</strong> Anda dapat memeriksa
            daftar soal kuis ini. Pengiriman jawaban dan penyimpanan nilai kuis
            hanya aktif untuk siswa yang terdaftar aktif pada kelas.
          </span>
        </div>
      )}

      {/* Submission Result Summary */}
      {submission && (
        <div
          role="status"
          className={`rounded-2xl border p-5 shadow-sm ${
            submission.score >= 70
              ? "border-success-500/30 bg-success-50"
              : "border-accent-200 bg-accent-50"
          }`}
        >
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
            <div className="flex items-start gap-3">
              <span
                className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl ${
                  submission.score >= 70
                    ? "bg-success-100 text-success-700"
                    : "bg-accent-100 text-accent-700"
                }`}
              >
                <Award className="h-6 w-6" aria-hidden="true" />
              </span>
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-slate-600">
                  Hasil Kuis Terkini
                </p>
                <h3 className="mt-0.5 text-2xl font-extrabold text-slate-900">
                  Skor: {submission.score}/100
                </h3>
                <p className="mt-0.5 text-sm text-slate-700">
                  Menjawab benar{" "}
                  <strong>
                    {submission.correctCount} dari {submission.totalQuestions}
                  </strong>{" "}
                  soal • Skor terbaik:{" "}
                  <strong>{submission.bestScore}/100</strong>
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={handleRetake}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-brand-600 px-4 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-brand-700"
            >
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
              <span>Ulangi Kuis</span>
            </button>
          </div>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700"
        >
          {error}
        </div>
      )}

      {/* Numbered MCQ Cards */}
      <div className="space-y-4">
        {questions.map((question, questionIdx) => {
          const selectedIndex = Object.prototype.hasOwnProperty.call(
            answers,
            question.id,
          )
            ? answers[question.id]
            : null;
          const questionResult = resultByQuestionId.get(question.id) ?? null;

          const cardBorderClass = questionResult
            ? questionResult.isCorrect
              ? "border-success-500/40 bg-white"
              : "border-red-300 bg-white"
            : "border-slate-200 bg-white";

          return (
            <fieldset
              key={question.id}
              className={`rounded-2xl border p-5 shadow-sm transition ${cardBorderClass}`}
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <legend className="flex items-start gap-3 text-sm font-bold text-slate-900 sm:text-base">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-brand-600 text-xs font-extrabold text-white">
                    {questionIdx + 1}
                  </span>
                  <span className="pt-0.5 leading-snug">
                    {question.questionText}
                  </span>
                </legend>

                {questionResult && (
                  <span
                    className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-xs font-bold ${
                      questionResult.isCorrect
                        ? "bg-success-100 text-success-700"
                        : "bg-red-100 text-red-700"
                    }`}
                  >
                    {questionResult.isCorrect ? (
                      <>
                        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Benar</span>
                      </>
                    ) : (
                      <>
                        <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Kurang Tepat</span>
                      </>
                    )}
                  </span>
                )}
              </div>

              <div className="mt-4 space-y-2.5 pl-0 sm:pl-10">
                {question.options.map((optionText, optionIndex) => {
                  const optionLetter =
                    OPTION_LETTERS[optionIndex] ?? String(optionIndex + 1);
                  const isSelected = selectedIndex === optionIndex;
                  const isCorrectOption =
                    questionResult !== null &&
                    questionResult.correctIndex === optionIndex;
                  const isWrongUserSelection =
                    questionResult !== null &&
                    questionResult.selectedIndex === optionIndex &&
                    !questionResult.isCorrect;

                  let optionStyle =
                    "border-slate-200 bg-white text-slate-800 hover:border-brand-300 hover:bg-slate-50";

                  if (questionResult) {
                    if (isCorrectOption) {
                      optionStyle =
                        "border-success-500 bg-success-50 text-success-700 ring-1 ring-success-500/30";
                    } else if (isWrongUserSelection) {
                      optionStyle =
                        "border-red-400 bg-red-50 text-red-700 ring-1 ring-red-300";
                    } else {
                      optionStyle =
                        "border-slate-200 bg-slate-50/70 text-slate-500";
                    }
                  } else if (isSelected) {
                    optionStyle =
                      "border-brand-600 bg-brand-50 text-brand-900 ring-1 ring-brand-500";
                  }

                  return (
                    <label
                      key={`${question.id}-opt-${optionIndex}`}
                      className={`flex items-center justify-between gap-3 rounded-xl border px-3.5 py-3 text-sm transition ${
                        canSubmit && !questionResult
                          ? "cursor-pointer"
                          : "cursor-default"
                      } ${optionStyle}`}
                    >
                      <span className="flex min-w-0 items-center gap-3">
                        <input
                          type="radio"
                          name={`quiz-question-${question.id}`}
                          value={optionIndex}
                          checked={isSelected}
                          disabled={!canSubmit || questionResult !== null}
                          onChange={() =>
                            handleSelectOption(question.id, optionIndex)
                          }
                          className="sr-only"
                        />
                        <span
                          className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-xs font-extrabold ${
                            isCorrectOption
                              ? "bg-success-600 text-white"
                              : isWrongUserSelection
                                ? "bg-red-600 text-white"
                                : isSelected
                                  ? "bg-brand-600 text-white"
                                  : "bg-slate-100 text-slate-700"
                          }`}
                        >
                          {optionLetter}
                        </span>
                        <span className="font-medium leading-snug">
                          {optionText}
                        </span>
                      </span>

                      {isCorrectOption && (
                        <span className="inline-flex shrink-0 items-center gap-1 text-xs font-bold text-success-700">
                          <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                          <span className="hidden sm:inline">Jawaban Benar</span>
                        </span>
                      )}

                      {isWrongUserSelection && (
                        <span className="inline-flex shrink-0 items-center gap-1 text-xs font-bold text-red-700">
                          <XCircle className="h-4 w-4" aria-hidden="true" />
                          <span className="hidden sm:inline">Pilihan Anda</span>
                        </span>
                      )}
                    </label>
                  );
                })}

                {questionResult && (
                  <div
                    className={`mt-3 rounded-xl border px-4 py-3 text-xs leading-relaxed sm:text-sm ${
                      questionResult.isCorrect
                        ? "border-success-500/30 bg-success-50 text-success-700"
                        : "border-slate-200 bg-slate-50 text-slate-700"
                    }`}
                  >
                    <p className="font-bold">Pembahasan:</p>
                    <p className="mt-0.5">
                      {questionResult.explanation ||
                        "Pembahasan belum ditambahkan untuk soal ini."}
                    </p>
                  </div>
                )}
              </div>
            </fieldset>
          );
        })}
      </div>

      {/* Bottom Submit / Retake Bar */}
      {canSubmit && (
        <div className="flex flex-col justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:flex-row sm:items-center">
          {submission ? (
            <>
              <p className="text-sm font-medium text-slate-700">
                Ingin meningkatkan skor? Kamu bisa mengulang kuis kapan saja.
              </p>
              <button
                type="button"
                onClick={handleRetake}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-brand-600 px-5 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-brand-700"
              >
                <RotateCcw className="h-4 w-4" aria-hidden="true" />
                <span>Ulangi Kuis</span>
              </button>
            </>
          ) : (
            <>
              <p className="text-xs font-medium text-slate-600 sm:text-sm">
                Terjawab{" "}
                <strong className="text-slate-900">
                  {answeredCount} dari {questions.length}
                </strong>{" "}
                soal
                {answeredCount < questions.length
                  ? " (soal kosong dihitung salah saat dikirim)"
                  : " — siap dikirim!"}
              </p>
              <button
                type="button"
                onClick={handleSubmitQuiz}
                disabled={submitting}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-accent-500 px-5 py-2.5 text-sm font-bold text-slate-950 shadow-sm transition hover:bg-accent-400 focus:outline-none focus:ring-2 focus:ring-accent-400 focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {submitting ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : (
                  <Send className="h-4 w-4" aria-hidden="true" />
                )}
                <span>
                  {submitting ? "Memeriksa Jawaban..." : "Kirim Jawaban Kuis"}
                </span>
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
}
