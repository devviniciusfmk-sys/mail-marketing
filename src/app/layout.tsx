import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "mail-marketing",
  description: "Open-source, self-hosted email-marketing sender.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
