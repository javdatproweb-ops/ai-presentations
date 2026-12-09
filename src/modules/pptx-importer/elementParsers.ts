import type JSZip from "jszip";
import { nanoid } from "nanoid";
import type {
  ChartElement,
  ChartSeries,
  ImageElement,
  ShapeElement,
  SlideElement,
  TableElement,
  TextElement,
  TextRole,
} from "@/types/presentation";
import type { SlideCoordinateConverter } from "./themeAndGeometry";
import {
  asArray,
  asNode,
  attrNum,
  attrStr,
  parseXmlObject,
  resolveOoxmlColor,
  resolveRelTargetPath,
  type ThemeColorMap,
  type XmlNode,
} from "./xmlHelpers";

export interface SlideParseContext {
  zip: JSZip;
  slideXmlPath: string;
  relsMap: Record<string, string>;
  converter: SlideCoordinateConverter;
  themeColors: ThemeColorMap;
  stats: {
    imagesCount: number;
    tablesCount: number;
    chartsCount: number;
  };
  plainTextLines: string[];
}

interface GroupTransform {
  chOffX: number;
  chOffY: number;
  chExtCx: number;
  chExtCy: number;
  offX: number;
  offY: number;
  extCx: number;
  extCy: number;
}

function mapEmuBox(
  xfrm: XmlNode | undefined,
  converter: SlideCoordinateConverter,
  group?: GroupTransform
): { x: number; y: number; w: number; h: number } | null {
  if (!xfrm) return null;
  const off = asNode(xfrm.off);
  const ext = asNode(xfrm.ext);
  let rawX = attrNum(off, "x");
  let rawY = attrNum(off, "y");
  let rawW = attrNum(ext, "cx");
  let rawH = attrNum(ext, "cy");

  if (
    rawX === undefined ||
    rawY === undefined ||
    rawW === undefined ||
    rawH === undefined
  ) {
    return null;
  }

  if (group && group.chExtCx > 0 && group.chExtCy > 0) {
    const scaleX = group.extCx / group.chExtCx;
    const scaleY = group.extCy / group.chExtCy;
    rawX = group.offX + (rawX - group.chOffX) * scaleX;
    rawY = group.offY + (rawY - group.chOffY) * scaleY;
    rawW = rawW * scaleX;
    rawH = rawH * scaleY;
  }

  return {
    x: Math.max(0, Math.min(1260, converter.toX(rawX))),
    y: Math.max(0, Math.min(700, converter.toY(rawY))),
    w: Math.min(1280, converter.toW(rawW)),
    h: Math.min(720, converter.toH(rawH)),
  };
}

