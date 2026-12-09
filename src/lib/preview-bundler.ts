import { defaultTreeAdapter as tree, html, parse, serialize, type DefaultTreeAdapterTypes } from "parse5";
import type { VirtualFileMap } from "@/types/atoms";

type Element = DefaultTreeAdapterTypes.Element;
type ParentNode = DefaultTreeAdapterTypes.ParentNode;

const FALLBACK_HTML = "<!doctype html><html lang=\"en\"><head><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width, initial-scale=1\"></head><body><div id=\"app\"></div></body></html>";
const TAILWIND_CDN = "https://cdn.tailwindcss.com";
const VIRTUAL_ROOT = "https://atoms-preview.invalid/";

const BRIDGE = String.raw`
(() => {
  const send = (type, payload) => window.parent.postMessage(
    payload === undefined ? { type } : { type, payload }, "*"
  );

  const describe = (value) => {
    try {
      return String(value?.message ?? value);
    } catch {
      return "Unknown preview error";
    }
  };

  window.addEventListener("error", (event) => {
    if (!(event instanceof ErrorEvent)) return;
    send("ATOMS_RUNTIME_ERROR", {
      message: event.message || "Unknown preview error",
      line: event.lineno || 0,
      column: event.colno || 0
    });
  });

  window.addEventListener("unhandledrejection", (event) => {
    send("ATOMS_RUNTIME_ERROR", { message: describe(event.reason), line: 0, column: 0 });
  });

  const originalError = console.error;
  console.error = function (...args) {
    originalError.apply(this, args);
    send("ATOMS_CONSOLE_ERROR", { message: args.map(describe).join(" ") });
  };

  window.addEventListener("load", () => send("ATOMS_PREVIEW_READY"), { once: true });

  const cssProperties = {
    color: "color",
    backgroundColor: "background-color",
    fontSize: "font-size",
    borderRadius: "border-radius"
  };
  const textBlocked = new Set(["script", "style", "textarea", "input", "select", "option", "template", "noscript"]);
  let inspecting = false;
  let hovered = null;
  let selected = null;
  let selectedSelector = "";
  let overlay = null;
  let label = null;
  let live = null;

  function editableText(element) {
    return !textBlocked.has(element.localName)
      && !/^(area|base|br|col|embed|hr|img|link|meta|param|source|track|wbr)$/.test(element.localName)
      && [...element.childNodes].every((node) => node.nodeType === Node.TEXT_NODE);
  }

  function targetElement(target) {
    if (!(target instanceof Element)) return null;
    let element = target;
    while (element && !(element instanceof HTMLElement)) element = element.parentElement;
    return element && element !== document.body && element !== overlay
      && document.body?.contains(element) ? element : null;
  }

  function selectorFor(element) {
    if (element.id) {
      const encoded = /^[a-zA-Z_][\w-]*$/.test(element.id)
        ? element.id
        : Array.from(element.id, (char) => "\\" + char.codePointAt(0).toString(16) + " ").join("");
      if (document.querySelectorAll("#" + encoded).length === 1) return "#" + encoded;
    }
    const path = [];
    for (let node = element; node && node !== document.body; node = node.parentElement) {
      let position = 1;
      for (let previous = node.previousElementSibling; previous; previous = previous.previousElementSibling) {
        if (previous.localName === node.localName) position++;
      }
      path.unshift(node.localName + ":nth-of-type(" + position + ")");
      if (document.querySelectorAll(path.join(" > ")).length === 1) return path.join(" > ");
    }
    return "body > " + path.join(" > ");
  }

  function drawOutline() {
    const target = hovered?.isConnected ? hovered : selected;
    if (!inspecting || !target?.isConnected) {
      if (overlay) overlay.style.display = "none";
      return;
    }
    if (!overlay) {
      overlay = document.createElement("div");
      overlay.setAttribute("data-atoms-inspector-outline", "");
      overlay.setAttribute("aria-hidden", "true");
      overlay.style.cssText = "all:initial;position:fixed;z-index:2147483647;pointer-events:none;box-sizing:border-box;border:2px solid #C85A32;";
      const shadow = overlay.attachShadow({ mode: "open" });
      label = document.createElement("span");
      label.style.cssText = "position:absolute;left:0;padding:2px 4px;background:#FBE2D6;color:#181614;font:11px/14px monospace;white-space:nowrap;border-radius:2px;";
      shadow.append(label);
      document.documentElement.append(overlay);
    }
    const rect = target.getBoundingClientRect();
    overlay.style.display = "block";
    overlay.style.left = rect.left + "px";
    overlay.style.top = rect.top + "px";
    overlay.style.width = rect.width + "px";
    overlay.style.height = rect.height + "px";
    label.style.top = rect.top >= 20 ? "-20px" : "0";
    label.textContent = "<" + target.localName + ">";
  }

  function restoreLive() {
    if (!live) return;
    if (live.text !== undefined) live.element.textContent = live.text;
    for (const [property, value, priority] of live.styles) {
      if (value) live.element.style.setProperty(property, value, priority);
      else live.element.style.removeProperty(property);
    }
    live = null;
  }

  function preventInteraction(event) {
    event.preventDefault();
    event.stopImmediatePropagation();
  }

  window.addEventListener("mouseover", (event) => {
    if (!inspecting) return;
    hovered = targetElement(event.target);
    if (hovered) preventInteraction(event);
    drawOutline();
  }, true);

  window.addEventListener("mouseout", (event) => {
    if (!inspecting) return;
    if (targetElement(event.target)) preventInteraction(event);
    hovered = targetElement(event.relatedTarget);
    drawOutline();
  }, true);

  window.addEventListener("click", (event) => {
    if (!inspecting) return;
    const element = targetElement(event.target);
    if (!element) return;
    preventInteraction(event);
    restoreLive();
    selected = element;
    selectedSelector = selectorFor(element);
    const computed = getComputedStyle(element);
    const text = (element.textContent || "").trim();
    const styles = Object.fromEntries(Object.keys(cssProperties).map((key) => [key, computed[key]]));
    send("ATOMS_ELEMENT_SELECTED", {
      selector: selectedSelector,
      tagName: element.localName,
      text: text.slice(0, 2000),
      styles,
      outerHtmlSnippet: element.outerHTML.slice(0, 600),
      textEditable: text.length <= 2000 && editableText(element)
    });
    drawOutline();
  }, true);

  window.addEventListener("scroll", drawOutline, true);
  window.addEventListener("resize", drawOutline);

  window.addEventListener("message", (event) => {
    if (event.source !== window.parent) return;
    const data = event.data;
    if (data?.type === "ATOMS_SET_INSPECT_MODE" && typeof data.enabled === "boolean") {
      inspecting = data.enabled;
      if (!inspecting) {
        restoreLive();
        hovered = selected = null;
        selectedSelector = "";
        overlay?.remove();
        overlay = label = null;
      }
    }
    if (data?.type === "ATOMS_APPLY_LIVE_STYLE" && inspecting
        && selected?.isConnected && data.selector === selectedSelector) {
      restoreLive();
      live = { element: selected, styles: [] };
      if (typeof data.text === "string" && editableText(selected)) {
        live.text = selected.textContent || "";
        selected.textContent = data.text;
      }
      for (const [key, property] of Object.entries(cssProperties)) {
        const value = data.styles?.[key];
        if (typeof value !== "string" || !CSS.supports(property, value)) continue;
        live.styles.push([property, selected.style.getPropertyValue(property), selected.style.getPropertyPriority(property)]);
        selected.style.setProperty(property, value, "important");
      }
      drawOutline();
    }
  });
})();
`;

