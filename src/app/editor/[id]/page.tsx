import { notFound } from "next/navigation";
import { getProjectById, listCustomStyles } from "@/server/db/repository";
import { WorkspaceShell } from "@/components/editor/WorkspaceShell";

export const dynamic = "force-dynamic";

interface EditorPageProps {
  params: Promise<{ id: string }>;
}

export default async function EditorPage({ params }: EditorPageProps) {
  const { id } = await params;
  const [project, customStyles] = await Promise.all([
    getProjectById(id),
    listCustomStyles(),
  ]);

  if (!project) {
    notFound();
  }

  return (
    <WorkspaceShell
      initialProject={project}
      initialCustomThemes={customStyles}
    />
  );
}
