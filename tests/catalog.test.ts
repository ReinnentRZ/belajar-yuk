import { describe, expect, it, vi } from "vitest";
import {
  buildCatalogWhere,
  formatRupiah,
  getMediaUrl,
  getPublicTeacherProfile,
  getPublishedCourseDetail,
  getSiteSettings,
  getSyllabusLessonBadge,
} from "@/lib/catalog";
import {
  DEFAULT_BRAND_NAME,
  DEFAULT_BRAND_TAGLINE,
  DEFAULT_WHATSAPP_NUMBER,
} from "@/lib/constants";

describe("catalog helpers", () => {
  it("formats free vs paid prices in IDR", () => {
    expect(formatRupiah(0)).toBe("Gratis");
    expect(formatRupiah(-5000)).toBe("Gratis");
    expect(formatRupiah(149000)).toBe("Rp 149.000");
    expect(formatRupiah(149000)).toContain("149.000");
    expect(formatRupiah(2500000)).toBe("Rp 2.500.000");
  });

  it("builds Prisma where filters for published courses, search query, category, and preview-only", () => {
    const where = buildCatalogWhere({
      q: "aljabar",
      categorySlug: "sma",
      priceType: "preview",
    });
    expect(where.status).toBe("PUBLISHED");
    expect(where.category).toEqual({ slug: "sma" });
    expect(where.chapters).toEqual({
      some: {
        lessons: {
          some: {
            type: "MATERIAL",
            isPreview: true,
          },
        },
      },
    });
    expect(where.OR).toBeDefined();
    expect(Array.isArray(where.OR)).toBe(true);
  });

  it("handles free, paid, all, and blank filters cleanly in buildCatalogWhere", () => {
    const freeWhere = buildCatalogWhere({
      q: "   ",
      categorySlug: "all",
      priceType: "free",
    });
    expect(freeWhere).toEqual({ status: "PUBLISHED", price: 0 });

    const paidWhere = buildCatalogWhere({ priceType: "paid" });
    expect(paidWhere).toEqual({ status: "PUBLISHED", price: { gt: 0 } });
  });

  it("builds safe media URLs and returns null for empty or invalid filenames", () => {
    expect(getMediaUrl("avatars", null)).toBeNull();
    expect(getMediaUrl("avatars", undefined)).toBeNull();
    expect(getMediaUrl("thumbnails", "   ")).toBeNull();
    expect(getMediaUrl("thumbnails", "../secret.png")).toBeNull();
    expect(getMediaUrl("avatars", "nested/avatar.png")).toBeNull();
    expect(getMediaUrl("avatars", "uuid-avatar.jpg")).toBe(
      "/api/files/media/avatars/uuid-avatar.jpg",
    );
    expect(getMediaUrl("thumbnails", "uuid-thumb.webp")).toBe(
      "/api/files/media/thumbnails/uuid-thumb.webp",
    );
  });

  it("loads site settings and falls back gracefully when DB returns null or throws", async () => {
    const customSettings = await getSiteSettings({
      siteSetting: {
        findFirst: vi.fn().mockResolvedValue({
          brandName: "Akademi Nusantara",
          brandTagline: "Belajar Cepat",
          whatsappNumber: "628999888777",
        }),
      },
    } as never);
    expect(customSettings).toEqual({
      brandName: "Akademi Nusantara",
      brandTagline: "Belajar Cepat",
      whatsappNumber: "628999888777",
    });

    const nullFallback = await getSiteSettings({
      siteSetting: {
        findFirst: vi.fn().mockResolvedValue(null),
      },
    } as never);
    expect(nullFallback).toEqual({
      brandName: DEFAULT_BRAND_NAME,
      brandTagline: DEFAULT_BRAND_TAGLINE,
      whatsappNumber: DEFAULT_WHATSAPP_NUMBER,
    });

    const errorFallback = await getSiteSettings({
      siteSetting: {
        findFirst: vi.fn().mockRejectedValue(new Error("DB unreachable")),
      },
    } as never);
    expect(errorFallback).toEqual({
      brandName: DEFAULT_BRAND_NAME,
      brandTagline: DEFAULT_BRAND_TAGLINE,
      whatsappNumber: DEFAULT_WHATSAPP_NUMBER,
    });
  });

  it("resolves syllabus lesson badges according to enrollment, role access, pricing, preview, and video rules", () => {
    expect(
      getSyllabusLessonBadge({
        type: "QUIZ",
        isPreview: false,
        hasVideo: false,
        hasFullAccess: true,
        isPaid: true,
      }),
    ).toEqual({ label: "Terbuka", variant: "unlocked", clickable: true });

    expect(
      getSyllabusLessonBadge({
        type: "MATERIAL",
        isPreview: false,
        hasVideo: true,
        hasFullAccess: true,
        isPaid: false,
      }),
    ).toEqual({ label: "Terbuka", variant: "unlocked", clickable: true });

    expect(
      getSyllabusLessonBadge({
        type: "MATERIAL",
        isPreview: true,
        hasVideo: true,
        hasFullAccess: false,
        isPaid: false,
      }),
    ).toEqual({ label: "Preview Gratis", variant: "preview", clickable: true });

    expect(
      getSyllabusLessonBadge({
        type: "MATERIAL",
        isPreview: false,
        hasVideo: true,
        hasFullAccess: false,
        isPaid: true,
      }),
    ).toEqual({ label: "Cuplikan 15d", variant: "teaser", clickable: true });

    expect(
      getSyllabusLessonBadge({
        type: "MATERIAL",
        isPreview: false,
        hasVideo: true,
        hasFullAccess: false,
        isPaid: false,
      }),
    ).toEqual({ label: "Terkunci", variant: "locked", clickable: false });

    expect(
      getSyllabusLessonBadge({
        type: "MATERIAL",
        isPreview: false,
        hasVideo: false,
        hasFullAccess: false,
        isPaid: true,
      }),
    ).toEqual({ label: "Terkunci", variant: "locked", clickable: false });

    expect(
      getSyllabusLessonBadge({
        type: "QUIZ",
        isPreview: true,
        hasVideo: true,
        hasFullAccess: false,
        isPaid: true,
      }),
    ).toEqual({ label: "Terkunci", variant: "locked", clickable: false });
  });

  it("fetches published course detail without leaking contentText/pdfPath and resolves enrollment status", async () => {
    const findFirstCourse = vi.fn().mockResolvedValue({
      id: "c1",
      title: "Aljabar SMA",
      slug: "aljabar-sma",
      summary: "Ringkasan aljabar",
      description: "Deskripsi lengkap kelas",
      thumbnailPath: "thumb-1.jpg",
      price: 149000,
      status: "PUBLISHED",
      category: { id: "cat1", name: "SMA", slug: "sma" },
      teacher: {
        id: "t1",
        name: "Kak Raka",
        avatarPath: "raka.png",
        teacherTitle: "Pengajar Matematika",
        teacherBio: "Berpengalaman 7 tahun",
      },
      chapters: [
        {
          id: "ch1",
          title: "Bab 1",
          order: 1,
          lessons: [
            {
              id: "l1",
              title: "Pengantar",
              type: "MATERIAL",
              order: 1,
              isPreview: true,
              youtubeUrl: "https://youtu.be/M7lc1UVf-VE",
              contentText: "Rahasia isi teks",
              pdfPath: "secret.pdf",
              _count: { questions: 0 },
            },
            {
              id: "l2",
              title: "Kuis 1",
              type: "QUIZ",
              order: 2,
              isPreview: false,
              youtubeUrl: null,
              contentText: null,
              pdfPath: null,
              _count: { questions: 5 },
            },
          ],
        },
      ],
    });
    const findUniqueEnrollment = vi.fn().mockResolvedValue({
      status: "PENDING",
    });

    const detail = await getPublishedCourseDetail("aljabar-sma", "s1", {
      course: { findFirst: findFirstCourse },
      enrollment: { findUnique: findUniqueEnrollment },
    } as never);

    expect(findFirstCourse).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { slug: "aljabar-sma", status: "PUBLISHED" },
      }),
    );
    expect(findUniqueEnrollment).toHaveBeenCalledWith({
      where: { userId_courseId: { userId: "s1", courseId: "c1" } },
      select: { status: true },
    });
    expect(detail?.enrollmentStatus).toBe("PENDING");
    expect(detail?.thumbnailUrl).toBe("/api/files/media/thumbnails/thumb-1.jpg");
    expect(detail?.teacher.avatarUrl).toBe("/api/files/media/avatars/raka.png");
    const firstLesson = detail?.chapters[0]?.lessons[0] as unknown as Record<
      string,
      unknown
    >;
    expect(firstLesson).toEqual({
      id: "l1",
      title: "Pengantar",
      type: "MATERIAL",
      order: 1,
      isPreview: true,
      hasVideo: true,
      hasText: true,
      hasPdf: true,
      questionCount: 0,
    });
    expect("contentText" in firstLesson).toBe(false);
    expect("pdfPath" in firstLesson).toBe(false);
    expect("youtubeUrl" in firstLesson).toBe(false);
  });

  it("loads public teacher profile with only PUBLISHED courses", async () => {
    const findFirstUser = vi.fn().mockResolvedValue({
      id: "t1",
      name: "Kak Raka",
      avatarPath: "raka.png",
      teacherTitle: "Pengajar Matematika",
      teacherBio: "Mengajar dengan seru",
      taughtCourses: [
        {
          id: "c1",
          title: "Matematika SD",
          slug: "matematika-sd",
          summary: "Belajar pecahan",
          price: 0,
          thumbnailPath: null,
          createdAt: new Date("2026-12-12T00:00:00Z"),
          category: { id: "cat1", name: "SD", slug: "sd" },
          chapters: [
            {
              id: "ch1",
              lessons: [{ type: "MATERIAL", isPreview: true, youtubeUrl: null }],
            },
          ],
        },
      ],
    });

    const profile = await getPublicTeacherProfile("t1", {
      user: { findFirst: findFirstUser },
    } as never);

    expect(findFirstUser).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ id: "t1", isActive: true }),
      }),
    );
    expect(profile?.name).toBe("Kak Raka");
    expect(profile?.avatarUrl).toBe("/api/files/media/avatars/raka.png");
    expect(profile?.courses).toHaveLength(1);
    expect(profile?.courses[0]?.hasFreePreview).toBe(true);
  });
});
