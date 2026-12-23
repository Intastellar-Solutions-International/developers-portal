import { Form, Link, useLoaderData } from "react-router";

import type { Route } from "./+types/internal.status-ops.maintenance";
import { ActionError, PageHeader, card, code, dangerLink, maintenanceRange } from "~/components/status-ops-ui";
import { OPS_BASE, opsMeta, type OpsMaintenance } from "~/lib/status-ops";
import { loadMaintenance, opsAction, opsLoader, opsMonitors } from "~/lib/status-ops.server";
import { formatUtcShort } from "~/lib/zoned-time";

export const meta = () => opsMeta("Maintenance");

export async function loader({ request }: Route.LoaderArgs) {
  return opsLoader(request, async () => {
    const now = Date.now();
    const all = await loadMaintenance();
    return {
      monitors: opsMonitors(),
      upcoming: all
        .filter((w) => Date.parse(w.endsAt) > now)
        .sort((a, b) => a.startsAt.localeCompare(b.startsAt))
        .map((w) => ({ ...w, ongoing: Date.parse(w.startsAt) <= now })),
      past: all.filter((w) => Date.parse(w.endsAt) <= now).sort((a, b) => b.startsAt.localeCompare(a.startsAt)),
    };
  });
}

export async function action(args: Route.ActionArgs) {
  return opsAction(args);
}

export default function OpsMaintenance() {
  const d = useLoaderData<typeof loader>();
  if (d.gated) return null;
  const monitorNames = (ids: string[]) => d.monitors.filter((m) => ids.includes(m.id)).map((m) => m.name).join(", ") || ids.join(", ");

  const list = (items: (OpsMaintenance & { ongoing?: boolean })[]) => (
    <ul className="divide-y divide-line">
      {items.map((w) => (
        <li key={w.id} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0">
            <p className="font-medium text-fg">
              {w.title} <span className="font-mono text-xs font-normal text-fg-subtle">{w.id}</span>
              {w.ongoing ? (
                <span className="ml-2 rounded-full bg-sky-100 px-2 py-0.5 text-xs font-semibold text-sky-950 dark:bg-sky-950/50 dark:text-sky-100">
                  In progress
                </span>
              ) : null}
            </p>
            <p className="mt-0.5 text-xs tabular-nums text-fg-subtle">
              {maintenanceRange(w.startsAt, w.endsAt)} · starts {formatUtcShort(w.startsAt)}
            </p>
            {w.summary ? <p className="mt-1 text-sm text-fg-muted">{w.summary}</p> : null}
            {w.affectedTargetIds.length ? <p className="mt-0.5 text-xs text-fg-subtle">Monitors: {monitorNames(w.affectedTargetIds)}</p> : null}
          </div>
          <Form
            method="post"
            onSubmit={(e) => {
              if (!confirm(`Delete the maintenance window “${w.title}”? Subscribers aren't told.`)) e.preventDefault();
            }}
          >
            <input type="hidden" name="intent" value="delete-maintenance" />
            <input type="hidden" name="id" value={w.id} />
            <button type="submit" className={dangerLink}>
              Delete
            </button>
          </Form>
        </li>
      ))}
    </ul>
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Maintenance"
        intro={
          <>
            Planned work shown on /status. Merged with <code className={code}>STATUS_MAINTENANCE_JSON</code>; a window here wins on the same ID.
          </>
        }
        actions={
          <Link to={`${OPS_BASE}/maintenance/new`} className="btn-primary px-3 py-1.5 text-sm">
            Schedule maintenance
          </Link>
        }
      />
      <ActionError />
      <section className={card} aria-labelledby="upcoming-heading">
        <h2 id="upcoming-heading" className="text-lg font-medium text-fg">
          Upcoming and in progress ({d.upcoming.length})
        </h2>
        {d.upcoming.length ? <div className="mt-2">{list(d.upcoming)}</div> : <p className="mt-1 text-sm text-fg-subtle">Nothing scheduled.</p>}
      </section>
      <section className={card} aria-labelledby="past-heading">
        <h2 id="past-heading" className="text-lg font-medium text-fg">
          Past ({d.past.length})
        </h2>
        {d.past.length ? <div className="mt-2">{list(d.past)}</div> : <p className="mt-1 text-sm text-fg-subtle">None.</p>}
      </section>
    </div>
  );
}
