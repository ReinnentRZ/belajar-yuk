import Link from "next/link";
import { BookOpen, PlayCircle, Sparkles } from "lucide-react";
import { formatRupiah, type CatalogCourseCard } from "@/lib/catalog";
import { AvatarBadge } from "./AvatarBadge";

interface CourseCardProps {
  course: CatalogCourseCard;
}

export function CourseCard({ course }: CourseCardProps) {
  const isFree = course.price <= 0;

  return (
    <article className="group flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm transition duration-200 hover:-translate-y-0.5 hover:border-brand-300 hover:shadow-md">
      <Link
        href={`/kelas/${course.slug}`}
        className="relative block aspect-[16/9] w-full overflow-hidden bg-slate-100"
      >
        {course.thumbnailUrl ? (
          <img
            src={course.thumbnailUrl}
            alt={course.title}
            className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.03]"
          />
        ) : (
          <div
            className={`flex h-full w-full flex-col justify-between p-4 text-white ${
              isFree
                ? "bg-gradient-to-br from-success-600 via-teal-600 to-brand-600"
                : "bg-gradient-to-br from-brand-700 via-brand-600 to-cyan-500"
            }`}
          >
            <div className="flex items-center justify-end">
              <PlayCircle className="h-7 w-7 text-white/80" aria-hidden="true" />
            </div>
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-white/80">
                {course.hasQuiz ? "Video • Modul • Kuis" : "Video & Modul Materi"}
              </p>
              <p className="mt-0.5 line-clamp-1 text-sm font-bold text-white">
                {course.category.name}
              </p>
            </div>
          </div>
        )}

        <div className="pointer-events-none absolute inset-x-3 top-3 flex items-start justify-between gap-2">
          <span className="rounded-lg bg-slate-900/75 px-2.5 py-1 text-xs font-bold text-white backdrop-blur-sm">
            {course.category.name}
          </span>

          {isFree ? (
            <span className="rounded-lg bg-success-100 px-2.5 py-1 text-xs font-bold text-success-700 shadow-sm">
              Gratis
            </span>
          ) : course.hasFreePreview ? (
            <span className="inline-flex items-center gap-1 rounded-lg bg-accent-100 px-2.5 py-1 text-xs font-bold text-accent-700 shadow-sm">
              <Sparkles className="h-3 w-3" aria-hidden="true" />
              <span>Preview Gratis</span>
            </span>
          ) : course.hasVideoTeaser ? (
            <span className="rounded-lg bg-brand-100 px-2.5 py-1 text-xs font-bold text-brand-700 shadow-sm">
              Cuplikan 15d
            </span>
          ) : null}
        </div>
      </Link>

      <div className="flex flex-1 flex-col p-4 sm:p-5">
        <Link href={`/kelas/${course.slug}`} className="block">
          <h3 className="line-clamp-2 text-base font-bold leading-snug text-slate-900 transition group-hover:text-brand-700">
            {course.title}
          </h3>
        </Link>

        <p className="mt-2 line-clamp-2 text-sm leading-relaxed text-slate-600">
          {course.summary}
        </p>

        <div className="mt-4 flex items-center justify-between gap-2 text-xs text-slate-500">
          <Link
            href={`/pengajar/${course.teacher.id}`}
            className="inline-flex min-w-0 items-center gap-2 font-medium text-slate-700 transition hover:text-brand-700"
          >
            <AvatarBadge
              name={course.teacher.name}
              avatarUrl={course.teacher.avatarUrl}
              size="xs"
            />
            <span className="truncate">{course.teacher.name}</span>
          </Link>

          <span className="inline-flex shrink-0 items-center gap-1 font-medium text-slate-500">
            <BookOpen className="h-3.5 w-3.5 text-brand-500" aria-hidden="true" />
            <span>
              {course.chapterCount} Bab • {course.lessonCount} Materi
            </span>
          </span>
        </div>

        <div className="mt-4 flex items-center justify-between gap-3 border-t border-slate-100 pt-3.5">
          <span
            className={`text-base font-extrabold ${
              isFree ? "text-success-600" : "text-brand-600"
            }`}
          >
            {formatRupiah(course.price)}
          </span>

          <Link
            href={`/kelas/${course.slug}`}
            className={`rounded-xl px-3.5 py-2 text-xs font-bold transition ${
              isFree
                ? "bg-success-50 text-success-700 hover:bg-success-600 hover:text-white"
                : "bg-brand-50 text-brand-700 hover:bg-brand-600 hover:text-white"
            }`}
          >
            Lihat Silabus
          </Link>
        </div>
      </div>
    </article>
  );
}
