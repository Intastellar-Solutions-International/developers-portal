import { useEffect, useState } from "react";
import { Form, Link, useLoaderData } from "react-router";

import type { Route } from "./+types/internal.status-ops.incidents.$id";
import {
  ActionError,
  EditIncidentForm,
  ImpactBadge,
  PageHeader,
  PublicPreview,
  StatusBadge,
  SubmitButton,
  UpdateStatusForm,
  card,
  dangerLink,
  secondaryBtn,
} from "~/components/status-ops-ui";
import { getManualIncidentForAdmin, manualIncidentRowToPublic } from "~/lib/status-manual-incidents.server";
import { OPS_BASE, capitalize, opsMeta } from "~/lib/status-ops";
import { incidentRowToOps, loadAudience, opsAction, opsLoader, opsMonitors, reportRowToOps } from "~/lib/status-ops.server";
import { buildStatusPageCopyTemplates } from "~/lib/status-page-copy";

export function meta({ data }: Route.MetaArgs) {
  return opsMeta(data && !data.gated && data.incident ? data.incident.title : "Incident");
}

export async function loader({ request, params }: Route.LoaderArgs) {
  return opsLoader(request, async () => {
    const row = await getManualIncidentForAdmin(params.id);
    if (!row) return { incident: null };
    return {
      incident: incidentRowToOps(row),
      report: reportRowToOps(row),
      preview: manualIncidentRowToPublic(row),
      monitors: opsMonitors(),
      audience: await loadAudience(),
      publicCopy: buildStatusPageCopyTemplates("en"),
    };
  });
}

export async function action(args: Route.ActionArgs) {
  return opsAction(args);
}

