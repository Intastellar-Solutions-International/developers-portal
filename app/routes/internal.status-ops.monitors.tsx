import { Link, useLoaderData } from "react-router";

import type { Route } from "./+types/internal.status-ops.monitors";
import { ActionError, MonitorList, PageHeader, card } from "~/components/status-ops-ui";
import { OPS_BASE, opsMeta } from "~/lib/status-ops";
import { loadMonitorStates, opsAction, opsLoader } from "~/lib/status-ops.server";

export const meta = () => opsMeta("Monitors");

export async function loader({ request }: Route.LoaderArgs) {
  return opsLoader(request, async () => loadMonitorStates(5));
}

export async function action(args: Route.ActionArgs) {
  return opsAction(args);
}

export default function OpsMonitors() {
  const d = useLoaderData<typeof loader>();
  if (d.gated) return null;
  const failing = d.states.filter((s) => s.ok === false).length;
  const builtIn = d.states.filter((s) => s.source !== "custom").length;
  return (
    <div className="space-y-6">
      <PageHeader
        title="Monitors"
        intro={`${failing ? `${failing} failing` : "All passing"} · ${d.checkedAtLabel ? `last check ${d.checkedAtLabel}` : "no checks stored yet"}. A check passes on HTTP 2xx. Failures from the last 14 days.`}
        actions={
          <Link to={`${OPS_BASE}/monitors/new`} className="btn-primary px-3 py-1.5 text-sm">
            Add monitor
          </Link>
        }
      />
      <ActionError />
      <section className={card}>
        <MonitorList states={d.states} />
      </section>
      <p className="text-xs text-fg-subtle">
        {builtIn} built-in monitors are defined in code (or <code className="rounded bg-subtle px-1 font-mono">STATUS_CHECK_EXTRA_JSON</code>) and can't be changed here. Monitors you add can be edited, paused or deleted.
      </p>
    </div>
  );
}
