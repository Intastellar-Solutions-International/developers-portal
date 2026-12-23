import { Link, useLoaderData } from "react-router";

import type { Route } from "./+types/internal.status-ops.incidents.new";
import { ActionError, IncidentForm, PageHeader, card } from "~/components/status-ops-ui";
import { EMPTY_INCIDENT_DRAFT, OPS_BASE, incidentTemplateForMonitor, opsMeta, type IncidentDraft } from "~/lib/status-ops";
import { loadAudience, opsAction, opsLoader, opsMonitors } from "~/lib/status-ops.server";
import { buildStatusPageCopyTemplates } from "~/lib/status-page-copy";
import { utcIsoToZonedLocal } from "~/lib/zoned-time";

export const meta = () => opsMeta("New incident");

export async function loader({ request }: Route.LoaderArgs) {
  return opsLoader(request, async () => {
    const monitors = opsMonitors();
    // Prefill from "Create incident" on a failing monitor: ?monitor=<id>&start=<ISO>.
    const url = new URL(request.url);
    const monitor = monitors.find((m) => m.id === url.searchParams.get("monitor"));
    const start = url.searchParams.get("start");
    const startedAtLocal = start && !Number.isNaN(Date.parse(start)) ? utcIsoToZonedLocal(start) : "";
    let initial: IncidentDraft = EMPTY_INCIDENT_DRAFT;
    if (monitor) {
      const t = incidentTemplateForMonitor(monitor.id);
      initial = {
        ...(t?.draft ?? { ...EMPTY_INCIDENT_DRAFT, title: `${monitor.name}: problems` }),
        monitors: [monitor.id],
        startedAtLocal,
      };
    }
    return {
      monitors,
      initial,
      fromMonitor: monitor?.name ?? null,
      audience: await loadAudience(),
      publicCopy: buildStatusPageCopyTemplates("en"),
    };
  });
}

export async function action(args: Route.ActionArgs) {
  return opsAction(args);
}

export default function OpsNewIncident() {
  const d = useLoaderData<typeof loader>();
  if (d.gated) return null;
  return (
    <div className="space-y-6">
      <div>
        <Link to={`${OPS_BASE}/incidents`} className="text-sm text-fg-subtle hover:text-fg">
          ← Incidents
        </Link>
        <div className="mt-2">
          <PageHeader
            title="New incident"
            intro={
              d.fromMonitor
                ? `Prefilled from ${d.fromMonitor}: start time is when its latest failure began. Check the text before publishing.`
                : "Publishing puts the notice on /status straight away."
            }
          />
        </div>
      </div>
      <ActionError />
      <section className={card}>
        {/* key: a new prefill (another monitor) resets the form. */}
        <IncidentForm key={JSON.stringify(d.initial)} monitors={d.monitors} audience={d.audience} publicCopy={d.publicCopy} initial={d.initial} />
      </section>
    </div>
  );
}
