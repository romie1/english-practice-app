import type { Metadata } from "next";
import { Inter } from "next/font/google";
import { Analytics } from "@vercel/analytics/next";
import "./globals.css";
import { SiteHeader } from "@/components/site-header";

const inter = Inter({ subsets: ["latin"] });

export const metadata: Metadata = {
  title: "English Practice App",
  description: "A personal study app for Mandarin sentence translation and vocabulary review.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={inter.className}>
      <body className="min-h-screen bg-gunmetal-950 text-gunmetal-100 antialiased">
        <div className="min-h-screen">
          <SiteHeader />
          <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-8">{children}</div>
        </div>
        <Analytics />
      </body>
    </html>
  );
}
