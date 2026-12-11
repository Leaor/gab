import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import "./globals.css";

/**
 * Archivo (SIL Open Font License, see src/fonts/OFL.txt), served from this app.
 * One variable file carries the weight and width axes; nothing is fetched from
 * a font CDN, at build time or in the browser.
 */
const archivo = localFont({
  src: "../fonts/archivo-latin-variable.woff2",
  variable: "--font-archivo",
  weight: "100 900",
  display: "swap",
  declarations: [{ prop: "font-stretch", value: "62% 125%" }],
});

/*
 * Every page is rendered per request, never prerendered at build time:
 *  - each response carries a Content-Security-Policy nonce (src/proxy.ts), and
 *    Next.js can only add that nonce to its scripts while rendering a request;
 *  - nothing behind sign-in should ever be served from a build-time snapshot.
 */
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: {
    default: "Command centre",
    template: "%s | Command centre",
  },
  description: "Internal operations dashboard.",
  // An internal tool: never to be indexed. next.config.ts also sends X-Robots-Tag.
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#17352f",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-CA" className={archivo.variable}>
      <body>{children}</body>
    </html>
  );
}
