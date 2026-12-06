import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import DevClearSiteData from "@/components/pwa/DevClearSiteData";
import RegisterPwa from "@/components/pwa/RegisterPwa";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: {
    default: "HKJC 賽馬與足球分析",
    template: "%s | HKJC 分析",
  },
  description:
    "香港賽馬 V3.8 分析、足球賠率專業參考 — 可安裝 PWA 至主畫面",
  applicationName: "HKJC 分析",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "HKJC 分析",
  },
  formatDetection: {
    telephone: false,
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#059669" },
    { media: "(prefers-color-scheme: dark)", color: "#047857" },
  ],
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="zh-Hant"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
      suppressHydrationWarning
    >
      <head>
        {process.env.NODE_ENV === "development" ? (
          <script
            dangerouslySetInnerHTML={{
              __html: `(function(){if(location.hostname==="localhost"&&location.port==="3001"){location.replace("http://localhost:3000"+location.pathname+location.search+location.hash);}})();`,
            }}
          />
        ) : null}
      </head>
      <body className="flex min-h-full flex-col" suppressHydrationWarning>
        {children}
        {process.env.NODE_ENV === "development" ? (
          <DevClearSiteData />
        ) : (
          <RegisterPwa />
        )}
      </body>
    </html>
  );
}
