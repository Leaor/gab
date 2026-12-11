import { cn } from "@/lib/utils";

/**
 * The mark is a demolition-plan corner: two solid sides stay, two dashed sides
 * come down, and the survey marker sits in the middle.
 */
export function BrandMark({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      focusable="false"
      className={cn("size-6 shrink-0", className)}
    >
      <path d="M3 21V3h18" stroke="currentColor" strokeWidth="2.5" />
      <path d="M21 6.5V21H6.5" stroke="currentColor" strokeWidth="2.5" strokeDasharray="3 3" />
      <rect x="9" y="9" width="6" height="6" fill="var(--marker)" />
    </svg>
  );
}

interface BrandProps {
  /** Show only the mark on phone-width screens. The name stays available to screen readers. */
  compact?: boolean;
  className?: string;
}

export function Brand({ compact = false, className }: BrandProps) {
  return (
    <span className={cn("flex items-center gap-2.5", className)}>
      <BrandMark />
      <span
        className={cn(
          "text-display text-lg whitespace-nowrap",
          compact && "sr-only sm:not-sr-only",
        )}
      >
        Command centre
      </span>
    </span>
  );
}
