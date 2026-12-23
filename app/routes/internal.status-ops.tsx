import { useEffect, useRef, useState } from "react";
import { Link, NavLink, Outlet, useLoaderData, useLocation, useNavigation, useSearchParams } from "react-router";

import type { Route } from "./+types/internal.status-ops";
import { code } from "~/components/status-ops-ui";
import { listManualIncidentsForAdmin } from "~/lib/status-manual-incidents.server";
import { listMaintenanceWindowsForAdmin } from "~/lib/status-maintenance-db.server";
import { DONE_MESSAGE, OPS_BASE } from "~/lib/status-ops";
import { opsGate } from "~/lib/status-ops.server";
import { getLatestStatusSnapshot } from "~/lib/status-snapshot.server";
import { OPS_TIME_ZONE } from "~/lib/zoned-time";

export function meta() {
  return [{ title: "Status operations · inta.dev" }, { name: "robots", content: "noindex, nofollow" }];
}

export async function loader({ request }: Route.LoaderArgs) {
  const gate = await opsGate(request);
  if (gate.mode !== "ok") return { gate };
  const now = Date.now();
  const [snapshot, incidents, maintenance] = await Promise.all([
    getLatestStatusSnapshot(),
    listManualIncidentsForAdmin(200),
    listMaintenanceWindowsForAdmin(100),
  ]);
  return {
    gate,
    counts: {
      failing: snapshot?.results.filter((r) => !r.ok).length ?? 0,
      openIncidents: incidents.filter((e) => !e.deletedAt && e.severity !== "resolved").length,
      upcomingMaintenance: maintenance.filter((w) => w.endsAt.getTime() > now).length,
    },
  };
}

function Gate({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="mx-auto max-w-2xl px-4 py-16">
      <h1 className="text-xl font-semibold tracking-tight text-fg">{title}</h1>
      <div className="mt-2 text-sm text-fg-muted">{children}</div>
    </div>
  );
}

const NEW_ITEMS = [
  { to: `${OPS_BASE}/incidents/new`, label: "Incident", hint: "Tell customers something is wrong" },
  { to: `${OPS_BASE}/reports/new`, label: "Post-incident report", hint: "Explain what happened afterwards" },
  { to: `${OPS_BASE}/maintenance/new`, label: "Scheduled maintenance", hint: "Announce planned work" },
  { to: `${OPS_BASE}/monitors/new`, label: "Monitor", hint: "Check a new URL every minute" },
];

function NewMenu() {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const location = useLocation();
  useEffect(() => setOpen(false), [location.pathname]);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        ref.current?.querySelector<HTMLButtonElement>("button")?.focus();
      }
    };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);
  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="btn-primary flex w-full items-center justify-center gap-1.5 px-3 py-2 text-sm"
      >
        <svg aria-hidden="true" viewBox="0 0 16 16" className="size-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
          <path d="M8 3v10M3 8h10" />
        </svg>
        New
      </button>
      {open ? (
        <div role="menu" className="absolute left-0 z-20 mt-1.5 w-64 overflow-hidden rounded-lg border border-line bg-surface py-1 shadow-lg">
          {NEW_ITEMS.map((item) => (
            <Link key={item.to} role="menuitem" to={item.to} className="block px-3 py-2 hover:bg-subtle focus:bg-subtle focus:outline-none">
              <span className="block text-sm font-medium text-fg">{item.label}</span>
              <span className="block text-xs text-fg-subtle">{item.hint}</span>
            </Link>
          ))}
        </div>
      ) : null}
    </div>
  );
}

function NavItem({ to, end, children, count, alert }: { to: string; end?: boolean; children: React.ReactNode; count?: number; alert?: boolean }) {
  return (
    <NavLink
      to={to}
      end={end}
      className={({ isActive }) =>
        `flex shrink-0 items-center justify-between gap-3 rounded-lg px-3 py-1.5 text-sm ${isActive ? "bg-subtle font-medium text-fg" : "text-fg-muted hover:bg-subtle hover:text-fg"}`
      }
    >
      {children}
      {count ? (
        <span
          className={`min-w-5 rounded-full px-1.5 text-center text-xs font-semibold tabular-nums ${alert ? "bg-red-100 text-red-700 dark:bg-red-950/60 dark:text-red-300" : "bg-surface text-fg-muted ring-1 ring-line"}`}
        >
          {count}
        </span>
      ) : null}
    </NavLink>
  );
}

