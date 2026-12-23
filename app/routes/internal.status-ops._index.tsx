import { Link, useLoaderData } from "react-router";

import type { Route } from "./+types/internal.status-ops._index";
import { formatDateTimeMediumUtc } from "~/lib/format-datetime";
import { ImpactBadge, PageHeader, ReportBadge, StatusBadge, card, maintenanceRange, newIncidentHref, secondaryBtn } from "~/components/status-ops-ui";
import { OPS_BASE, opsMeta, plural } from "~/lib/status-ops";
import { loadAudience, loadIncidents, loadMaintenance, loadMonitorStates, opsLoader } from "~/lib/status-ops.server";

export const meta = () => opsMeta("Overview");

const REPORT_WINDOW_MS = 30 * 24 * 60 * 60 * 1000;

export async function loader({ request }: Route.LoaderArgs) {
  return opsLoader(request, async () => {
    const [monitors, incidents, maintenance, audience] = await Promise.all([
      loadMonitorStates(1),
      loadIncidents(),
      loadMaintenance(),
      loadAudience(),
    ]);
    const now = Date.now();
    const active = incidents.filter((e) => !e.archived);
    return {
      monitors,
      open: active.filter((e) => e.status !== "resolved"),
      // Resolved in the last 30 days without a published report.
      needsReport: active.filter(
        (e) => e.status === "resolved" && e.reportState !== "published" && e.resolvedAt && now - Date.parse(e.resolvedAt) < REPORT_WINDOW_MS,
      ),
      recent: active.slice(0, 5),
      upcoming: maintenance
        .filter((w) => Date.parse(w.endsAt) > now)
        .sort((a, b) => a.startsAt.localeCompare(b.startsAt))
        .slice(0, 4)
        .map((w) => ({ ...w, ongoing: Date.parse(w.startsAt) <= now })),
      audience,
    };
  });
}

function Stat({ label, value, sub, to, tone }: { label: string; value: React.ReactNode; sub?: string; to?: string; tone?: "bad" | "good" }) {
  const body = (
    <>
      <p className="text-xs font-medium uppercase tracking-wide text-fg-subtle">{label}</p>
      <p
        className={`mt-1 text-2xl font-semibold tabular-nums ${tone === "bad" ? "text-red-600 dark:text-red-400" : tone === "good" ? "text-emerald-700 dark:text-emerald-400" : "text-fg"}`}
      >
        {value}
      </p>
      {sub ? <p className="mt-0.5 text-xs text-fg-subtle">{sub}</p> : null}
    </>
  );
  return to ? (
    <Link to={to} className="card block p-4 transition-colors hover:border-line-strong">
      {body}
    </Link>
  ) : (
    <div className="card p-4">{body}</div>
  );
}