function parseTextFromTxBody(
  txBody: XmlNode | undefined,
  ctx: SlideParseContext
): {
  paragraphs: string[];
  bulletItems: string[];
  listStyle: "none" | "bullet" | "numbered";
  fontSizePx?: number;
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  color?: string;
  align?: "left" | "center" | "right";
} {
  const paragraphs: string[] = [];
  const bulletItems: string[] = [];
  let listStyle: "none" | "bullet" | "numbered" = "none";
  let firstFontSzHundredths: number | undefined;
  let bold = false;
  let italic = false;
  let underline = false;
  let textColor: string | undefined;
  let align: "left" | "center" | "right" | undefined;

  if (!txBody) {
    return { paragraphs, bulletItems, listStyle };
  }

  for (const pRaw of asArray(txBody.p)) {
    const pNode = asNode(pRaw);
    if (!pNode) continue;

    const pPr = asNode(pNode.pPr);
    const algnAttr = attrStr(pPr, "algn");
    if (!align && algnAttr) {
      if (algnAttr === "ctr") align = "center";
      else if (algnAttr === "r") align = "right";
      else align = "left";
    }

    const hasBuNone = Boolean(pPr && "buNone" in pPr);
    const hasBuAutoNum = Boolean(pPr && "buAutoNum" in pPr);
    const hasBuChar = Boolean(pPr && "buChar" in pPr);

    const runs = asArray(pNode.r);
    const fields = asArray(pNode.fld);
    const allRunLikes = [...runs, ...fields];

    let lineText = "";
    for (const rRaw of allRunLikes) {
      const rNode = asNode(rRaw);
      if (!rNode) continue;

      const rPr = asNode(rNode.rPr);
      if (rPr) {
        const sz = attrNum(rPr, "sz");
        if (sz && !firstFontSzHundredths) firstFontSzHundredths = sz;
        if (attrStr(rPr, "b") === "1" || attrStr(rPr, "b") === "true") bold = true;
        if (attrStr(rPr, "i") === "1" || attrStr(rPr, "i") === "true") italic = true;
        const uAttr = attrStr(rPr, "u");
        if (uAttr && uAttr !== "none") underline = true;
        if (!textColor) {
          textColor = resolveOoxmlColor(rPr, ctx.themeColors);
        }
      }

      const tVal = rNode.t;
      if (typeof tVal === "string") {
        lineText += tVal;
      } else if (typeof tVal === "number") {
        lineText += String(tVal);
      } else {
        const tObj = asNode(tVal);
        if (tObj && typeof tObj["#text"] === "string") {
          lineText += tObj["#text"];
        }
      }
    }

    const cleanLine = lineText.trim();
    if (!cleanLine) continue;

    if (!hasBuNone && (hasBuAutoNum || hasBuChar)) {
      bulletItems.push(cleanLine);
      if (hasBuAutoNum) listStyle = "numbered";
      else if (listStyle === "none") listStyle = "bullet";
    } else {
      paragraphs.push(cleanLine);
    }
  }

  return {
    paragraphs,
    bulletItems,
    listStyle,
    fontSizePx: firstFontSzHundredths
      ? ctx.converter.ptHundredthsToPx(firstFontSzHundredths)
      : undefined,
    bold,
    italic,
    underline,
    color: textColor,
    align,
  };
}

function parseShapeNode(
  spNode: XmlNode,
  ctx: SlideParseContext,
  zOrder: number,
  group?: GroupTransform
): SlideElement | null {
  const nvSpPr = asNode(spNode.nvSpPr);
  const nvPr = asNode(nvSpPr?.nvPr);
  const ph = asNode(nvPr?.ph);
  const placeholderType = attrStr(ph, "type");

  const spPr = asNode(spNode.spPr);
  const box = mapEmuBox(asNode(spPr?.xfrm), ctx.converter, group);

  const txParsed = parseTextFromTxBody(asNode(spNode.txBody), ctx);
  const hasText =
    txParsed.paragraphs.length > 0 || txParsed.bulletItems.length > 0;

  const shapeFill =
    spPr && !("noFill" in spPr)
      ? resolveOoxmlColor(spPr, ctx.themeColors)
      : undefined;
  const lnNode = asNode(spPr?.ln);
  const strokeColor =
    lnNode && !("noFill" in lnNode)
      ? resolveOoxmlColor(lnNode, ctx.themeColors)
      : undefined;

  if (!hasText) {
    if (!box || (!shapeFill && !strokeColor)) return null;
    const shapeEl: ShapeElement = {
      id: nanoid(8),
      kind: "shape",
      shapeType: box.h <= 6 ? "line" : "rect",
      x: box.x,
      y: box.y,
      w: box.w,
      h: box.h,
      zIndex: zOrder,
      fill: shapeFill || "transparent",
      stroke: strokeColor,
      strokeWidth: strokeColor ? 1 : 0,
      borderRadius: 0,
    };
    return shapeEl;
  }

  // Фолбэк координат для плейсхолдеров заголовка/контента, если координаты унаследованы от мастер-макета
  const resolvedBox =
    box ??
    (placeholderType === "title" || placeholderType === "ctrTitle"
      ? { x: 72, y: 56, w: 1136, h: 110 }
      : placeholderType === "subTitle"
      ? { x: 72, y: 190, w: 960, h: 90 }
      : { x: 72, y: 176, w: 1136, h: 460 });

  let role: TextRole = "body";
  if (placeholderType === "title" || placeholderType === "ctrTitle") {
    role = resolvedBox.y > 140 ? "title" : "heading";
  } else if (placeholderType === "subTitle") {
    role = "subtitle";
  } else if ((txParsed.fontSizePx ?? 0) >= 38) {
    role = "title";
  } else if ((txParsed.fontSizePx ?? 0) >= 26) {
    role = "heading";
  }

  const defaultFontByRole =
    role === "title" ? 44 : role === "heading" ? 32 : role === "subtitle" ? 22 : 19;

  let content = txParsed.paragraphs.join("\n");
  let listItems = txParsed.bulletItems;
  if (!content && listItems.length > 0) {
    content = listItems[0];
    listItems = listItems.slice(1);
  }

  ctx.plainTextLines.push(
    ...[content, ...listItems].filter((line) => line.trim().length > 0)
  );

  const textEl: TextElement = {
    id: nanoid(8),
    kind: "text",
    role,
    content,
    listItems: listItems.length > 0 ? listItems : undefined,
    listStyle: listItems.length > 0 ? txParsed.listStyle : "none",
    x: resolvedBox.x,
    y: resolvedBox.y,
    w: resolvedBox.w,
    h: resolvedBox.h,
    zIndex: zOrder,
    fontSize: txParsed.fontSizePx ?? defaultFontByRole,
    fontWeight:
      txParsed.bold || role === "title" || role === "heading" ? 700 : 400,
    italic: txParsed.italic,
    underline: txParsed.underline,
    align: txParsed.align ?? (placeholderType === "ctrTitle" ? "center" : "left"),
    color: txParsed.color,
    cardVariant: shapeFill ? "surface" : "plain",
  };

  return textEl;
}

