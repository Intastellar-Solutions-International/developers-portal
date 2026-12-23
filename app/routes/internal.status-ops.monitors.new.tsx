import { Link, useLoaderData } from "react-router";

import type { Route } from "./+types/internal.status-ops.monitors.new";
import { ActionError, MonitorForm, PageHeader, card } from "~/components/status-ops-ui";
import { OPS_BASE, opsMeta } from "~/lib/status-ops";
import { opsAction, opsLoader } from "~/lib/status-ops.server";

export const meta = () => opsMeta("New monitor");

export async function loader({ request }: Route.LoaderArgs) {
  return opsLoader(request, async () => ({}));
}

export async function action(args: Route.ActionArgs) {
  return opsAction(args);
}

export default function OpsNewMonitor() {
  const d = useLoaderData<typeof loader>();
  if (d.gated) return null;
  return (
    <div className="space-y-6">
      <div>
        <Link to={`${OPS_BASE}/monitors`} className="text-sm text-fg-subtle hover:text-fg">
          ← Monitors
        </Link>
        <div className="mt-2">
          <PageHeader title="New monitor" intro="A URL checked every minute. It gets its own row and uptime bar on /status." />
        </div>
      </div>
      <ActionError />
      <section className={`${card} max-w-2xl`}>
        <MonitorForm />
      </section>
    </div>
  );
}
