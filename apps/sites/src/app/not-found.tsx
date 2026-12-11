import { UNAVAILABLE_METADATA } from "@/lib/unavailable";

export const metadata = UNAVAILABLE_METADATA;

/**
 * Shown for any hostname or path that has no published website. It says
 * nothing about the platform, how it works or which other websites exist.
 */
export default function NotFound() {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-xl flex-col justify-center px-5 py-16">
      <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
        This website is not available
      </h1>
      <p className="mt-3 text-lg text-neutral-700">Check the address and try again.</p>
    </main>
  );
}
