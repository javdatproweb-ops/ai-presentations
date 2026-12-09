import { NextResponse } from "next/server";
import { z } from "zod";
import { nanoid } from "nanoid";
import { listProjects, upsertProject } from "@/server/db/repository";
import { createBlankPresentation } from "@/lib/sampleDecks";
import { DEFAULT_THEME_ID } from "@/lib/themes/builtinThemes";
import type { PresentationDocument } from "@/types/presentation";

const CreateProjectSchema = z.object({
  title: z.string().trim().min(1).max(160).optional(),
  themeId: z.string().trim().min(1).optional(),
  slideCount: z.number().int().min(3).max(20).optional(),
  importedDocument: z.custom<PresentationDocument>().optional(),
});

export async function GET() {
  try {
    const projects = await listProjects();
    return NextResponse.json({ projects });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Не удалось загрузить проекты";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const parsed = CreateProjectSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: "Некорректные параметры создания проекта" },
        { status: 400 }
      );
    }

    const { title, themeId, slideCount, importedDocument } = parsed.data;

    let doc: PresentationDocument;
    if (
      importedDocument &&
      Array.isArray(importedDocument.slides) &&
      importedDocument.slides.length > 0
    ) {
      const now = Date.now();
      doc = {
        ...importedDocument,
        id: nanoid(10),
        title: importedDocument.title?.trim() || "Импортированная презентация",
        themeId: importedDocument.themeId || DEFAULT_THEME_ID,
        createdAt: now,
        updatedAt: now,
      };
    } else {
      doc = createBlankPresentation({
        title: title || "Новая презентация",
        themeId: themeId || DEFAULT_THEME_ID,
        slideCount: slideCount ?? 4,
      });
    }

    const saved = await upsertProject(doc);
    return NextResponse.json({ project: saved }, { status: 201 });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Ошибка при создании проекта";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
