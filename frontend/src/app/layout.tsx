import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Practice WebApp — English Practice",
  description: "Practice English comfortably with AI-assisted tools.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" suppressHydrationWarning className="h-full antialiased">
      <body
        suppressHydrationWarning
        className="min-h-full flex flex-col bg-neutral-100 text-black"
      >
        {children}
      </body>
    </html>
  );
}