function* elements(parent: ParentNode): Generator<Element> {
  for (const node of parent.childNodes) {
    if (tree.isElementNode(node)) {
      yield node;
      yield* elements(node);
    }
  }
}

function attribute(node: Element, name: string): string {
  return node.attrs.find((item) => item.name === name)?.value ?? "";
}

function virtualPath(reference: string): string | undefined {
  const value = reference.trim();
  if (!value || /^(?:[a-z][a-z\d+.-]*:|[/\\]{2}|#)/i.test(value)) return;
  try {
    const url = new URL(value, VIRTUAL_ROOT);
    return decodeURIComponent(url.pathname.slice(1));
  } catch {
    return;
  }
}

function isTailwindScript(source: string): boolean {
  try {
    const url = new URL(source, VIRTUAL_ROOT);
    return url.hostname === "cdn.tailwindcss.com"
      || /(?:^|\/)@tailwindcss\/browser(?:[@/]|$)/.test(url.pathname);
  } catch {
    return false;
  }
}

function element(tag: string, attrs: string[][], content?: string): Element {
  const node = tree.createElement(tag, html.NS.HTML, attrs.map(([name, value]) => ({ name, value })));
  if (content) tree.insertText(node, content);
  return node;
}

export function buildPreviewDocument(
  files: VirtualFileMap,
  options?: { enableBridge?: boolean },
): string {
  const document = parse(files["index.html"]?.content ?? FALLBACK_HTML);
  const nodes = [...elements(document)];
  const head = nodes.find((node) => node.tagName === "head")!;
  const body = nodes.find((node) => node.tagName === "body");
  const entries = Object.values(files).sort((a, b) => a.path.localeCompare(b.path, "en"));
  const styles = entries.filter(({ path }) => /\.css$/i.test(path))
    .sort((a, b) => Number(b.path === "styles.css") - Number(a.path === "styles.css"));
  const scripts = entries.filter(({ path }) => /\.js$/i.test(path))
    .sort((a, b) => Number(a.path === "app.js") - Number(b.path === "app.js"));
  const stylePaths = new Set(styles.map(({ path }) => virtualPath(path)));
  const scriptPaths = new Set(scripts.map(({ path }) => virtualPath(path)));
  let hasTailwind = false;

  for (const node of nodes) {
    if (node.tagName === "link" && attribute(node, "rel").toLowerCase().split(/\s+/).includes("stylesheet")) {
      const path = virtualPath(attribute(node, "href"));
      if (path && stylePaths.has(path)) tree.detachNode(node);
    }
    if (node.tagName === "script") {
      const source = attribute(node, "src");
      const path = virtualPath(source);
      if (path && scriptPaths.has(path)) tree.detachNode(node);
      else if (isTailwindScript(source)) hasTailwind = true;
    }
  }

  if (options?.enableBridge !== false) {
    const bridge = element("script", [["data-atoms-bridge", ""]], BRIDGE);
    const first = head.childNodes[0];
    if (first) tree.insertBefore(head, bridge, first);
    else tree.appendChild(head, bridge);
  }
  if (!hasTailwind) tree.appendChild(head, element("script", [["src", TAILWIND_CDN]]));
  for (const { path, content } of styles) {
    tree.appendChild(head, element("style", [["data-virtual-path", path]], content.replace(/<\/style/gi, (tag) => "<\\/" + tag.slice(2))));
  }
  for (const { path, content } of scripts) {
    tree.appendChild(body ?? head, element("script", [["data-virtual-path", path]], content.replace(/<\/script/gi, (tag) => "<\\/" + tag.slice(2))));
  }

  return serialize(document);
}
