export const ACADEMICS_PATH = "/student/academics-resume";

export function studentSection(pathname) {
  const section = pathname.split("/")[2] || "dashboard";
  if (section === "academics" || section === "resumes") return ACADEMICS_PATH;
  return `/student/${section}`;
}
