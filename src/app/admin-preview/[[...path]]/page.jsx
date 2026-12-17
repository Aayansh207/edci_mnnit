import { notFound } from "next/navigation";
import Workspace from "@/features/admin/workspace";
import Overview from "@/features/admin/overview";
import Interviews from "@/features/admin/interviews";
import Applications from "@/features/admin/applications";
import Openings from "@/features/admin/openings";
import Companies from "@/features/admin/companies";

export default function Preview({ params }) {
  if (process.env.NODE_ENV !== "development") notFound();
  const [section = "dashboard", id, extra] = params.path || [];
  const screens = {
    dashboard: Overview,
    companies: Companies,
    openings: Openings,
    applications: Applications,
    interviews: Interviews,
  };
  if (!Object.hasOwn(screens, section) || extra || (section === "dashboard" && id)) notFound();
  const Screen = screens[section];
  return (
    <Workspace preview account={{ id: "preview", name: "Yash Pandey", role: "ADMIN" }}>
      <Screen params={{ id }} />
    </Workspace>
  );
}
