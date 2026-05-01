import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Uni-Care 有你照護",
  description: "智慧家庭長照系統",
  manifest: "/manifest.json",
  themeColor: "#4f8ef7",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="zh-TW">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link href="https://fonts.googleapis.com/css2?family=Ma+Shan+Zheng&display=swap" rel="stylesheet" />
      </head>
      <body className="bg-gray-50 text-gray-900 min-h-screen">{children}</body>
    </html>
  );
}
