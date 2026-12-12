interface GoogleAuthSectionProps {
  googleEnabled: boolean;
  mode: "login" | "register";
  showUnavailableHint?: boolean;
}

export function GoogleAuthSection({
  googleEnabled,
  mode,
  showUnavailableHint = false,
}: GoogleAuthSectionProps) {
  if (!googleEnabled) {
    if (!showUnavailableHint) {
      return null;
    }

    return (
      <div className="mt-5 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs leading-relaxed text-slate-600">
        Login dengan Google belum diaktifkan pada server ini. Silakan masuk
        menggunakan email dan password Anda.
      </div>
    );
  }

  const label =
    mode === "login" ? "Masuk dengan Google" : "Daftar dengan Google";

  return (
    <div className="mt-5">
      <div className="relative my-5 flex items-center">
        <div className="flex-grow border-t border-slate-200" />
        <span className="mx-3 shrink-0 text-xs font-medium uppercase tracking-wide text-slate-400">
          atau
        </span>
        <div className="flex-grow border-t border-slate-200" />
      </div>

      <a
        href="/api/auth/google"
        className="flex w-full items-center justify-center gap-2.5 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-brand-500 focus:ring-offset-2"
      >
        <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
          <path
            fill="#4285F4"
            d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
          />
          <path
            fill="#34A853"
            d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
          />
          <path
            fill="#FBBC05"
            d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
          />
          <path
            fill="#EA4335"
            d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
          />
        </svg>
        <span>{label}</span>
      </a>
    </div>
  );
}
