"use client";

import { useTransition } from "react";
import { ChevronDown, LogOut } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { signOut } from "@/lib/auth/actions";

/** The signed-in person's account menu. The email comes from the verified session. */
export function UserMenu({ email }: { email: string | null }) {
  const [signingOut, startSignOut] = useTransition();
  const name = email ?? "Signed-in user";
  const initial = (email?.trim().charAt(0) ?? "").toUpperCase() || "?";

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={`Account menu for ${name}`}
        disabled={signingOut}
        className="inline-flex h-11 items-center gap-2 rounded-md pr-1.5 pl-1 text-sm hover:bg-sidebar-accent disabled:opacity-60 lg:hover:bg-muted"
      >
        <span
          aria-hidden="true"
          className="inline-flex size-8 items-center justify-center rounded-full bg-marker text-sm font-bold text-sidebar-primary-foreground"
        >
          {initial}
        </span>
        <span className="hidden max-w-56 truncate sm:inline">
          {signingOut ? "Signing out…" : name}
        </span>
        <ChevronDown aria-hidden="true" className="size-4 opacity-70" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-64">
        <DropdownMenuLabel>Signed in as</DropdownMenuLabel>
        <p className="px-2.5 pb-2 text-sm font-medium break-all">{name}</p>
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={() => startSignOut(() => signOut())}>
          <LogOut aria-hidden="true" />
          Sign out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
