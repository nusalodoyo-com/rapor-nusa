import type { Metadata, Viewport } from "next";
import { Inter, JetBrains_Mono } from "next/font/google";
import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-sans",
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-mono",
  display: "swap",
});

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#14532d" },
    { media: "(prefers-color-scheme: dark)", color: "#0b1117" },
  ],
};

export const metadata: Metadata = {
  title: "Rapor Nusa — Sistem Penilaian Akademik MTs & MA",
  description: "Sistem Penilaian & Rapor Akademik Terpadu KMA 1503 Tahun 2025 • MTs Ma'arif NU 2 Sutojayan & MA Ma'arif Nurus Salam",
  applicationName: "Rapor Nusa",
  authors: [{ name: "LP Ma'arif NU Sutojayan Blitar" }],
  generator: "Next.js 14",
  keywords: ["rapor madrasah", "kurikulum merdeka", "kma 1503", "mts maarif nu 2 sutojayan", "ma maarif nurus salam", "rdm kemenag"],
  icons: {
    icon: "/logo.png",
    shortcut: "/logo.png",
    apple: "/logo.png",
  },
  robots: {
    index: false,
    follow: false,
  },
};

const THEME_INIT_SCRIPT = `(function(){try{var t=localStorage.getItem('rapor_nusa_theme');if(t==='dark'||(!t&&window.matchMedia('(prefers-color-scheme: dark)').matches)){document.documentElement.dataset.theme='dark';}}catch(e){}})();`;

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="id" suppressHydrationWarning className={`${inter.variable} ${jetbrainsMono.variable}`}>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="font-sans bg-[var(--mcm-bg)] text-[var(--mcm-text)] antialiased selection:bg-[var(--mcm-primary)] selection:text-white">
        {children}
      </body>
    </html>
  );
}
