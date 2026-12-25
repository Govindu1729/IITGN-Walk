import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { Toaster } from "@/components/ui/sonner";
import { ThemeProvider } from "@/components/theme-provider";
import { SwRegistrar } from "@/components/sw-registrar";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "IITGN Walk — Campus Navigation Intelligence",
  description:
    "Campus-specific smart walking route & travel-time platform for IIT Gandhinagar. Fastest / shortest / easiest route comparison, walking-mode-aware ETAs, and continuous learning from student-generated walking data.",
  keywords: [
    "IITGN",
    "IIT Gandhinagar",
    "campus navigation",
    "walking route",
    "Dijkstra",
    "A*",
    "MapLibre",
    "travel time prediction",
  ],
  authors: [{ name: "IITGN Walk" }],
  manifest: "/manifest.json",
  icons: {
    icon: [
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [{ url: "/icons/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
    shortcut: [{ url: "/logo.svg", type: "image/svg+xml" }],
  },
  openGraph: {
    title: "IITGN Walk — Campus Navigation Intelligence",
    description:
      "Campus-specific smart walking route & travel-time platform for IIT Gandhinagar.",
    type: "website",
    siteName: "IITGN Walk",
    images: [
      {
        url: "/icons/opengraph.png",
        width: 1200,
        height: 630,
        alt: "IITGN Walk — campus navigation intelligence",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "IITGN Walk — Campus Navigation Intelligence",
    description:
      "Campus-specific smart walking route & travel-time platform for IIT Gandhinagar.",
    images: ["/icons/opengraph.png"],
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#0d9488" },
    { media: "(prefers-color-scheme: dark)", color: "#0a2a24" },
  ],
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body
        className={`${geistSans.variable} ${geistMono.variable} antialiased bg-background text-foreground`}
      >
        <ThemeProvider attribute="class" defaultTheme="light" enableSystem>
          {children}
          <Toaster />
          <SwRegistrar />
        </ThemeProvider>
      </body>
    </html>
  );
}
