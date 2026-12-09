import { NextResponse } from "next/server";
import { z } from "zod";
import {
  deleteProjectById,
  getProjectById,
  renameOrPatchProject,
} from "@/server/db/repository";
import type { PresentationDocument } from "@/types/presentation";

const PatchProjectSchema = z.object({
  title: z.string().trim().min(1).max(160).optional(),
  themeId: z.string().trim().min(1).optional(),
  document: z.custom<PresentationDocument>().optional(),
});

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function GET(_request: Request, context: RouteContext) {
  const { id } = await context.params;
  const project = await getProjectById(id);

  if (!project) {
    return NextResponse.json({ error: "Презентация не найдена" }, { status: 404 });
  }

  return NextResponse.json({ project });
}

export async function PATCH(request: Request, context: RouteContext) {
  try {
    const { id } = await context.params;
    const body = await request.json();
    const parsed = PatchProjectSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: "Некорректные данные обновления" },
        { status: 400 }
      );
    }

    const updated = await renameOrPatchProject(id, parsed.data);
    if (!updated) {
      return NextResponse.json(
        { error: "Презентация не найдена" },
        { status: 404 }
      );
    }

    return NextResponse.json({ project: updated });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Ошибка при сохранении проекта";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function DELETE(_request: Request, context: RouteContext) {
  const { id } = await context.params;
  const removed = await deleteProjectById(id);

  if (!removed) {
    return NextResponse.json({ error: "Презентация не найдена" }, { status: 404 });
  }

  return NextResponse.json({ deleted: true, id });
}
