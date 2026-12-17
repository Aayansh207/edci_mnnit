import { notFound } from "next/navigation";
import Workspace from "@/features/admin/workspace";

export default function PreviewLayout({ children }) {
  if (process.env.NODE_ENV !== "development") notFound();
  return (
    <Workspace preview account={{ id: "preview", name: "Yash Pandey", role: "ADMIN" }}>
      {children}
    </Workspace>
  );
}
