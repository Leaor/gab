"use client";

import { useId } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { DashboardSectionKey } from "@dbn/core";
import {
  Bell,
  Bot,
  Building2,
  ChartLine,
  CircleDollarSign,
  ContactRound,
  Globe,
  Inbox,
  LayoutDashboard,
  ListChecks,
  MapPinned,
  Megaphone,
  PanelsTopLeft,
  ScrollText,
  Settings,
  UserCog,
  Workflow,
  type LucideIcon,
} from "lucide-react";
import type { NavigationGroup } from "@/lib/navigation";
import { isSectionActive } from "@/lib/section-path";

/**
 * One icon per section. Typed by section key, so adding a section to the
 * registry in @dbn/core fails the type check here until it has an icon.
 */
const SECTION_ICONS: Record<DashboardSectionKey, LucideIcon> = {
  portfolio: LayoutDashboard,
  businesses: Building2,
  leads: Inbox,
  customers: ContactRound,
  tasks: ListChecks,
  finance: CircleDollarSign,
  websites: PanelsTopLeft,
  gbp: MapPinned,
  seo: ChartLine,
  campaigns: Megaphone,
  domains: Globe,
  agents: Bot,
  automation: Workflow,
  notifications: Bell,
  audit: ScrollText,
  users: UserCog,
  settings: Settings,
};

interface SectionNavProps {
  groups: readonly NavigationGroup[];
  /** Called when a link is followed, so the mobile drawer can close. */
  onNavigate?: () => void;
}

/** The section list. Always drawn on the dark green, in the sidebar or the mobile drawer. */
export function SectionNav({ groups, onNavigate }: SectionNavProps) {
  const pathname = usePathname();
  const id = useId();

  return (
    <nav aria-label="Sections" className="flex flex-col gap-6 px-3 pb-8 lg:gap-4 lg:pb-6">
      {groups.map((group) => {
        const headingId = `${id}-${group.group}`;
        return (
          <div key={group.group}>
            <h2
              id={headingId}
              className="px-3 pb-1.5 text-[0.8125rem] font-medium text-hoarding-muted lg:pb-1"
            >
              {group.label}
            </h2>
            <ul aria-labelledby={headingId} className="flex flex-col gap-0.5">
              {group.items.map((item) => {
                const Icon = SECTION_ICONS[item.key];
                const active = isSectionActive(pathname, item.path);
                return (
                  <li key={item.key}>
                    <Link
                      href={item.path}
                      aria-current={active ? "page" : undefined}
                      onClick={onNavigate}
                      className="group relative flex min-h-11 items-center gap-3 rounded-md px-3 text-[0.9375rem] text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground aria-[current=page]:bg-sidebar-accent aria-[current=page]:font-semibold aria-[current=page]:text-sidebar-accent-foreground lg:min-h-9"
                    >
                      {/* The survey marker: a yellow stake beside the page you are on. */}
                      <span
                        aria-hidden="true"
                        className="absolute inset-y-2 left-0 hidden w-[3px] rounded-full bg-marker group-aria-[current=page]:block"
                      />
                      <Icon
                        aria-hidden="true"
                        strokeWidth={1.75}
                        className="size-[1.125rem] shrink-0 text-hoarding-muted group-hover:text-sidebar-accent-foreground group-aria-[current=page]:text-marker"
                      />
                      <span className="truncate">{item.title}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        );
      })}
    </nav>
  );
}