function mimeFromMediaPath(filePath: string): string {
  const ext = filePath.split(".").pop()?.toLowerCase() ?? "";
  switch (ext) {
    case "png":
      return "image/png";
    case "jpg":
    case "jpeg":
      return "image/jpeg";
    case "svg":
      return "image/svg+xml";
    case "webp":
      return "image/webp";
    case "gif":
      return "image/gif";
    default:
      return "";
  }
}

async function parsePictureNode(
  picNode: XmlNode,
  ctx: SlideParseContext,
  zOrder: number,
  group?: GroupTransform
): Promise<ImageElement | null> {
  const spPr = asNode(picNode.spPr);
  const box = mapEmuBox(asNode(spPr?.xfrm), ctx.converter, group);
  if (!box) return null;

  const blipFill = asNode(picNode.blipFill);
  const blip = asNode(blipFill?.blip);
  const embedId = attrStr(blip, "embed");
  if (!embedId) return null;

  const relTarget = ctx.relsMap[embedId];
  if (!relTarget) return null;

  const mediaPath = resolveRelTargetPath(ctx.slideXmlPath, relTarget);
  const mime = mimeFromMediaPath(mediaPath);
  if (!mime) return null; // Пропускаем проприетарные EMF/WMF без веб-рендера

  const zipEntry = ctx.zip.file(mediaPath);
  if (!zipEntry) return null;

  const base64 = await zipEntry.async("base64");
  ctx.stats.imagesCount += 1;

  return {
    id: nanoid(8),
    kind: "image",
    src: `data:${mime};base64,${base64}`,
    alt: attrStr(asNode(asNode(picNode.nvPicPr)?.cNvPr), "descr") || "Изображение слайда",
    objectFit: "contain",
    borderRadius: 0,
    x: box.x,
    y: box.y,
    w: box.w,
    h: box.h,
    zIndex: zOrder,
  };
}

function extractCellPlainText(tcNode: XmlNode, ctx: SlideParseContext): string {
  const tx = parseTextFromTxBody(asNode(tcNode.txBody), ctx);
  return [...tx.paragraphs, ...tx.bulletItems].join(" ").trim();
}

