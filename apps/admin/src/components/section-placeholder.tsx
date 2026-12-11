import Link from "next/link";
import { DASHBOARD_SECTIONS, PERMISSIONS, type DashboardSection } from "@dbn/core";

/** One term and its value: stacked on a phone, side by side from `sm` up. */
function Detail({ term, children }: { term: string; children: React.ReactNode }) {
  return (
    <div className="sm:grid sm:grid-cols-[13rem_minmax(0,1fr)] sm:items-baseline sm:gap-x-6">
      <dt className="text-sm text-muted-foreground">{term}</dt>
      <dd className="mt-0.5 sm:mt-0">{children}</dd>
    </div>
  );
}

const SCOPE_LABELS: Record<DashboardSection["scope"], string> = {
  portfolio: "The whole portfolio",
  business: "One business at a time",
};

/**
 * The page for a section that does not exist yet. Everything shown comes from
 * the section registry in @dbn/core: no numbers, no sample rows, no charts.
 *
 * The dashed outline is the demolition-plan convention used across the app:
 * dashed means "not there yet".
 */
export function SectionPlaceholder({ section }: { section: DashboardSection }) {
  const samePhase = DASHBOARD_SECTIONS.filter(
    (other) => other.phase === section.phase && other.key !== section.key,
  );

  return (
    <div className="max-w-3xl">
      <h1 className="text-display text-[1.75rem] lg:text-4xl">{section.title}</h1>
      <p className="mt-2 text-lg text-muted-foreground">{section.description}</p>

      <section
        aria-labelledby="build-status"
        className="mt-8 rounded-lg border-2 border-dashed border-line-strong px-5 py-6 lg:px-8 lg:py-8"
      >
        <h2 id="build-status" className="text-display text-xl">
          Not built yet
        </h2>
        <p className="mt-2 max-w-[60ch]">
          Planned for Phase {section.phase}. Until then this page has nothing to use and no data
          behind it.
        </p>

        <dl className="mt-6 flex flex-col gap-4 border-t border-dashed border-line-strong pt-6">
          <Detail term="Planned for">
            <span className="font-medium">Phase {section.phase}</span>
          </Detail>

          <Detail term="Will cover">
            <span className="font-medium">{SCOPE_LABELS[section.scope]}</span>
          </Detail>

          <Detail term="Will need permission to">
            <span className="font-medium">
              {PERMISSIONS[section.permission].description.replace(/\.$/, "")}
            </span>{" "}
            <code className="text-sm whitespace-nowrap text-muted-foreground">
              {section.permission}
            </code>
          </Detail>

          {samePhase.length > 0 ? (
            <Detail term="Same phase">
              <ul className="-my-1 flex flex-wrap gap-x-5">
                {samePhase.map((other) => (
                  <li key={other.key}>
                    <Link
                      href={other.path}
                      className="inline-flex min-h-10 items-center font-medium underline decoration-line-strong underline-offset-4 hover:decoration-foreground sm:min-h-8"
                    >
                      {other.title}
                    </Link>
                  </li>
                ))}
              </ul>
            </Detail>
          ) : null}
        </dl>
      </section>
    </div>
  );
}
