"use client";

import { useEffect, useState, type ChangeEvent, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import type { LessonType } from "@prisma/client";
import {
  ArrowDown,
  ArrowUp,
  BookOpen,
  CheckCircle2,
  Eye,
  FileText,
  HelpCircle,
  Loader2,
  Pencil,
  Plus,
  Trash2,
  Upload,
  Video,
  X,
} from "lucide-react";
import { UPLOAD_LIMITS } from "@/lib/constants";
import type {
  TeacherEditorChapter,
  TeacherEditorLesson,
} from "@/lib/teacher-service";
import { extractYoutubeVideoId, toYoutubeEmbedUrl } from "@/lib/youtube";

interface QuizQuestionDraft {
  questionText: string;
  options: [string, string, string, string];
  correctIndex: number;
  explanation: string;
}

interface CurriculumEditorProps {
  courseId: string;
  coursePrice?: number;
  initialChapters: TeacherEditorChapter[];
  onChaptersChange?: (chapters: TeacherEditorChapter[]) => void;
}

type LessonModalState =
  | { mode: "create"; chapterId: string; chapterTitle: string }
  | { mode: "edit"; lesson: TeacherEditorLesson; chapterTitle: string }
  | null;

const OPTION_LETTERS = ["A", "B", "C", "D"] as const;

function createBlankQuestion(): QuizQuestionDraft {
  return {
    questionText: "",
    options: ["", "", "", ""],
    correctIndex: 0,
    explanation: "",
  };
}

async function parseJsonSafely<T>(response: Response): Promise<T | null> {
  try {
    return (await response.json()) as T;
  } catch {
    return null;
  }
}

export function CurriculumEditor({
  courseId,
  coursePrice = 0,
  initialChapters,
  onChaptersChange,
}: CurriculumEditorProps) {
  const router = useRouter();
  const [chapters, setChapters] = useState<TeacherEditorChapter[]>(
    initialChapters
      .slice()
      .sort((a, b) => a.order - b.order),
  );

  useEffect(() => {
    setChapters(initialChapters.slice().sort((a, b) => a.order - b.order));
  }, [initialChapters]);
  const [statusBanner, setStatusBanner] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  // Add Chapter state
  const [newChapterTitle, setNewChapterTitle] = useState("");
  const [addingChapter, setAddingChapter] = useState(false);

  // Inline chapter rename state
  const [editingChapterId, setEditingChapterId] = useState<string | null>(null);
  const [editingChapterTitle, setEditingChapterTitle] = useState("");
  const [busyActionId, setBusyActionId] = useState<string | null>(null);

  // Confirm delete chapter / lesson dialogs
  const [confirmDeleteChapter, setConfirmDeleteChapter] =
    useState<TeacherEditorChapter | null>(null);
  const [confirmDeleteLesson, setConfirmDeleteLesson] =
    useState<TeacherEditorLesson | null>(null);

  // Lesson modal/drawer form state
  const [lessonModal, setLessonModal] = useState<LessonModalState>(null);
  const [lessonTitle, setLessonTitle] = useState("");
  const [lessonType, setLessonType] = useState<LessonType>("MATERIAL");
  const [isPreview, setIsPreview] = useState(false);
  const [youtubeUrl, setYoutubeUrl] = useState("");
  const [contentText, setContentText] = useState("");
  const [selectedPdfFile, setSelectedPdfFile] = useState<File | null>(null);
  const [existingPdfName, setExistingPdfName] = useState<string | null>(null);
  const [existingPdfUrl, setExistingPdfUrl] = useState<string | null>(null);
  const [removeExistingPdf, setRemoveExistingPdf] = useState(false);
  const [questions, setQuestions] = useState<QuizQuestionDraft[]>([
    createBlankQuestion(),
  ]);
  const [lessonFormError, setLessonFormError] = useState<string | null>(null);
  const [savingLesson, setSavingLesson] = useState(false);

  const trimmedYoutube = youtubeUrl.trim();
  const previewVideoId =
    lessonType === "MATERIAL" && trimmedYoutube.length > 0
      ? extractYoutubeVideoId(trimmedYoutube)
      : null;

  async function refreshFromServer() {
    try {
      const response = await fetch(`/api/teacher/courses/${courseId}`, {
        cache: "no-store",
      });
      if (response.ok) {
        const data = await parseJsonSafely<{
          chapters?: TeacherEditorChapter[];
        }>(response);
        if (data?.chapters) {
          const ordered = data.chapters
            .slice()
            .sort((a, b) => a.order - b.order);
          setChapters(ordered);
          onChaptersChange?.(ordered);
        }
      }
    } finally {
      router.refresh();
    }
  }

  function openCreateLessonModal(chapter: TeacherEditorChapter) {
    setLessonFormError(null);
    setLessonTitle("");
    setLessonType("MATERIAL");
    setIsPreview(false);
    setYoutubeUrl("");
    setContentText("");
    setSelectedPdfFile(null);
    setExistingPdfName(null);
    setExistingPdfUrl(null);
    setRemoveExistingPdf(false);
    setQuestions([createBlankQuestion()]);
    setLessonModal({
      mode: "create",
      chapterId: chapter.id,
      chapterTitle: chapter.title,
    });
  }

  function openEditLessonModal(
    chapter: TeacherEditorChapter,
    lesson: TeacherEditorLesson,
  ) {
    setLessonFormError(null);
    setLessonTitle(lesson.title);
    setLessonType(lesson.type);
    setIsPreview(lesson.type === "MATERIAL" ? lesson.isPreview : false);
    setYoutubeUrl(lesson.youtubeUrl ?? "");
    setContentText(lesson.contentText ?? "");
    setSelectedPdfFile(null);
    setExistingPdfName(lesson.pdfOriginalName);
    setExistingPdfUrl(lesson.pdfDownloadUrl);
    setRemoveExistingPdf(false);
    setQuestions(
      lesson.questions.length > 0
        ? lesson.questions.map((q) => ({
            questionText: q.questionText,
            options: [
              q.options[0] ?? "",
              q.options[1] ?? "",
              q.options[2] ?? "",
              q.options[3] ?? "",
            ],
            correctIndex: q.correctIndex >= 0 && q.correctIndex <= 3 ? q.correctIndex : 0,
            explanation: q.explanation,
          }))
        : [createBlankQuestion()],
    );
    setLessonModal({
      mode: "edit",
      lesson,
      chapterTitle: chapter.title,
    });
  }

  async function handleAddChapter(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (addingChapter) {
      return;
    }

    const trimmed = newChapterTitle.trim();
    if (trimmed.length < 2) {
      setStatusBanner({
        type: "error",
        message: "Judul bab minimal 2 karakter.",
      });
      return;
    }

    setAddingChapter(true);
    setStatusBanner(null);

    try {
      const response = await fetch(
        `/api/teacher/courses/${courseId}/chapters`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ title: trimmed }),
        },
      );
      const payload = await parseJsonSafely<{
        error?: string;
        chapter?: TeacherEditorChapter;
      }>(response);

      if (!response.ok || !payload?.chapter) {
        setStatusBanner({
          type: "error",
          message: payload?.error || "Gagal menambahkan bab baru.",
        });
        return;
      }

      setNewChapterTitle("");
      setStatusBanner({
        type: "success",
        message: `Bab "${payload.chapter.title}" berhasil ditambahkan.`,
      });
      await refreshFromServer();
    } catch {
      setStatusBanner({
        type: "error",
        message: "Terjadi gangguan jaringan saat menambah bab.",
      });
    } finally {
      setAddingChapter(false);
    }
  }

  async function handleRenameChapter(chapterId: string) {
    const trimmed = editingChapterTitle.trim();
    if (trimmed.length < 2) {
      setStatusBanner({
        type: "error",
        message: "Judul bab minimal 2 karakter.",
      });
      return;
    }

    setBusyActionId(`rename-ch-${chapterId}`);
    setStatusBanner(null);

    try {
      const response = await fetch(`/api/teacher/chapters/${chapterId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: trimmed }),
      });
      const payload = await parseJsonSafely<{ error?: string }>(response);

      if (!response.ok) {
        setStatusBanner({
          type: "error",
          message: payload?.error || "Gagal mengubah judul bab.",
        });
        return;
      }

      setEditingChapterId(null);
      setEditingChapterTitle("");
      setStatusBanner({
        type: "success",
        message: "Judul bab berhasil diperbarui.",
      });
      await refreshFromServer();
    } catch {
      setStatusBanner({
        type: "error",
        message: "Terjadi gangguan jaringan saat mengubah bab.",
      });
    } finally {
      setBusyActionId(null);
    }
  }

  async function handleMoveChapter(
    chapterId: string,
    direction: "up" | "down",
  ) {
    setBusyActionId(`move-ch-${chapterId}`);
    setStatusBanner(null);
    try {
      const response = await fetch(`/api/teacher/chapters/${chapterId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ direction }),
      });
      if (!response.ok) {
        const payload = await parseJsonSafely<{ error?: string }>(response);
        setStatusBanner({
          type: "error",
          message: payload?.error || "Gagal memindahkan urutan bab.",
        });
        return;
      }
      await refreshFromServer();
    } catch {
      setStatusBanner({
        type: "error",
        message: "Terjadi gangguan jaringan saat mengurutkan bab.",
      });
    } finally {
      setBusyActionId(null);
    }
  }

  async function handleDeleteChapterConfirmed() {
    if (!confirmDeleteChapter) {
      return;
    }
    const target = confirmDeleteChapter;
    setBusyActionId(`del-ch-${target.id}`);
    setStatusBanner(null);

    try {
      const response = await fetch(`/api/teacher/chapters/${target.id}`, {
        method: "DELETE",
      });
      const payload = await parseJsonSafely<{ error?: string }>(response);
      if (!response.ok) {
        setStatusBanner({
          type: "error",
          message: payload?.error || "Gagal menghapus bab.",
        });
        return;
      }
      setConfirmDeleteChapter(null);
      setStatusBanner({
        type: "success",
        message: `Bab "${target.title}" beserta materinya berhasil dihapus.`,
      });
      await refreshFromServer();
    } catch {
      setStatusBanner({
        type: "error",
        message: "Terjadi gangguan jaringan saat menghapus bab.",
      });
    } finally {
      setBusyActionId(null);
    }
  }

  async function handleMoveLesson(lessonId: string, direction: "up" | "down") {
    setBusyActionId(`move-ls-${lessonId}`);
    setStatusBanner(null);
    try {
      const response = await fetch(`/api/teacher/lessons/${lessonId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ direction }),
      });
      if (!response.ok) {
        const payload = await parseJsonSafely<{ error?: string }>(response);
        setStatusBanner({
          type: "error",
          message: payload?.error || "Gagal mengurutkan materi.",
        });
        return;
      }
      await refreshFromServer();
    } catch {
      setStatusBanner({
        type: "error",
        message: "Terjadi gangguan jaringan saat mengurutkan materi.",
      });
    } finally {
      setBusyActionId(null);
    }
  }

  async function handleDeleteLessonConfirmed() {
    if (!confirmDeleteLesson) {
      return;
    }
    const target = confirmDeleteLesson;
    setBusyActionId(`del-ls-${target.id}`);
    setStatusBanner(null);

    try {
      const response = await fetch(`/api/teacher/lessons/${target.id}`, {
        method: "DELETE",
      });
      const payload = await parseJsonSafely<{ error?: string }>(response);
      if (!response.ok) {
        setStatusBanner({
          type: "error",
          message: payload?.error || "Gagal menghapus materi.",
        });
        return;
      }
      setConfirmDeleteLesson(null);
      setStatusBanner({
        type: "success",
        message: `"${target.title}" berhasil dihapus.`,
      });
      await refreshFromServer();
    } catch {
      setStatusBanner({
        type: "error",
        message: "Terjadi gangguan jaringan saat menghapus materi.",
      });
    } finally {
      setBusyActionId(null);
    }
  }

  function handlePdfFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) {
      return;
    }

    setLessonFormError(null);
    const isPdfMimeOrExt =
      file.type.toLowerCase() === "application/pdf" ||
      file.name.toLowerCase().endsWith(".pdf");
    if (!isPdfMimeOrExt) {
      setLessonFormError("Lampiran modul harus berformat PDF.");
      return;
    }
    if (file.size === 0) {
      setLessonFormError("File PDF tidak boleh kosong.");
      return;
    }
    if (file.size > UPLOAD_LIMITS.pdf) {
      setLessonFormError("Ukuran file PDF maksimal 15 MB.");
      return;
    }

    setSelectedPdfFile(file);
    setRemoveExistingPdf(false);
  }

  function updateQuestion(
    index: number,
    updater: (prev: QuizQuestionDraft) => QuizQuestionDraft,
  ) {
    setQuestions((prev) =>
      prev.map((item, idx) => (idx === index ? updater(item) : item)),
    );
  }

  function handleAddQuestion() {
    setQuestions((prev) => [...prev, createBlankQuestion()]);
  }

  function handleRemoveQuestion(index: number) {
    if (questions.length <= 1) {
      setLessonFormError("Kuis evaluasi harus memiliki minimal 1 soal.");
      return;
    }
    setLessonFormError(null);
    setQuestions((prev) => prev.filter((_, idx) => idx !== index));
  }

  async function handleSubmitLesson(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!lessonModal || savingLesson) {
      return;
    }

    setLessonFormError(null);
    const trimmedTitle = lessonTitle.trim();
    if (trimmedTitle.length < 2) {
      setLessonFormError("Judul materi/kuis minimal 2 karakter.");
      return;
    }

    if (lessonType === "MATERIAL") {
      if (trimmedYoutube.length > 0 && !previewVideoId) {
        setLessonFormError(
          "URL YouTube tidak valid. Gunakan tautan youtube.com, youtu.be, atau YouTube Shorts yang sah.",
        );
        return;
      }
    } else {
      if (questions.length === 0) {
        setLessonFormError("Kuis harus memiliki minimal 1 soal.");
        return;
      }
      for (let idx = 0; idx < questions.length; idx += 1) {
        const q = questions[idx]!;
        if (!q.questionText.trim()) {
          setLessonFormError(`Teks pertanyaan soal ke-${idx + 1} wajib diisi.`);
          return;
        }
        for (let optIdx = 0; optIdx < 4; optIdx += 1) {
          if (!q.options[optIdx]?.trim()) {
            setLessonFormError(
              `Pilihan ${OPTION_LETTERS[optIdx]} pada soal ke-${idx + 1} wajib diisi.`,
            );
            return;
          }
        }
        if (!q.explanation.trim()) {
          setLessonFormError(
            `Pembahasan jawaban soal ke-${idx + 1} wajib diisi.`,
          );
          return;
        }
      }
    }

    setSavingLesson(true);
    try {
      const endpoint =
        lessonModal.mode === "create"
          ? `/api/teacher/chapters/${lessonModal.chapterId}/lessons`
          : `/api/teacher/lessons/${lessonModal.lesson.id}`;
      const method = lessonModal.mode === "create" ? "POST" : "PATCH";

      let response: Response;
      if (lessonType === "MATERIAL" && selectedPdfFile) {
        const formData = new FormData();
        formData.append("title", trimmedTitle);
        formData.append("type", "MATERIAL");
        formData.append("isPreview", String(Boolean(isPreview)));
        formData.append("youtubeUrl", trimmedYoutube);
        formData.append("contentText", contentText.trim());
        formData.append("removePdf", String(removeExistingPdf));
        formData.append("pdf", selectedPdfFile);
        response = await fetch(endpoint, { method, body: formData });
      } else {
        const normalizedQuestions =
          lessonType === "QUIZ"
            ? questions.map((q) => ({
                questionText: q.questionText.trim(),
                options: q.options.map((opt) => opt.trim()),
                correctIndex: q.correctIndex,
                explanation: q.explanation.trim(),
              }))
            : [];

        response = await fetch(endpoint, {
          method,
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title: trimmedTitle,
            type: lessonType,
            isPreview: lessonType === "MATERIAL" ? Boolean(isPreview) : false,
            youtubeUrl: lessonType === "MATERIAL" ? trimmedYoutube : null,
            contentText:
              lessonType === "MATERIAL" ? contentText.trim() || null : null,
            removePdf: lessonType === "MATERIAL" ? removeExistingPdf : true,
            questions: normalizedQuestions,
          }),
        });
      }

      const payload = await parseJsonSafely<{ error?: string }>(response);
      if (!response.ok) {
        setLessonFormError(payload?.error || "Gagal menyimpan materi.");
        return;
      }

      const successLabel =
        lessonModal.mode === "create"
          ? `"${trimmedTitle}" berhasil ditambahkan.`
          : `"${trimmedTitle}" berhasil diperbarui.`;
      setLessonModal(null);
      setStatusBanner({ type: "success", message: successLabel });
      await refreshFromServer();
    } catch {
      setLessonFormError("Terjadi gangguan jaringan saat menyimpan materi.");
    } finally {
      setSavingLesson(false);
    }
  }

  return (
    <div className="space-y-6">
      {statusBanner && (
        <div
          role={statusBanner.type === "error" ? "alert" : "status"}
          className={`flex items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-sm font-medium ${
            statusBanner.type === "error"
              ? "border-red-200 bg-red-50 text-red-700"
              : "border-success-100 bg-success-50 text-success-700"
          }`}
        >
          <span className="flex items-center gap-2">
            {statusBanner.type === "success" && (
              <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
            )}
            <span>{statusBanner.message}</span>
          </span>
          <button
            type="button"
            onClick={() => setStatusBanner(null)}
            aria-label="Tutup pesan"
            className="rounded-lg p-1 hover:bg-black/5"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      )}

      {/* Add Chapter Card */}
      <form
        onSubmit={handleAddChapter}
        className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
      >
        <h2 className="text-base font-extrabold text-slate-900">
          Tambah Bab Kurikulum
        </h2>
        <p className="mt-0.5 text-xs text-slate-500">
          Susun bab secara berurutan, lalu isi materi video YouTube, bacaan,
          modul PDF, atau kuis evaluasi di dalam masing-masing bab.
        </p>

        <div className="mt-4 flex flex-col gap-3 sm:flex-row">
          <input
            type="text"
            value={newChapterTitle}
            onChange={(e) => setNewChapterTitle(e.target.value)}
            placeholder="Contoh: Bab 1 — Konsep Dasar Persamaan"
            maxLength={160}
            className="flex-1 rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
          />
          <button
            type="submit"
            disabled={addingChapter}
            className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-brand-600 px-4 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-brand-700 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {addingChapter ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <Plus className="h-4 w-4" aria-hidden="true" />
            )}
            <span>{addingChapter ? "Menambah..." : "Tambah Bab"}</span>
          </button>
        </div>
      </form>

      {/* Chapter List */}
      {chapters.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center">
          <BookOpen
            className="mx-auto h-10 w-10 text-slate-400"
            aria-hidden="true"
          />
          <h3 className="mt-3 text-base font-bold text-slate-900">
            Kurikulum masih kosong
          </h3>
          <p className="mt-1 text-sm text-slate-600">
            Tambahkan bab pertama di atas untuk mulai menyusun materi belajar
            atau kuis.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {chapters.map((chapter, chapterIdx) => {
            const isRenaming = editingChapterId === chapter.id;
            const lessons = chapter.lessons
              .slice()
              .sort((a, b) => a.order - b.order);

            return (
              <section
                key={chapter.id}
                className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"
              >
                {/* Chapter Header */}
                <div className="flex flex-col gap-3 border-b border-slate-100 bg-slate-50/80 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex min-w-0 flex-1 items-center gap-3">
                    <span className="inline-flex h-8 shrink-0 items-center justify-center rounded-lg bg-brand-100 px-2.5 text-xs font-extrabold text-brand-800">
                      Bab {chapterIdx + 1}
                    </span>

                    {isRenaming ? (
                      <div className="flex flex-1 flex-wrap items-center gap-2">
                        <input
                          type="text"
                          value={editingChapterTitle}
                          onChange={(e) =>
                            setEditingChapterTitle(e.target.value)
                          }
                          maxLength={160}
                          className="min-w-[180px] flex-1 rounded-lg border border-brand-300 bg-white px-3 py-1.5 text-sm font-semibold text-slate-900 focus:border-brand-500 focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => handleRenameChapter(chapter.id)}
                          disabled={busyActionId === `rename-ch-${chapter.id}`}
                          className="rounded-lg bg-brand-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-brand-700 disabled:opacity-60"
                        >
                          Simpan
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingChapterId(null);
                            setEditingChapterTitle("");
                          }}
                          className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                        >
                          Batal
                        </button>
                      </div>
                    ) : (
                      <div className="min-w-0">
                        <h3 className="truncate text-base font-extrabold text-slate-900">
                          {chapter.title}
                        </h3>
                        <p className="text-xs text-slate-500">
                          {lessons.length} item kurikulum
                        </p>
                      </div>
                    )}
                  </div>

                  {/* Chapter Actions */}
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleMoveChapter(chapter.id, "up")}
                      disabled={
                        chapterIdx === 0 ||
                        busyActionId === `move-ch-${chapter.id}`
                      }
                      title="Naikkan urutan bab"
                      aria-label={`Naikkan urutan ${chapter.title}`}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleMoveChapter(chapter.id, "down")}
                      disabled={
                        chapterIdx === chapters.length - 1 ||
                        busyActionId === `move-ch-${chapter.id}`
                      }
                      title="Turunkan urutan bab"
                      aria-label={`Turunkan urutan ${chapter.title}`}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                    {!isRenaming && (
                      <button
                        type="button"
                        onClick={() => {
                          setEditingChapterId(chapter.id);
                          setEditingChapterTitle(chapter.title);
                        }}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-100"
                      >
                        <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Ubah Judul</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteChapter(chapter)}
                      className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-red-600 transition hover:bg-red-50"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Hapus Bab</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => openCreateLessonModal(chapter)}
                      className="inline-flex items-center gap-1 rounded-lg bg-brand-600 px-3 py-1.5 text-xs font-bold text-white shadow-sm transition hover:bg-brand-700"
                    >
                      <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Tambah Materi / Kuis</span>
                    </button>
                  </div>
                </div>

                {/* Lessons List */}
                <div className="divide-y divide-slate-100">
                  {lessons.length === 0 ? (
                    <div className="px-5 py-6 text-center text-sm text-slate-500">
                      Belum ada materi atau kuis di bab ini. Klik{" "}
                      <button
                        type="button"
                        onClick={() => openCreateLessonModal(chapter)}
                        className="font-bold text-brand-600 hover:underline"
                      >
                        + Tambah Materi / Kuis
                      </button>{" "}
                      untuk mengisi konten.
                    </div>
                  ) : (
                    lessons.map((lesson, lessonIdx) => {
                      const hasVideo = Boolean(lesson.youtubeUrl?.trim());
                      const hasText = Boolean(lesson.contentText?.trim());
                      const hasPdf = Boolean(lesson.pdfPath);

                      return (
                        <div
                          key={lesson.id}
                          className="flex flex-col gap-3 px-5 py-3.5 transition hover:bg-slate-50/70 sm:flex-row sm:items-center sm:justify-between"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-xs font-bold text-slate-400">
                                {chapterIdx + 1}.{lessonIdx + 1}
                              </span>
                              <span
                                className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-bold ${
                                  lesson.type === "QUIZ"
                                    ? "bg-amber-100 text-amber-800"
                                    : "bg-brand-50 text-brand-700"
                                }`}
                              >
                                {lesson.type === "QUIZ" ? (
                                  <HelpCircle
                                    className="h-3 w-3"
                                    aria-hidden="true"
                                  />
                                ) : (
                                  <BookOpen
                                    className="h-3 w-3"
                                    aria-hidden="true"
                                  />
                                )}
                                <span>
                                  {lesson.type === "QUIZ" ? "Kuis" : "Materi"}
                                </span>
                              </span>

                              {lesson.type === "MATERIAL" &&
                                lesson.isPreview && (
                                  <span className="inline-flex items-center gap-1 rounded-full bg-success-100 px-2.5 py-0.5 text-[11px] font-bold text-success-700">
                                    <Eye
                                      className="h-3 w-3"
                                      aria-hidden="true"
                                    />
                                    <span>Preview Gratis</span>
                                  </span>
                                )}
                            </div>

                            <p className="mt-1 truncate text-sm font-bold text-slate-900">
                              {lesson.title}
                            </p>

                            <div className="mt-1 flex flex-wrap items-center gap-3 text-xs text-slate-500">
                              {lesson.type === "MATERIAL" ? (
                                <>
                                  {hasVideo && (
                                    <span className="inline-flex items-center gap-1">
                                      <Video
                                        className="h-3.5 w-3.5 text-brand-500"
                                        aria-hidden="true"
                                      />
                                      <span>Video YouTube</span>
                                    </span>
                                  )}
                                  {hasText && (
                                    <span className="inline-flex items-center gap-1">
                                      <FileText
                                        className="h-3.5 w-3.5 text-slate-500"
                                        aria-hidden="true"
                                      />
                                      <span>Bacaan Teks</span>
                                    </span>
                                  )}
                                  {hasPdf && (
                                    <span className="inline-flex items-center gap-1 font-medium text-brand-700">
                                      <Upload
                                        className="h-3.5 w-3.5"
                                        aria-hidden="true"
                                      />
                                      <span>
                                        PDF:{" "}
                                        {lesson.pdfOriginalName || "Modul.pdf"}
                                      </span>
                                    </span>
                                  )}
                                  {!hasVideo && !hasText && !hasPdf && (
                                    <span className="italic text-slate-400">
                                      Belum ada konten video/teks/PDF
                                    </span>
                                  )}
                                </>
                              ) : (
                                <span>
                                  {lesson.questions.length} soal pilihan ganda
                                  (A–D)
                                </span>
                              )}
                            </div>
                          </div>

                          <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleMoveLesson(lesson.id, "up")}
                              disabled={
                                lessonIdx === 0 ||
                                busyActionId === `move-ls-${lesson.id}`
                              }
                              aria-label={`Naikkan urutan ${lesson.title}`}
                              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40"
                            >
                              <ArrowUp
                                className="h-3.5 w-3.5"
                                aria-hidden="true"
                              />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                handleMoveLesson(lesson.id, "down")
                              }
                              disabled={
                                lessonIdx === lessons.length - 1 ||
                                busyActionId === `move-ls-${lesson.id}`
                              }
                              aria-label={`Turunkan urutan ${lesson.title}`}
                              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40"
                            >
                              <ArrowDown
                                className="h-3.5 w-3.5"
                                aria-hidden="true"
                              />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                openEditLessonModal(chapter, lesson)
                              }
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                            >
                              <Pencil
                                className="h-3.5 w-3.5"
                                aria-hidden="true"
                              />
                              <span>Edit</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteLesson(lesson)}
                              className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-red-600 hover:bg-red-50"
                            >
                              <Trash2
                                className="h-3.5 w-3.5"
                                aria-hidden="true"
                              />
                              <span>Hapus</span>
                            </button>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </section>
            );
          })}
        </div>
      )}

      {/* Lesson Create / Edit Modal */}
      {lessonModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label={
            lessonModal.mode === "create"
              ? "Tambah Materi atau Kuis"
              : "Edit Materi atau Kuis"
          }
        >
          <div className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50 px-6 py-4">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-brand-600">
                  {lessonModal.chapterTitle}
                </p>
                <h3 className="text-lg font-extrabold text-slate-900">
                  {lessonModal.mode === "create"
                    ? "Tambah Konten Pembelajaran"
                    : `Edit: ${lessonModal.lesson.title}`}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setLessonModal(null)}
                aria-label="Tutup form materi"
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-200/70 hover:text-slate-900"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            <form
              onSubmit={handleSubmitLesson}
              className="flex-1 space-y-5 overflow-y-auto px-6 py-5"
            >
              {lessonFormError && (
                <div
                  role="alert"
                  className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700"
                >
                  {lessonFormError}
                </div>
              )}

              {/* Title */}
              <div>
                <label
                  htmlFor="lesson-title-input"
                  className="mb-1.5 block text-sm font-semibold text-slate-700"
                >
                  Judul Materi / Kuis
                </label>
                <input
                  id="lesson-title-input"
                  type="text"
                  required
                  minLength={2}
                  maxLength={160}
                  value={lessonTitle}
                  onChange={(e) => setLessonTitle(e.target.value)}
                  placeholder="Contoh: Pemfaktoran Persamaan Kuadrat"
                  className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
                />
              </div>

              {/* Type Selector */}
              <div>
                <span className="mb-1.5 block text-sm font-semibold text-slate-700">
                  Tipe Konten
                </span>
                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => setLessonType("MATERIAL")}
                    className={`flex items-center gap-2.5 rounded-xl border p-3 text-left transition ${
                      lessonType === "MATERIAL"
                        ? "border-brand-500 bg-brand-50 text-brand-900 ring-2 ring-brand-500/20"
                        : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                    }`}
                  >
                    <BookOpen className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <div>
                      <p className="text-sm font-bold">Materi Belajar</p>
                      <p className="text-[11px] text-slate-500">
                        Video YouTube, bacaan teks, &amp; PDF
                      </p>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setLessonType("QUIZ");
                      setIsPreview(false);
                    }}
                    className={`flex items-center gap-2.5 rounded-xl border p-3 text-left transition ${
                      lessonType === "QUIZ"
                        ? "border-amber-500 bg-amber-50 text-amber-950 ring-2 ring-amber-500/20"
                        : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                    }`}
                  >
                    <HelpCircle
                      className="h-4 w-4 shrink-0"
                      aria-hidden="true"
                    />
                    <div>
                      <p className="text-sm font-bold">Kuis Evaluasi</p>
                      <p className="text-[11px] text-slate-500">
                        Pilihan ganda A–D + pembahasan
                      </p>
                    </div>
                  </button>
                </div>
              </div>

              {lessonType === "MATERIAL" ? (
                <>
                  {/* YouTube URL + Live Embed Preview */}
                  <div>
                    <label
                      htmlFor="lesson-youtube-input"
                      className="mb-1.5 block text-sm font-semibold text-slate-700"
                    >
                      Tautan Video YouTube (Opsional)
                    </label>
                    <input
                      id="lesson-youtube-input"
                      type="url"
                      value={youtubeUrl}
                      onChange={(e) => setYoutubeUrl(e.target.value)}
                      placeholder="https://www.youtube.com/watch?v=... atau https://youtu.be/..."
                      className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
                    />
                    <p className="mt-1 text-xs text-slate-500">
                      Mendukung video YouTube Publik maupun Unlisted
                      (youtube.com, youtu.be, atau Shorts).
                    </p>

                    {trimmedYoutube.length > 0 && !previewVideoId && (
                      <p className="mt-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
                        Tautan YouTube tidak valid. Pastikan memakai URL
                        youtube.com atau youtu.be dengan ID 11 karakter.
                      </p>
                    )}

                    {previewVideoId && (
                      <div className="mt-3 overflow-hidden rounded-xl border border-slate-200 bg-slate-950">
                        <div className="flex items-center justify-between bg-slate-900 px-3 py-1.5 text-xs text-slate-200">
                          <span className="inline-flex items-center gap-1.5 font-semibold text-success-500">
                            <CheckCircle2
                              className="h-3.5 w-3.5"
                              aria-hidden="true"
                            />
                            <span>Preview Embed YouTube ({previewVideoId})</span>
                          </span>
                        </div>
                        <div className="aspect-video w-full">
                          <iframe
                            src={toYoutubeEmbedUrl(previewVideoId)}
                            title="Preview Video YouTube"
                            className="h-full w-full"
                            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                            allowFullScreen
                          />
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Reading Content */}
                  <div>
                    <label
                      htmlFor="lesson-content-input"
                      className="mb-1.5 block text-sm font-semibold text-slate-700"
                    >
                      Materi Bacaan (Teks / Markdown Sederhana)
                    </label>
                    <textarea
                      id="lesson-content-input"
                      rows={6}
                      value={contentText}
                      onChange={(e) => setContentText(e.target.value)}
                      placeholder={
                        "# Ringkasan Materi\n\nTuliskan poin-poin penting di sini. Mendukung **tebal**, *miring*, dan - daftar."
                      }
                      className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
                    />
                  </div>

                  {/* PDF Upload */}
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                    <span className="block text-sm font-semibold text-slate-700">
                      Lampiran Modul PDF (Opsional, maks. 15 MB)
                    </span>

                    {existingPdfName && !removeExistingPdf && !selectedPdfFile && (
                      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-brand-200 bg-white px-3 py-2 text-xs">
                        <div className="flex min-w-0 items-center gap-2">
                          <FileText
                            className="h-4 w-4 shrink-0 text-brand-600"
                            aria-hidden="true"
                          />
                          {existingPdfUrl ? (
                            <a
                              href={existingPdfUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="truncate font-bold text-brand-700 hover:underline"
                            >
                              {existingPdfName}
                            </a>
                          ) : (
                            <span className="truncate font-bold text-slate-800">
                              {existingPdfName}
                            </span>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => setRemoveExistingPdf(true)}
                          className="font-semibold text-red-600 hover:underline"
                        >
                          Hapus PDF
                        </button>
                      </div>
                    )}

                    {removeExistingPdf && !selectedPdfFile && (
                      <div className="mt-2.5 flex items-center justify-between rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
                        <span>PDF lama akan dihapus saat disimpan.</span>
                        <button
                          type="button"
                          onClick={() => setRemoveExistingPdf(false)}
                          className="font-bold underline"
                        >
                          Batalkan
                        </button>
                      </div>
                    )}

                    {selectedPdfFile && (
                      <div className="mt-2.5 flex items-center justify-between gap-2 rounded-lg border border-success-100 bg-success-50 px-3 py-2 text-xs text-success-700">
                        <span className="truncate font-semibold">
                          File baru siap diunggah: {selectedPdfFile.name} (
                          {(selectedPdfFile.size / (1024 * 1024)).toFixed(2)}{" "}
                          MB)
                        </span>
                        <button
                          type="button"
                          onClick={() => setSelectedPdfFile(null)}
                          className="shrink-0 font-bold text-slate-700 hover:underline"
                        >
                          Batal
                        </button>
                      </div>
                    )}

                    <div className="mt-3">
                      <label
                        htmlFor="lesson-pdf-input"
                        className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 shadow-sm transition hover:bg-slate-100"
                      >
                        <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>
                          {selectedPdfFile || existingPdfName
                            ? "Ganti File PDF"
                            : "Pilih File PDF"}
                        </span>
                      </label>
                      <input
                        id="lesson-pdf-input"
                        type="file"
                        accept="application/pdf,.pdf"
                        onChange={handlePdfFileChange}
                        className="sr-only"
                      />
                    </div>
                  </div>

                  {/* Preview Gratis Checkbox (Shown ONLY for MATERIAL) */}
                  <div className="rounded-xl border border-brand-100 bg-brand-50/70 p-4">
                    <label className="flex cursor-pointer items-start gap-3">
                      <input
                        type="checkbox"
                        checked={isPreview}
                        onChange={(e) => setIsPreview(e.target.checked)}
                        className="mt-0.5 h-4 w-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500"
                      />
                      <div>
                        <span className="block text-sm font-bold text-slate-900">
                          Jadikan Preview Gratis
                        </span>
                        <span className="mt-0.5 block text-xs text-slate-600">
                          {coursePrice > 0
                            ? "Jika dicentang, tamu dan siswa sebelum unlock dapat mengakses penuh video, bacaan, dan PDF materi ini. Jika tidak dicentang, video berbayar otomatis dibatasi cuplikan 15 detik."
                            : "Tamu dan pengunjung katalog dapat mencoba materi ini secara terbuka sebelum mendaftar."}
                        </span>
                      </div>
                    </label>
                  </div>
                </>
              ) : (
                /* QUIZ Builder */
                <div className="space-y-4">
                  <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
                    Kuis evaluasi selalu terkunci untuk tamu/belum unlock
                    (tidak mendukung Preview Gratis) dan dinilai otomatis
                    dengan pembahasan setelah siswa mengirim jawaban.
                  </div>

                  {questions.map((question, qIdx) => (
                    <div
                      key={qIdx}
                      className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 space-y-3"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center rounded-lg bg-slate-900 px-2.5 py-1 text-xs font-bold text-white">
                          Soal {qIdx + 1}
                        </span>
                        {questions.length > 1 && (
                          <button
                            type="button"
                            onClick={() => handleRemoveQuestion(qIdx)}
                            className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-red-600 hover:bg-red-50"
                          >
                            <Trash2
                              className="h-3.5 w-3.5"
                              aria-hidden="true"
                            />
                            <span>Hapus Soal</span>
                          </button>
                        )}
                      </div>

                      <div>
                        <label
                          htmlFor={`q-text-${qIdx}`}
                          className="mb-1 block text-xs font-bold text-slate-700"
                        >
                          Pertanyaan
                        </label>
                        <textarea
                          id={`q-text-${qIdx}`}
                          rows={2}
                          required
                          value={question.questionText}
                          onChange={(e) =>
                            updateQuestion(qIdx, (prev) => ({
                              ...prev,
                              questionText: e.target.value,
                            }))
                          }
                          placeholder="Tuliskan pertanyaan soal di sini..."
                          className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
                        />
                      </div>

                      <div className="space-y-2">
                        <span className="block text-xs font-bold text-slate-700">
                          Pilihan Jawaban (Pilih 1 Jawaban Benar)
                        </span>
                        {OPTION_LETTERS.map((letter, optIdx) => {
                          const isCorrect = question.correctIndex === optIdx;
                          return (
                            <div
                              key={letter}
                              className={`flex items-center gap-2.5 rounded-xl border px-3 py-2 ${
                                isCorrect
                                  ? "border-success-500 bg-success-50"
                                  : "border-slate-200 bg-white"
                              }`}
                            >
                              <input
                                type="radio"
                                name={`correct-opt-${qIdx}`}
                                checked={isCorrect}
                                onChange={() =>
                                  updateQuestion(qIdx, (prev) => ({
                                    ...prev,
                                    correctIndex: optIdx,
                                  }))
                                }
                                aria-label={`Jawaban benar soal ${qIdx + 1} opsi ${letter}`}
                                className="h-4 w-4 text-success-600 focus:ring-success-500"
                              />
                              <span className="w-5 text-xs font-extrabold text-slate-700">
                                {letter}.
                              </span>
                              <input
                                type="text"
                                required
                                value={question.options[optIdx]}
                                onChange={(e) =>
                                  updateQuestion(qIdx, (prev) => {
                                    const nextOpts: [
                                      string,
                                      string,
                                      string,
                                      string,
                                    ] = [...prev.options] as [
                                      string,
                                      string,
                                      string,
                                      string,
                                    ];
                                    nextOpts[optIdx] = e.target.value;
                                    return { ...prev, options: nextOpts };
                                  })
                                }
                                placeholder={`Isi pilihan ${letter}`}
                                className="flex-1 bg-transparent text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none"
                              />
                            </div>
                          );
                        })}
                      </div>

                      <div>
                        <label
                          htmlFor={`q-exp-${qIdx}`}
                          className="mb-1 block text-xs font-bold text-slate-700"
                        >
                          Pembahasan Jawaban
                        </label>
                        <textarea
                          id={`q-exp-${qIdx}`}
                          rows={2}
                          required
                          value={question.explanation}
                          onChange={(e) =>
                            updateQuestion(qIdx, (prev) => ({
                              ...prev,
                              explanation: e.target.value,
                            }))
                          }
                          placeholder="Jelaskan langkah atau alasan jawaban yang benar..."
                          className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
                        />
                      </div>
                    </div>
                  ))}

                  <button
                    type="button"
                    onClick={handleAddQuestion}
                    className="inline-flex items-center gap-2 rounded-xl border border-dashed border-brand-400 bg-brand-50 px-4 py-2.5 text-sm font-bold text-brand-700 transition hover:bg-brand-100"
                  >
                    <Plus className="h-4 w-4" aria-hidden="true" />
                    <span>Tambah Soal</span>
                  </button>
                </div>
              )}

              <div className="flex items-center justify-end gap-3 border-t border-slate-100 pt-4">
                <button
                  type="button"
                  onClick={() => setLessonModal(null)}
                  className="rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={savingLesson}
                  className="inline-flex items-center gap-2 rounded-xl bg-brand-600 px-5 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-brand-700 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {savingLesson && (
                    <Loader2
                      className="h-4 w-4 animate-spin"
                      aria-hidden="true"
                    />
                  )}
                  <span>
                    {savingLesson
                      ? "Menyimpan..."
                      : lessonModal.mode === "create"
                        ? "Simpan Konten"
                        : "Simpan Perubahan"}
                  </span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Confirm Delete Chapter Dialog */}
      {confirmDeleteChapter && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label="Konfirmasi hapus bab"
        >
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl">
            <h3 className="text-lg font-extrabold text-slate-900">
              Hapus Bab Ini?
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">
              Bab{" "}
              <strong className="text-slate-900">
                {confirmDeleteChapter.title}
              </strong>{" "}
              memiliki {confirmDeleteChapter.lessons.length} item materi/kuis.
              Menghapus bab akan menghapus seluruh materi, kuis, dan file PDF di
              dalamnya secara permanen.
            </p>
            <div className="mt-5 flex justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setConfirmDeleteChapter(null)}
                className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleDeleteChapterConfirmed}
                disabled={
                  busyActionId === `del-ch-${confirmDeleteChapter.id}`
                }
                className="inline-flex items-center gap-2 rounded-xl bg-red-600 px-4 py-2 text-sm font-bold text-white hover:bg-red-700 disabled:opacity-60"
              >
                {busyActionId === `del-ch-${confirmDeleteChapter.id}` && (
                  <Loader2
                    className="h-4 w-4 animate-spin"
                    aria-hidden="true"
                  />
                )}
                <span>Ya, Hapus Bab</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Confirm Delete Lesson Dialog */}
      {confirmDeleteLesson && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label="Konfirmasi hapus materi"
        >
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl">
            <h3 className="text-lg font-extrabold text-slate-900">
              Hapus Konten Ini?
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">
              Konten{" "}
              <strong className="text-slate-900">
                {confirmDeleteLesson.title}
              </strong>{" "}
              akan dihapus permanen beserta lampiran PDF atau soal kuis di
              dalamnya.
            </p>
            <div className="mt-5 flex justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setConfirmDeleteLesson(null)}
                className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleDeleteLessonConfirmed}
                disabled={busyActionId === `del-ls-${confirmDeleteLesson.id}`}
                className="inline-flex items-center gap-2 rounded-xl bg-red-600 px-4 py-2 text-sm font-bold text-white hover:bg-red-700 disabled:opacity-60"
              >
                {busyActionId === `del-ls-${confirmDeleteLesson.id}` && (
                  <Loader2
                    className="h-4 w-4 animate-spin"
                    aria-hidden="true"
                  />
                )}
                <span>Ya, Hapus</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
