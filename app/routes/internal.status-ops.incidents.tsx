import { Link, NavLink, useLoaderData, useSearchParams } from "react-router";

import type { Route } from "./+types/internal.status-ops.incidents";
import { ActionError, ImpactBadge, ImportNoticeForm, PageHeader, ReportBadge, StatusBadge, card } from "~/components/status-ops-ui";
import { OPS_BASE, opsMeta } from "~/lib/status-ops";
import { loadIncidents, opsAction, opsLoader, opsMonitors } from "~/lib/status-ops.server";

export const meta = () => opsMeta("Incidents");

export async function loader({ request }: Route.LoaderArgs) {
  return opsLoader(request, async (email) => ({ email, incidents: await loadIncidents(), monitors: opsMonitors() }));
}

export async function action(args: Route.ActionArgs) {
  return opsAction(args);
}

export default function OpsIncidents() {
  const d = useLoaderData<typeof loader>();
  const [params] = useSearchParams();
  if (d.gated) return null;
  const archivedView = params.get("view") === "archived";
  const active = d.incidents.filter((e) => !e.archived);
  const archived = d.incidents.filter((e) => e.archived);
  const open = active.filter((e) => e.status !== "resolved");
  const resolved = active.filter((e) => e.status === "resolved");
  const names = (ids: string[]) => d.monitors.filter((m) => ids.includes(m.id)).map((m) => m.name);

  const tab = (archivedTab: boolean) =>
    `rounded-md px-3 py-1 text-sm ${archivedTab === archivedView ? "bg-surface font-medium text-fg shadow-sm ring-1 ring-line" : "text-fg-muted hover:text-fg"}`;

  const rows = (list: typeof d.incidents) => (
    <ul className="divide-y divide-line">
      {list.map((e) => (
        <li key={e.id}>
          <Link to={`${OPS_BASE}/incidents/${e.id}`} className="-mx-2 block rounded-lg px-2 py-3 hover:bg-subtle">
            <p className="font-medium text-fg">{e.title}</p>
            <p className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-fg-subtle">
              <StatusBadge status={e.status} />
              <ImpactBadge impact={e.impact} />
              <ReportBadge state={e.reportState} />
              <span>
                {e.archived ? `archived ${e.archivedAtLabel}` : `started ${e.createdAtLabel}`}
                {names(e.affectedTargetIds).length ? ` · ${names(e.affectedTargetIds).join(", ")}` : ""}
              </span>
            </p>
          </Link>
        </li>
      ))}
    </ul>
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Incidents"
        intro="Notices shown on /status under “Operator notices”. Open one to post an update, edit it or write its report."
        actions={
          <Link to={`${OPS_BASE}/incidents/new`} className="btn-primary px-3 py-1.5 text-sm">
            New incident
          </Link>
        }
      />
      <ActionError />
      <div className="inline-flex rounded-lg bg-subtle p-1" role="tablist" aria-label="Which notices">
        <NavLink to="?" replace className={tab(false)} role="tab" aria-selected={!archivedView} end>
          Published ({active.length})
        </NavLink>
        <NavLink to="?view=archived" replace className={tab(true)} role="tab" aria-selected={archivedView}>
          Archived ({archived.length})
        </NavLink>
      </div>

      {archivedView ? (
        <section className={card}>
          <p className="text-xs text-fg-subtle">Hidden from /status, the RSS feed and uptime. Open one to restore it exactly as it was.</p>
          {archived.length ? <div className="mt-2">{rows(archived)}</div> : <p className="mt-3 text-sm text-fg-subtle">Nothing archived.</p>}
        </section>
      ) : (
        <>
          <section className={card} aria-labelledby="open-heading">
            <h2 id="open-heading" className="text-lg font-medium text-fg">
              Open ({open.length})
            </h2>
            {open.length ? <div className="mt-2">{rows(open)}</div> : <p className="mt-1 text-sm text-fg-subtle">No open incidents.</p>}
          </section>
          <section className={card} aria-labelledby="resolved-heading">
            <h2 id="resolved-heading" className="text-lg font-medium text-fg">
              Resolved ({resolved.length})
            </h2>
            {resolved.length ? <div className="mt-2">{rows(resolved)}</div> : <p className="mt-1 text-sm text-fg-subtle">None yet.</p>}
          </section>
          <ImportNoticeForm monitors={d.monitors} email={d.email} />
        </>
      )}
    </div>
  );
}
