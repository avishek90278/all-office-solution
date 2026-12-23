import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "AllOffice Studio — AI PDF, CamScanner & Office Suite",
    short_name: "AllOffice",
    description:
      "Private browser-based CamScanner, OCR (English & Bangla), AI PDF tools, AES-256 security, and Office conversions.",
    start_url: "/",
    display: "standalone",
    background_color: "#f8fafc",
    theme_color: "#1d4ed8",
  };
}