/** Confirmation after a redirect (`?done=…`), gone on the next navigation. */
function DoneFlash() {
  const [params] = useSearchParams();
  const done = params.get("done");
  const message = done ? DONE_MESSAGE[done] : null;
  if (!message) return null;
  return (
    <p
      className="mb-6 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-900 dark:border-emerald-900/50 dark:bg-emerald-950/40 dark:text-emerald-100"
      role="status"
    >
      {message}
    </p>
  );
}

export default function StatusOpsLayout() {
  const data = useLoaderData<typeof loader>();
  const navigation = useNavigation();
  const { gate } = data;

  if (gate.mode === "disabled") {
    return (
      <Gate title="Status operations">
        This route is disabled. Set <code className={code}>STATUS_ADMIN_EMAILS</code> to a comma-separated list of operator emails.
      </Gate>
    );
  }
  if (gate.mode === "unauthenticated") {
    return (
      <Gate title="Status operations">
        Sign in with an allowed account, then open this URL again.{" "}
        <a href="/account/login" className="text-accent hover:text-accent-hover">
          Sign in →
        </a>
      </Gate>
    );
  }
  if (gate.mode === "forbidden") {
    return (
      <Gate title="Not authorized">
        Signed in as {gate.email}, but this address is not in <code className={code}>STATUS_ADMIN_EMAILS</code>.
      </Gate>
    );
  }
  if (gate.mode === "no_mongo") {
    return (
      <Gate title="MongoDB required">
        Configure <code className={code}>MONGODB_URI</code> for this project. Signed in as {gate.email}.
      </Gate>
    );
  }

  const counts = "counts" in data && data.counts ? data.counts : { failing: 0, openIncidents: 0, upcomingMaintenance: 0 };
  return (
    <div className="mx-auto grid max-w-6xl grid-cols-[minmax(0,1fr)] gap-6 px-4 py-8 lg:grid-cols-[13rem_minmax(0,1fr)] lg:gap-10 lg:py-10">
      <aside className="min-w-0 lg:sticky lg:top-20 lg:self-start">
        <p className="mb-3 hidden text-xs font-semibold uppercase tracking-wide text-fg-subtle lg:block">Status operations</p>
        <div className="flex items-center gap-3 lg:block">
          <div className="w-24 shrink-0 lg:w-auto">
            <NewMenu />
          </div>
          <nav aria-label="Status operations" className="-mx-1 flex min-w-0 gap-1 overflow-x-auto px-1 lg:mx-0 lg:mt-4 lg:flex-col lg:overflow-visible lg:px-0">
            <NavItem to={OPS_BASE} end>
              Overview
            </NavItem>
            <NavItem to={`${OPS_BASE}/incidents`} count={counts.openIncidents} alert>
              Incidents
            </NavItem>
            <NavItem to={`${OPS_BASE}/maintenance`} count={counts.upcomingMaintenance}>
              Maintenance
            </NavItem>
            <NavItem to={`${OPS_BASE}/monitors`} count={counts.failing} alert>
              Monitors
            </NavItem>
          </nav>
        </div>
        <div className="mt-6 hidden space-y-2 border-t border-line pt-4 text-xs text-fg-subtle lg:block">
          <a href="/status" target="_blank" rel="noreferrer" className="block text-accent hover:underline">
            Public status page ↗
          </a>
          <p className="break-all">{gate.email}</p>
          <p>Times: Danish ({OPS_TIME_ZONE}), stored in UTC.</p>
        </div>
      </aside>
      <div className={`min-w-0 ${navigation.state === "loading" ? "opacity-70 transition-opacity" : ""}`}>
        <DoneFlash />
        <Outlet />
      </div>
    </div>
  );
}
