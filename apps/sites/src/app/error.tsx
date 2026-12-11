"use client";

/**
 * Shown when a website could not be loaded, for example while the database is
 * unreachable. Neutral for the same reason as the not-found page: it says
 * nothing about the platform. The details are in the server log.
 */
export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-xl flex-col justify-center px-5 py-16">
      {/* React moves this into <head>. An error page cannot export metadata. */}
      <title>Website temporarily unavailable</title>
      <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
        This website is temporarily unavailable
      </h1>
      <p className="mt-3 text-lg text-neutral-700">Something went wrong on our side.</p>
      <p className="mt-6">
        <button
          type="button"
          onClick={reset}
          className="inline-flex min-h-12 items-center rounded-md bg-neutral-900 px-5 text-lg font-semibold text-white hover:bg-neutral-700"
        >
          Try again
        </button>
      </p>
    </main>
  );
}
