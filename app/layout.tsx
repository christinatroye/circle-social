import type { Metadata } from "next";
import localFont from "next/font/local";

// The fonts live in app/fonts (the same files Google Fonts serves, latin set), so a build never depends on reaching Google.
// Fraunces is variable with the optical-size axis, like entercircle.co: large headings get its fine display cut instead of the heavier text cut.
const fraunces = localFont({
  src: [
    { path: "./fonts/fraunces.woff2", weight: "100 900", style: "normal" },
    { path: "./fonts/fraunces-italic.woff2", weight: "100 900", style: "italic" },
  ],
  variable: "--font-fraunces",
  display: "swap",
  adjustFontFallback: "Times New Roman",
});
const cormorant = localFont({ src: "./fonts/cormorant-garamond-italic.woff2", weight: "300 400", style: "italic", variable: "--font-cormorant", display: "swap", adjustFontFallback: "Times New Roman" });
const jost = localFont({ src: "./fonts/jost.woff2", weight: "300 400", variable: "--font-jost", display: "swap" });

export const metadata: Metadata = { title: "Circle", robots: { index: false, follow: false } };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={`${fraunces.variable} ${cormorant.variable} ${jost.variable}`}>
      <body>{children}</body>
    </html>
  );
}
