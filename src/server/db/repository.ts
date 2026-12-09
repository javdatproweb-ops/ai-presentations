import { desc, eq } from "drizzle-orm";
import { nanoid } from "nanoid";
import { ensureDatabaseReady } from "./index";
import { customStylesTable, presentationsTable } from "./schema";
import type {
  DesignThemeTokens,
  PresentationDocument,
  PresentationSourceType,
  ProjectSummary,
  Slide,
} from "@/types/presentation";

function parseSlideSafe(raw: string | null): Slide | null {
  if (!raw) return null;
  try {
    return JSON.parse(raw) as Slide;
  } catch {
    return null;
  }
}

export async function listProjects(): Promise<ProjectSummary[]> {
  const db = await ensureDatabaseReady();
  const rows = await db
    .select({
      id: presentationsTable.id,
      title: presentationsTable.title,
      themeId: presentationsTable.themeId,
      slideCount: presentationsTable.slideCount,
      sourceType: presentationsTable.sourceType,
      firstSlideJson: presentationsTable.firstSlideJson,
      createdAt: presentationsTable.createdAt,
      updatedAt: presentationsTable.updatedAt,
    })
    .from(presentationsTable)
    .orderBy(desc(presentationsTable.updatedAt));

  return rows.map((row) => ({
    id: row.id,
    title: row.title,
    themeId: row.themeId,
    slideCount: row.slideCount,
    sourceType: row.sourceType as PresentationSourceType,
    firstSlide: parseSlideSafe(row.firstSlideJson),
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  }));
}

export async function getProjectById(
  id: string
): Promise<PresentationDocument | null> {
  const db = await ensureDatabaseReady();
  const rows = await db
    .select()
    .from(presentationsTable)
    .where(eq(presentationsTable.id, id))
    .limit(1);

  const row = rows[0];
  if (!row) return null;

  try {
    return JSON.parse(row.documentJson) as PresentationDocument;
  } catch {
    return null;
  }
}

export async function upsertProject(
  doc: PresentationDocument
): Promise<PresentationDocument> {
  const db = await ensureDatabaseReady();
  const now = Date.now();
  const normalized: PresentationDocument = {
    ...doc,
    updatedAt: now,
    createdAt: doc.createdAt || now,
  };

  const payload = {
    id: normalized.id,
    title: normalized.title.trim() || "Без названия",
    themeId: normalized.themeId,
    slideCount: normalized.slides.length,
    sourceType: normalized.sourceType,
    documentJson: JSON.stringify(normalized),
    firstSlideJson: normalized.slides[0]
      ? JSON.stringify(normalized.slides[0])
      : null,
    createdAt: normalized.createdAt,
    updatedAt: normalized.updatedAt,
  };

  await db
    .insert(presentationsTable)
    .values(payload)
    .onConflictDoUpdate({
      target: presentationsTable.id,
      set: {
        title: payload.title,
        themeId: payload.themeId,
        slideCount: payload.slideCount,
        sourceType: payload.sourceType,
        documentJson: payload.documentJson,
        firstSlideJson: payload.firstSlideJson,
        updatedAt: payload.updatedAt,
      },
    });

  return normalized;
}

export async function renameOrPatchProject(
  id: string,
  patch: {
    title?: string;
    themeId?: string;
    document?: PresentationDocument;
  }
): Promise<PresentationDocument | null> {
  const existing = await getProjectById(id);
  if (!existing) return null;

  const baseDoc = patch.document ? { ...patch.document, id } : { ...existing };
  if (typeof patch.title === "string" && patch.title.trim().length > 0) {
    baseDoc.title = patch.title.trim();
  }
  if (typeof patch.themeId === "string" && patch.themeId.trim().length > 0) {
    baseDoc.themeId = patch.themeId.trim();
  }

  return upsertProject(baseDoc);
}

export async function duplicateProjectById(
  id: string
): Promise<PresentationDocument | null> {
  const source = await getProjectById(id);
  if (!source) return null;

  const now = Date.now();
  const copy: PresentationDocument = {
    ...structuredClone(source),
    id: nanoid(10),
    title: `${source.title} (копия)`,
    createdAt: now,
    updatedAt: now,
  };

  return upsertProject(copy);
}

export async function deleteProjectById(id: string): Promise<boolean> {
  const db = await ensureDatabaseReady();
  const existing = await getProjectById(id);
  if (!existing) return false;

  await db.delete(presentationsTable).where(eq(presentationsTable.id, id));
  return true;
}

export async function listCustomStyles(): Promise<DesignThemeTokens[]> {
  const db = await ensureDatabaseReady();
  const rows = await db
    .select()
    .from(customStylesTable)
    .orderBy(desc(customStylesTable.createdAt));

  const parsed: DesignThemeTokens[] = [];
  for (const row of rows) {
    try {
      parsed.push(JSON.parse(row.tokensJson) as DesignThemeTokens);
    } catch {
      // skip invalid entry
    }
  }
  return parsed;
}

export async function saveCustomStyle(
  theme: DesignThemeTokens
): Promise<DesignThemeTokens> {
  const db = await ensureDatabaseReady();
  const now = Date.now();
  const normalized: DesignThemeTokens = {
    ...theme,
    isBuiltin: false,
  };

  await db
    .insert(customStylesTable)
    .values({
      id: normalized.id,
      name: normalized.name,
      prompt: normalized.prompt || normalized.description,
      tokensJson: JSON.stringify(normalized),
      createdAt: now,
    })
    .onConflictDoUpdate({
      target: customStylesTable.id,
      set: {
        name: normalized.name,
        prompt: normalized.prompt || normalized.description,
        tokensJson: JSON.stringify(normalized),
      },
    });

  return normalized;
}

export async function deleteCustomStyleById(id: string): Promise<boolean> {
  const db = await ensureDatabaseReady();
  const existing = await db
    .select({ id: customStylesTable.id })
    .from(customStylesTable)
    .where(eq(customStylesTable.id, id))
    .limit(1);

  if (existing.length === 0) return false;

  await db.delete(customStylesTable).where(eq(customStylesTable.id, id));
  return true;
}
