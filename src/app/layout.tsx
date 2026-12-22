import type { Metadata } from "next";
import { Alexandria } from "next/font/google";
import { SiteChrome } from "@/components/site-chrome";
import { SiteSplash } from "@/components/site-splash";
import "./globals.css";

const alexandria = Alexandria({
  subsets: ["arabic", "latin"],
  weight: "variable",
  display: "swap",
  variable: "--font-arabic",
});

export const metadata: Metadata = {
  title: "Velix",
  description: "Practical, guided training for university students and graduates.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="ar" dir="rtl" className={`${alexandria.variable} h-full antialiased`}>
      <body className="min-h-full">
        <SiteSplash />
        <SiteChrome>{children}</SiteChrome>
      </body>
    </html>
  );
}
