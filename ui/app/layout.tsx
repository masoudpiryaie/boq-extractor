import "./globals.css";
import type { ReactNode } from "react";

export const metadata = {
  title: "BoQ review",
  description: "Review extracted Leistungsverzeichnis positions",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
