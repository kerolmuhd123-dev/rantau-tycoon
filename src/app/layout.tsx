import type { Metadata, Viewport } from "next";
import { Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";

const plusJakartaSans = Plus_Jakarta_Sans({
  subsets: ["latin"],
  variable: "--font-plus-jakarta-sans",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Rantau Tycoon: Kongsi 100 Hari",
  description:
    "Web game simulasi 2D (Phaser 3 + AI) mengelola Rumah Makan Padang di perantauan dalam siklus 100 hari Sistem Mato. Dilengkapi NPC pelanggan & evaluator tutur Kato Nan Ampek berbasis AI, event dinamis, dan Buku Tambo Literasi untuk melestarikan budaya ekonomi & kuliner Minangkabau.",
  applicationName: "Rantau Tycoon: Kongsi 100 Hari",
  keywords: [
    "Rantau Tycoon",
    "Sistem Mato",
    "Kato Nan Ampek",
    "Rumah Makan Padang",
    "Minangkabau",
    "Phaser 3",
    "Tekinfo Hackathon 2026",
  ],
};

export const viewport: Viewport = {
  themeColor: "#8B1E1E",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="id"
      className={`${plusJakartaSans.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col bg-background text-foreground font-sans">
        {children}
      </body>
    </html>
  );
}
