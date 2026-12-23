import { Link, useLoaderData } from "react-router";

import type { Route } from "./+types/internal.status-ops.monitors.$id";
import { ActionError, MonitorForm, PageHeader, card } from "~/components/status-ops-ui";
import { getCustomMonitor } from "~/lib/status-monitors-db.server";
import { OPS_BASE, opsMeta } from "~/lib/status-ops";
import { opsAction, opsLoader } from "~/lib/status-ops.server";

export function meta({ data }: Route.MetaArgs) {
  return opsMeta(data && !data.gated && data.monitor ? `Monitor: ${data.monitor.name}` : "Monitor");
}

export async function loader({ request, params }: Route.LoaderArgs) {
  return opsLoader(request, async () => {
    const row = await getCustomMonitor(params.id);
    return {
      monitor: row
        ? {
            id: row.id,
            name: row.name,
            url: row.url,
            method: row.method,
            paused: row.paused,
            expectStatus: row.expect?.status?.join(", ") ?? "",
            expectBody: row.expect?.bodyIncludes ?? "",
          }
        : null,
    };
  });
}

export async function action(args: Route.ActionArgs) {
  return opsAction(args);
}

export default function OpsEditMonitor() {
  const d = useLoaderData<typeof loader>();
  if (d.gated) return null;
  const back = (
    <Link to={`${OPS_BASE}/monitors`} className="text-sm text-fg-subtle hover:text-fg">
      ← Monitors
    </Link>
  );
  if (!d.monitor) {
    return (
      <div>
        {back}
        <div className="mt-2">
          <PageHeader title="Monitor not found" intro="Only monitors added here can be edited. Built-in ones are defined in code." />
        </div>
      </div>
    );
  }
  return (
    <div className="space-y-6">
      <div>
        {back}
        <div className="mt-2">
          <PageHeader title={d.monitor.name} intro={d.monitor.paused ? "Paused: not checked and not shown on /status." : "Changes apply from the next check."} />
        </div>
      </div>
      <ActionError />
      <section className={`${card} max-w-2xl`}>
        <MonitorForm existing={d.monitor} />
      </section>
    </div>
  );
}
