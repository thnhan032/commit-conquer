import type { Metadata } from "next";
import { JetBrains_Mono, VT323 } from "next/font/google";
import type { ReactNode } from "react";
import { strings } from "@/data/strings";
import "./globals.css";

const jetbrains = JetBrains_Mono({ subsets: ["latin", "vietnamese"], variable: "--font-jetbrains" });
const vt323 = VT323({ weight: "400", subsets: ["latin", "vietnamese"], variable: "--font-vt323" });

export const metadata: Metadata = strings.meta;

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    // Browser extensions often add classes to <html> before React loads.
    <html lang="vi" suppressHydrationWarning className={`${jetbrains.variable} ${vt323.variable}`}>
      <body className="bg-slate-950 font-mono text-slate-200 antialiased">{children}</body>
    </html>
  );
}
