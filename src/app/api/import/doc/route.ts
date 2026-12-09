import { NextResponse } from "next/server";
import mammoth from "mammoth";
import { extractText } from "unpdf";

function htmlToStructuredText(html: string): string {
  return html
    .replace(/<h1[^>]*>([\s\S]*?)<\/h1>/gi, "\n# $1\n")
    .replace(/<h2[^>]*>([\s\S]*?)<\/h2>/gi, "\n## $1\n")
    .replace(/<h3[^>]*>([\s\S]*?)<\/h3>/gi, "\n### $1\n")
    .replace(/<li[^>]*>([\s\S]*?)<\/li>/gi, "\n- $1")
    .replace(/<\/tr>/gi, "\n")
    .replace(/<t[dh][^>]*>([\s\S]*?)<\/t[dh]>/gi, " | $1")
    .replace(/<\/p>/gi, "\n\n")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<img[^>]*>/gi, "")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export async function POST(request: Request) {
  try {
    const formData = await request.formData();
    const file = formData.get("file");

    if (!(file instanceof File)) {
      return NextResponse.json(
        { error: "Документ не передан" },
        { status: 400 }
      );
    }

    const fileName = file.name;
    const lower = fileName.toLowerCase();
    const cleanTitle =
      fileName.replace(/\.(docx|pdf|txt|md)$/i, "").trim() ||
      "Импортированный документ";

    const arrayBuffer = await file.arrayBuffer();

    if (lower.endsWith(".docx")) {
      const buffer = Buffer.from(arrayBuffer);
      const htmlRes = await mammoth.convertToHtml(
        { buffer },
        {
          convertImage: mammoth.images.imgElement(async () => ({ src: "" })),
        }
      );
      const extractedText = htmlToStructuredText(htmlRes.value);
      if (!extractedText) {
        return NextResponse.json(
          { error: "Документ DOCX не содержит текстовых данных" },
          { status: 400 }
        );
      }

      return NextResponse.json({
        sourceType: "docx",
        title: cleanTitle,
        extractedText,
        charCount: extractedText.length,
      });
    }

    if (lower.endsWith(".pdf")) {
      const uint8 = new Uint8Array(arrayBuffer);
      const pdfRes = await extractText(uint8, { mergePages: false });
      const pages = Array.isArray(pdfRes.text) ? pdfRes.text : [String(pdfRes.text)];
      const formattedPages = pages
        .map((pageText, idx) => {
          const clean = pageText.replace(/[ \t]+/g, " ").trim();
          return clean ? `## Страница ${idx + 1}\n${clean}` : "";
        })
        .filter(Boolean)
        .join("\n\n");

      if (!formattedPages) {
        return NextResponse.json(
          {
            error:
              "Не удалось извлечь текстовый слой из PDF (возможно, документ состоит только из сканов без OCR)",
          },
          { status: 400 }
        );
      }

      return NextResponse.json({
        sourceType: "pdf",
        title: cleanTitle,
        extractedText: formattedPages,
        pageCount: pdfRes.totalPages,
        charCount: formattedPages.length,
      });
    }

    if (lower.endsWith(".txt") || lower.endsWith(".md")) {
      const rawText = new TextDecoder("utf-8").decode(arrayBuffer).trim();
      if (!rawText) {
        return NextResponse.json({ error: "Текстовый файл пуст" }, { status: 400 });
      }
      return NextResponse.json({
        sourceType: "text",
        title: cleanTitle,
        extractedText: rawText,
        charCount: rawText.length,
      });
    }

    return NextResponse.json(
      { error: "Поддерживаются форматы DOCX, PDF, PPTX, TXT и MD" },
      { status: 400 }
    );
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "Ошибка при разборе загруженного документа";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
