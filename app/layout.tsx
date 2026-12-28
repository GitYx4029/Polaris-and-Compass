import type { Metadata } from "next";
import "./globals.css";
import "./dashboard-theme.css";
import "./chart-series.css";
import "./etf-workspace.css";
import "./mobile-workspace.css";
import "./dashboard-design.css";
import "./appearance.css";
import "./reading-tables.css";
import "./batch.css";
import "./reader.css";

const basePath = process.env.NEXT_PUBLIC_BASE_PATH ?? "/Polaris-and-Compass";

export const metadata: Metadata = {
  title: "大A观测助手",
  description: "沪深成交活跃度、宽基ETF申赎与融资杠杆，支持历史对比、数据下载和投资观点分享。",
  icons: {
    icon: `${basePath}/favicon.svg`,
    shortcut: `${basePath}/favicon.svg`,
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="zh-CN" suppressHydrationWarning>
      <head>
        {/* Apply the stored preference before the first paint, including on a static export. */}
        <script dangerouslySetInnerHTML={{__html:"try{if(localStorage.getItem('polaris.theme')==='dark')document.documentElement.dataset.theme='dark'}catch{}"}} />
      </head>
      <body className="antialiased">{children}</body>
    </html>
  );
}
