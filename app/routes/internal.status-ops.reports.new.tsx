import { Link, useLoaderData } from "react-router";

import type { Route } from "./+types/internal.status-ops.reports.new";
import { PageHeader, ReportBadge, StatusBadge, card, secondaryBtn } from "~/components/status-ops-ui";
import { OPS_BASE, opsMeta, type OpsIncident } from "~/lib/status-ops";
import { loadIncidents, opsLoader } from "~/lib/status-ops.server";

export const meta = () => opsMeta("New post-incident report");

export async function loader({ request }: Route.LoaderArgs) {
  return opsLoader(request, async () => ({ incidents: (await loadIncidents()).filter((e) => !e.archived) }));
}

export default function OpsNewReport() {
  const d = useLoaderData<typeof loader>();
  if (d.gated) return null;
  // Resolved incidents without a published report first: those are the ones to write up.
  const candidates = [...d.incidents].sort((a, b) => rank(a) - rank(b));
  function rank(e: OpsIncident) {
    if (e.status === "resolved" && e.reportState !== "published") return 0;
    if (e.status !== "resolved") return 1;
    return 2;
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="New post-incident report"
        intro="A report belongs to an incident and appears under it on /status once published. Which incident is it for?"
      />
      <section className={card}>
        {candidates.length ? (
          <ul className="divide-y divide-line">
            {candidates.map((e) => (
              <li key={e.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div className="min-w-0">
                  <p className="font-medium text-fg">{e.title}</p>
                  <p className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-fg-subtle">
                    <StatusBadge status={e.status} />
                    <ReportBadge state={e.reportState} />
                    {e.resolvedAtLabel ? `resolved ${e.resolvedAtLabel}` : `started ${e.createdAtLabel}`}
                  </p>
                </div>
                <Link
                  to={`${OPS_BASE}/incidents/${e.id}/report`}
                  className={rank(e) === 0 ? "btn-primary px-3 py-1.5 text-sm" : secondaryBtn}
                >
                  {e.reportState === "published" ? "Edit report" : e.reportState === "draft" ? "Continue draft" : e.status === "resolved" ? "Write report" : "Start draft"}
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-fg-subtle">
            There are no incidents yet.{" "}
            <Link to={`${OPS_BASE}/incidents/new`} className="text-accent hover:underline">
              Create an incident
            </Link>{" "}
            first.
          </p>
        )}
      </section>
    </div>
  );
}
