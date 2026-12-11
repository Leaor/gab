import Link from "next/link";
import { Brand } from "@/components/brand";
import { EnvironmentBadge } from "@/components/shell/environment-badge";
import { MobileNav } from "@/components/shell/mobile-nav";
import { SectionNav } from "@/components/shell/section-nav";
import { UserMenu } from "@/components/shell/user-menu";
import type { AppEnvironment } from "@/lib/env";
import { NAVIGATION_GROUPS } from "@/lib/navigation";

interface AppShellProps {
  email: string | null;
  environment: AppEnvironment;
  children: React.ReactNode;
}

/**
 * The frame around every dashboard page: section navigation (a fixed sidebar
 * from the `lg` breakpoint up, a drawer below it), the top bar, and the page.
 */
export function AppShell({ email, environment, children }: AppShellProps) {
  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[17rem_minmax(0,1fr)]">
      <a
        href="#content"
        className="sr-only focus-visible:not-sr-only focus-visible:fixed focus-visible:top-2 focus-visible:left-2 focus-visible:z-50 focus-visible:rounded-md focus-visible:bg-card focus-visible:px-4 focus-visible:py-3 focus-visible:font-medium"
      >
        Skip to content
      </a>

      <div className="on-hoarding sticky top-0 hidden h-dvh flex-col overflow-y-auto bg-sidebar text-sidebar-foreground [scrollbar-color:var(--hoarding-line)_transparent] [scrollbar-width:thin] lg:flex">
        <Link href="/" className="mx-3 mt-1.5 mb-3 flex h-11 shrink-0 items-center rounded-md px-3">
          <Brand />
        </Link>
        <SectionNav groups={NAVIGATION_GROUPS} />
      </div>

      <div className="flex min-w-0 flex-col">
        <header className="max-lg:on-hoarding sticky top-0 z-30 flex h-14 items-center gap-2 bg-sidebar px-4 text-sidebar-foreground lg:border-b lg:bg-background lg:px-10 lg:text-foreground">
          <MobileNav groups={NAVIGATION_GROUPS} />
          <Link href="/" className="flex h-11 items-center rounded-md px-1 lg:hidden">
            <Brand compact />
          </Link>
          <div className="ml-auto flex items-center gap-2">
            <EnvironmentBadge environment={environment} />
            <UserMenu email={email} />
          </div>
        </header>

        <main
          id="content"
          tabIndex={-1}
          className="flex-1 px-4 py-8 outline-none lg:px-10 lg:py-12"
        >
          {children}
        </main>
      </div>
    </div>
  );
}
