import nodemailer from "nodemailer";
import { DEFAULT_BRAND_NAME } from "@/lib/constants";

export interface SendPasswordResetResult {
  sent: boolean;
  mode: "smtp" | "log";
}

function escapeHtmlAttribute(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll('"', "&quot;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}

/**
 * Sends a password reset email via configured SMTP, or falls back to
 * logging the reset URL cleanly on the server when `SMTP_HOST` is unset.
 */
export async function sendPasswordResetEmail(
  toEmail: string,
  resetUrl: string,
): Promise<SendPasswordResetResult> {
  const smtpHost = process.env.SMTP_HOST?.trim();

  if (!smtpHost) {
    console.info(
      `[mailer] SMTP_HOST belum diatur. Tautan reset password untuk ${toEmail}: ${resetUrl}`,
    );
    return { sent: false, mode: "log" };
  }

  const parsedPort = Number.parseInt(process.env.SMTP_PORT?.trim() || "587", 10);
  const port = Number.isFinite(parsedPort) && parsedPort > 0 ? parsedPort : 587;
  const user = process.env.SMTP_USER?.trim();
  const pass = process.env.SMTP_PASS?.trim();
  const from =
    process.env.SMTP_FROM?.trim() ||
    `${DEFAULT_BRAND_NAME} <noreply@belajaryuk.local>`;

  const transporter = nodemailer.createTransport({
    host: smtpHost,
    port,
    secure: port === 465,
    ...(user && pass ? { auth: { user, pass } } : {}),
  });

  const safeHref = escapeHtmlAttribute(resetUrl);

  try {
    await transporter.sendMail({
      from,
      to: toEmail,
      subject: `Reset Password Akun ${DEFAULT_BRAND_NAME}`,
      text: [
        `Halo,`,
        ``,
        `Kami menerima permintaan untuk mengatur ulang password akun Anda di ${DEFAULT_BRAND_NAME}.`,
        `Buka tautan berikut (berlaku selama 1 jam):`,
        resetUrl,
        ``,
        `Jika Anda tidak meminta reset password, abaikan email ini.`,
      ].join("\n"),
      html: `
        <div style="font-family:sans-serif;line-height:1.6;color:#0f172a;max-width:520px;margin:0 auto;">
          <h2 style="color:#0284c7;margin-bottom:12px;">Reset Password ${DEFAULT_BRAND_NAME}</h2>
          <p>Kami menerima permintaan untuk mengatur ulang password akun Anda.</p>
          <p>Klik tombol di bawah ini untuk membuat password baru (berlaku selama <strong>1 jam</strong>):</p>
          <p style="margin:24px 0;">
            <a href="${safeHref}" style="background:#0284c7;color:#ffffff;padding:12px 20px;border-radius:8px;text-decoration:none;font-weight:600;display:inline-block;">
              Atur Ulang Password
            </a>
          </p>
          <p style="font-size:13px;color:#475569;">Atau salin tautan ini ke browser Anda:<br />${safeHref}</p>
          <p style="font-size:12px;color:#64748b;margin-top:24px;">Jika Anda tidak meminta reset password, abaikan email ini.</p>
        </div>
      `,
    });

    return { sent: true, mode: "smtp" };
  } catch (err) {
    console.error("[mailer] Gagal mengirim email reset password via SMTP:", err);
    return { sent: false, mode: "smtp" };
  }
}
