import { XMLParser } from "fast-xml-parser";

export type XmlNode = Record<string, unknown>;

const xmlParser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: "@_",
  removeNSPrefix: true,
  parseTagValue: false,
  trimValues: false,
});

export function parseXmlObject(xmlContent: string): XmlNode {
  try {
    const parsed = xmlParser.parse(xmlContent);
    return (parsed && typeof parsed === "object" ? parsed : {}) as XmlNode;
  } catch {
    return {};
  }
}

export function asArray<T>(val: T | T[] | undefined | null): T[] {
  if (val === undefined || val === null) return [];
  return Array.isArray(val) ? val : [val];
}

export function asNode(val: unknown): XmlNode | undefined {
  if (val && typeof val === "object" && !Array.isArray(val)) {
    return val as XmlNode;
  }
  return undefined;
}

export function attrStr(node: XmlNode | undefined, name: string): string | undefined {
  if (!node) return undefined;
  const raw = node[`@_${name}`];
  return typeof raw === "string" ? raw : typeof raw === "number" ? String(raw) : undefined;
}

export function attrNum(node: XmlNode | undefined, name: string): number | undefined {
  const str = attrStr(node, name);
  if (str === undefined) return undefined;
  const num = Number(str);
  return Number.isFinite(num) ? num : undefined;
}

export type ThemeColorMap = Record<string, string>;

function applyLuminanceTransform(
  hex: string,
  lumMod?: number,
  lumOff?: number,
  tint?: number,
  shade?: number
): string {
  const clean = hex.replace("#", "");
  if (clean.length !== 6) return hex;
  let r = parseInt(clean.slice(0, 2), 16);
  let g = parseInt(clean.slice(2, 4), 16);
  let b = parseInt(clean.slice(4, 6), 16);

  if (lumMod !== undefined) {
    const factor = lumMod / 100_000;
    r = Math.round(r * factor);
    g = Math.round(g * factor);
    b = Math.round(b * factor);
  }
  if (lumOff !== undefined) {
    const offset = Math.round(255 * (lumOff / 100_000));
    r += offset;
    g += offset;
    b += offset;
  }
  if (tint !== undefined) {
    const t = tint / 100_000;
    r = Math.round(r + (255 - r) * (1 - t));
    g = Math.round(g + (255 - g) * (1 - t));
    b = Math.round(b + (255 - b) * (1 - t));
  }
  if (shade !== undefined) {
    const s = shade / 100_000;
    r = Math.round(r * s);
    g = Math.round(g * s);
    b = Math.round(b * s);
  }

  const clamp = (v: number) =>
    Math.max(0, Math.min(255, v)).toString(16).padStart(2, "0");

  return `#${clamp(r)}${clamp(g)}${clamp(b)}`.toUpperCase();
}

/**
 * Разрешает OpenXML узел заливки/цвета (srgbClr, sysClr, schemeClr) в #HEX.
 */
export function resolveOoxmlColor(
  fillOrColorContainer: XmlNode | undefined,
  themeColors: ThemeColorMap
): string | undefined {
  if (!fillOrColorContainer) return undefined;

  const solidFill = asNode(fillOrColorContainer.solidFill) ?? fillOrColorContainer;

  const srgb = asNode(solidFill.srgbClr);
  if (srgb) {
    const val = attrStr(srgb, "val");
    if (val && /^[0-9a-fA-F]{6}$/.test(val)) {
      return applyLuminanceTransform(
        `#${val.toUpperCase()}`,
        attrNum(asNode(srgb.lumMod), "val"),
        attrNum(asNode(srgb.lumOff), "val"),
        attrNum(asNode(srgb.tint), "val"),
        attrNum(asNode(srgb.shade), "val")
      );
    }
  }

  const sysClr = asNode(solidFill.sysClr);
  if (sysClr) {
    const lastClr = attrStr(sysClr, "lastClr");
    if (lastClr && /^[0-9a-fA-F]{6}$/.test(lastClr)) {
      return `#${lastClr.toUpperCase()}`;
    }
    const val = attrStr(sysClr, "val");
    if (val === "windowText") return "#111111";
    if (val === "window") return "#FFFFFF";
  }

  const schemeClr = asNode(solidFill.schemeClr);
  if (schemeClr) {
    const schemeKey = attrStr(schemeClr, "val");
    if (schemeKey) {
      const aliasMap: Record<string, string> = {
        tx1: "dk1",
        tx2: "dk2",
        bg1: "lt1",
        bg2: "lt2",
      };
      const mapped = aliasMap[schemeKey] || schemeKey;
      const baseHex = themeColors[mapped];
      if (baseHex) {
        return applyLuminanceTransform(
          baseHex,
          attrNum(asNode(schemeClr.lumMod), "val"),
          attrNum(asNode(schemeClr.lumOff), "val"),
          attrNum(asNode(schemeClr.tint), "val"),
          attrNum(asNode(schemeClr.shade), "val")
        );
      }
    }
  }

  return undefined;
}

export function resolveRelTargetPath(baseXmlPath: string, relTarget: string): string {
  if (relTarget.startsWith("/")) {
    return relTarget.slice(1);
  }
  const baseParts = baseXmlPath.split("/");
  baseParts.pop(); // убираем имя файла
  for (const seg of relTarget.split("/")) {
    if (!seg || seg === ".") continue;
    if (seg === "..") {
      baseParts.pop();
    } else {
      baseParts.push(seg);
    }
  }
  return baseParts.join("/");
}
