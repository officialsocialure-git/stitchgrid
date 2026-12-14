import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "./globals.css";
import "./welcome.css";

const inter = Inter({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-inter",
  display: "swap",
});

export const metadata: Metadata = {
  title: "STITCHGRID - India's B2B Garment Manufacturing Network",
  description: "Connect verified Indian garment manufacturers, knitwear mills, trims vendors, and global fashion brands.",
  icons: {
    icon: "/favicon.png",
    shortcut: "/favicon.ico",
    apple: "/stitchgrid-symbol.png",
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className={`${inter.variable}`}>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link
          rel="preconnect"
          href="https://fonts.gstatic.com"
          crossOrigin="anonymous"
        />
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Material+Symbols+Outlined:opsz,wght,FILL,GRAD@20..48,100..700,0..1,-50..200"
        />
      </head>
      <body className="antialiased min-h-screen bg-surface text-on-surface">
        {children}
      </body>
    </html>
  );
}
