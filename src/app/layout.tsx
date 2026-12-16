import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Rantau Tycoon: Kongsi 100 Hari",
  description:
    "Web game simulasi 2D (Phaser 3 + AI) mengelola Rumah Makan Padang di perantauan dalam siklus 100 hari Sistem Mato.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="id" className="h-full antialiased">
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
