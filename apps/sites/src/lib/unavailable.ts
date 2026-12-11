import type { Metadata } from "next";

/**
 * Metadata for any request that has no website to show. Shared by the
 * not-found page and by the home page's own metadata, so the browser tab reads
 * the same before and after the page hydrates. Never indexed.
 */
export const UNAVAILABLE_METADATA: Metadata = {
  title: "Website not available",
  robots: { index: false, follow: false },
};
