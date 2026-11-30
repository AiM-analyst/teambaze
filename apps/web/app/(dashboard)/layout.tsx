import { redirect } from "next/navigation";
import { ShellHost } from "../../components/shell/ShellHost";
import { getCurrentUser } from "../../lib/auth";

/* Club-admin shell. Server-guarded: no valid session -> sign in.
 * Handlers re-validate membership/permissions per request (see lib/auth). */
export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await getCurrentUser();
  if (!session) redirect("/sign-in?next=/overview");
  return <ShellHost>{children}</ShellHost>;
}
