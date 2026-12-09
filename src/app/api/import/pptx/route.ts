import { NextResponse } from "next/server";
import { importPptxFromBuffer } from "@/modules/pptx-importer";
import { saveCustomStyle, upsertProject } from "@/server/db/repository";

export async function POST(request: Request) {
  try {
    const formData = await request.formData();
    const file = formData.get("file");
    const mode = String(formData.get("mode") || "preserve-design");

    if (!(file instanceof File)) {
      return NextResponse.json(
        { error: "Файл PPTX не передан" },
        { status: 400 }
      );
    }

    if (!file.name.toLowerCase().endsWith(".pptx")) {
      return NextResponse.json(
        { error: "Ожидается файл презентации в формате .pptx" },
        { status: 400 }
      );
    }

    const arrayBuffer = await file.arrayBuffer();
    const result = await importPptxFromBuffer(arrayBuffer, file.name);

    if (mode === "extract-only") {
      return NextResponse.json({
        mode: "extract-only",
        title: result.document.title,
        extractedPlainText: result.extractedPlainText,
        stats: result.stats,
      });
    }

    if (result.document.customThemeTokens) {
      await saveCustomStyle(result.document.customThemeTokens);
    }
    const saved = await upsertProject(result.document);

    return NextResponse.json({
      mode: "preserve-design",
      project: saved,
      stats: result.stats,
      extractedPlainText: result.extractedPlainText,
    });
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "Не удалось импортировать файл PPTX";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
