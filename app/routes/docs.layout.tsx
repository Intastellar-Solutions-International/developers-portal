import { Outlet } from "react-router";

export default function DocsLayout() {
  return (
    <div className="mx-auto max-w-7xl px-4 py-8 lg:py-10">
      <Outlet />
    </div>
  );
}
