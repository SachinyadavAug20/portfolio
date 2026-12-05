import { visit } from "unist-util-visit";
import type { Root, Element } from "hast";

type HastNode = { type: string; value?: string; children?: HastNode[] };

/* every piece of text under the fence, not just children[0]: a diagram that
   passed through another plugin first (callouts, raw html) comes back as
   several text nodes, and reading only the first silently cut the diagram in
   half — which is exactly the kind of failure that renders fine in Obsidian
   and dies here. */
function textOf(node: HastNode): string {
  if (node.type === "element") {
    return (node.children ?? []).map(textOf).join("");
  }
  return node.value ?? "";
}

export function rehypeMermaid() {
  return (tree: Root) => {
    visit(tree, "element", (node: Element, index: number | undefined, parent: Root | Element | undefined) => {
      if (node.tagName !== "pre") return;

      const code = node.children[0] as Element | undefined;
      if (code?.tagName !== "code") return;

      /* className is a string in some pipelines and an array in others */
      const raw = code.properties?.className;
      const classes = (Array.isArray(raw) ? raw : typeof raw === "string" ? [raw] : [])
        .filter((c): c is string => typeof c === "string");
      if (!classes.some((c) => c.toLowerCase() === "language-mermaid")) return;

      const source = textOf(code as unknown as HastNode);

      const replacement: Element = {
        type: "element",
        tagName: "mermaid-diagram",
        properties: {},
        children: [{ type: "text", value: source }],
      };

      if (parent && index !== undefined) {
        parent.children[index] = replacement;
      }
    });
  };
}
