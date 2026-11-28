import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "MANJU",
  description: "Voice-first diary for family caregivers of cancer patients",
  // Stop Chrome auto-translating the Hindi screen (and her spoken words) into English.
  // English readers use the "English hints" toggle instead.
  other: { google: "notranslate" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="hi" translate="no">
      <body className="min-h-screen antialiased">{children}</body>
    </html>
  );
}
