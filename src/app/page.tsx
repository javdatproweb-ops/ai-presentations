import { listProjects } from "@/server/db/repository";
import { ProjectsDashboard } from "@/components/dashboard/ProjectsDashboard";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const projects = await listProjects();
  return <ProjectsDashboard initialProjects={projects} />;
}