export default function OpsOverview() {
  const d = useLoaderData<typeof loader>();
  if (d.gated) return null;
  const { monitors, open, needsReport, recent, upcoming, audience } = d;
  const checked = monitors.states.filter((s) => !s.paused);
  const failing = checked.filter((s) => s.ok === false);
  const passing = checked.filter((s) => s.ok).length;
  const attention = failing.length + open.length + needsReport.length;

  return (
    <div className="space-y-8">
      <PageHeader
        title="Overview"
        intro={monitors.checkedAtLabel ? `Last check ${monitors.checkedAtLabel}` : "No checks stored yet"}
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat
          label="Monitors"
          value={`${passing}/${checked.length}`}
          sub={failing.length ? `${failing.length} failing` : "All passing"}
          to={`${OPS_BASE}/monitors`}
          tone={failing.length ? "bad" : "good"}
        />
        <Stat label="Open incidents" value={open.length} sub={open.length ? "Not resolved yet" : "None open"} to={`${OPS_BASE}/incidents`} tone={open.length ? "bad" : undefined} />
        <Stat
          label="Maintenance"
          value={upcoming.length}
          sub={upcoming.some((w) => w.ongoing) ? "In progress now" : upcoming.length ? "Upcoming" : "Nothing scheduled"}
          to={`${OPS_BASE}/maintenance`}
        />
        <Stat
          label="Subscribers"
          value={audience.emailConfigured ? audience.incidentSubscribers : "—"}
          sub={audience.emailConfigured ? `incident alerts · ${audience.maintenanceSubscribers} maintenance` : "Email not configured"}
        />
      </div>

      <section className={card} aria-labelledby="attention-heading">
        <h2 id="attention-heading" className="text-lg font-medium text-fg">
          {attention ? `Needs attention (${attention})` : "Nothing needs attention"}
        </h2>
        {attention ? (
          <ul className="mt-3 divide-y divide-line">
            {failing.map((s) => (
              <li key={s.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div className="min-w-0">
                  <p className="flex items-center gap-2 font-medium text-fg">
                    <span aria-hidden="true" className="size-2.5 rounded-full bg-red-500" />
                    {s.name} is failing
                  </p>
                  <p className="pl-[18px] text-xs text-fg-subtle">
                    {s.error ?? (s.statusCode != null ? `HTTP ${s.statusCode}` : "No response")}
                    {s.failures[0] ? ` · since ${formatDateTimeMediumUtc(s.failures[0].startAt)}` : ""}
                  </p>
                </div>
                <Link to={newIncidentHref(s)} className="btn-primary px-3 py-1.5 text-sm">
                  Create incident
                </Link>
              </li>
            ))}
            {open.map((e) => (
              <li key={e.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div className="min-w-0">
                  <p className="font-medium text-fg">{e.title}</p>
                  <p className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-fg-subtle">
                    <StatusBadge status={e.status} /> <ImpactBadge impact={e.impact} /> started {e.createdAtLabel}
                    {e.updates.length ? ` · last update ${e.updates[e.updates.length - 1]!.atLabel}` : " · no updates yet"}
                  </p>
                </div>
                <Link to={`${OPS_BASE}/incidents/${e.id}`} className={secondaryBtn}>
                  Post update
                </Link>
              </li>
            ))}
            {needsReport.map((e) => (
              <li key={e.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div className="min-w-0">
                  <p className="font-medium text-fg">{e.title}</p>
                  <p className="mt-0.5 text-xs text-fg-subtle">
                    Resolved {e.resolvedAtLabel} · {e.reportState === "draft" ? "report is still a draft" : "no post-incident report yet"}
                  </p>
                </div>
                <Link to={`${OPS_BASE}/incidents/${e.id}/report`} className={secondaryBtn}>
                  {e.reportState === "draft" ? "Finish report" : "Write report"}
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-1 text-sm text-fg-subtle">All monitors pass, no incident is open and recent incidents have reports.</p>
        )}
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className={card} aria-labelledby="recent-heading">
          <div className="flex items-baseline justify-between gap-2">
            <h2 id="recent-heading" className="text-lg font-medium text-fg">
              Recent incidents
            </h2>
            <Link to={`${OPS_BASE}/incidents`} className="text-sm text-accent hover:underline">
              All incidents
            </Link>
          </div>
          {recent.length ? (
            <ul className="mt-3 divide-y divide-line">
              {recent.map((e) => (
                <li key={e.id} className="py-2.5">
                  <Link to={`${OPS_BASE}/incidents/${e.id}`} className="font-medium text-fg hover:text-accent">
                    {e.title}
                  </Link>
                  <p className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-fg-subtle">
                    <StatusBadge status={e.status} />
                    <ReportBadge state={e.reportState} />
                    {e.createdAtLabel}
                  </p>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-3 text-sm text-fg-subtle">No incidents yet.</p>
          )}
        </section>

        <section className={card} aria-labelledby="upcoming-heading">
          <div className="flex items-baseline justify-between gap-2">
            <h2 id="upcoming-heading" className="text-lg font-medium text-fg">
              Upcoming maintenance
            </h2>
            <Link to={`${OPS_BASE}/maintenance`} className="text-sm text-accent hover:underline">
              All maintenance
            </Link>
          </div>
          {upcoming.length ? (
            <ul className="mt-3 divide-y divide-line">
              {upcoming.map((w) => (
                <li key={w.id} className="py-2.5">
                  <p className="font-medium text-fg">
                    {w.title}
                    {w.ongoing ? (
                      <span className="ml-2 rounded-full bg-sky-100 px-2 py-0.5 text-xs font-semibold text-sky-950 dark:bg-sky-950/50 dark:text-sky-100">
                        In progress
                      </span>
                    ) : null}
                  </p>
                  <p className="mt-0.5 text-xs tabular-nums text-fg-subtle">{maintenanceRange(w.startsAt, w.endsAt)}</p>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-3 text-sm text-fg-subtle">
              Nothing scheduled.{" "}
              <Link to={`${OPS_BASE}/maintenance/new`} className="text-accent hover:underline">
                Schedule maintenance
              </Link>
            </p>
          )}
          {audience.emailConfigured ? (
            <p className="mt-4 text-xs text-fg-subtle">
              Announcing maintenance emails {plural(audience.maintenanceSubscribers + audience.opsEmails, "address", "addresses")}.
            </p>
          ) : null}
        </section>
      </div>
    </div>
  );
}
