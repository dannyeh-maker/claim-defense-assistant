import type { Metadata, Viewport } from "next";
import "./globals.css";

const basePath = process.env.NEXT_PUBLIC_BASE_PATH || "";

export const metadata: Metadata = {
  title: "理賠攻防與權益健檢助手｜保戶與保險顧問實務工作台",
  description:
    "協助保戶與保險顧問進行個資去識別化、保單條款優先拆解、理賠爭點分析、談判溝通話稿、客觀醫病溝通清單整理與申覆再議草稿產出。",
  manifest: `${basePath}/manifest.json`,
  icons: {
    icon: `${basePath}/icon.svg`,
    apple: `${basePath}/icon.svg`,
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "理賠攻防助手",
  },
};

export const viewport: Viewport = {
  themeColor: "#172f4d",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="zh-Hant">
      <body className="min-h-screen font-sans">{children}</body>
    </html>
  );
}
