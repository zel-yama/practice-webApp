import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Practice WebApp — Comfortable Language Practice",
  description:
    "Practice speaking, writing, listening, and reading a new language comfortably without boring drills.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      data-scroll-behavior="smooth"
      suppressHydrationWarning
      className="h-full scroll-smooth antialiased"
    >
      <body
        suppressHydrationWarning
        className="min-h-full flex flex-col bg-neutral-100 text-black"
      >
        {children}
      </body>
    </html>
  );
}