export default function OpsIncident() {
  const d = useLoaderData<typeof loader>();
  const [editing, setEditing] = useState(false);
  const [addingUpdate, setAddingUpdate] = useState(false);
  // New loader data means a save went through (errors don't revalidate): close the forms.
  useEffect(() => {
    setEditing(false);
    setAddingUpdate(false);
  }, [d]);
  if (d.gated) return null;
  if (!d.incident) {
    return (
      <PageHeader
        title="Incident not found"
        intro={
          <Link to={`${OPS_BASE}/incidents`} className="text-accent hover:underline">
            Back to incidents
          </Link>
        }
      />
    );
  }
  const { incident: ev, report, preview, monitors, audience, publicCopy } = d;
  const names = monitors.filter((m) => ev.affectedTargetIds.includes(m.id)).map((m) => m.name);
  const reportHref = `${OPS_BASE}/incidents/${ev.id}/report`;

  return (
    <div className="space-y-6">
      <div>
        <Link to={`${OPS_BASE}/incidents${ev.archived ? "?view=archived" : ""}`} className="text-sm text-fg-subtle hover:text-fg">
          ← Incidents
        </Link>
        <div className="mt-2">
          <PageHeader
            title={ev.title}
            intro={
              <span className="flex flex-wrap items-center gap-1.5">
                <StatusBadge status={ev.status} />
                <ImpactBadge impact={ev.impact} />
                <span>
                  Started {ev.createdAtLabel}
                  {ev.resolvedAtLabel ? ` · resolved ${ev.resolvedAtLabel}` : ""}
                  {names.length ? ` · ${names.join(", ")}` : ""}
                  {ev.editedAtLabel ? ` · edited ${ev.editedAtLabel}` : ""}
                </span>
              </span>
            }
            actions={
              ev.archived ? (
                <Form method="post">
                  <input type="hidden" name="intent" value="restore-incident" />
                  <input type="hidden" name="incidentId" value={ev.id} />
                  <SubmitButton className={secondaryBtn}>Restore to /status</SubmitButton>
                </Form>
              ) : (
                <>
                  <button type="button" onClick={() => setEditing((v) => !v)} className={secondaryBtn} aria-expanded={editing}>
                    {editing ? "Close editor" : "Edit"}
                  </button>
                  <Form
                    method="post"
                    onSubmit={(e) => {
                      if (!confirm("Remove this notice from the public status page? You can restore it from Archived.")) e.preventDefault();
                    }}
                  >
                    <input type="hidden" name="intent" value="archive-incident" />
                    <input type="hidden" name="incidentId" value={ev.id} />
                    <button type="submit" className={`${dangerLink} px-2`}>
                      Archive
                    </button>
                  </Form>
                </>
              )
            }
          />
        </div>
      </div>
      <ActionError />
      {ev.archived ? (
        <p className="rounded-lg bg-subtle px-3 py-2 text-sm text-fg-muted">
          Archived {ev.archivedAtLabel}. It's hidden from /status, the RSS feed and uptime.
        </p>
      ) : null}

      {editing ? (
        <section className={card} aria-label="Edit notice">
          <h2 className="mb-4 text-lg font-medium text-fg">Edit notice</h2>
          <EditIncidentForm ev={ev} monitors={monitors} onCancel={() => setEditing(false)} />
        </section>
      ) : null}

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,26rem)]">
        <div className="space-y-6">
          {!ev.archived ? (
            <section className={card} aria-labelledby="update-heading">
              <h2 id="update-heading" className="text-lg font-medium text-fg">
                {ev.status === "resolved" ? "Resolved" : "Post an update"}
              </h2>
              {ev.status !== "resolved" || addingUpdate ? (
                <div className="mt-4">
                  <UpdateStatusForm key={`${ev.status}-${ev.updates.length}`} ev={ev} audience={audience} />
                </div>
              ) : (
                <div className="mt-1 flex flex-wrap items-center justify-between gap-3">
                  <p className="text-sm text-fg-subtle">Post another update only if something changed, e.g. to reopen it.</p>
                  <button type="button" onClick={() => setAddingUpdate(true)} className={secondaryBtn}>
                    Add update / reopen
                  </button>
                </div>
              )}
            </section>
          ) : null}

          <section className={card} aria-labelledby="report-heading">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 id="report-heading" className="text-lg font-medium text-fg">
                  Post-incident report
                </h2>
                <p className="mt-1 text-sm text-fg-subtle">
                  {!report
                    ? ev.status === "resolved"
                      ? "Explain what happened, why, and what you're changing."
                      : "Write it once the incident is resolved. You can start a draft now."
                    : report.publishedAtLabel
                      ? `Published ${report.publishedAtLabel} · last saved ${report.updatedAtLabel}`
                      : `Draft, not public · last saved ${report.updatedAtLabel}`}
                </p>
              </div>
              <Link to={reportHref} className={report ? secondaryBtn : ev.status === "resolved" ? "btn-primary px-3 py-1.5 text-sm" : secondaryBtn}>
                {!report ? (ev.status === "resolved" ? "Write report" : "Start draft") : report.publishedAtLabel ? "Edit report" : "Continue draft"}
              </Link>
            </div>
            {report ? <p className="mt-3 line-clamp-3 whitespace-pre-wrap text-sm text-fg-muted">{report.summary}</p> : null}
          </section>

          <section className={card} aria-labelledby="timeline-heading">
            <h2 id="timeline-heading" className="text-lg font-medium text-fg">
              Timeline
            </h2>
            <ol className="mt-3 space-y-3 border-l-2 border-line pl-4 text-sm">
              {[...ev.updates].reverse().map((u) => (
                <li key={u.index}>
                  <p className="text-xs text-fg-subtle">
                    <span className="tabular-nums">{u.atLabel}</span> ·{" "}
                    {u.from === u.to ? capitalize(u.to) : `${capitalize(u.from)} → ${capitalize(u.to)}`}
                  </p>
                  {u.message ? <p className="mt-0.5 whitespace-pre-wrap text-fg-muted">{u.message}</p> : null}
                </li>
              ))}
              <li>
                <p className="text-xs text-fg-subtle">
                  <span className="tabular-nums">{ev.createdAtLabel}</span> · Published
                </p>
                <p className="mt-0.5 line-clamp-4 whitespace-pre-wrap text-fg-muted">{ev.body}</p>
              </li>
            </ol>
          </section>
        </div>

        <div className="xl:sticky xl:top-20 xl:self-start">
          <PublicPreview
            incident={preview}
            copy={publicCopy}
            caption={ev.archived ? "How it looked on /status (archived, hidden now)" : "As shown on /status"}
          />
        </div>
      </div>
    </div>
  );
}
