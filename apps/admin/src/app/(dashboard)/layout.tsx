import { AppShell } from "@/components/shell/app-shell";
import { requireUser } from "@/lib/auth/session";
import { publicEnv } from "@/lib/env";

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  // Second check, after the request proxy: no session, no dashboard.
  const user = await requireUser();

  return (
    <AppShell email={user.email} environment={publicEnv.NEXT_PUBLIC_APP_ENV}>
      {children}
    </AppShell>
  );
}
