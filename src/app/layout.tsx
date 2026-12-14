import type { Metadata, Viewport } from "next";
import { B612, B612_Mono } from "next/font/google";
import "./globals.css";

const sans = B612({ weight: ["400", "700"], subsets: ["latin"], variable: "--font-sans", display: "swap" });
const mono = B612_Mono({ weight: ["400", "700"], subsets: ["latin"], variable: "--font-mono", display: "swap" });

export const metadata: Metadata = {
  title: "AIRPORT 24H — 실시간 공항 관제 시뮬레이터",
  description:
    "활주로 하나, 게이트 네 개. 착륙부터 이륙까지 공항의 하루를 관제하세요. " +
    "One runway, four gates. Run an airport's day, from landing to takeoff.",
};

export const viewport: Viewport = {
  themeColor: "#14202c",
  viewportFit: "cover",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ko" className={`${sans.variable} ${mono.variable}`}>
      <body>{children}</body>
    </html>
  );
}
