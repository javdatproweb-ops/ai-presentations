import { notFound } from "next/navigation";
import { getProjectById } from "@/server/db/repository";
import { WorkspaceShell } from "@/components/editor/WorkspaceShell";

export const dynamic = "force-dynamic";

interface EditorPageProps {
  params: Promise<{ id: string }>;
}

export default async function EditorPage({ params }: EditorPageProps) {
  const { id } = await params;
  const project = await getProjectById(id);

  if (!project) {
    notFound();
  }

  return <WorkspaceShell initialProject={project} />;
}
