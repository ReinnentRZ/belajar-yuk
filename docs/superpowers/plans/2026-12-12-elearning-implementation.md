# E-Learning Platform (Tahap 1) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build and package the complete Tahap 1 Ruangguru-style Indonesian e-learning web platform with separate Guest, Student (`/belajar`), Teacher (`/pengajar`), and Admin (`/admin`) experiences, paid-course lock/unlock workflow, 15-second YouTube teaser previews, protected local PDFs, and interactive quizzes ready for Docker Compose deployment on a homelab.

**Architecture:** A single Next.js App Router full-stack TypeScript application (`web`) backed by PostgreSQL 16 via Prisma ORM (`db`) and local disk volume storage (`/app/uploads`) orchestrated via Docker Compose. Pure domain/authorization services and route handlers are cleanly separated from Prisma persistence so unit/authorization/security tests run in milliseconds with Vitest without requiring a local Docker/Postgres daemon during development.

**Tech Stack:** Next.js 15 (App Router), React 19, TypeScript, Tailwind CSS 3, Prisma 6, PostgreSQL 16, `jose` (HS256 HttpOnly session JWT), `bcryptjs`, `nodemailer`, `zod`, `lucide-react`, `vitest`, Docker Compose.

**Spec:** `docs/superpowers/specs/2026-12-12-elearning-design.md`

## Global Constraints

- Target deadline: Monday, December 14, 2026 — implement Tahap 1 only; do not add Tahap 2 features (PDF certificates, flashcards, promo coupons/QRIS/VA, student assignment uploads, class chat/live class/badges).
- Four distinct roles enforced on server APIs and UI: `GUEST`, `STUDENT` (`/belajar`), `TEACHER` (`/pengajar`), `ADMIN` (`/admin`); each authenticated role redirects to its own dashboard on login.
- Teacher (`TEACHER`) owns and manages only courses where `course.teacherId === user.id` (from seeded levels `SD`, `SMP`, `SMA`, `Kuliah`, etc.) and cannot manage other teachers' courses, site categories, users, or student enrollment approvals/unlocks.
- Admin (`ADMIN`) focuses on oversight and maintenance: 1-click Unlock/Reject/Lock student enrollments + manual email unlock, full course moderation across all teachers, category CRUD (blocked if referenced by courses), user/teacher management, and site settings (`brandName`, `brandTagline`, `whatsappNumber`).
- Paid course (`price > 0`) lock/unlock behavior: full materials, text readings, PDFs, and quizzes are **Terkunci** until `Enrollment.status === 'ACTIVE'`; non-preview video lessons (`type === 'MATERIAL'`) automatically serve a 15-second YouTube preview; `QUIZ` lessons cannot be marked `isPreview`.
- Local file uploads stored on disk under `UPLOAD_ROOT` (outside `public/`) with UUID filenames and strict limits: avatars 2 MB (`jpg/png/webp`), thumbnails 3 MB (`jpg/png/webp`), PDFs 15 MB (`application/pdf`).
- Visual design system follows **Gaya Visual A (Ruangguru Modern)**: primary `#0284C7` / `#0EA5E9`, accent `#F59E0B` / `#FBBF24`, success `#16A34A`, surface `#FFFFFF` / `#F8FAFC`, text `#0F172A`; Classroom **Layout A** (desktop 70/30 collapsible syllabus split, mobile sticky video + `Materi | Daftar Bab` tabs); Teacher/Admin **Panel A** (desktop left sidebar, mobile drawer).
- Indonesian UI copy throughout; platform name/tagline/WhatsApp number are configurable via `SiteSetting` with defaults (`BelajarYuk`).
- Google OAuth and SMTP reset emails must degrade gracefully without crashing when `GOOGLE_CLIENT_ID`/`GOOGLE_CLIENT_SECRET` or `SMTP_HOST` are unset locally (prior to Cloudflare Tunnel setup).

## Review Focus

