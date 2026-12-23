import { NotFoundView } from "~/components/error-page";

/** Kept as its own export for the catch-all route; the view lives with the other error pages. */
export function NotFoundPage() {
  return <NotFoundView />;
}
