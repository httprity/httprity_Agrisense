import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "AgriSense AI — httprity",
  description:
    "An autonomous, weather-aware agricultural advisor that takes a smallholder farmer from an empty field to a costed, grounded season plan and keeps advising through harvest.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