function parseTableFromGraphic(
  tblNode: XmlNode,
  box: { x: number; y: number; w: number; h: number },
  ctx: SlideParseContext,
  zOrder: number
): TableElement | null {
  const trList = asArray(tblNode.tr);
  if (trList.length === 0) return null;

  const allRows: string[][] = [];
  for (const trRaw of trList) {
    const tr = asNode(trRaw);
    if (!tr) continue;
    const cells = asArray(tr.tc).map((tcRaw) => {
      const tc = asNode(tcRaw);
      return tc ? extractCellPlainText(tc, ctx) : "";
    });
    if (cells.length > 0) {
      allRows.push(cells);
      ctx.plainTextLines.push(cells.join(" | "));
    }
  }

  if (allRows.length === 0) return null;
  ctx.stats.tablesCount += 1;

  return {
    id: nanoid(8),
    kind: "table",
    headers: allRows[0],
    rows: allRows.slice(1),
    zebra: true,
    highlightHeader: true,
    x: box.x,
    y: box.y,
    w: box.w,
    h: box.h,
    zIndex: zOrder,
  };
}

function readCachedPoints(cacheParent: XmlNode | undefined): string[] {
  if (!cacheParent) return [];
  const strCache =
    asNode(asNode(cacheParent.strRef)?.strCache) ??
    asNode(asNode(cacheParent.numRef)?.numCache) ??
    asNode(cacheParent.strLit) ??
    asNode(cacheParent.numLit);

  if (!strCache) return [];
  const pts = asArray(strCache.pt);
  return pts.map((ptRaw) => {
    const pt = asNode(ptRaw);
    const v = pt?.v;
    return typeof v === "string" || typeof v === "number" ? String(v) : "";
  });
}

async function parseChartFromGraphic(
  chartRefNode: XmlNode,
  box: { x: number; y: number; w: number; h: number },
  ctx: SlideParseContext,
  zOrder: number
): Promise<ChartElement | null> {
  const relId = attrStr(chartRefNode, "id");
  if (!relId || !ctx.relsMap[relId]) return null;

  const chartXmlPath = resolveRelTargetPath(
    ctx.slideXmlPath,
    ctx.relsMap[relId]
  );
  const chartFile = ctx.zip.file(chartXmlPath);
  if (!chartFile) return null;

  const chartXml = await chartFile.async("string");
  const root = parseXmlObject(chartXml);
  const chartSpace = asNode(root.chartSpace);
  const chart = asNode(chartSpace?.chart);
  const plotArea = asNode(chart?.plotArea);
  if (!plotArea) return null;

  let chartType: ChartElement["chartType"] = "bar";
  let chartContainer: XmlNode | undefined;

  if (plotArea.lineChart || plotArea.line3DChart) {
    chartType = "line";
    chartContainer = asNode(plotArea.lineChart ?? plotArea.line3DChart);
  } else if (plotArea.areaChart || plotArea.area3DChart) {
    chartType = "area";
    chartContainer = asNode(plotArea.areaChart ?? plotArea.area3DChart);
  } else if (plotArea.doughnutChart) {
    chartType = "donut";
    chartContainer = asNode(plotArea.doughnutChart);
  } else if (plotArea.pieChart || plotArea.pie3DChart) {
    chartType = "pie";
    chartContainer = asNode(plotArea.pieChart ?? plotArea.pie3DChart);
  } else {
    chartType = "bar";
    chartContainer = asNode(plotArea.barChart ?? plotArea.bar3DChart);
  }

  if (!chartContainer) return null;

  const serNodes = asArray(chartContainer.ser);
  let categories: string[] = [];
  const series: ChartSeries[] = [];

  serNodes.forEach((serRaw, idx) => {
    const ser = asNode(serRaw);
    if (!ser) return;

    const txPts = readCachedPoints(asNode(ser.tx));
    const seriesName = txPts[0] || `Ряд ${idx + 1}`;

    const cats = readCachedPoints(asNode(ser.cat));
    if (cats.length > categories.length) {
      categories = cats;
    }

    const rawVals = readCachedPoints(asNode(ser.val));
    const values = rawVals.map((v) => {
      const n = Number(v);
      return Number.isFinite(n) ? Number(n.toFixed(2)) : 0;
    });

    if (values.length > 0) {
      series.push({
        id: nanoid(6),
        name: seriesName,
        values,
      });
    }
  });

  if (series.length === 0) return null;
  if (categories.length === 0) {
    categories = series[0].values.map((_, i) => `#${i + 1}`);
  }

  const titleTx = asNode(asNode(chart?.title)?.tx);
  const titleRich = parseTextFromTxBody(asNode(titleTx?.rich), ctx);
  const chartTitle = titleRich.paragraphs[0] || "Диаграмма";

  ctx.stats.chartsCount += 1;
  ctx.plainTextLines.push(
    `${chartTitle}: ${categories.join(", ")}`
  );

  return {
    id: nanoid(8),
    kind: "chart",
    chartType,
    title: chartTitle,
    categories,
    series,
    showLegend: series.length > 1,
    showGrid: true,
    x: box.x,
    y: box.y,
    w: box.w,
    h: box.h,
    zIndex: zOrder,
  };
}

