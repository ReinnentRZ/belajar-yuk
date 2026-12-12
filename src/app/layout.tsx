import type { Metadata } from "next";
import type { ReactNode } from "react";
import "@fontsource/plus-jakarta-sans/400.css";
import "@fontsource/plus-jakarta-sans/500.css";
import "@fontsource/plus-jakarta-sans/600.css";
import "@fontsource/plus-jakarta-sans/700.css";
import { DEFAULT_BRAND_NAME, DEFAULT_BRAND_TAGLINE } from "@/lib/constants";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: `${DEFAULT_BRAND_NAME} — ${DEFAULT_BRAND_TAGLINE}`,
    template: `%s | ${DEFAULT_BRAND_NAME}`,
  },
  description:
    "Platform e-learning Indonesia bergaya modern dari jenjang SD, SMP, SMA, hingga Kuliah dengan video pembelajaran, modul PDF, dan kuis interaktif.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="id">
      <body className="min-h-screen bg-slate-50 font-sans text-slate-900 antialiased">
        {children}
      </body>
    </html>
  );
}
