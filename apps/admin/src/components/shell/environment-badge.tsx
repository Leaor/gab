import type { AppEnvironment } from "@/lib/env";
import { cn } from "@/lib/utils";

const LABELS: Record<AppEnvironment, string> = {
  development: "Development",
  staging: "Staging",
  production: "Production",
};

/**
 * Which environment this is, always in words. The outline follows the drawing
 * convention used elsewhere: dashed for development (not the real thing),
 * marker yellow for staging (take care), solid for production.
 */
const STYLES: Record<AppEnvironment, string> = {
  development: "border-dashed border-current/60",
  staging: "border-marker bg-marker text-sidebar-primary-foreground",
  production: "border-current/60",
};

export function EnvironmentBadge({
  environment,
  className,
}: {
  environment: AppEnvironment;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex h-7 items-center rounded-sm border px-2 text-[0.8125rem] font-medium whitespace-nowrap",
        STYLES[environment],
        className,
      )}
    >
      <span className="sr-only">Environment: </span>
      {LABELS[environment]}
    </span>
  );
}