- Disguised or oversized file uploads (e.g., an HTML/script file renamed to `.pdf`, a >15 MB PDF, or a `../../` filename): upload validation must reject invalid magic bytes/size with HTTP 400 and store files exclusively under UUID names inside `UPLOAD_ROOT`.
- Varied or malicious YouTube links (`youtu.be/...`, `youtube.com/shorts/...`, `javascript:alert(1)`, non-YouTube domains): URL parser must normalize valid variants to an 11-character video ID and reject anything else.
- Paid course content/PDF/quiz leakage for `GUEST`, `PENDING`, `REJECTED`, or `REVOKED` users: classroom resolver and PDF route must strip `contentText`, block PDF downloads (`403`), block quiz reads/submissions (`403`), and return only `youtubeVideoId` + `previewLimitSeconds: 15` on paid non-preview video lessons.
- Cross-teacher authorization bypass (`Teacher B` mutating `Teacher A`'s course or any teacher hitting `/api/admin/*`): server guards must return HTTP `403`.
- Deactivated users (`isActive = false`) with an unexpired cookie, or `REVOKED` students attempting to re-enroll via `POST /api/enrollments`: `getCurrentUser()` must reject inactive users and `POST /api/enrollments` must return `403` for `REVOKED` while allowing `REJECTED` to re-submit to `PENDING`.

---

## File Structure Map

- `package.json`, `tsconfig.json`, `next.config.ts`, `tailwind.config.ts`, `postcss.config.mjs`, `vitest.config.ts`, `.gitignore`, `.env.example`, `Dockerfile`, `docker-compose.yml`, `docker-entrypoint.sh`, `HOMELAB-DEPLOY.md` — Project runtime, test harness, and Docker homelab deployment.
- `prisma/schema.prisma`, `prisma/seed.mjs`, `src/lib/db.ts`, `src/lib/constants.ts`, `src/lib/bootstrap.ts` — Database schema, default constants, Prisma singleton, and idempotent seed/bootstrap logic.
- `src/lib/youtube.ts`, `src/lib/storage.ts`, `src/lib/learning.ts`, `src/lib/sanitize.ts` — Pure domain utilities for YouTube parsing, secure local upload/streaming, quiz grading/progress math, and XSS-safe rendering.
- `src/lib/auth.ts`, `src/lib/mailer.ts`, `src/lib/oauth-google.ts` — Password hashing (`bcryptjs`), signed JWT cookie session (`jose`), active-user verification, role redirects, Google OAuth flow, and SMTP reset mailer.
- `src/lib/catalog.ts`, `src/lib/enrollment.ts`, `src/lib/classroom.ts` — Public catalog queries, free/paid WhatsApp enrollment/unlock state machine, and server-side classroom access resolver (`FULL` vs `VIDEO_TEASER` vs `LOCKED`).
- `src/lib/teacher-service.ts`, `src/lib/admin-service.ts` — Role-scoped services for Teacher course/chapter/lesson/quiz CRUD and Admin unlock/supervision/category/user/settings CRUD.
- `src/app/api/**` — Next.js Route Handlers delegating to the typed services above (`auth/*`, `profile/*`, `files/*`, `enrollments`, `courses/*`, `lessons/*`, `teacher/*`, `admin/*`, `health`).
- `src/app/(public)/**`, `src/app/(auth)/**`, `src/app/(student)/**`, `src/app/(teacher)/**`, `src/app/(admin)/**` — Responsive App Router pages and modular client components (`Navbar`, `CourseCard`, `ClassroomPlayer`, `YoutubePreviewPlayer`, `QuizRunner`, `DashboardSidebar`, `CurriculumEditor`).
- `tests/**/*.test.ts` — Vitest unit and integration tests covering every domain utility, auth guard, role boundary, file security check, enrollment state transition, quiz grading, and progress calculation.

---

### Task 1: Project Scaffolding, Git Setup, Prisma Schema & Homelab Docker Config

**Files:**
- Create: `.gitignore`, `.env.example`, `package.json`, `tsconfig.json`, `next.config.ts`, `tailwind.config.ts`, `postcss.config.mjs`, `vitest.config.ts`
- Create: `prisma/schema.prisma`, `src/lib/constants.ts`, `src/lib/db.ts`
- Create: `Dockerfile`, `docker-compose.yml`, `docker-entrypoint.sh`, `HOMELAB-DEPLOY.md`
- Test: `tests/constants.test.ts`

**Interfaces:**
- Produces:
  - `src/lib/constants.ts`: `DEFAULT_BRAND_NAME`, `DEFAULT_BRAND_TAGLINE`, `DEFAULT_WHATSAPP_NUMBER`, `PREVIEW_VIDEO_SECONDS = 15`, `UPLOAD_LIMITS = { avatar: 2 * 1024 * 1024, thumbnail: 3 * 1024 * 1024, pdf: 15 * 1024 * 1024 }`, `DEFAULT_CATEGORIES`
  - `src/lib/db.ts`: `prisma: PrismaClient`
  - `prisma/schema.prisma`: `Role`, `CourseStatus`, `LessonType`, `EnrollmentStatus`, `User`, `Account`, `PasswordResetToken`, `Category`, `Course`, `Chapter`, `Lesson`, `QuizQuestion`, `QuizAttempt`, `Enrollment`, `LessonProgress`, `SiteSetting`

- [ ] **Step 1: Initialize git repo and ignore rules**

Create `.gitignore` excluding `node_modules/`, `.next/`, `.env`, `.superpowers/`, `uploads/`, `coverage/`, and `.DS_Store`. Run `git init` in `d:\KLIEN\Ade-Wijaya`.

- [ ] **Step 2: Write `package.json` and configuration files**

Create `package.json` with scripts (`dev`, `build`, `start`, `typecheck`, `test`, `prisma:generate`, `prisma:seed`), dependencies (`next@^15.2.0`, `react@^19.0.0`, `react-dom@^19.0.0`, `@prisma/client@^6.5.0`, `bcryptjs@^3.0.2`, `jose@^6.0.10`, `lucide-react@^0.483.0`, `nodemailer@^6.10.0`, `zod@^3.24.2`), and devDependencies (`typescript@^5.8.0`, `@types/node`, `@types/react`, `@types/react-dom`, `@types/bcryptjs`, `@types/nodemailer`, `prisma@^6.5.0`, `tailwindcss@^3.4.17`, `postcss@^8.5.3`, `autoprefixer@^10.4.21`, `vitest@^3.0.9`).
Create `tsconfig.json` (with `@/*` mapped to `./src/*`), `next.config.ts` (`output: 'standalone'`, `images: { unoptimized: true }`), `tailwind.config.ts` (Gaya A palette tokens: `brand`, `accent`, `success`), `postcss.config.mjs`, `vitest.config.ts` (alias `@` -> `src`), and `.env.example`.
Run: `npm install`
Expected: `node_modules` installed cleanly with exit code 0.

- [ ] **Step 3: Write `prisma/schema.prisma` and `src/lib/db.ts`**

Define all 12 Prisma models and 4 enums matching Section 5.3 of `docs/superpowers/specs/2026-12-12-elearning-design.md`, including `EnrollmentStatus` (`PENDING`, `ACTIVE`, `REJECTED`, `REVOKED`), `Account` (`@@unique([provider, providerAccountId])`), `Enrollment` (`@@unique([userId, courseId])`), `LessonProgress` (`@@unique([userId, lessonId])`), and cascading deletes on course -> chapter -> lesson -> quiz questions/attempts/progress so Teacher/Admin course deletion cleans up child records safely.
Create `src/lib/db.ts` exporting the `globalThis`-cached `PrismaClient` singleton.
Run: `npx prisma generate`
Expected: Prisma Client generated without schema errors.

- [ ] **Step 4: Write failing test for `src/lib/constants.ts`**

```ts
// tests/constants.test.ts
import { describe, expect, it } from "vitest";
import {
  DEFAULT_CATEGORIES,
  PREVIEW_VIDEO_SECONDS,
  UPLOAD_LIMITS,
} from "@/lib/constants";

describe("constants", () => {
  it("matches spec limits and seeded levels", () => {
    expect(PREVIEW_VIDEO_SECONDS).toBe(15);
    expect(UPLOAD_LIMITS.avatar).toBe(2 * 1024 * 1024);
    expect(UPLOAD_LIMITS.thumbnail).toBe(3 * 1024 * 1024);
    expect(UPLOAD_LIMITS.pdf).toBe(15 * 1024 * 1024);
    expect(DEFAULT_CATEGORIES.map((c) => c.name)).toEqual([
      "SD",
      "SMP",
      "SMA",
      "Kuliah",
    ]);
  });
});
```

- [ ] **Step 5: Run test to verify it fails**

Run: `npx vitest run tests/constants.test.ts`
Expected: FAIL because `@/lib/constants` does not exist yet.

- [ ] **Step 6: Implement `src/lib/constants.ts`, `Dockerfile`, `docker-compose.yml`, `docker-entrypoint.sh`, and `HOMELAB-DEPLOY.md`**

Create `src/lib/constants.ts` exporting the exact constants above plus `DEFAULT_BRAND_NAME = "BelajarYuk"`, `DEFAULT_BRAND_TAGLINE = "Belajar dari SD hingga Kuliah Lebih Terarah"`, `DEFAULT_WHATSAPP_NUMBER = "6281234567890"`.
Create multi-stage `Dockerfile` (Next.js standalone + Prisma CLI/client + non-root runtime creating `/app/uploads`), `docker-compose.yml` (`db: postgres:16-alpine` with `pgdata` volume + `pg_isready` healthcheck; `web` with `uploads_data` volume mounted at `/app/uploads`, port `3000`, `depends_on: db: condition: service_healthy`), `docker-entrypoint.sh` (runs `prisma db push --skip-generate` + `node prisma/seed.mjs` + `node server.js`), and concise Indonesian `HOMELAB-DEPLOY.md` instructions. Ensure all DB-backed App Router pages export `dynamic = "force-dynamic"` so `next build` succeeds without requiring a live PostgreSQL instance at build time.

- [ ] **Step 7: Run tests and typecheck to verify Task 1 passes**

Run: `npx vitest run tests/constants.test.ts; npm run typecheck`
Expected: `tests/constants.test.ts` PASS and `tsc --noEmit` exits 0.

- [ ] **Step 8: Commit**

```bash
git add .gitignore .env.example package.json package-lock.json tsconfig.json next.config.ts tailwind.config.ts postcss.config.mjs vitest.config.ts prisma/schema.prisma src/lib/constants.ts src/lib/db.ts Dockerfile docker-compose.yml docker-entrypoint.sh HOMELAB-DEPLOY.md tests/constants.test.ts
git commit -m "chore: scaffold Next.js app, Prisma schema, and homelab Docker setup"
```

---

### Task 2: Domain Utilities (YouTube Parser, Secure Storage, Progress & Quiz Grading, XSS-Safe Text Renderer)

**Files:**
- Create: `src/lib/youtube.ts`, `src/lib/storage.ts`, `src/lib/learning.ts`, `src/lib/sanitize.ts`
- Test: `tests/youtube.test.ts`, `tests/storage.test.ts`, `tests/learning.test.ts`, `tests/sanitize.test.ts`

**Interfaces:**
- Consumes: `UPLOAD_LIMITS` from `@/lib/constants`
- Produces:
  - `src/lib/youtube.ts`: `extractYoutubeVideoId(rawUrl: string): string | null`, `toYoutubeEmbedUrl(videoId: string): string`
  - `src/lib/storage.ts`: `type UploadBucket = 'avatars' | 'thumbnails' | 'pdfs'`, `validateUploadBuffer(bucket: UploadBucket, buffer: Buffer, declaredMime: string): { ok: true; ext: string; mime: string } | { ok: false; error: string }`, `resolveSafeUploadPath(bucket: UploadBucket, storedName: string): string | null`, `saveUploadFile(bucket: UploadBucket, buffer: Buffer, declaredMime: string): Promise<{ storedName: string; mime: string }>`, `deleteUploadFile(bucket: UploadBucket, storedName: string | null | undefined): Promise<void>`
  - `src/lib/learning.ts`: `calculateCourseProgress(completedCount: number, totalCount: number): number`, `gradeQuizSubmission(questions: Array<{ id: string; correctIndex: number; explanation: string }>, answers: Record<string, number>): { score: number; correctCount: number; totalQuestions: number; results: Array<{ questionId: string; selectedIndex: number | null; correctIndex: number; isCorrect: boolean; explanation: string }> }`
  - `src/lib/sanitize.ts`: `renderSafeLessonHtml(rawText: string): string`

- [ ] **Step 1: Write failing tests for all four domain helpers (including Review Focus edge cases)**

```ts
// tests/youtube.test.ts
import { describe, expect, it } from "vitest";
import { extractYoutubeVideoId } from "@/lib/youtube";

describe("extractYoutubeVideoId", () => {
  it("parses watch, youtu.be, embed, and shorts URLs", () => {
    expect(extractYoutubeVideoId("https://www.youtube.com/watch?v=dQw4w9WgXcQ")).toBe("dQw4w9WgXcQ");
    expect(extractYoutubeVideoId("https://youtu.be/dQw4w9WgXcQ?si=xyz")).toBe("dQw4w9WgXcQ");
    expect(extractYoutubeVideoId("https://www.youtube.com/shorts/dQw4w9WgXcQ")).toBe("dQw4w9WgXcQ");
    expect(extractYoutubeVideoId("https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ")).toBe("dQw4w9WgXcQ");
  });

  it("rejects non-YouTube domains and javascript payloads", () => {
    expect(extractYoutubeVideoId("javascript:alert(1)")).toBeNull();
    expect(extractYoutubeVideoId("https://evil.example.com/watch?v=dQw4w9WgXcQ")).toBeNull();
    expect(extractYoutubeVideoId("not-a-url")).toBeNull();
  });
});
```

```ts
// tests/storage.test.ts
import { describe, expect, it } from "vitest";
import { resolveSafeUploadPath, validateUploadBuffer } from "@/lib/storage";

describe("storage validation", () => {
  it("accepts real PDF magic bytes within 15 MB", () => {
    const buf = Buffer.from("%PDF-1.7\n1 0 obj\n");
    const res = validateUploadBuffer("pdfs", buf, "application/pdf");
    expect(res).toEqual({ ok: true, ext: "pdf", mime: "application/pdf" });
  });

  it("rejects HTML/script disguised as PDF and oversized files", () => {
    const fake = Buffer.from("<html><script>alert(1)</script></html>");
    expect(validateUploadBuffer("pdfs", fake, "application/pdf").ok).toBe(false);
    const oversized = Buffer.alloc(15 * 1024 * 1024 + 1, 0x25);
    expect(validateUploadBuffer("pdfs", oversized, "application/pdf").ok).toBe(false);
  });

  it("blocks path traversal in stored filenames", () => {
    expect(resolveSafeUploadPath("pdfs", "../../etc/passwd")).toBeNull();
    expect(resolveSafeUploadPath("pdfs", "a1b2c3d4-e5f6-4789-abcd-1234567890ef.pdf")).not.toBeNull();
  });
});
```

```ts
// tests/learning.test.ts
import { describe, expect, it } from "vitest";
import { calculateCourseProgress, gradeQuizSubmission } from "@/lib/learning";

describe("learning math", () => {
  it("handles zero lessons and rounds percentages", () => {
    expect(calculateCourseProgress(0, 0)).toBe(0);
    expect(calculateCourseProgress(1, 3)).toBe(33);
    expect(calculateCourseProgress(4, 4)).toBe(100);
  });

  it("grades MCQ answers and returns explanations", () => {
    const out = gradeQuizSubmission(
      [
        { id: "q1", correctIndex: 1, explanation: "2x=8 -> x=4" },
        { id: "q2", correctIndex: 0, explanation: "Benar opsi A" },
      ],
      { q1: 1, q2: 2 },
    );
    expect(out.score).toBe(50);
    expect(out.correctCount).toBe(1);
    expect(out.results[1]).toMatchObject({ isCorrect: false, correctIndex: 0, explanation: "Benar opsi A" });
  });
});
```

```ts
// tests/sanitize.test.ts
import { describe, expect, it } from "vitest";
import { renderSafeLessonHtml } from "@/lib/sanitize";

describe("renderSafeLessonHtml", () => {
  it("escapes script tags and inline handlers while rendering safe paragraphs/headings/lists", () => {
    const html = renderSafeLessonHtml("# Bab 1\n<script>alert(1)</script>\n**Penting**");
    expect(html).not.toContain("<script>");
    expect(html).toContain("&lt;script&gt;");
    expect(html).toContain("<strong>Penting</strong>");
  });
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run tests/youtube.test.ts tests/storage.test.ts tests/learning.test.ts tests/sanitize.test.ts`
Expected: FAIL because modules do not exist.

- [ ] **Step 3: Implement `src/lib/youtube.ts`, `src/lib/storage.ts`, `src/lib/learning.ts`, and `src/lib/sanitize.ts`**

- `youtube.ts`: strictly verify hostname (`youtube.com`, `www.youtube.com`, `m.youtube.com`, `youtu.be`, `www.youtube-nocookie.com`), extract 11-char `[A-Za-z0-9_-]{11}` ID.
- `storage.ts`: check byte length against `UPLOAD_LIMITS[bucket]`, inspect file header magic bytes (`%PDF-`, JPEG `FF D8 FF`, PNG `89 50 4E 47`, WEBP `RIFF....WEBP`), generate `crypto.randomUUID() + '.' + ext`, store under `process.env.UPLOAD_ROOT || path.join(process.cwd(), 'uploads')`, validate strict UUID filename regex in `resolveSafeUploadPath`.
- `learning.ts`: clamp `0..100`, integer rounded progress & MCQ grader.
- `sanitize.ts`: HTML-escape first, then transform safe markdown subset (`#`/`##`/`###`, `**bold**`, `*italic*`, `- list`, `[text](https://...)` allowing only `http:`/`https:` links, line breaks).

- [ ] **Step 4: Run tests and typecheck to verify pass**

Run: `npx vitest run tests/youtube.test.ts tests/storage.test.ts tests/learning.test.ts tests/sanitize.test.ts; npm run typecheck`
Expected: All 4 test suites PASS, typecheck exits 0.

- [ ] **Step 5: Commit**

```bash
git add src/lib/youtube.ts src/lib/storage.ts src/lib/learning.ts src/lib/sanitize.ts tests/youtube.test.ts tests/storage.test.ts tests/learning.test.ts tests/sanitize.test.ts
git commit -m "feat: add YouTube parser, magic-byte file storage, quiz grading, and safe renderer"
```

---

### Task 3: Authentication, Session Cookies, Role Redirects, Google OAuth & Password Reset

**Files:**
- Create: `src/lib/auth.ts`, `src/lib/mailer.ts`, `src/lib/oauth-google.ts`
- Create: `src/app/api/auth/register/route.ts`, `src/app/api/auth/login/route.ts`, `src/app/api/auth/logout/route.ts`, `src/app/api/auth/forgot-password/route.ts`, `src/app/api/auth/reset-password/route.ts`, `src/app/api/auth/google/route.ts`, `src/app/api/auth/google/callback/route.ts`
- Create: `src/app/(auth)/masuk/page.tsx`, `src/app/(auth)/daftar/page.tsx`, `src/app/(auth)/lupa-password/page.tsx`, `src/app/(auth)/reset-password/page.tsx`
- Test: `tests/auth.test.ts`

**Interfaces:**
- Consumes: `prisma` from `@/lib/db`
- Produces:
  - `src/lib/auth.ts`: `type SessionUser = { id: string; name: string; email: string; role: 'STUDENT' | 'TEACHER' | 'ADMIN'; avatarPath: string | null }`, `hashPassword(pw: string): Promise<string>`, `verifyPassword(pw: string, hash: string): Promise<boolean>`, `signSessionToken(payload: { userId: string; role: Role }): Promise<string>`, `verifySessionToken(token: string): Promise<{ userId: string; role: Role } | null>`, `getCurrentUser(deps?): Promise<SessionUser | null>`, `requireUser(roles?: Role[]): Promise<SessionUser>`, `getDashboardPathForRole(role: Role): string`, `registerStudent(...)`, `loginWithPassword(...)`, `createPasswordReset(...)`, `consumePasswordReset(...)`
  - `src/lib/mailer.ts`: `sendPasswordResetEmail(toEmail: string, resetUrl: string): Promise<{ sent: boolean; mode: 'smtp' | 'log' }>`
  - `src/lib/oauth-google.ts`: `isGoogleOAuthConfigured(): boolean`, `buildGoogleAuthUrl(state: string): string`, `upsertGoogleUser(...)`

- [ ] **Step 1: Write failing tests for auth, inactive-user rejection, role redirects, and password reset**

```ts
// tests/auth.test.ts
import { describe, expect, it } from "vitest";
import {
  getDashboardPathForRole,
  hashPassword,
  resolveActiveSessionUser,
  signSessionToken,
  verifyPassword,
  verifySessionToken,
} from "@/lib/auth";

describe("auth core", () => {
  it("maps each role to its dedicated dashboard", () => {
    expect(getDashboardPathForRole("STUDENT")).toBe("/belajar");
    expect(getDashboardPathForRole("TEACHER")).toBe("/pengajar");
    expect(getDashboardPathForRole("ADMIN")).toBe("/admin");
  });

  it("hashes passwords and signs/verifies JWT session tokens", async () => {
    const hash = await hashPassword("Rahasia123!");
    expect(await verifyPassword("Rahasia123!", hash)).toBe(true);
    expect(await verifyPassword("Salah", hash)).toBe(false);

    const token = await signSessionToken({ userId: "u1", role: "TEACHER" });
    const decoded = await verifySessionToken(token);
    expect(decoded).toEqual({ userId: "u1", role: "TEACHER" });
  });

  it("rejects valid token when DB user is deactivated (isActive = false)", async () => {
    const token = await signSessionToken({ userId: "u-inactive", role: "STUDENT" });
    const user = await resolveActiveSessionUser(token, async () => ({
      id: "u-inactive",
      name: "Nonaktif",
      email: "a@b.com",
      role: "STUDENT",
      avatarPath: null,
      isActive: false,
    }));
    expect(user).toBeNull();
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/auth.test.ts`
Expected: FAIL because `@/lib/auth` does not exist.

- [ ] **Step 3: Implement `src/lib/auth.ts`, `src/lib/mailer.ts`, `src/lib/oauth-google.ts`, auth API routes, and auth UI pages**

- `auth.ts`: `AUTH_SECRET` from `process.env.AUTH_SECRET` (safe dev fallback warning in non-production, error in production if missing? Actually keep fallback `"dev-insecure-change-me"` only when `NODE_ENV !== 'production'`, or deterministic test secret during Vitest!). Implement `resolveActiveSessionUser(token, lookupUserById)` and wire `getCurrentUser()` to cookies + `prisma.user.findUnique`. Password reset stores SHA-256 of random 32-byte hex token with 1-hour expiry and atomic `usedAt` mark inside `prisma.$transaction`.
- `oauth-google.ts`: check `Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET)`; handle CSRF `state` cookie during `/api/auth/google` -> `/api/auth/google/callback`; match by `Account` or email, create `STUDENT` user if new, reject if `isActive === false`, set HttpOnly session cookie and redirect to `getDashboardPathForRole(user.role)`.
- `mailer.ts`: use `nodemailer` when `SMTP_HOST` is configured; otherwise log reset URL cleanly in server console so dev testing works without SMTP.
- Auth UI pages (`/masuk`, `/daftar`, `/lupa-password`, `/reset-password`): clean Gaya A centered cards, show Google button only when `isGoogleOAuthConfigured()` is true (plus friendly hint on `/masuk` if Google login isn't enabled yet), redirect to role dashboard upon success.

- [ ] **Step 4: Run tests and typecheck to verify pass**

Run: `npx vitest run tests/auth.test.ts; npm run typecheck`
Expected: PASS and exit code 0.

- [ ] **Step 5: Commit**

```bash
git add src/lib/auth.ts src/lib/mailer.ts src/lib/oauth-google.ts src/app/api/auth src/app/\(auth\) tests/auth.test.ts
git commit -m "feat: implement JWT auth, role redirects, password reset, and optional Google OAuth"
```

---

### Task 4: Protected File Delivery, Profile APIs, Seed Script & Bootstrap

**Files:**
- Create: `src/lib/file-access.ts`, `src/lib/bootstrap.ts`, `prisma/seed.mjs`
- Create: `src/app/api/files/lessons/[lessonId]/pdf/route.ts`, `src/app/api/files/media/[bucket]/[filename]/route.ts`
- Create: `src/app/api/profile/route.ts`, `src/app/api/profile/avatar/route.ts`, `src/app/api/health/route.ts`
- Test: `tests/file-access.test.ts`

**Interfaces:**
- Consumes: `prisma` (`@/lib/db`), `getCurrentUser` (`@/lib/auth`), `saveUploadFile`/`resolveSafeUploadPath` (`@/lib/storage`)
- Produces:
  - `src/lib/file-access.ts`: `canDownloadLessonPdf(params: { lessonType: LessonType; isPreview: boolean; courseTeacherId: string; user: { id: string; role: Role } | null; enrollmentStatus: EnrollmentStatus | null }): boolean`
  - `src/lib/bootstrap.ts`: `ensureSeededDatabase(): Promise<void>` (idempotent seed callable from `prisma/seed.mjs` and `/api/health` / startup)

- [ ] **Step 1: Write failing tests for protected PDF download access rules**

```ts
// tests/file-access.test.ts
import { describe, expect, it } from "vitest";
import { canDownloadLessonPdf } from "@/lib/file-access";

describe("canDownloadLessonPdf", () => {
  it("allows guest only for MATERIAL lessons with isPreview=true", () => {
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
  });

  it("blocks PENDING/REJECTED/REVOKED students and unrelated teachers, allows ACTIVE, ADMIN, and owning TEACHER", () => {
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
        user: { id: "t2", role: "TEACHER" },
        enrollmentStatus: null,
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
        courseTeacherId: "t1",
        user: { id: "t1", role: "TEACHER" },
        enrollmentStatus: null,
      }),
    ).toBe(true);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/file-access.test.ts`
Expected: FAIL because `@/lib/file-access` does not exist.

- [ ] **Step 3: Implement `src/lib/file-access.ts`, file endpoints, profile endpoints, `src/lib/bootstrap.ts`, and `prisma/seed.ts`**

- `/api/files/lessons/[lessonId]/pdf`: check `canDownloadLessonPdf`, stream file via `resolveSafeUploadPath('pdfs', lesson.pdfPath)` with `Content-Type: application/pdf`, `Content-Disposition: attachment; filename="..."`, `X-Content-Type-Options: nosniff`.
- `/api/files/media/[bucket]/[filename]`: restrict `bucket` to `'avatars' | 'thumbnails'`, validate path via `resolveSafeUploadPath`, stream image with cache header.
- `/api/profile` (`GET`, `PATCH`) & `/api/profile/avatar` (`POST`): update `name`, optional `password` change (verify current password if already set), `teacherTitle`/`teacherBio` when `TEACHER` or `ADMIN`, and replace avatar safely deleting old file.
- `/api/health`: returns `{ ok: true, db: 'up' }` after `prisma.$queryRaw` `SELECT 1`.
- `bootstrap.ts` & `prisma/seed.mjs`: idempotently creates `SiteSetting`, categories (`SD`, `SMP`, `SMA`, `Kuliah`), initial `ADMIN` (`admin@belajaryuk.local` / env `SEED_ADMIN_PASSWORD` or `Admin123!`), 2 Teachers (`Kak Raka`, `Ms. Dina`), 1 demo Student (`siswa@belajaryuk.local` / `Siswa123!`), 3 published sample courses (1 free `SD` course, 2 paid `SMA` & `Kuliah` courses) complete with chapters, Preview Gratis lessons, video lessons for 15s preview, generated valid sample PDFs in `uploads_data/pdfs`, and a 5-question quiz with explanations. `prisma/seed.mjs` uses pure Node ESM (`@prisma/client` + `bcryptjs`) so it runs inside the production Docker image without `tsx`.

- [ ] **Step 4: Run tests and typecheck to verify pass**

Run: `npx vitest run tests/file-access.test.ts; npm run typecheck`
Expected: PASS and exit code 0.

- [ ] **Step 5: Commit**

```bash
git add src/lib/file-access.ts src/lib/bootstrap.ts prisma/seed.mjs src/app/api/files src/app/api/profile src/app/api/health tests/file-access.test.ts
git commit -m "feat: add protected PDF/media delivery, profile APIs, and idempotent seed"
```

---

### Task 5: Public Catalog, Class Syllabus, Teacher Profiles & Shared Navigation UI (Gaya Visual A)

**Files:**
- Create: `src/lib/catalog.ts`
- Create: `src/components/Navbar.tsx`, `src/components/Footer.tsx`, `src/components/CourseCard.tsx`, `src/components/EnrollActionButton.tsx`
- Create: `src/app/layout.tsx`, `src/app/globals.css`, `src/app/page.tsx`, `src/app/kelas/page.tsx`, `src/app/kelas/[slug]/page.tsx`, `src/app/pengajar/[id]/page.tsx`, `src/app/pengajar-kami/page.tsx`
- Test: `tests/catalog.test.ts`

**Interfaces:**
- Consumes: `prisma` (`@/lib/db`), `getCurrentUser`, `getDashboardPathForRole` (`@/lib/auth`), `DEFAULT_BRAND_NAME` (`@/lib/constants`)
- Produces:
  - `src/lib/catalog.ts`: `buildCatalogWhere(filters: { q?: string; categorySlug?: string; priceType?: 'all' | 'free' | 'paid' | 'preview' })`, `formatRupiah(price: number): string`, `getSiteSettings()`, `getPublishedCatalog(...)`, `getPublishedCourseDetail(slug: string, userId?: string | null)`, `getPublicTeacherProfile(teacherId: string)`

- [ ] **Step 1: Write failing tests for catalog filter builder and IDR formatting**

```ts
// tests/catalog.test.ts
import { describe, expect, it } from "vitest";
import { buildCatalogWhere, formatRupiah } from "@/lib/catalog";

describe("catalog helpers", () => {
  it("formats free vs paid prices in IDR", () => {
    expect(formatRupiah(0)).toBe("Gratis");
    expect(formatRupiah(149000)).toContain("149.000");
  });

  it("builds Prisma where filters for published courses, search query, category, and preview-only", () => {
    const where = buildCatalogWhere({ q: "aljabar", categorySlug: "sma", priceType: "preview" });
    expect(where.status).toBe("PUBLISHED");
    expect(where.category).toEqual({ slug: "sma" });
    expect(where.chapters).toBeDefined();
    expect(where.OR).toBeDefined();
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/catalog.test.ts`
Expected: FAIL because `@/lib/catalog` does not exist.

- [ ] **Step 3: Implement `src/lib/catalog.ts`, Gaya A root layout/theme, shared Navbar/Footer/Cards, and public pages**

- `Navbar`: Brand name from `SiteSetting`, links (`Beranda`, `Kelas`, `Pengajar`), dynamic right slot: Guest (`Masuk`, `Daftar`) vs Logged-in (`Dashboard` linking to `/belajar` / `/pengajar` / `/admin` + avatar/logout), mobile menu drawer.
- `/` (`page.tsx`): Ruangguru-style bright sky/cerulean hero banner with live search form redirecting to `/kelas?q=...`, category chips (`Semua`, `SD`, `SMP`, `SMA`, `Kuliah`, `Ada Preview Gratis`), featured published course cards (`CourseCard` showing thumbnail, category badge, Preview/Gratis badge, teacher name, chapter count, formatted price), and featured teachers strip.
- `/kelas` (`page.tsx`): Search input + category filter + price/preview filter (`Semua`, `Gratis`, `Berbayar`, `Ada Preview Gratis`) with clean empty state.
- `/kelas/[slug]` (`page.tsx`): Course banner, description, clickable teacher profile card -> `/pengajar/[id]`, chapter-by-chapter syllabus showing icons (`Video`, `Bacaan`, `PDF`, `Kuis`) and clear badges (**Preview Gratis** linkable straight to `/belajar/[slug]?lesson=...`, **Cuplikan 15d** linkable for paid video lessons, **Terkunci 🔒**, or **Terbuka 🔓** when enrolled `ACTIVE`), and `EnrollActionButton` CTA (*Daftar Gratis* / *Buka Akses / Unlock Kelas via WhatsApp* / *Lanjut Belajar* / *Menunggu Unlock Admin* / *Akses Dikunci Admin*).
- `/pengajar-kami` & `/pengajar/[id]`: Public directory of teachers and individual teacher profile with their published courses.

- [ ] **Step 4: Run tests and typecheck to verify pass**

Run: `npx vitest run tests/catalog.test.ts; npm run typecheck`
Expected: PASS and exit code 0.

- [ ] **Step 5: Commit**

```bash
git add src/lib/catalog.ts src/components/Navbar.tsx src/components/Footer.tsx src/components/CourseCard.tsx src/components/EnrollActionButton.tsx src/app/layout.tsx src/app/globals.css src/app/page.tsx src/app/kelas src/app/pengajar-kami src/app/pengajar/\[id\] tests/catalog.test.ts
git commit -m "feat: add Ruangguru-style public home, catalog, syllabus, and teacher profile pages"
```

---

### Task 6: Enrollment / Paid Unlock Request Flow & Student Dashboard (`/belajar`, `/profil`)

**Files:**
- Create: `src/lib/enrollment.ts`
- Create: `src/app/api/enrollments/route.ts`
- Create: `src/app/(student)/belajar/page.tsx`, `src/app/(student)/profil/page.tsx`, `src/components/ProfileForm.tsx`
- Test: `tests/enrollment.test.ts`

**Interfaces:**
- Consumes: `prisma` (`@/lib/db`), `requireUser` (`@/lib/auth`), `calculateCourseProgress` (`@/lib/learning`), `getSiteSettings` (`@/lib/catalog`)
- Produces:
  - `src/lib/enrollment.ts`: `buildWhatsappCheckoutUrl(whatsappNumber: string, params: { studentName: string; studentEmail: string; courseTitle: string; price: number }): string`, `decideEnrollmentTransition(price: number, existingStatus: EnrollmentStatus | null): { allowed: true; nextStatus: 'ACTIVE' | 'PENDING' } | { allowed: false; reason: 'REVOKED' | 'ALREADY_ACTIVE' }`, `requestCourseEnrollment(userId: string, courseId: string)`

- [ ] **Step 1: Write failing tests for free/paid enrollment & `REJECTED` vs `REVOKED` transitions**

```ts
// tests/enrollment.test.ts
import { describe, expect, it } from "vitest";
import { buildWhatsappCheckoutUrl, decideEnrollmentTransition } from "@/lib/enrollment";

describe("enrollment state machine", () => {
  it("auto-activates free courses and creates PENDING for paid courses", () => {
    expect(decideEnrollmentTransition(0, null)).toEqual({ allowed: true, nextStatus: "ACTIVE" });
    expect(decideEnrollmentTransition(150000, null)).toEqual({ allowed: true, nextStatus: "PENDING" });
  });

  it("allows REJECTED students to re-submit to PENDING but blocks REVOKED students", () => {
    expect(decideEnrollmentTransition(150000, "REJECTED")).toEqual({ allowed: true, nextStatus: "PENDING" });
    expect(decideEnrollmentTransition(150000, "REVOKED")).toEqual({ allowed: false, reason: "REVOKED" });
    expect(decideEnrollmentTransition(150000, "ACTIVE")).toEqual({ allowed: false, reason: "ALREADY_ACTIVE" });
  });

  it("formats WhatsApp confirmation URL cleanly", () => {
    const url = buildWhatsappCheckoutUrl("0812-3456-789", {
      studentName: "Budi",
      studentEmail: "budi@mail.com",
      courseTitle: "Aljabar SMA",
      price: 149000,
    });
    expect(url).toMatch(/^https:\/\/wa\.me\/628123456789\?text=/);
    expect(decodeURIComponent(url)).toContain("Aljabar SMA");
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/enrollment.test.ts`
Expected: FAIL because `@/lib/enrollment` does not exist.

- [ ] **Step 3: Implement `src/lib/enrollment.ts`, `POST /api/enrollments`, and `/belajar` + `/profil` pages**

- `POST /api/enrollments`: requires `STUDENT` (or authenticated user), validates `{ courseId }` via Zod, ensures course is `PUBLISHED`, applies `decideEnrollmentTransition`, upserts `Enrollment` (clearing old `approvedAt` if re-submitting `REJECTED -> PENDING`), returns `{ status, whatsappUrl }` (with HTTP `403` when `REVOKED`).
- `/belajar`: protected for logged-in user (redirects Teacher/Admin only if they want or allows them with banner, primary experience for `STUDENT`): displays summary stats, **Kelas Aktif (Terbuka 🔓)** with progress bars + *Lanjut Belajar* CTA, **Menunggu Unlock / Perlu Konfirmasi** cards (`PENDING` with button to re-open WhatsApp chat, `REJECTED` with button to re-submit unlock, `REVOKED` locked notice).
- `/profil`: `ProfileForm` to update display name, upload avatar photo (`<= 2MB`), and change password.

- [ ] **Step 4: Run tests and typecheck to verify pass**

Run: `npx vitest run tests/enrollment.test.ts; npm run typecheck`
Expected: PASS and exit code 0.

- [ ] **Step 5: Commit**

```bash
git add src/lib/enrollment.ts src/app/api/enrollments src/app/\(student\) src/components/ProfileForm.tsx tests/enrollment.test.ts
git commit -m "feat: implement paid unlock request flow, student dashboard, and profile editor"
```

---

### Task 7: Classroom Player (`/belajar/[slug]`), 15s YouTube Preview Guard, Progress Toggle & Interactive Quiz

**Files:**
- Create: `src/lib/classroom.ts`
- Create: `src/app/api/lessons/[lessonId]/progress/route.ts`, `src/app/api/lessons/[lessonId]/quiz/route.ts`
- Create: `src/app/(student)/belajar/[slug]/page.tsx`, `src/components/ClassroomShell.tsx`, `src/components/YoutubePreviewPlayer.tsx`, `src/components/QuizRunner.tsx`
- Test: `tests/classroom.test.ts`

**Interfaces:**
- Consumes: `prisma` (`@/lib/db`), `extractYoutubeVideoId` (`@/lib/youtube`), `gradeQuizSubmission`, `calculateCourseProgress` (`@/lib/learning`), `renderSafeLessonHtml` (`@/lib/sanitize`), `PREVIEW_VIDEO_SECONDS` (`@/lib/constants`)
- Produces:
  - `src/lib/classroom.ts`: `type LessonAccessMode = 'FULL' | 'VIDEO_TEASER' | 'LOCKED'`, `resolveLessonViewForUser(...)`, `getClassroomData(slug: string, user: SessionUser | null, requestedLessonId?: string)`

- [ ] **Step 1: Write failing tests for classroom access modes (`FULL` vs `VIDEO_TEASER` vs `LOCKED`)**

```ts
// tests/classroom.test.ts
import { describe, expect, it } from "vitest";
import { resolveLessonViewForUser } from "@/lib/classroom";

const paidVideoLesson = {
  id: "l1",
  title: "Persamaan Kuadrat",
  type: "MATERIAL" as const,
  isPreview: false,
  youtubeUrl: "https://youtu.be/dQw4w9WgXcQ",
  contentText: "Materi rahasia lengkap",
  pdfPath: "secret.pdf",
  pdfOriginalName: "modul.pdf",
  questions: [],
};

describe("resolveLessonViewForUser", () => {
  it("gives VIDEO_TEASER (15s) without contentText or pdfUrl for unpaid paid-course video lessons", () => {
    const view = resolveLessonViewForUser({
      lesson: paidVideoLesson,
      coursePrice: 150000,
      courseTeacherId: "t1",
      user: { id: "s1", role: "STUDENT" },
      enrollmentStatus: "PENDING",
    });
    expect(view.accessMode).toBe("VIDEO_TEASER");
    expect(view.youtubeVideoId).toBe("dQw4w9WgXcQ");
    expect(view.previewLimitSeconds).toBe(15);
    expect(view.contentHtml).toBeNull();
    expect(view.pdfDownloadUrl).toBeNull();
  });

  it("locks QUIZ lessons completely for guests and un-unlocked students", () => {
    const view = resolveLessonViewForUser({
      lesson: { ...paidVideoLesson, type: "QUIZ", isPreview: true, youtubeUrl: null },
      coursePrice: 150000,
      courseTeacherId: "t1",
      user: { id: "s1", role: "STUDENT" },
      enrollmentStatus: null,
    });
    expect(view.accessMode).toBe("LOCKED");
    expect(view.quizQuestions).toEqual([]);
  });

  it("unlocks FULL material and quiz when enrollment is ACTIVE or user is ADMIN/owning TEACHER", () => {
    const view = resolveLessonViewForUser({
      lesson: paidVideoLesson,
      coursePrice: 150000,
      courseTeacherId: "t1",
      user: { id: "s1", role: "STUDENT" },
      enrollmentStatus: "ACTIVE",
    });
    expect(view.accessMode).toBe("FULL");
    expect(view.previewLimitSeconds).toBeNull();
    expect(view.contentHtml).toContain("Materi rahasia lengkap");
    expect(view.pdfDownloadUrl).toBe("/api/files/lessons/l1/pdf");
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/classroom.test.ts`
Expected: FAIL because `@/lib/classroom` does not exist.

- [ ] **Step 3: Implement `src/lib/classroom.ts`, progress/quiz API routes, and Classroom UI components**

- `POST /api/lessons/[lessonId]/progress`: requires logged-in user with `ACTIVE` enrollment (or Admin/owning Teacher testing? Restrict persistence cleanly to enrolled `ACTIVE` user; reject un-enrolled with `403`); toggles `LessonProgress` (`completed: boolean`) and returns updated `progressPercent`.
- `POST /api/lessons/[lessonId]/quiz`: requires `ACTIVE` enrollment on that course (`403` otherwise) and `lesson.type === 'QUIZ'`; grades server-side with `gradeQuizSubmission`, persists `QuizAttempt` + upserts `LessonProgress` in transaction, returns `{ score, correctCount, totalQuestions, results, bestScore, progressPercent }`.
- `ClassroomShell` (Layout A):
  - Desktop: 70% left main learning pane + 30% collapsible right syllabus sidebar showing progress bar + checkmark states + lock/preview badges.
  - Mobile: sticky 16:9 player + **Materi | Daftar Bab** tabs.
- `YoutubePreviewPlayer`: mounts YouTube IFrame Player API (`https://www.youtube.com/iframe_api` on `youtube-nocookie.com`). When `previewLimitSeconds === 15`, hides native seek/fullscreen controls (`controls: 0`, `disablekb: 1`), places a transparent shield over top YouTube title/share bar, displays a live countdown badge (`Preview 15 detik`), checks `player.getCurrentTime()` every 250ms, and at `>= 15` stops playback and shows the lock overlay with *"Preview 15 detik selesai — Buka Akses Kelas via WhatsApp"* + *"Putar Ulang Preview 15d"* button.
- `QuizRunner`: interactive numbered MCQ cards, submit button, immediate score summary + per-question green/red explanation breakdown + *Ulangi Kuis* button + best/last score history.

- [ ] **Step 4: Run tests and typecheck to verify pass**

Run: `npx vitest run tests/classroom.test.ts; npm run typecheck`
Expected: PASS and exit code 0.

- [ ] **Step 5: Commit**

```bash
git add src/lib/classroom.ts src/app/api/lessons src/app/\(student\)/belajar/\[slug\] src/components/ClassroomShell.tsx src/components/YoutubePreviewPlayer.tsx src/components/QuizRunner.tsx tests/classroom.test.ts
git commit -m "feat: add Classroom Player with 15s YouTube teaser guard, progress bar, and interactive quiz"
```

---

### Task 8: Teacher Dashboard (`/pengajar`) — Own Courses, Chapters, Materials, PDF Uploads & Quizzes

**Files:**
- Create: `src/lib/teacher-service.ts`
- Create: `src/app/api/teacher/courses/route.ts`, `src/app/api/teacher/courses/[courseId]/route.ts`, `src/app/api/teacher/courses/[courseId]/chapters/route.ts`, `src/app/api/teacher/chapters/[chapterId]/route.ts`, `src/app/api/teacher/chapters/[chapterId]/lessons/route.ts`, `src/app/api/teacher/lessons/[lessonId]/route.ts`
- Create: `src/components/DashboardSidebar.tsx`, `src/components/CurriculumEditor.tsx`, `src/app/(teacher)/pengajar/layout.tsx`, `src/app/(teacher)/pengajar/page.tsx`, `src/app/(teacher)/pengajar/kelas/baru/page.tsx`, `src/app/(teacher)/pengajar/kelas/[courseId]/page.tsx`, `src/app/(teacher)/pengajar/profil/page.tsx`
- Test: `tests/teacher-service.test.ts`

**Interfaces:**
- Consumes: `prisma` (`@/lib/db`), `requireUser` (`@/lib/auth`), `saveUploadFile`/`deleteUploadFile` (`@/lib/storage`), `extractYoutubeVideoId` (`@/lib/youtube`)
- Produces:
  - `src/lib/teacher-service.ts`: `assertCourseManagerAccess(courseTeacherId: string, actor: { id: string; role: Role }): boolean`, `TeacherCourseSchema`, `LessonInputSchema` (enforcing `isPreview = false` when `type === 'QUIZ'`), `listTeacherDashboardCourses(teacherId: string)`, `getTeacherCourseEditorData(courseId: string, actor)` (including `enrolledStudents: Array<{ id: string; name: string; email: string; progressPercent: number; approvedAt: string | null }>`), `deleteCourseAndCleanupUploads(...)`

- [ ] **Step 1: Write failing tests for Teacher ownership boundary and Quiz `isPreview` enforcement**

```ts
// tests/teacher-service.test.ts
import { describe, expect, it } from "vitest";
import { assertCourseManagerAccess, normalizeLessonInput } from "@/lib/teacher-service";

describe("teacher authorization and lesson validation", () => {
  it("allows teacher only on own courses, blocks cross-teacher access, allows admin supervision", () => {
    expect(assertCourseManagerAccess("t1", { id: "t1", role: "TEACHER" })).toBe(true);
    expect(assertCourseManagerAccess("t1", { id: "t2", role: "TEACHER" })).toBe(false);
    expect(assertCourseManagerAccess("t1", { id: "s1", role: "STUDENT" })).toBe(false);
    expect(assertCourseManagerAccess("t1", { id: "a1", role: "ADMIN" })).toBe(true);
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
    if (quiz.ok) expect(quiz.data.isPreview).toBe(false);

    const badVideo = normalizeLessonInput({
      title: "Video",
      type: "MATERIAL",
      isPreview: true,
      youtubeUrl: "https://notyoutube.com/watch?v=dQw4w9WgXcQ",
    });
    expect(badVideo.ok).toBe(false);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/teacher-service.test.ts`
Expected: FAIL because `@/lib/teacher-service` does not exist.

- [ ] **Step 3: Implement `src/lib/teacher-service.ts`, Teacher API routes, `DashboardSidebar`, `CurriculumEditor`, and `/pengajar` pages**

- `DashboardSidebar` (Layout A): responsive left sidebar on desktop (`lg:w-64`) + mobile hamburger drawer, reusable by both `/pengajar` and `/admin` with role badge and link back to public catalog.
- Teacher APIs: every route resolves the owning course (from `courseId`, `chapterId`, or `lessonId`), verifies `assertCourseManagerAccess` (returns `403` otherwise), handles multipart thumbnail (`<= 3MB`) and PDF (`<= 15MB`) uploads via `saveUploadFile`, and deletes replaced/removed uploaded files from disk.
- `/pengajar`: Dashboard overview showing Teacher's course count, active student count across own classes, and cards/table of own courses + link to `/pengajar/kelas/baru` and per-course editor + read-only enrolled student progress list.
- `/pengajar/kelas/[courseId]`: Course info tab (title, category `SD/SMP/SMA/Kuliah`, price `0` or IDR, `DRAFT`/`PUBLISHED`, thumbnail upload, delete button with confirmation dialog displaying active student count) + `CurriculumEditor` tab (add/reorder/delete chapters, add/edit/delete `MATERIAL` with live YouTube preview + text + PDF upload + `Preview Gratis` checkbox, or `QUIZ` with dynamic 4-option question editor + explanation).
- `/pengajar/profil`: Public teacher profile editor (name, avatar, `teacherTitle`, `teacherBio`).

- [ ] **Step 4: Run tests and typecheck to verify pass**

Run: `npx vitest run tests/teacher-service.test.ts; npm run typecheck`
Expected: PASS and exit code 0.

- [ ] **Step 5: Commit**

```bash
git add src/lib/teacher-service.ts src/app/api/teacher src/components/DashboardSidebar.tsx src/components/CurriculumEditor.tsx src/app/\(teacher\) tests/teacher-service.test.ts
git commit -m "feat: add Teacher Dashboard with own-course CRUD, chapter/lesson/PDF manager, and quiz builder"
```

---

### Task 9: Admin Dashboard (`/admin`) — 1-Click Unlock/Lock, Course Supervision, Categories, Users & Site Settings

**Files:**
- Create: `src/lib/admin-service.ts`
- Create: `src/app/api/admin/enrollments/route.ts`, `src/app/api/admin/enrollments/[enrollmentId]/route.ts`, `src/app/api/admin/courses/route.ts`, `src/app/api/admin/courses/[courseId]/route.ts`, `src/app/api/admin/categories/route.ts`, `src/app/api/admin/categories/[categoryId]/route.ts`, `src/app/api/admin/users/route.ts`, `src/app/api/admin/users/[userId]/route.ts`, `src/app/api/admin/settings/route.ts`
- Create: `src/app/(admin)/admin/layout.tsx`, `src/app/(admin)/admin/page.tsx`, `src/app/(admin)/admin/kelas/page.tsx`, `src/app/(admin)/admin/kelas/[courseId]/page.tsx`, `src/app/(admin)/admin/kategori/page.tsx`, `src/app/(admin)/admin/pengguna/page.tsx`, `src/app/(admin)/admin/pengaturan/page.tsx`
- Test: `tests/admin-service.test.ts`

**Interfaces:**
- Consumes: `prisma` (`@/lib/db`), `requireUser`, `hashPassword` (`@/lib/auth`), `CurriculumEditor` (`@/components/CurriculumEditor`), `DashboardSidebar` (`@/components/DashboardSidebar`)
- Produces:
  - `src/lib/admin-service.ts`: `validateCategoryDeletion(courseCount: number)`, `applyAdminEnrollmentAction(action: 'UNLOCK' | 'REJECT' | 'LOCK')`, `manualUnlockEnrollment(studentEmail: string, courseId: string, adminId: string)`, `getAdminOverviewData(...)`, `updateSiteSettings(...)`

- [ ] **Step 1: Write failing tests for Admin enrollment unlock/lock mapping and category deletion guard**

```ts
// tests/admin-service.test.ts
import { describe, expect, it } from "vitest";
import { mapAdminEnrollmentAction, validateCategoryDeletion } from "@/lib/admin-service";

describe("admin service rules", () => {
  it("maps Admin unlock/reject/lock actions to exact EnrollmentStatus", () => {
    expect(mapAdminEnrollmentAction("UNLOCK")).toBe("ACTIVE");
    expect(mapAdminEnrollmentAction("REJECT")).toBe("REJECTED");
    expect(mapAdminEnrollmentAction("LOCK")).toBe("REVOKED");
  });

  it("blocks deleting a category that still has courses", () => {
    expect(validateCategoryDeletion(2)).toEqual({
      ok: false,
      error: "Kategori tidak bisa dihapus karena masih digunakan oleh 2 kelas.",
    });
    expect(validateCategoryDeletion(0)).toEqual({ ok: true });
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/admin-service.test.ts`
Expected: FAIL because `@/lib/admin-service` does not exist.

- [ ] **Step 3: Implement `src/lib/admin-service.ts`, Admin API routes, and `/admin` pages**

- Every `/api/admin/*` route and `/admin` layout strictly calls `requireUser(['ADMIN'])` (`403` / redirect otherwise).
- `/admin`: Summary stats (`Menunggu Unlock`, `Siswa Aktif`, `Total Kelas`, `Total Pengajar`) + **Unlock Akses Kelas** table sorted `PENDING` first with search, status tabs (`Semua`, `PENDING`, `ACTIVE`, `REJECTED`, `REVOKED`), 1-click **Unlock Akses**, **Tolak**, **Kunci Kembali** buttons, and **Unlock Manual** form (student email + course dropdown).
- `/admin/kelas` & `/admin/kelas/[courseId]`: Course supervision table across all teachers (search, filter status/category), create new course (selecting any `teacherId`), edit/reassign teacher/toggle `DRAFT`/`PUBLISHED`/delete any course, plus `/admin/kelas/[courseId]` rendering the shared `CurriculumEditor` (using `/api/teacher/*` endpoints where `assertCourseManagerAccess` grants `ADMIN` full supervisory access).
- `/admin/kategori`: CRUD categories (`SD`, `SMP`, `SMA`, `Kuliah`, + custom), enforcing `validateCategoryDeletion`.
- `/admin/pengguna`: List users with search/role filter, create new Teacher account, switch `STUDENT <-> TEACHER` role, toggle `isActive`, and emergency password reset modal.
- `/admin/pengaturan`: Form to update `brandName`, `brandTagline`, and `whatsappNumber` cleanly.

- [ ] **Step 4: Run tests and typecheck to verify pass**

Run: `npx vitest run tests/admin-service.test.ts; npm run typecheck`
Expected: PASS and exit code 0.

- [ ] **Step 5: Commit**

```bash
git add src/lib/admin-service.ts src/app/api/admin src/app/\(admin\) tests/admin-service.test.ts
git commit -m "feat: add Admin Dashboard for 1-click unlock, course supervision, categories, users, and settings"
```

---

### Task 10: End-to-End Verification, Build Smoke Check & Final Polish

**Files:**
- Modify: `src/app/globals.css`, `HOMELAB-DEPLOY.md`, `docker-entrypoint.sh` (if any build adjustments arise)
- Create: `tests/integration-flows.test.ts`

**Interfaces:**
- Consumes: all domain services (`auth`, `catalog`, `enrollment`, `classroom`, `file-access`, `teacher-service`, `admin-service`, `learning`)
- Produces: verified production Next.js standalone build + passing test suite + verified Docker assets.

- [ ] **Step 1: Write end-to-end service integration test exercising full lifecycle across all 4 roles**

```ts
// tests/integration-flows.test.ts
import { describe, expect, it } from "vitest";
import { canDownloadLessonPdf } from "@/lib/file-access";
import { resolveLessonViewForUser } from "@/lib/classroom";
import { decideEnrollmentTransition } from "@/lib/enrollment";
import { mapAdminEnrollmentAction } from "@/lib/admin-service";
import { calculateCourseProgress, gradeQuizSubmission } from "@/lib/learning";

describe("end-to-end paid course lock -> WA request -> admin unlock -> quiz & progress flow", () => {
  it("transitions cleanly from locked teaser to unlocked full study and graded quiz", () => {
    // 1. Un-enrolled student gets 15s teaser only, PDF blocked
    const before = decideEnrollmentTransition(199000, null);
    expect(before).toEqual({ allowed: true, nextStatus: "PENDING" });
    expect(
      canDownloadLessonPdf({
        lessonType: "MATERIAL",
        isPreview: false,
        courseTeacherId: "t1",
        user: { id: "s1", role: "STUDENT" },
        enrollmentStatus: "PENDING",
      }),
    ).toBe(false);

    // 2. Admin clicks Unlock Akses
    const unlockedStatus = mapAdminEnrollmentAction("UNLOCK");
    expect(unlockedStatus).toBe("ACTIVE");

    // 3. Student now accesses full video/text/PDF and completes quiz
    const lessonView = resolveLessonViewForUser({
      lesson: {
        id: "l1",
        title: "Materi 1",
        type: "MATERIAL",
        isPreview: false,
        youtubeUrl: "https://youtu.be/dQw4w9WgXcQ",
        contentText: "Isi lengkap",
        pdfPath: "a.pdf",
        pdfOriginalName: "a.pdf",
        questions: [],
      },
      coursePrice: 199000,
      courseTeacherId: "t1",
      user: { id: "s1", role: "STUDENT" },
      enrollmentStatus: unlockedStatus,
    });
    expect(lessonView.accessMode).toBe("FULL");
    expect(lessonView.pdfDownloadUrl).toBe("/api/files/lessons/l1/pdf");

    const quiz = gradeQuizSubmission(
      [{ id: "q1", correctIndex: 2, explanation: "Pembahasan C" }],
      { q1: 2 },
    );
    expect(quiz.score).toBe(100);
    expect(calculateCourseProgress(2, 2)).toBe(100);
  });
});
```

- [ ] **Step 2: Run full test suite, typecheck, and Next.js production build**

Run: `npx vitest run; npm run typecheck; npm run build`
Expected:
- All Vitest suites PASS (`0` failed)
- `tsc --noEmit` exits `0`
- `next build` exits `0` and generates `.next/standalone`

- [ ] **Step 3: Review `HOMELAB-DEPLOY.md` and `.env.example` against final variables**

Confirm every environment variable read by `src/` (`DATABASE_URL`, `AUTH_SECRET`, `APP_URL`, `UPLOAD_ROOT`, `SEED_ADMIN_EMAIL`, `SEED_ADMIN_PASSWORD`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM`) is documented in `.env.example` and `HOMELAB-DEPLOY.md`.

- [ ] **Step 4: Final commit**

```bash
git add -A
git commit -m "chore: verify full test suite, production build, and homelab deployment docs"
```

---

## Plan Self-Review Summary

- **Spec coverage:** Public Home/Catalog/Syllabus/Teacher Profile (Task 5), Email/Password + Google OAuth + Forgot Password (Task 3), Profile + Avatar Upload (Task 4 & 6), Paid Lock/Unlock via WhatsApp + 1-Click/Manual Admin Unlock + Free Auto-Enroll (Task 6 & 9), Classroom Layout A + 15s YouTube Preview + Protected PDF + Progress Bar + Retakeable Quiz with Explanations (Task 2, 4, 7), Separate Teacher Dashboard for own SD-Kuliah courses/chapters/lessons/quizzes (Task 8), Separate Admin Dashboard for oversight/unlock/categories/users/settings (Task 9), Homelab Docker Compose + Seed (Task 1 & 4 & 10).
- **Review Focus coverage:** All 5 edge failure modes have dedicated passing tests pinned inside Tasks 2, 3, 4, 6, 7, and 8.
- **Type consistency:** `Role`, `CourseStatus`, `LessonType`, `EnrollmentStatus`, `SessionUser`, `UploadBucket`, `LessonAccessMode`, `calculateCourseProgress`, `gradeQuizSubmission`, `canDownloadLessonPdf`, and `resolveLessonViewForUser` use identical names and signatures across all tasks.
