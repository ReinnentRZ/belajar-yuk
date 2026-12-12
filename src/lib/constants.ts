export const DEFAULT_BRAND_NAME = "BelajarYuk";
export const DEFAULT_BRAND_TAGLINE =
  "Belajar dari SD hingga Kuliah Lebih Terarah";
export const DEFAULT_WHATSAPP_NUMBER = "6281234567890";

export const PREVIEW_VIDEO_SECONDS = 15;

export const UPLOAD_LIMITS = {
  avatar: 2 * 1024 * 1024,
  thumbnail: 3 * 1024 * 1024,
  pdf: 15 * 1024 * 1024,
} as const;

export const DEFAULT_CATEGORIES = [
  { name: "SD", slug: "sd", order: 1 },
  { name: "SMP", slug: "smp", order: 2 },
  { name: "SMA", slug: "sma", order: 3 },
  { name: "Kuliah", slug: "kuliah", order: 4 },
] as const;
