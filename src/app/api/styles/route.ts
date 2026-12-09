import { NextResponse } from "next/server";
import { z } from "zod";
import { BUILTIN_THEMES } from "@/lib/themes/builtinThemes";
import {
  deleteCustomStyleById,
  listCustomStyles,
  saveCustomStyle,
} from "@/server/db/repository";
import type { DesignThemeTokens } from "@/types/presentation";

const SaveStyleBodySchema = z.object({
  theme: z.custom<DesignThemeTokens>(),
});

export async function GET() {
  try {
    const customThemes = await listCustomStyles();
    return NextResponse.json({
      builtinThemes: BUILTIN_THEMES,
      customThemes,
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Не удалось загрузить стили";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const parsed = SaveStyleBodySchema.safeParse(body);

    if (!parsed.success || !parsed.data.theme?.id || !parsed.data.theme?.name) {
      return NextResponse.json(
        { error: "Некорректный формат дизайн-стиля" },
        { status: 400 }
      );
    }

    const saved = await saveCustomStyle(parsed.data.theme);
    return NextResponse.json({ theme: saved }, { status: 201 });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Ошибка сохранения стиля";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  const { searchParams } = new URL(request.url);
  const id = searchParams.get("id")?.trim();

  if (!id) {
    return NextResponse.json(
      { error: "Не указан идентификатор стиля (id)" },
      { status: 400 }
    );
  }

  if (BUILTIN_THEMES.some((t) => t.id === id)) {
    return NextResponse.json(
      { error: "Встроенные системные стили нельзя удалить" },
      { status: 400 }
    );
  }

  const deleted = await deleteCustomStyleById(id);
  if (!deleted) {
    return NextResponse.json({ error: "Стиль не найден" }, { status: 404 });
  }

  return NextResponse.json({ deleted: true, id });
}
