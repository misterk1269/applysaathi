import type { Metadata } from "next";
import { Noto_Sans_Devanagari, Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";

const jakarta = Plus_Jakarta_Sans({
  variable: "--font-jakarta",
  subsets: ["latin"],
  display: "swap",
});

const devanagari = Noto_Sans_Devanagari({
  variable: "--font-devanagari",
  subsets: ["devanagari"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
});

export const metadata: Metadata = {
  title: "ApplySaathi AI",
  description:
    "Guided help for Indian government job applications. Mobile-first assistant for candidates.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body
        className={`${jakarta.variable} ${devanagari.variable} min-h-dvh antialiased`}
      >
        <div
          className="h-[3px] bg-[linear-gradient(90deg,#f08a1c_33%,#fff_33%_66%,#1e8a3c_66%)]"
          aria-hidden
        />
        {children}
      </body>
    </html>
  );
}
