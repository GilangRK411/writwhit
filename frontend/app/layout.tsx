import type { Metadata } from "next";
import { Geist, Geist_Mono, Lexend } from "next/font/google";
import "./globals.css";
import { Toaster } from "@/components/ui/sonner";
import { ThemeProvider } from "@/providers/theme-provider";
import { QueryProvider } from "@/providers/query-provider";
import { Footer } from "@/components/layouts/footer";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

const lexend = Lexend({
  variable: "--font-lexend",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "WritWhit — Read & Write Stories That Matter",
  description:
    "Join thousands of writers and readers on WritWhit — your home for serialized fiction, novels, and short stories.",
  keywords: [
    "WritWhit",
    "writing",
    "fiction",
    "novels",
    "serialized stories",
    "Wattpad alternative",
    "Medium for fiction",
  ],
  authors: [{ name: "WritWhit" }],
  icons: {
    icon: "/icon/whirwhit.png",
  },
  openGraph: {
    title: "WritWhit — Read & Write Stories That Matter",
    description:
      "Join thousands of writers and readers on WritWhit — your home for serialized fiction, novels, and short stories.",
    siteName: "WritWhit",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "WritWhit — Read & Write Stories That Matter",
    description:
      "Your home for serialized fiction, novels, and short stories.",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body
        className={`${geistSans.variable} ${geistMono.variable} ${lexend.variable} antialiased bg-background text-foreground`}
      >
        <ThemeProvider
          attribute="class"
          defaultTheme="light"
          enableSystem
          disableTransitionOnChange
        >
          <QueryProvider>
            <div className="min-h-screen flex flex-col bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-50">
              {children}
              <Footer />
            </div>
            <Toaster />
          </QueryProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
