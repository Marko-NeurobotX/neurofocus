import type { Metadata, Viewport } from "next";
import { Onest } from "next/font/google";
import { PersistenceStatus } from "@/components/system/persistence-status";
import { PreferencesSync } from "@/components/system/preferences-sync";
import { THEME_SCRIPT } from "@/components/system/theme-script";
import { getHtmlLang, getMessages } from "@/i18n";
import "./globals.css";

const onest = Onest({
  variable: "--font-onest",
  subsets: ["latin", "latin-ext"],
  display: "swap",
});

const m = getMessages("me");

export const metadata: Metadata = {
  title: { default: m.meta.title, template: `%s | ${m.meta.title}` },
  description: m.meta.description,
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f2f4f2" },
    { media: "(prefers-color-scheme: dark)", color: "#0f1513" },
  ],
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang={getHtmlLang("me")} className={onest.variable} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body className="min-h-dvh antialiased">
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-surface focus:px-4 focus:py-2 focus:text-ink focus:shadow-lift"
        >
          {m.common.skipToContent}
        </a>
        {children}
        <PreferencesSync />
        <PersistenceStatus />
      </body>
    </html>
  );
}
