import type { Metadata, Viewport } from "next";
import { Inter, JetBrains_Mono } from "next/font/google";
import "./globals.css";
import { AppProviders } from "@/components/AppProviders";
import Header from "@/components/Header";
import Footer from "@/components/Footer";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  variable: "--font-jetbrains",
  subsets: ["latin"],
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: "AllOffice Studio — AI PDF, CamScanner & Office Suite",
    template: "%s | AllOffice Studio",
  },
  description:
    "25 private, fast tools for students and office teams. CamScanner with edge detection & Magic Color, OCR (English & Bangla), AI Summarizer & Chat, Merge, Split, Compress, Sign, AES-256 Protect & Office Conversions — right in your browser.",
  keywords: [
    "PDF tools",
    "CamScanner online",
    "document scanner",
    "OCR PDF",
    "Bangla OCR",
    "AI PDF summarizer",
    "Chat with PDF",
    "merge PDF",
    "compress PDF",
    "sign PDF",
    "protect PDF AES-256",
    "office to PDF",
    "PDF to Word",
    "student tools",
  ],
  openGraph: {
    title: "AllOffice Studio — AI PDF, CamScanner & Office Suite",
    description:
      "Scan documents, run OCR, summarize & chat with AI, merge, split, sign, encrypt, and convert Office files privately in your browser.",
    type: "website",
    siteName: "AllOffice Studio",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f8fafc" },
    { media: "(prefers-color-scheme: dark)", color: "#0b0f17" },
  ],
};

const themeInitScript = `
(function() {
  try {
    var saved = localStorage.getItem('alloffice_theme_v1');
    var prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
    if (saved === 'dark' || (!saved && prefersDark)) {
      document.documentElement.classList.add('dark');
    }
  } catch (e) {}
})();
`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body
        className={`${inter.variable} ${jetbrainsMono.variable} antialiased flex flex-col min-h-screen`}
        suppressHydrationWarning
      >
        <AppProviders>
          <Header />
          <div className="flex-1">{children}</div>
          <Footer />
        </AppProviders>
      </body>
    </html>
  );
}
