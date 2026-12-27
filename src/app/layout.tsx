import type { Metadata } from "next";
import { JetBrains_Mono, VT323 } from "next/font/google";
import type { ReactNode } from "react";
import { DEFAULT_LOCALE, t } from "@/i18n";
import "./globals.css";

const jetbrains = JetBrains_Mono({ subsets: ["latin", "vietnamese"], variable: "--font-jetbrains" });
const vt323 = VT323({ weight: "400", subsets: ["latin", "vietnamese"], variable: "--font-vt323" });

// Rendered on the server, which cannot know the saved language.
export const metadata: Metadata = { title: t("meta.title"), description: t("meta.description") };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    // Browser extensions often add classes to <html> before React loads.
    <html
      lang={DEFAULT_LOCALE}
      suppressHydrationWarning
      className={`${jetbrains.variable} ${vt323.variable}`}
    >
      <body className="bg-slate-950 font-mono text-slate-200 antialiased">{children}</body>
    </html>
  );
}
