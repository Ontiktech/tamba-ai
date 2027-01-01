import type { Metadata, Viewport } from "next";
import { Figtree, Fredoka } from "next/font/google";
import { Providers } from "@/features/shell/providers";
import "./globals.css";

const figtree = Figtree({ variable: "--font-figtree", subsets: ["latin"], display: "swap" });
const fredoka = Fredoka({ variable: "--font-fredoka", subsets: ["latin"], display: "swap" });

export const metadata: Metadata = {
  title: { default: "Tamba AI", template: "%s – Tamba AI" },
  description: "A calendar and assistant that follows things through until they are done.",
  applicationName: "Tamba AI",
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#e6ede2" },
    { media: "(prefers-color-scheme: dark)", color: "#1a211c" },
  ],
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${figtree.variable} ${fredoka.variable} h-full antialiased`} suppressHydrationWarning>
      <body className="min-h-full">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
