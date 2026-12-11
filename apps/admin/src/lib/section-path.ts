/**
 * True when `pathname` is the section's page or a page underneath it.
 * Kept free of imports so client components can use it without pulling the
 * whole domain package into the browser bundle.
 */
export function isSectionActive(pathname: string, sectionPath: string): boolean {
  if (sectionPath === "/") return pathname === "/";
  return pathname === sectionPath || pathname.startsWith(`${sectionPath}/`);
}
