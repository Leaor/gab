import type { Metadata } from "next";
import Link from "next/link";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = { title: "Page not found" };

export default function NotFound() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-xl flex-col justify-center px-5 py-16">
      <h1 className="text-display text-3xl">Page not found</h1>
      <p className="mt-3 text-lg text-muted-foreground">
        Nothing lives at this address. Check the link, or start again from the overview.
      </p>
      <div className="mt-8">
        <Button asChild size="lg">
          <Link href="/">Go to the portfolio overview</Link>
        </Button>
      </div>
    </main>
  );
}
