import JSZip from "jszip";
import { nanoid } from "nanoid";
import type { PresentationDocument, Slide } from "@/types/presentation";
import { parseShapeTreeElements, parseSlideBackgroundHex } from "./elementParsers";
import { createCoordinateConverter, parsePptxThemeXml } from "./themeAndGeometry";
import {
  asArray,
  asNode,
  attrStr,
  parseXmlObject,
  resolveRelTargetPath,
} from "./xmlHelpers";

export interface PptxImportResult {
  document: PresentationDocument;
  extractedPlainText: string;
  stats: {
    slideCount: number;
    imagesCount: number;
    tablesCount: number;
    chartsCount: number;
  };
}

async function readRelsMap(
  zip: JSZip,
  ownerXmlPath: string
): Promise<Record<string, string>> {
  const parts = ownerXmlPath.split("/");
  const fileName = parts.pop() || "";
  const relsPath = [...parts, "_rels", `${fileName}.rels`].join("/");

  const relsFile = zip.file(relsPath);
  if (!relsFile) return {};

  const xml = await relsFile.async("string");
  const root = parseXmlObject(xml);
  const relsContainer = asNode(root.Relationships);
  const map: Record<string, string> = {};

  for (const relRaw of asArray(relsContainer?.Relationship)) {
    const rel = asNode(relRaw);
    const id = attrStr(rel, "Id");
    const target = attrStr(rel, "Target");
    if (id && target) {
      map[id] = target;
    }
  }
  return map;
}

/**
 * Независимый модуль импорта PPTX с сохранением исходного дизайна,
 * палитры темы, шрифтов, точных координат элементов, таблиц, графиков и картинок.
 */
export async function importPptxFromBuffer(
  buffer: ArrayBuffer | Uint8Array | Buffer,
  originalFileName = "Импортированная презентация.pptx"
): Promise<PptxImportResult> {
  const zip = await JSZip.loadAsync(buffer);

  const deckTitle =
    originalFileName
      .replace(/\.pptx$/i, "")
      .trim() || "Импортированная презентация";

  const presXmlFile = zip.file("ppt/presentation.xml");
  if (!presXmlFile) {
    throw new Error(
      "Архив не содержит ppt/presentation.xml (некорректный файл PPTX)"
    );
  }

  const presentationXml = await presXmlFile.async("string");
  const presRels = await readRelsMap(zip, "ppt/presentation.xml");
  const converter = createCoordinateConverter(presentationXml);

  const themeEntry =
    zip.file("ppt/theme/theme1.xml") ??
    Object.values(zip.files).find((f) => /^ppt\/theme\/theme\d+\.xml$/i.test(f.name)) ??
    null;
  const themeXml = themeEntry ? await themeEntry.async("string") : undefined;
  const parsedTheme = parsePptxThemeXml(themeXml, deckTitle);

  // Определяем точный порядок слайдов по p:sldIdLst в presentation.xml
  const presRoot = parseXmlObject(presentationXml);
  const sldIdLst = asNode(asNode(presRoot.presentation)?.sldIdLst);
  const slidePaths: string[] = [];

  for (const sldIdRaw of asArray(sldIdLst?.sldId)) {
    const sldIdNode = asNode(sldIdRaw);
    const rId = attrStr(sldIdNode, "id");
    if (rId && presRels[rId]) {
      slidePaths.push(resolveRelTargetPath("ppt/presentation.xml", presRels[rId]));
    }
  }

  if (slidePaths.length === 0) {
    const fallbackSlideFiles = Object.keys(zip.files)
      .filter((name) => /^ppt\/slides\/slide\d+\.xml$/i.test(name))
      .sort((a, b) => {
        const na = Number(a.match(/slide(\d+)\.xml/i)?.[1] ?? 0);
        const nb = Number(b.match(/slide(\d+)\.xml/i)?.[1] ?? 0);
        return na - nb;
      });
    slidePaths.push(...fallbackSlideFiles);
  }

  const stats = {
    slideCount: 0,
    imagesCount: 0,
    tablesCount: 0,
    chartsCount: 0,
  };
  const allTextSections: string[] = [];
  const slides: Slide[] = [];

  for (let idx = 0; idx < slidePaths.length; idx += 1) {
    const slidePath = slidePaths[idx];
    const slideFile = zip.file(slidePath);
    if (!slideFile) continue;

    const slideXml = await slideFile.async("string");
    const slideRels = await readRelsMap(zip, slidePath);
    const slideRoot = parseXmlObject(slideXml);
    const cSld = asNode(asNode(slideRoot.sld)?.cSld);
    const spTree = asNode(cSld?.spTree);

    const plainTextLines: string[] = [];
    const elements = await parseShapeTreeElements(spTree, {
      zip,
      slideXmlPath: slidePath,
      relsMap: slideRels,
      converter,
      themeColors: parsedTheme.colorMap,
      stats,
      plainTextLines,
    });

    const bgHex = parseSlideBackgroundHex(cSld, parsedTheme.colorMap);
    const firstTitleEl = elements.find(
      (el) =>
        el.kind === "text" && (el.role === "title" || el.role === "heading")
    );
    const firstAnyText = elements.find((el) => el.kind === "text");
    const slideTitle =
      (firstTitleEl?.kind === "text" && firstTitleEl.content.split("\n")[0]) ||
      (firstAnyText?.kind === "text" && firstAnyText.content.split("\n")[0]) ||
      `Слайд ${idx + 1}`;

    if (plainTextLines.length > 0) {
      allTextSections.push(
        `### Слайд ${idx + 1}: ${slideTitle}\n${plainTextLines.join("\n")}`
      );
    }

    slides.push({
      id: nanoid(8),
      layoutId: "freeform",
      title: slideTitle.slice(0, 120),
      backgroundOverride: bgHex,
      elements:
        elements.length > 0
          ? elements
          : [
              {
                id: nanoid(8),
                kind: "text",
                role: "heading",
                content: slideTitle,
                x: 72,
                y: 80,
                w: 1136,
                h: 80,
                fontSize: 34,
                fontWeight: 700,
              },
            ],
    });
  }

  if (slides.length === 0) {
    throw new Error("В файле PPTX не обнаружено ни одного слайда");
  }

  stats.slideCount = slides.length;
  const now = Date.now();

  const document: PresentationDocument = {
    id: nanoid(10),
    title: deckTitle,
    themeId: parsedTheme.themeTokens.id,
    customThemeTokens: parsedTheme.themeTokens,
    sourceType: "pptx",
    processingMode: "preserve",
    slides,
    createdAt: now,
    updatedAt: now,
  };

  return {
    document,
    extractedPlainText: allTextSections.join("\n\n"),
    stats,
  };
}
