// Web app manifest: lets Chrome on Android install MANJU with a home-screen icon, opening
// full-screen like an app. (Installing needs HTTPS, or localhost.) Served at /manifest.webmanifest.

import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "MANJU — voice diary for cancer caregivers",
    short_name: "MANJU",
    description: "Speak a few seconds a day. MANJU keeps a dated record, warns about danger signs, and makes a one-page report for the doctor.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#ffffff",
    theme_color: "#1e3a8a",
    lang: "hi",
    categories: ["health", "medical"],
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
      { src: "/icon.svg", sizes: "any", type: "image/svg+xml" },
    ],
  };
}
