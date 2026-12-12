import { getCurrentUser, getDashboardPathForRole, type SessionUser } from "@/lib/auth";
import { getMediaUrl, getSiteSettings } from "@/lib/catalog";
import { NavbarClient } from "./NavbarClient";

interface NavbarProps {
  brandName?: string;
  user?: SessionUser | null;
  activePath?: "/" | "/kelas" | "/pengajar-kami";
}

export async function Navbar({
  brandName,
  user,
  activePath,
}: NavbarProps = {}) {
  const [resolvedBrandName, resolvedUser] = await Promise.all([
    brandName !== undefined
      ? Promise.resolve(brandName)
      : getSiteSettings().then((settings) => settings.brandName),
    user !== undefined ? Promise.resolve(user) : getCurrentUser(),
  ]);

  const navUser = resolvedUser
    ? {
        name: resolvedUser.name,
        role: resolvedUser.role,
        avatarUrl: getMediaUrl("avatars", resolvedUser.avatarPath),
        dashboardPath: getDashboardPathForRole(resolvedUser.role),
      }
    : null;

  return (
    <NavbarClient
      brandName={resolvedBrandName}
      user={navUser}
      activePath={activePath}
    />
  );
}