export async function parseShapeTreeElements(
  spTree: XmlNode | undefined,
  ctx: SlideParseContext,
  parentGroup?: GroupTransform
): Promise<SlideElement[]> {
  if (!spTree) return [];
  const elements: SlideElement[] = [];
  let zOrder = 1;

  for (const spRaw of asArray(spTree.sp)) {
    const sp = asNode(spRaw);
    if (!sp) continue;
    const parsed = parseShapeNode(sp, ctx, zOrder++, parentGroup);
    if (parsed) elements.push(parsed);
  }

  for (const picRaw of asArray(spTree.pic)) {
    const pic = asNode(picRaw);
    if (!pic) continue;
    const parsedPic = await parsePictureNode(pic, ctx, zOrder++, parentGroup);
    if (parsedPic) elements.push(parsedPic);
  }

  for (const gfRaw of asArray(spTree.graphicFrame)) {
    const gf = asNode(gfRaw);
    if (!gf) continue;
    const box = mapEmuBox(asNode(gf.xfrm), ctx.converter, parentGroup) ?? {
      x: 72,
      y: 170,
      w: 1136,
      h: 460,
    };
    const graphicData = asNode(asNode(gf.graphic)?.graphicData);
    const tbl = asNode(graphicData?.tbl);
    if (tbl) {
      const tableEl = parseTableFromGraphic(tbl, box, ctx, zOrder++);
      if (tableEl) elements.push(tableEl);
      continue;
    }
    const chartRef = asNode(graphicData?.chart);
    if (chartRef) {
      const chartEl = await parseChartFromGraphic(chartRef, box, ctx, zOrder++);
      if (chartEl) elements.push(chartEl);
    }
  }

  for (const grpRaw of asArray(spTree.grpSp)) {
    const grp = asNode(grpRaw);
    if (!grp) continue;
    const grpXfrm = asNode(asNode(grp.grpSpPr)?.xfrm);
    const off = asNode(grpXfrm?.off);
    const ext = asNode(grpXfrm?.ext);
    const chOff = asNode(grpXfrm?.chOff);
    const chExt = asNode(grpXfrm?.chExt);

    const nextGroup: GroupTransform | undefined =
      off && ext && chOff && chExt
        ? {
            offX: attrNum(off, "x") ?? 0,
            offY: attrNum(off, "y") ?? 0,
            extCx: attrNum(ext, "cx") ?? 1,
            extCy: attrNum(ext, "cy") ?? 1,
            chOffX: attrNum(chOff, "x") ?? 0,
            chOffY: attrNum(chOff, "y") ?? 0,
            chExtCx: attrNum(chExt, "cx") ?? 1,
            chExtCy: attrNum(chExt, "cy") ?? 1,
          }
        : parentGroup;

    const childEls = await parseShapeTreeElements(grp, ctx, nextGroup);
    elements.push(...childEls);
  }

  return elements;
}

export function parseSlideBackgroundHex(
  cSldNode: XmlNode | undefined,
  themeColors: ThemeColorMap
): string | undefined {
  const bg = asNode(cSldNode?.bg);
  const bgPr = asNode(bg?.bgPr);
  if (bgPr) {
    return resolveOoxmlColor(bgPr, themeColors);
  }
  const bgRef = asNode(bg?.bgRef);
  if (bgRef) {
    return resolveOoxmlColor(bgRef, themeColors);
  }
  return undefined;
}
