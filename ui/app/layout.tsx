import "./globals.css";
import type { ReactNode } from "react";

export const metadata = {
  title: "BoQ Extractor: bills of quantities, read twice",
  description:
    "A rules reader and Gemini AI extract every position from a German Leistungsverzeichnis. You review where they disagree.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
