import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Practice WebApp — Comfortable Language Practice",
  description:
    "Practice speaking, writing, listening, and reading a new language comfortably without boring drills.",
};

// Runs before React hydrates so the saved or OS theme applies immediately without a light-mode flash.
const THEME_INIT_SCRIPT = `
  (function () {
    try {
      var stored = localStorage.getItem("theme");
      var prefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
      var isDark = stored === "dark" || (!stored && prefersDark);
      document.documentElement.classList.toggle("dark", isDark);
    } catch (e) {}
  })();
`;

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      data-scroll-behavior="smooth"
      suppressHydrationWarning
      className="h-full scroll-smooth antialiased"
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body
        suppressHydrationWarning
        className="min-h-full flex flex-col bg-page text-fg transition-colors duration-200"
      >
        {children}
      </body>
    </html>
  );
}
