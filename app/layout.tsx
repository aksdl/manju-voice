import type { Metadata, Viewport } from "next";
import "./globals.css";
import Stage from "./Stage";

export const metadata: Metadata = {
  title: "MANJU",
  description: "Voice-first diary for family caregivers of cancer patients",
  // Stop Chrome auto-translating the Hindi screen (and her spoken words) into English.
  // English readers use the "English hints" toggle instead.
  other: { google: "notranslate" },
  // Installable app: home-screen icon (see app/manifest.ts).
  icons: { icon: [{ url: "/icon.svg", type: "image/svg+xml" }, { url: "/icon-192.png", sizes: "192x192" }], apple: "/apple-touch-icon.png" },
  appleWebApp: { capable: true, title: "MANJU", statusBarStyle: "default" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#1e3a8a",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="hi" translate="no">
      <body className="min-h-screen antialiased">
        <Stage>{children}</Stage>
      </body>
    </html>
  );
}
