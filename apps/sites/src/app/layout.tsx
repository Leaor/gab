import type { Metadata, Viewport } from "next";
import "./globals.css";

/**
 * Root layout shared by every tenant. It carries nothing tenant-specific and no
 * platform branding: the page decides what to show once it knows whose website
 * this is. `lang` is en-CA for now; per-site language is a Phase 2 setting.
 */
export const metadata: Metadata = {
  // Safe default for any response that does not set its own: not indexed.
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-CA">
      <body>{children}</body>
    </html>
  );
}
