import { useState } from "react";
import { Form, Link, useLoaderData } from "react-router";

import type { Route } from "./+types/internal.status-ops.incidents.$id.report";
import { ActionError, PageHeader, PublicPreview, ReportForm, StatusBadge, card, dangerLink } from "~/components/status-ops-ui";
import { getManualIncidentForAdmin, manualIncidentRowToPublic } from "~/lib/status-manual-incidents.server";
import type { IncidentReportText, ManualIncidentPublic } from "~/lib/status-manual-incidents";
import { OPS_BASE, opsMeta } from "~/lib/status-ops";
import { incidentRowToOps, opsAction, opsLoader, reportRowToOps } from "~/lib/status-ops.server";
import { buildStatusPageCopyTemplates } from "~/lib/status-page-copy";

export function meta({ data }: Route.MetaArgs) {
  return opsMeta(data && !data.gated && data.incident ? `Report: ${data.incident.title}` : "Post-incident report");
}

export async function loader({ request, params }: Route.LoaderArgs) {
  return opsLoader(request, async () => {
    const row = await getManualIncidentForAdmin(params.id);
    if (!row) return { incident: null };
    return {
      incident: incidentRowToOps(row),
      report: reportRowToOps(row),
      preview: manualIncidentRowToPublic(row),
      publicCopy: buildStatusPageCopyTemplates("en"),
    };
  });
}

export async function action(args: Route.ActionArgs) {
  return opsAction(args);
}

const EMPTY: IncidentReportText = { summary: "", rootCause: "", resolution: "", prevention: "" };

export default function OpsIncidentReport() {
  const d = useLoaderData<typeof loader>();
  const initial: IncidentReportText =
    !d.gated && d.incident && d.report
      ? { summary: d.report.summary, rootCause: d.report.rootCause, resolution: d.report.resolution, prevention: d.report.prevention }
      : EMPTY;
  const [text, setText] = useState<IncidentReportText>(initial);
  if (d.gated) return null;
  if (!d.incident) {
    return <PageHeader title="Incident not found" intro={<Link to={`${OPS_BASE}/reports/new`} className="text-accent hover:underline">Pick another incident</Link>} />;
  }
  const { incident: ev, report, preview, publicCopy } = d;
  const previewWithReport: ManualIncidentPublic = {
    ...preview,
    report: {
      summary: text.summary || "What happened…",
      rootCause: text.rootCause,
      resolution: text.resolution,
      prevention: text.prevention,
      publishedAt: "",
      publishedAtLabel: report?.publishedAtLabel ?? "when published",
    },
  };

  return (
    <div className="space-y-6">
      <div>
        <Link to={`${OPS_BASE}/incidents/${ev.id}`} className="text-sm text-fg-subtle hover:text-fg">
          ← {ev.title}
        </Link>
        <div className="mt-2">
          <PageHeader
            title={report ? "Post-incident report" : "New post-incident report"}
            intro={
              <span className="flex flex-wrap items-center gap-1.5">
                <StatusBadge status={ev.status} />
                <span>
                  {ev.title} · started {ev.createdAtLabel}
                  {ev.resolvedAtLabel ? ` · resolved ${ev.resolvedAtLabel}` : ""}
                </span>
              </span>
            }
            actions={
              report ? (
                <Form
                  method="post"
                  onSubmit={(e) => {
                    if (!confirm(report.publishedAtLabel ? "Delete this published report? It disappears from /status." : "Delete this draft?")) e.preventDefault();
                  }}
                >
                  <input type="hidden" name="intent" value="delete-report" />
                  <input type="hidden" name="incidentId" value={ev.id} />
                  <button type="submit" className={dangerLink}>
                    Delete report
                  </button>
                </Form>
              ) : null
            }
          />
        </div>
      </div>
      <ActionError />
      {ev.archived ? (
        <p className="rounded-lg bg-subtle px-3 py-2 text-sm text-fg-muted">This incident is archived, so its report isn't shown on /status either.</p>
      ) : null}
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,26rem)]">
        <section className={card}>
          <ReportForm
            incidentId={ev.id}
            resolved={ev.status === "resolved"}
            initial={initial}
            published={Boolean(report?.publishedAtLabel)}
            onChange={setText}
          />
        </section>
        <div className="xl:sticky xl:top-20 xl:self-start">
          <PublicPreview incident={previewWithReport} copy={publicCopy} caption="Preview: the incident on /status with this report" />
        </div>
      </div>
    </div>
  );
}
