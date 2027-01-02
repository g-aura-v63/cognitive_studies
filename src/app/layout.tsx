import type { Metadata, Viewport } from "next";
import "./globals.css";
import { STUDY_TITLE } from "@/lib/study";

export const metadata: Metadata = {
  title: STUDY_TITLE,
  description:
    "Observe seven solid colors as the wheel accelerates from 55 to 550 RPM over 60 seconds.",
  icons: {
    icon: "/favicon.ico",
  },
};

export const viewport: Viewport = {
  themeColor: "#121212",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
