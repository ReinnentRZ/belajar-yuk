import Link from "next/link";
import { BookOpen, PlayCircle } from "lucide-react";
import { formatRupiah, type CatalogCourseCard } from "@/lib/catalog";
import { AvatarBadge } from "./AvatarBadge";

interface CourseCardProps {
  course: CatalogCourseCard;
}

export function CourseCard({ course }: CourseCardProps) {
  const isFree = course.price <= 0;

  return (
    <article className="group flex flex-col overflow-hidden rounded-2xl border border-slate-900/10 bg-white transition-colors duration-150 hover:border-brand-300">
      <div className="p-3 pb-0">
        <Link
          href={`/kelas/${course.slug}`}
          className="relative block aspect-[16/9] w-full overflow-hidden rounded-xl border border-slate-900/5 bg-slate-100"
        >
          {course.thumbnailUrl ? (
            <img
              src={course.thumbnailUrl}
              alt={course.title}
              className="h-full w-full object-cover"
            />
          ) : (
            <div
              className={`flex h-full w-full flex-col justify-between p-4 ${
                isFree
                  ? "bg-progress-50 text-slate-900"
                  : "bg-brand-50 text-slate-900"
              }`}
            >
              <div className="mt-auto flex items-end justify-between gap-2 pt-8">
                <div className="min-w-0">
                  <p className="text-xs font-medium text-slate-600">
                    {course.hasQuiz ? "Video, modul, dan kuis" : "Video dan modul materi"}
                  </p>
                  <p className="mt-0.5 line-clamp-1 text-sm font-semibold text-slate-900">
                    Jenjang {course.category.name}
                  </p>
                </div>
                <PlayCircle
                  className={`h-6 w-6 shrink-0 ${
                    isFree ? "text-progress-600" : "text-brand-600"
                  }`}
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
              </div>
            </div>
          )}

          <div className="pointer-events-none absolute inset-x-2.5 top-2.5 flex items-start justify-between gap-2">
            <span className="rounded-md border border-slate-900/10 bg-white/95 px-2 py-0.5 text-xs font-medium text-slate-800">
              {course.category.name}
            </span>

            {isFree ? (
              <span className="rounded-md border border-success-200 bg-white/95 px-2 py-0.5 text-xs font-medium text-success-700">
                Gratis
              </span>
            ) : course.hasFreePreview ? (
              <span className="rounded-md border border-progress-200 bg-white/95 px-2 py-0.5 text-xs font-medium text-progress-700">
                Preview gratis
              </span>
            ) : course.hasVideoTeaser ? (
              <span className="rounded-md border border-brand-200 bg-white/95 px-2 py-0.5 text-xs font-medium text-brand-700">
                Cuplikan 15d
              </span>
            ) : null}
          </div>
        </Link>
      </div>

      <div className="flex flex-1 flex-col p-4 pt-3.5 sm:p-5 sm:pt-4">
        <Link href={`/kelas/${course.slug}`} className="block">
          <h3 className="line-clamp-2 text-base font-semibold leading-snug text-slate-900 transition-colors group-hover:text-brand-700">
            {course.title}
          </h3>
        </Link>

        <p className="mt-1.5 line-clamp-2 text-sm leading-relaxed text-slate-600">
          {course.summary}
        </p>

        <div className="mt-4 flex items-center justify-between gap-2 text-xs text-slate-500">
          <Link
            href={`/pengajar/${course.teacher.id}`}
            className="inline-flex min-w-0 items-center gap-2 font-medium text-slate-700 transition-colors hover:text-brand-700"
          >
            <AvatarBadge
              name={course.teacher.name}
              avatarUrl={course.teacher.avatarUrl}
              size="xs"
            />
            <span className="truncate">{course.teacher.name}</span>
          </Link>

          <span className="inline-flex shrink-0 items-center gap-1.5 tabular-nums text-slate-500">
            <BookOpen className="h-3.5 w-3.5 text-slate-400" strokeWidth={1.75} aria-hidden="true" />
            <span>
              {course.chapterCount} bab · {course.lessonCount} materi
            </span>
          </span>
        </div>

        <div className="mt-4 flex items-center justify-between gap-3 border-t border-slate-100 pt-3.5">
          <span
            className={`text-base font-semibold tabular-nums ${
              isFree ? "text-success-700" : "text-slate-900"
            }`}
          >
            {formatRupiah(course.price)}
          </span>

          <Link
            href={`/kelas/${course.slug}`}
            className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-800 transition-colors hover:border-brand-300 hover:bg-brand-50 hover:text-brand-700"
          >
            Lihat silabus
          </Link>
        </div>
      </div>
    </article>
  );
}
