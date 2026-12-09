import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Aufschlag-Speed – Volleyball-Aufschlag messen",
  description:
    "Schätze die Geschwindigkeit deines Volleyball-Aufschlags aus einem Handyvideo. Das Video bleibt auf deinem Gerät.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#2563eb",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="de" className="h-full antialiased">
      <body className="min-h-full bg-slate-100 text-slate-900">{children}</body>
    </html>
  );
}
