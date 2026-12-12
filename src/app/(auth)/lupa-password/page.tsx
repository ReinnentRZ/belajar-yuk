import { redirect } from "next/navigation";
import { getCurrentUser, getDashboardPathForRole } from "@/lib/auth";
import { AuthShell } from "../_components/AuthShell";
import { getAuthBrandName } from "../_components/auth-brand";
import { LupaPasswordForm } from "./LupaPasswordForm";

export const dynamic = "force-dynamic";

export default async function LupaPasswordPage() {
  const user = await getCurrentUser();
  if (user) {
    redirect(getDashboardPathForRole(user.role));
  }

  const brandName = await getAuthBrandName();

  return (
    <AuthShell
      brandName={brandName}
      title="Lupa Password"
      subtitle="Masukkan email Anda untuk menerima tautan pengaturan ulang password (berlaku 1 jam)."
    >
      <LupaPasswordForm />
    </AuthShell>
  );
}
