import { visit } from "unist-util-visit";
import type { Root, Element } from "hast";

/* Languages this repo actually ships an interpreter for. A ```run-<lang>
   fence for anything else stays an ordinary (highlighted) code block — a Run
   button that can never press itself is worse than no button at all. */
const RUNNABLE = new Set(["python"]);

/* ```run-python fences become a normal python block plus `data-run` on the
   <pre>. Prism keeps highlighting (it only looks for the `language-` prefix),
   and the marker travels through hast-to-jsx as a literal `data-run` prop,
   so CodeBlock can swap in the runner without a custom element through
   rehype-raw. */
export function rehypeRunnable() {
  return (tree: Root) => {
    visit(tree, "element", (node: Element) => {
      if (node.tagName !== "pre") return;

      const code = node.children[0] as Element | undefined;
      if (code?.tagName !== "code") return;

      const raw = code.properties?.className;
      const classes = Array.isArray(raw)
        ? raw
        : typeof raw === "string"
          ? [raw]
          : [];
      const marker = classes.find(
        (c): c is string => typeof c === "string" && /^language-run-/i.test(c),
      );
      if (!marker) return;

      const lang = marker.slice("language-run-".length).trim().toLowerCase();
      if (!lang || !RUNNABLE.has(lang)) return;

      /* `language-run-python` → `language-python`, so refractor's python
         grammar is what prism sees (run-* is not a registered language) */
      code.properties = {
        ...code.properties,
        className: classes.map((c) =>
          c === marker ? `language-${lang}` : c,
        ),
      };
      node.properties = { ...node.properties, "data-run": lang };
    });
  };
}
