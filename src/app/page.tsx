import { listCustomStyles, listProjects } from "@/server/db/repository";
import { ProjectsDashboard } from "@/components/dashboard/ProjectsDashboard";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const [projects, customStyles] = await Promise.all([
    listProjects(),
    listCustomStyles(),
  ]);

  return (
    <ProjectsDashboard
      initialProjects={projects}
      initialCustomThemes={customStyles}
    />
  );
}
