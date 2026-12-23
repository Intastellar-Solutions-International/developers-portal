import type { Route } from "./+types/api.status.json";
import { getStatusTargets, refreshStatusTargets } from "~/lib/status-targets.server";
import {
  formatDateTimeMediumUtc,
} from "~/lib/format-datetime";
import { isMongoConfigured } from "~/lib/mongodb.server";
import { getStatusDeployPublic } from "~/lib/status-deploy.server";
import { listFutureMaintenanceWindowsFromMongo } from "~/lib/status-maintenance-db.server";
import { getPublicMaintenanceWindows } from "~/lib/status-maintenance.server";
import { listManualIncidentsPublic } from "~/lib/status-manual-incidents.server";
import { alignSnapshotWithTargets, getLatestStatusSnapshot } from "~/lib/status-snapshot.server";

/** Public JSON for the status widget and integrations. */
export async function loader(_: Route.LoaderArgs) {
  await refreshStatusTargets();
  const mongoConfigured = isMongoConfigured();
  const [snapshot, deploy, mongoMaint, manualIncidents] = await Promise.all([
    getLatestStatusSnapshot(),
    getStatusDeployPublic(),
    mongoConfigured ? listFutureMaintenanceWindowsFromMongo() : Promise.resolve([]),
    mongoConfigured ? listManualIncidentsPublic(25) : Promise.resolve([]),
  ]);
  const maintenance = getPublicMaintenanceWindows(formatDateTimeMediumUtc, {
    mongoWindows: mongoMaint,
  });
  const body = JSON.stringify({
    // Same shape as before; monitors that were removed or paused are left out.
    snapshot: alignSnapshotWithTargets(snapshot, getStatusTargets()).snapshot,
    maintenance,
    deploy,
    manualIncidents,
  });

  return new Response(body, {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "public, s-maxage=60, stale-while-revalidate=120",
      "Access-Control-Allow-Origin": "*",
    },
  });
}
