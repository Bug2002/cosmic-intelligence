import type { Metadata } from "next";
import { Space_Grotesk } from "next/font/google";
import "./globals.css";
import Navbar from "@/components/layout/Navbar";

const spaceGrotesk = Space_Grotesk({
  variable: "--font-space",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Cosmic Intelligence | Live Space Data",
  description: "Live space intelligence platform powered by official space agency data. Explore the universe through real-time dashboards and interactive 3D visualizations.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="dark scroll-smooth">
      <body
        className={`${spaceGrotesk.variable} antialiased bg-space-900 text-foreground selection:bg-neon-cyan/30`}
      >
        <Navbar />
        <main className="relative z-10 w-full flex flex-col items-center">
          {children}
        </main>
      </body>
    </html>
  );
}
