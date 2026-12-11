import Link from "next/link";
import { Button } from "@/components/ui/button";

/** A 404 inside the dashboard: the navigation stays, so there is always a way on. */
export default function DashboardNotFound() {
  return (
    <div className="max-w-3xl">
      <h1 className="text-display text-[1.75rem] lg:text-4xl">Page not found</h1>
      <p className="mt-2 text-lg text-muted-foreground">
        Nothing lives at this address. Pick a section from the menu, or start again from the
        overview.
      </p>
      <div className="mt-8">
        <Button asChild size="lg">
          <Link href="/">Go to the portfolio overview</Link>
        </Button>
      </div>
    </div>
  );
}
