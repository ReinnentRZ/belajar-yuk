import { DEFAULT_BRAND_NAME } from "@/lib/constants";
import { prisma } from "@/lib/db";

/**
 * Loads the configured brand name for auth pages, falling back safely to
 * `DEFAULT_BRAND_NAME` if the database or `SiteSetting` row is not ready yet.
 */
export async function getAuthBrandName(): Promise<string> {
  try {
    const setting = await prisma.siteSetting.findUnique({
      where: { id: "default" },
      select: { brandName: true },
    });
    return setting?.brandName?.trim() || DEFAULT_BRAND_NAME;
  } catch {
    return DEFAULT_BRAND_NAME;
  }
}
