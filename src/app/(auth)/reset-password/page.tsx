import { redirect } from "next/navigation";
import { getCurrentUser, getDashboardPathForRole } from "@/lib/auth";
import { AuthShell } from "../_components/AuthShell";
import { getAuthBrandName } from "../_components/auth-brand";
import { ResetPasswordForm } from "./ResetPasswordForm";

export const dynamic = "force-dynamic";

interface ResetPasswordPageProps {
  searchParams: Promise<{ token?: string }>;
}

export default async function ResetPasswordPage({
  searchParams,
}: ResetPasswordPageProps) {
  const user = await getCurrentUser();
  if (user) {
    redirect(getDashboardPathForRole(user.role));
  }

  const [params, brandName] = await Promise.all([
    searchParams,
    getAuthBrandName(),
  ]);

  const token =
    typeof params.token === "string" && params.token.trim().length > 0
      ? params.token.trim()
      : null;

  return (
    <AuthShell
      brandName={brandName}
      title="Atur Ulang Password"
      subtitle="Buat password baru untuk mengamankan akun Anda."
    >
      <ResetPasswordForm token={token} />
    </AuthShell>
  );
}
