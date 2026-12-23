import { Link, useLoaderData } from "react-router";

import type { Route } from "./+types/internal.status-ops.maintenance.new";
import { ActionError, MaintenanceForm, PageHeader, card } from "~/components/status-ops-ui";
import { OPS_BASE, opsMeta } from "~/lib/status-ops";
import { loadAudience, opsAction, opsLoader, opsMonitors } from "~/lib/status-ops.server";

export const meta = () => opsMeta("Schedule maintenance");

export async function loader({ request }: Route.LoaderArgs) {
  return opsLoader(request, async () => ({ monitors: opsMonitors(), audience: await loadAudience() }));
}

export async function action(args: Route.ActionArgs) {
  return opsAction(args);
}

export default function OpsNewMaintenance() {
  const d = useLoaderData<typeof loader>();
  if (d.gated) return null;
  return (
    <div className="space-y-6">
      <div>
        <Link to={`${OPS_BASE}/maintenance`} className="text-sm text-fg-subtle hover:text-fg">
          ← Maintenance
        </Link>
        <div className="mt-2">
          <PageHeader title="Schedule maintenance" intro="Shown on /status from now until it ends." />
        </div>
      </div>
      <ActionError />
      <section className={`${card} max-w-2xl`}>
        <MaintenanceForm monitors={d.monitors} audience={d.audience} />
      </section>
    </div>
  );
}
