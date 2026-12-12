import { redirect } from "next/navigation";
import { getCurrentUser, getDashboardPathForRole } from "@/lib/auth";
import { isGoogleOAuthConfigured } from "@/lib/oauth-google";
import { AuthShell } from "../_components/AuthShell";
import { getAuthBrandName } from "../_components/auth-brand";
import { DaftarForm } from "./DaftarForm";

export const dynamic = "force-dynamic";

export default async function DaftarPage() {
  const user = await getCurrentUser();
  if (user) {
    redirect(getDashboardPathForRole(user.role));
  }

  const brandName = await getAuthBrandName();

  return (
    <AuthShell
      brandName={brandName}
      title="Daftar Akun Siswa"
      subtitle="Mulai belajar materi SD, SMP, SMA, hingga Kuliah secara terarah."
    >
      <DaftarForm googleEnabled={isGoogleOAuthConfigured()} />
    </AuthShell>
  );
}
