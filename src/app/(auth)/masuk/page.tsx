import { redirect } from "next/navigation";
import { getCurrentUser, getDashboardPathForRole } from "@/lib/auth";
import { isGoogleOAuthConfigured } from "@/lib/oauth-google";
import { AuthShell } from "../_components/AuthShell";
import { getAuthBrandName } from "../_components/auth-brand";
import { MasukForm } from "./MasukForm";

export const dynamic = "force-dynamic";

const OAUTH_ERROR_MESSAGES: Record<string, string> = {
  google_belum_aktif:
    "Login Google belum diaktifkan. Silakan masuk dengan email dan password.",
  google_dibatalkan: "Proses masuk dengan Google dibatalkan.",
  google_state_tidak_valid:
    "Sesi keamanan Google tidak valid atau kedaluwarsa. Silakan coba lagi.",
  google_email_belum_terverifikasi:
    "Email pada akun Google Anda belum terverifikasi.",
  google_gagal:
    "Gagal memproses login Google. Silakan coba lagi atau gunakan email/password.",
  akun_nonaktif:
    "Akun Anda sedang dinonaktifkan. Hubungi Admin untuk bantuan.",
};

interface MasukPageProps {
  searchParams: Promise<{ error?: string; reset?: string }>;
}

export default async function MasukPage({ searchParams }: MasukPageProps) {
  const user = await getCurrentUser();
  if (user) {
    redirect(getDashboardPathForRole(user.role));
  }

  const [params, brandName] = await Promise.all([
    searchParams,
    getAuthBrandName(),
  ]);

  const initialError = params.error
    ? OAUTH_ERROR_MESSAGES[params.error] ?? "Terjadi kendala saat masuk."
    : null;
  const initialSuccess =
    params.reset === "berhasil"
      ? "Password berhasil diperbarui. Silakan masuk dengan password baru Anda."
      : null;

  return (
    <AuthShell
      brandName={brandName}
      title="Masuk ke Akun"
      subtitle="Lanjutkan belajar atau kelola kelas Anda sesuai peran."
    >
      <MasukForm
        googleEnabled={isGoogleOAuthConfigured()}
        initialError={initialError}
        initialSuccess={initialSuccess}
      />
    </AuthShell>
  );
}
