import { defaultTreeAdapter as tree, parse, serialize, type DefaultTreeAdapterTypes } from "parse5";
import type { VirtualFileMap } from "@/types/atoms";

type Element = DefaultTreeAdapterTypes.Element;
type Parent = DefaultTreeAdapterTypes.ParentNode;

export const visualStyleProperties = {
  color: "color",
  backgroundColor: "background-color",
  fontSize: "font-size",
  borderRadius: "border-radius",
} as const;

export type VisualStyles = Partial<Record<keyof typeof visualStyleProperties, string>>;
export type VisualEdit = {
  selector: string;
  originalText: string;
  text?: string;
  styles: VisualStyles;
};

const startMarker = "/* @atoms-visual-editor-start */";
const endMarker = "/* @atoms-visual-editor-end */";
const typeSegment = /^([a-z][a-z0-9-]*):nth-of-type\(([1-9]\d{0,5})\)$/;
const idSelector = /^#((?:[a-zA-Z_-][\w-]*|(?:\\[a-fA-F0-9]{1,6} )+))$/;
const nonTextTags = new Set(["script", "style", "textarea", "input", "select", "template", "noscript"]);

export function isVisualSelector(selector: string): boolean {
  if (selector.length > 1600) return false;
  if (idSelector.test(selector)) return true;
  const segments = selector.split(" > ");
  return segments.every((part, index) => (index === 0 && part === "body" && segments.length > 1) || typeSegment.test(part));
}

export function normalizeVisualStyles(styles: VisualStyles): VisualStyles {
  const valid: VisualStyles = {};
  for (const key of Object.keys(visualStyleProperties) as (keyof VisualStyles)[]) {
    const value = styles[key]?.trim();
    if (!value) continue;
    const matches = key === "color" || key === "backgroundColor"
      ? /^(?:#(?:[\da-f]{3,4}|[\da-f]{6}|[\da-f]{8})|[a-z]+|rgba?\([\d., /%]+\))$/i.test(value)
      : /^(?:0|(?:\d+(?:\.\d+)?|\.\d+)(?:px|em|rem|%))$/i.test(value);
    if (matches && (typeof CSS === "undefined" || CSS.supports(visualStyleProperties[key], value))) {
      valid[key] = value;
    }
  }
  return valid;
}

function* descendants(parent: Parent): Generator<Element> {
  for (const node of parent.childNodes) {
    if (tree.isElementNode(node)) {
      yield node;
      yield* descendants(node);
    }
  }
}

function matchesPath(node: Element, segments: string[]): boolean {
  let current: Parent | null = node;
  for (let i = segments.length - 1; i >= 0; i--) {
    if (!current || !("tagName" in current)) return false;
    if (segments[i] === "body") return current.tagName === "body";

    const match = typeSegment.exec(segments[i]);
    if (!match || current.tagName !== match[1] || !current.parentNode) return false;
    const siblings: Element[] = current.parentNode.childNodes
      .filter(tree.isElementNode)
      .filter((sibling: Element) => sibling.tagName === match[1]);
    if (siblings.indexOf(current) + 1 !== Number(match[2])) return false;
    current = current.parentNode;
  }
  return true;
}

function decodeId(encoded: string): string | undefined {
  const points = [...encoded.matchAll(/\\([0-9a-f]{1,6}) /gi)].map((match) => Number.parseInt(match[1], 16));
  if (!points.length) return encoded;
  if (points.some((point) => point === 0 || point > 0x10ffff || (point >= 0xd800 && point <= 0xdfff))) return;
  return String.fromCodePoint(...points);
}

function patchText(html: string, edit: VisualEdit): string | undefined {
  if (edit.text === undefined) return;
  const document = parse(html, { sourceCodeLocationInfo: true });
  const body = [...descendants(document)].find((node) => node.tagName === "body");
  if (!body) return;
  const id = idSelector.exec(edit.selector);
  const decodedId = id ? decodeId(id[1]) : undefined;
  const segments = edit.selector.split(" > ");
  const matches = [...descendants(body)].filter((node) => id
    ? decodedId !== undefined && node.attrs.some((attr) => attr.name === "id" && attr.value === decodedId)
    : matchesPath(node, segments));
  if (matches.length !== 1) return;

  const node = matches[0];
  const location = node.sourceCodeLocation;
  if (!location?.startTag || !location.endTag || nonTextTags.has(node.tagName) || node.childNodes.some(tree.isElementNode)) return;

  const textNodes = node.childNodes.filter(tree.isTextNode);
  if (textNodes.map((item) => item.value).join("").trim() !== edit.originalText.trim()) return;

  // Serialize only the selected element's children so surrounding source stays byte-for-byte intact.
  if (textNodes.length) {
    textNodes[0].value = edit.text;
    for (const rest of textNodes.slice(1)) tree.detachNode(rest);
  } else {
    tree.insertText(node, edit.text);
  }
  return html.slice(0, location.startTag.endOffset) + serialize(node) + html.slice(location.endTag.startOffset);
}

function mergeVisualRule(css: string, selector: string, styles: VisualStyles): string {
  const starting = css.indexOf(startMarker);
  const ending = starting >= 0 ? css.indexOf(endMarker, starting + startMarker.length) : -1;
  const hasBlock = starting >= 0 && ending >= 0;
  const originalBlock = hasBlock ? css.slice(starting + startMarker.length, ending).trim() : "";
  const lines = originalBlock ? originalBlock.split("\n") : [];
  const prefix = selector + " {";
  const existingIndex = lines.findIndex((line) => line.startsWith(prefix) && line.endsWith("}"));
  // This editor owns only its own one-line rule for this exact selector.
  const previous = new Map<string, string>();
  if (existingIndex >= 0) {
    for (const match of lines[existingIndex].slice(prefix.length, -1).matchAll(/([\w-]+)\s*:\s*([^;]+);/g)) {
      previous.set(match[1], match[2].trim());
    }
  }

  for (const [key, value] of Object.entries(styles)) {
    previous.set(visualStyleProperties[key as keyof VisualStyles], value + " !important");
  }
  const declarations = [...previous].map(([property, value]) => property + ": " + value + ";").join(" ");
  const rule = prefix + " " + declarations + " }";
  if (existingIndex >= 0) lines[existingIndex] = rule;
  else lines.push(rule);

  const block = [startMarker, ...lines, endMarker].join("\n");
  if (!hasBlock) return (css ? css.trimEnd() + "\n\n" : "") + block + "\n";
  const before = css.slice(0, starting);
  const after = css.slice(ending + endMarker.length);
  return after.trim() ? (before + after).trimEnd() + "\n\n" + block + "\n" : before + block + after;
}

export function applyVisualEditToFiles(
  files: VirtualFileMap,
  edit: VisualEdit,
): { files: VirtualFileMap; textPersisted: boolean } {
  if (!isVisualSelector(edit.selector)) return { files, textPersisted: false };

  const styles = normalizeVisualStyles(edit.styles);
  const index = files["index.html"];
  const text = index && patchText(index.content, edit);
  const next = { ...files };

  if (text !== undefined && text !== index.content) {
    next["index.html"] = { ...index, content: text };
  }
  if (Object.keys(styles).length) {
    const css = files["styles.css"]?.content ?? "";
    const content = mergeVisualRule(css, edit.selector, styles);
    if (content !== css) {
      next["styles.css"] = { path: "styles.css", language: "css", content };
    }
  }

  const changed = next["index.html"] !== index || next["styles.css"] !== files["styles.css"];
  return { files: changed ? next : files, textPersisted: text !== undefined };
}
