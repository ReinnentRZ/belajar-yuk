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
