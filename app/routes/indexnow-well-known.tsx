import type { Route } from "./+types/indexnow-well-known";
import { tryIndexNowKeyPlainTextResponse } from "~/lib/indexnow.server";

/** `GET /.well-known/indexnow/{INDEXNOW_KEY}.txt`: the key file (`keyLocation` in IndexNow submissions). */
export async function loader({ params }: Route.LoaderArgs) {
  const segment = params.indexnowWellKey ?? "";
  const res = tryIndexNowKeyPlainTextResponse(segment);
  return res ?? new Response("Not found", { status: 404, headers: { "Content-Type": "text/plain; charset=utf-8" } });
}
