"use client";

import { useState } from "react";
import { Menu, X } from "lucide-react";
import { Brand } from "@/components/brand";
import { SectionNav } from "@/components/shell/section-nav";
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import type { NavigationGroup } from "@/lib/navigation";

/** The section list as a drawer, for screens narrower than the sidebar breakpoint. */
export function MobileNav({ groups }: { groups: readonly NavigationGroup[] }) {
  const [open, setOpen] = useState(false);

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger
        aria-label="Open the section menu"
        className="-ml-2 inline-flex size-11 items-center justify-center rounded-md hover:bg-sidebar-accent lg:hidden"
      >
        <Menu aria-hidden="true" className="size-6" />
      </SheetTrigger>
      <SheetContent
        side="left"
        showCloseButton={false}
        className="on-hoarding w-[19rem] max-w-[85vw] gap-0 overflow-y-auto border-sidebar-border bg-sidebar text-sidebar-foreground"
      >
        <SheetHeader className="flex-row items-center justify-between py-3 pr-2 pl-5">
          <SheetTitle className="text-sidebar-foreground">
            <Brand />
          </SheetTitle>
          <SheetDescription className="sr-only">
            Every section of the command centre.
          </SheetDescription>
          <SheetClose
            aria-label="Close the section menu"
            className="inline-flex size-11 items-center justify-center rounded-md hover:bg-sidebar-accent"
          >
            <X aria-hidden="true" className="size-5" />
          </SheetClose>
        </SheetHeader>
        <SectionNav groups={groups} onNavigate={() => setOpen(false)} />
      </SheetContent>
    </Sheet>
  );
}
