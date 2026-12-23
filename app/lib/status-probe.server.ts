import type { StatusTarget } from "./status-targets.server";
import type { StatusProbeResult } from "./status-probe-result";

export type { StatusProbeResult, StatusRegionalSlice } from "./status-probe-result";
export { resolveRegionalSlices } from "./status-probe-result";

const TIMEOUT_MS = 12_000;

/**
 * Up only on a 2xx after redirects. Anything below 500 used to pass, so a page answering 404
 * (a broken deploy, a moved route) showed green.
 */
function httpOk(status: number): boolean {
  return status >= 200 && status < 300;
}

/** Read at most this much of a body when a check looks for text in it. */
const BODY_LIMIT = 256 * 1024;

async function readBodyText(res: Response): Promise<string> {
  if (!res.body) return "";
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let text = "";
  while (text.length < BODY_LIMIT) {
    const { done, value } = await reader.read();
    if (done) break;
    text += decoder.decode(value, { stream: true });
  }
  await reader.cancel().catch(() => {});
  return text;
}

export async function probeStatusTarget(target: StatusTarget): Promise<StatusProbeResult> {
  const method = target.method ?? "GET";
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  const started = Date.now();
  try {
    const post = method === "POST";
    const res = await fetch(target.url, {
      method,
      redirect: "follow",
      signal: controller.signal,
      headers: {
        Accept: "*/*",
        "User-Agent": "inta.dev-status-monitor/1.0",
        ...(post ? { "Content-Type": "application/x-www-form-urlencoded" } : {}),
      },
      ...(post ? { body: target.body ?? "" } : {}),
    });
    const statusOk = target.expect?.status?.length ? target.expect.status.includes(res.status) : httpOk(res.status);
    let error: string | null = statusOk ? null : `HTTP ${res.status}`;
    const needle = target.expect?.bodyIncludes;
    if (statusOk && needle && method !== "HEAD") {
      const text = await readBodyText(res);
      if (!text.includes(needle)) error = `Unexpected response (HTTP ${res.status})`;
    } else {
      await res.body?.cancel().catch(() => {});
    }
    const latencyMs = Date.now() - started;
    return {
      id: target.id,
      name: target.name,
      url: target.url,
      ok: error === null,
      statusCode: res.status,
      latencyMs,
      error,
    };
  } catch (err) {
    const latencyMs = Date.now() - started;
    const message =
      err instanceof Error
        ? err.name === "AbortError"
          ? "Timeout"
          : err.message
        : "Request failed";
    return {
      id: target.id,
      name: target.name,
      url: target.url,
      ok: false,
      statusCode: null,
      latencyMs,
      error: message,
    };
  } finally {
    clearTimeout(timer);
  }
}

export async function runStatusProbes(
  targets: StatusTarget[],
): Promise<StatusProbeResult[]> {
  return Promise.all(targets.map((t) => probeStatusTarget(t)));
}

export function overallOk(results: StatusProbeResult[]): boolean {
  return results.length > 0 && results.every((r) => r.ok);
}
