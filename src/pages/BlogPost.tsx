import { useEffect, useRef, useState, useMemo } from "react";
import { useParams, useSearchParams, Link, useNavigate } from "react-router-dom";
import { motion } from "motion/react";
import { ArrowLeft, ArrowRight, Clock, Eye, ChevronDown, Share2, AArrowDown, AArrowUp, X, Link2, FolderOpen, List, TriangleAlert, RefreshCw } from "lucide-react";
import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import ReactMarkdown from "react-markdown";
import type { Components } from "react-markdown";
import remarkGfm from "remark-gfm";
import remarkBreaks from "remark-breaks";
import remarkWikiLink from "remark-wiki-link";
import remarkCallouts from "remark-callouts";
import { defaultConfig as calloutDefaults } from "remark-callouts";
import SEOHead from "../seo/SEOHead";
import { getPostByFullSlug, getPosts, getPostsInDir, leadsWithTitle } from "../blog/posts";
import { getBacklinks } from "../blog/backlinks";
import { OWNER, REPO, BRANCH } from "../blog/config";
import type { BlogPost as BlogPostType } from "../blog/types";
import { useViews } from "../hooks/useViews";
import { useReducedMotion } from "../hooks/useReducedMotion";
import { scrollToY } from "../lib/smoothScroll";
import remarkObsidianImages from "../blog/remark-obsidian-images";
import { rehypeMermaid } from "../blog/rehype-mermaid";
import { rehypeRunnable } from "../blog/rehype-runnable";
import RunCodeBlock from "../components/RunCodeBlock";
import rehypePrism from "rehype-prism-plus/common";
import { refractor } from "refractor";
import refractorJsx from "refractor/jsx";
import refractorTsx from "refractor/tsx";
import refractorProperties from "refractor/properties";
import refractorVim from "refractor/vim";
import ReadingProgress from "../components/ReadingProgress";
import ReadAloud from "../components/ReadAloud";
import BackToTop from "../components/BackToTop";
import { notify } from "../lib/toast";
import { tap } from "../lib/haptics";
import { createPortal } from "react-dom";
import "prismjs/themes/prism-tomorrow.css";

/* the common refractor set covers ~50 languages for a fraction of the
   full grammar bundle — the vault also fences tsx/jsx/properties/vim,
   so register those four by hand instead of shipping every language */
refractor.register(refractorJsx);
refractor.register(refractorTsx);
refractor.register(refractorProperties);
refractor.register(refractorVim);

/* Obsidian callouts render as a label pill + connector line + content box
   (see .blog-content .callout in index.css). dataMaps strip the plugin's
   inline styles so CSS owns the layout; the per-type color survives as
   --callout-color. "Laden" is a custom vault type, amber like the notes. */
const calloutOptions = {
  ...calloutDefaults,
  types: {
    ...calloutDefaults.types,
    laden: { keyword: "Laden", color: "#f59e0b" },
  },
  dataMaps: {
    block: (d: { hProperties?: { className?: string; style?: string } }) => {
      const m = /border-left-color:\s*([^;]+)/.exec(d.hProperties?.style ?? "");
      return {
        ...d,
        hProperties: {
          className: d.hProperties?.className,
          style: m ? `--callout-color:${m[1].trim()}` : "",
        },
      };
    },
    title: (d: { hProperties?: { className?: string } }) => ({
      ...d,
      hProperties: { className: d.hProperties?.className },
    }),
  },
};

const MotionLink = motion.create(Link);
const PRESS = {
  whileTap: { scale: 0.94 },
  transition: { type: "spring", stiffness: 650, damping: 30 },
} as const;

/* reader font sizes — the CSS defaults are steps 1 (base/md). The chosen
   step is written to localStorage and rehydrated before first paint of the
   article (content loads async anyway, so no flash). */
const READER_STEPS = [
  { base: "0.95rem", md: "1.05rem" },
  { base: "1.0625rem", md: "1.15rem" },
  { base: "1.15rem", md: "1.25rem" },
  { base: "1.28rem", md: "1.4rem" },
] as const;
const READER_KEY = "portfolio:reader-size";

interface TocItem {
  level: number;
  text: string;
  id: string;
}

function slugify(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
}

function extractHeadings(markdown: string): TocItem[] {
  const withoutCode = markdown.replace(/```[\s\S]*?```/g, "");
  const headings: TocItem[] = [];
  const regex = /^(#{2,4})\s+(.+)$/gm;
  let match;
  while ((match = regex.exec(withoutCode)) !== null) {
    const text = match[2].trim();
    const id = slugify(text);
    headings.push({ level: match[1].length, text, id });
  }
  return headings;
}

/* `#` affordance beside headings — empty element so ReadAloud's innerText
   never says "hash"; the glyph comes from CSS ::after */
const HeadingHash = ({ id, text }: { id: string; text: string }) => (
  <a
    href={`#${id}`}
    aria-label={`Link to ${text}`}
    className="heading-hash"
    onClick={(e) => {
      e.preventDefault();
      const el = document.getElementById(id);
      if (el) scrollToY(el.getBoundingClientRect().top + window.scrollY - 96);
      window.history.replaceState(null, "", `#${id}`);
    }}
  />
);

const TableOfContents = ({ headings }: { headings: TocItem[] }) => {
  const [activeId, setActiveId] = useState("");
  const [collapsed, setCollapsed] = useState(false);

  useEffect(() => {
    setActiveId("");
    let ticking = false;
    const handleScroll = () => {
      if (ticking) return;
      window.requestAnimationFrame(() => {
        const scrollTop = window.scrollY + 100;
        let current = "";
        for (const h of headings) {
          const el = document.getElementById(h.id);
          if (el && el.getBoundingClientRect().top + window.scrollY <= scrollTop) {
            current = h.id;
          }
        }
        if (current) setActiveId(current);
        ticking = false;
      });
      ticking = true;
    };

    handleScroll();
    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, [headings]);

  const handleClick = (id: string) => {
    const el = document.getElementById(id);
    if (el) {
      const top = el.getBoundingClientRect().top + window.scrollY - 96;
      scrollToY(top);
    }
  };

  if (headings.length === 0) return null;

  if (collapsed) {
    return (
      <nav className="sticky top-20 flex justify-end">
        <button
          type="button"
          onClick={() => {
            tap(6);
            setCollapsed(false);
          }}
          title="Show On this page"
          className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-black-50 bg-black-100/70 hover:bg-black-200 text-white-50/70 hover:text-foreground text-xs font-medium transition-all shadow-sm active:scale-95"
        >
          <List className="size-3.5" />
          <span>On this page</span>
        </button>
      </nav>
    );
  }

  return (
    <nav className="sticky top-20 text-xs">
      <div className="flex items-center justify-between pb-2 mb-2 border-b border-black-50">
        <span className="text-[11px] font-semibold text-white-50/40 uppercase tracking-wider">
          On this page
        </span>
        <button
          type="button"
          onClick={() => {
            tap(6);
            setCollapsed(true);
          }}
          title="Minimize On this page"
          className="text-[11px] text-white-50/40 hover:text-white-50/80 px-1.5 py-0.5 rounded hover:bg-black-100 transition-colors"
        >
          Hide
        </button>
      </div>
      <ul className="space-y-0.5 max-h-[calc(100vh-140px)] overflow-y-auto overscroll-contain pr-1 scrollbar-thin">
        {headings.map((h) => {
          const isActive = activeId === h.id;
          return (
            <li key={h.id}>
              <a
                href={`#${h.id}`}
                onClick={(e) => {
                  e.preventDefault();
                  handleClick(h.id);
                }}
                className={`block leading-snug py-1 px-2 rounded-md transition-colors text-xs truncate ${
                  h.level === 3 ? "ml-2.5 text-[11px]" : h.level === 4 ? "ml-4 text-[11px]" : ""
                } ${
                  isActive
                    ? "bg-blue-500/15 text-blue-400 font-medium border-l-2 border-blue-400 pl-1.5"
                    : "text-white-50/45 hover:text-white-50/85 hover:bg-black-100/60"
                }`}
                title={h.text}
              >
                {h.text}
              </a>
            </li>
          );
        })}
      </ul>
    </nav>
  );
};

type MermaidMod = typeof import("mermaid");
type MermaidConfig = Parameters<MermaidMod["default"]["initialize"]>[0];

/* Obsidian runs mermaid loose (html labels, click handlers, its own theme)
   while the library's browser default is strict — a diagram that is fine in a
   note can fail to parse here. Try the configs a note is most likely written
   for before giving up, and when every one fails, say so in the library's own
   words next to the raw source instead of leaving a blank box. */
const MERMAID_ATTEMPTS: MermaidConfig[] = [
  { securityLevel: "loose", theme: "dark" },
  { securityLevel: "loose", theme: "default" },
  { securityLevel: "strict", theme: "dark" },
];

let renderSeq = 0;

/* vault notes carry a BOM, zero-width spaces and CRLF from the editor that
   wrote them — Obsidian shrugs at all three, mermaid's parser does not */
function normalizeChart(raw: string): string {
  return raw
    .replace(/\uFEFF/g, "")
    .replace(/\u200B/g, "")
    .replace(/\r\n?/g, "\n")
    .trim();
}

function chartError(err: unknown): string {
  const fromDiagnostic =
    err && typeof err === "object" && "str" in err && typeof (err as { str?: unknown }).str === "string";
  const detail = fromDiagnostic
    ? (err as { str: string }).str
    : err instanceof Error
      ? err.message
      : String(err);
  const text = detail
    .replace(/^Error:\s*/i, "")
    /* mermaid HTML-escapes the offending line for its own error page; ours
       renders plain text, so a lone > there would read as markup noise
       instead of the source it came from */
    .replace(
      /&(gt|lt|quot|apos|amp|#39|#x27);/g,
      (m, name: string) => NAMED_ENTITY[name] ?? m,
    )
    .trim();
  return text.length > 800 ? `${text.slice(0, 797)}…` : text;
}

const NAMED_ENTITY: Record<string, string> = {
  gt: ">",
  lt: "<",
  quot: '"',
  apos: "'",
  amp: "&",
  "#39": "'",
  "#x27": "'",
};

type ChartView =
  | { phase: "loading"; source: string }
  | { phase: "ok"; source: string }
  | { phase: "error"; source: string; message: string };

const MermaidChart = ({ chart }: { chart: string }) => {
  const hostRef = useRef<HTMLDivElement>(null);
  const [Mermaid, setMermaid] = useState<MermaidMod | null>(null);
  const [view, setView] = useState<ChartView>({ phase: "loading", source: "" });
  const [attempt, setAttempt] = useState(0);

  const source = useMemo(() => normalizeChart(chart), [chart]);
  /* the result on screen belongs to the source it was produced from: a note
     navigation that swaps the diagram drops back to the skeleton on its own,
     with no setState inside an effect */
  const stale = view.source !== source;
  const phase: ChartView["phase"] = stale ? "loading" : view.phase;

  useEffect(() => {
    let dead = false;
    import("mermaid").then(
      (m) => {
        if (!dead) setMermaid(m);
      },
      (err) => {
        if (dead) return;
        setView({
          phase: "error",
          source,
          message: `mermaid failed to load — ${chartError(err)}`,
        });
      },
    );
    return () => {
      dead = true;
    };
  }, [source, attempt]);

  useEffect(() => {
    if (!Mermaid || !source) return;
    const host = hostRef.current;
    if (!host) return;
    let dead = false;
    /* drop whatever the previous source drew */
    host.innerHTML = "";

    (async () => {
      /* land after this tick so every state write is asynchronous — the repo
         forbids synchronous setState in an effect body */
      await Promise.resolve();
      let last = "";
      for (const config of MERMAID_ATTEMPTS) {
        if (dead) return;
        const id = `mmd-${++renderSeq}`;
        try {
          Mermaid.default.initialize({ startOnLoad: false, ...config });
          const { svg, bindFunctions } = await Mermaid.default.render(id, source, host);
          if (!svg.includes("<svg")) throw new Error("mermaid returned an empty diagram");
          host.innerHTML = svg;
          bindFunctions?.(host);
          setView({ phase: "ok", source });
          return;
        } catch (err) {
          last = chartError(err);
          /* a throw mid-render can leave mermaid's scratch node in the page */
          document.getElementById(id)?.remove();
          document.getElementById(`d${id}`)?.remove();
        }
      }
      if (dead) return;
      host.innerHTML = "";
      setView({
        phase: "error",
        source,
        message: last || "mermaid could not parse this diagram",
      });
    })();

    return () => {
      dead = true;
    };
  }, [Mermaid, source, attempt]);

  const retry = () => {
    setView({ phase: "loading", source });
    setAttempt((a) => a + 1);
  };

  if (!source) {
    return (
      <figure
        data-tts="off"
        className="my-6 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3"
      >
        <figcaption className="font-mono text-[11px] uppercase tracking-wider text-rose-500">
          empty diagram
        </figcaption>
        <p className="mt-1 text-sm text-white-50/70">
          This mermaid block is here but has no diagram in it.
        </p>
      </figure>
    );
  }

  if (phase === "error") {
    const message = view.phase === "error" ? view.message : "";
    return (
      <figure
        data-tts="off"
        className="my-6 overflow-hidden rounded-xl border border-rose-500/30 bg-rose-500/10"
      >
        <figcaption className="flex flex-wrap items-center justify-between gap-2 border-b border-rose-500/25 bg-rose-500/10 px-3 py-2">
          <span className="flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-wider text-rose-500">
            <TriangleAlert className="size-3.5" />
            diagram didn't render
          </span>
          <button
            type="button"
            onClick={retry}
            title="Try the diagram again"
            className="flex items-center gap-1 rounded-md border border-rose-500/40 px-2 py-1 text-[11px] text-rose-500 transition-colors hover:bg-rose-500/15"
          >
            <RefreshCw className="size-3" />
            retry
          </button>
        </figcaption>
        <div className="space-y-3 px-3 py-3">
          <div className="whitespace-pre-wrap break-words font-mono text-xs text-rose-500/90">
            {message}
          </div>
          <div>
            <p className="mb-1 font-mono text-[10px] uppercase tracking-wider text-white-50/40">
              source — check it against the note in Obsidian
            </p>
            <div className="max-h-56 overflow-auto rounded-lg border border-black-50 bg-black-100/70 p-3 font-mono text-xs text-white-50/70">
              {source}
            </div>
          </div>
        </div>
      </figure>
    );
  }

  return (
    <div className="my-4">
      {phase === "loading" && (
        <div
          role="status"
          aria-label="Rendering diagram"
          className="flex h-24 animate-pulse justify-center rounded-xl bg-black-200"
        />
      )}
      <div ref={hostRef} className="flex justify-center" />
    </div>
  );
};

/* custom rehype-raw element handled in the markdown component map */
const mermaidComponents = {
  "mermaid-diagram": ({ children }: { children?: React.ReactNode }) => (
    /* children may be one string or several text nodes — String() on an array
       would join them with commas and mangle the diagram */
    <MermaidChart chart={extractText(children)} />
  ),
};

const ImageWithFallback = (props: Record<string, unknown>) => {
  const raw = props["data-urls"];
  const src = props.src;
  const urls: string[] = useMemo(() => {
    if (typeof raw === "string") {
      try { return JSON.parse(raw); } catch { /* ignore */ }
    }
    return [String(src)];
  }, [raw, src]);

  const [idx, setIdx] = useState(0);
  const [loaded, setLoaded] = useState(false);
  const [expanded, setExpanded] = useState(false);

  /* lightbox: escape closes, scroll stays put behind the overlay */
  useEffect(() => {
    if (!expanded) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setExpanded(false);
    };
    document.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [expanded]);

  if (idx >= urls.length || !urls[idx]) return null;
  const alt = typeof props.alt === "string" ? props.alt : "";

  return (
    <>
      <div className={`relative overflow-hidden rounded ${!loaded ? "bg-black-200 min-h-[100px]" : ""}`}>
        <img
          {...(props as React.ImgHTMLAttributes<HTMLImageElement>)}
          key={idx}
          src={urls[idx]}
          loading="lazy"
          decoding="async"
          title="Click to enlarge"
          onClick={() => setExpanded(true)}
          className={`cursor-zoom-in transition-opacity duration-500 ${loaded ? "opacity-100" : "opacity-0"}`}
          onLoad={() => setLoaded(true)}
          onError={() => {
            setIdx((i) => i + 1);
            setLoaded(false);
          }}
        />
      </div>
      {expanded &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label={alt || "Image preview"}
            onClick={() => setExpanded(false)}
            className="fixed inset-0 z-[180] flex items-center justify-center bg-black-900/90 backdrop-blur-sm p-4"
          >
            <img
              src={urls[idx]}
              alt={alt}
              className="max-h-[86vh] max-w-[96vw] rounded-xl object-contain shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            />
            <button
              type="button"
              onClick={() => setExpanded(false)}
              aria-label="Close image"
              className="absolute top-4 right-4 p-2.5 rounded-full bg-black-200/80 border border-black-50 text-white-50 hover:text-foreground hover:bg-black-100 transition-colors"
            >
              <X className="size-5" />
            </button>
          </div>,
          document.body,
        )}
    </>
  );
};

type CodeBlockProps = React.ComponentPropsWithoutRef<"pre"> & {
  "data-run"?: string;
};

const CodeBlock = ({ children, className, ...props }: CodeBlockProps) => {
  const preRef = useRef<HTMLPreElement>(null);
  const [copied, setCopied] = useState(false);
  const lang =
    typeof className === "string" ? className.match(/language-(\S+)/)?.[1] : "";

  const handleCopy = () => {
    if (copied) return;
    const text = preRef.current?.textContent || "";
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  /* ```run-python fences carry data-run (rehype-runnable) — the block gets a
     Run button and a console panel instead of sitting still */
  const runLang = props["data-run"];
  if (typeof runLang === "string") {
    return (
      <RunCodeBlock
        lang={runLang}
        source={extractText(children)}
        preProps={{ ...props, "data-run": runLang }}
      >
        {children}
      </RunCodeBlock>
    );
  }

  return (
    <div className="relative group">
      <pre ref={preRef} className={className} {...props}>
        {children}
      </pre>
      <div className="absolute top-2 right-2 flex items-center gap-1.5">
        {lang && (
          <span
            data-tts="off"
            className="hidden sm:block max-w-24 truncate px-1.5 py-1 text-[10px] font-mono uppercase tracking-wider rounded border border-black-50 bg-black-50/60 text-white-50/45"
          >
            {lang}
          </span>
        )}
        <button
          data-tts="off"
          onClick={handleCopy}
          aria-live="polite"
          className="px-2.5 py-1.5 text-xs rounded-md opacity-90 md:opacity-0 md:group-hover:opacity-100 focus-visible:opacity-100 transition-opacity bg-black-50 hover:bg-black text-white-50"
        >
          {copied ? "Copied!" : "Copy"}
        </button>
      </div>
    </div>
  );
};

const Skeleton = () => (
  <section className="section-padding pt-5 min-h-screen">
    <div className="w-full h-full md:px-10 max-w-4xl mx-auto">
      <div className="skeleton h-5 w-16 bg-black-200 rounded mb-8" />
      <div className="space-y-3">
        <div className="skeleton h-8 w-3/4 bg-black-200 rounded" />
        <div className="skeleton h-4 w-full bg-black-200 rounded" />
        <div className="skeleton h-4 w-5/6 bg-black-200 rounded" />
        <div className="skeleton h-4 w-4/6 bg-black-200 rounded" />
        <div className="skeleton h-32 w-full bg-black-200 rounded mt-6" />
        <div className="skeleton h-4 w-full bg-black-200 rounded" />
        <div className="skeleton h-4 w-3/4 bg-black-200 rounded" />
      </div>
      {/* surfaces at 4s (CSS-delayed) so a slow GitHub looks intentional */}
      <div className="skeleton-hint" role="status">
        still fetching the note from github…{" "}
        <button
          type="button"
          className="skeleton-retry"
          onClick={() => window.location.reload()}
        >
          retry
        </button>
      </div>
    </div>
  </section>
);

const IMG_EXT = /\.(png|jpe?g|gif|webp|bmp)$/i;

function extractExcerpt(markdown: string): string {
  const cleaned = markdown
    .replace(/^---\n[\s\S]*?\n---\n/, "")
    .replace(/```[\s\S]*?```/g, "")
    .replace(/`[^`]*`/g, "")
    .replace(/!\[.*?\]\(.*?\)/g, "")
    .replace(/!\[\[.*?\]\]/g, "")
    .replace(/[#*_~>|[\]`-]/g, "")
    .replace(/<[^>]*>/g, "")
    .replace(/\n{2,}/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (cleaned.length <= 160) return cleaned;
  return cleaned.slice(0, 157).replace(/\s+\S*$/, "") + "...";
}

type SlugIndex = {
  byPath: Map<string, string>; // lowercased full path → real slug
  byBase: Map<string, string[]>; // lowercased basename → real slugs
};

function buildSlugIndex(posts: { fullSlug: string }[]): SlugIndex {
  const byPath = new Map<string, string>();
  const byBase = new Map<string, string[]>();
  for (const p of posts) {
    const low = p.fullSlug.toLowerCase();
    byPath.set(low, p.fullSlug);
    const base = low.slice(low.lastIndexOf("/") + 1);
    const list = byBase.get(base);
    if (list) list.push(p.fullSlug);
    else byBase.set(base, [p.fullSlug]);
  }
  return { byPath, byBase };
}

/* [[Notes/…/0.Intro|0.Intro]] → case-preserved real slug; unique basenames
   and unique path tails resolve too, ambiguous bare names stay honest dead
   links (pageResolver gets no source-note context in this plugin) */
function makeWikiResolver(index: SlugIndex | null) {
  return (raw: string): string[] => {
    const path = raw.split("|")[0].trim();
    const clean = path.replace(/^notes\//i, "").replace(/\.md$/i, "");
    if (!index) return [clean];
    const exact = index.byPath.get(clean.toLowerCase());
    if (exact) return [exact];
    const low = clean.toLowerCase();
    const base = low.slice(low.lastIndexOf("/") + 1);
    const sameBase = index.byBase.get(base);
    if (sameBase?.length === 1) return sameBase;
    const suffix = [...index.byPath.entries()]
      .filter(([k]) => k.endsWith("/" + low))
      .map(([, v]) => v);
    if (suffix.length === 1) return suffix;
    return [clean];
  };
}

const BlogPost = () => {
  const { "*": fullSlug } = useParams();
  const [searchParams] = useSearchParams();
  const from = searchParams.get("from") ?? "";

  const [post, setPost] = useState<BlogPostType | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [lastUpdated, setLastUpdated] = useState<string | null>(null);

  const { views } = useViews(post?.fullSlug);
  const pageRef = useRef<HTMLDivElement>(null);
  const reduced = useReducedMotion();

  /* reader text size — remembered across notes and visits. The read is
     deferred a tick (repo convention) so the effect stays free of sync
     setState, which the compiler flags. */
  const [readerStep, setReaderStep] = useState(1);
  useEffect(() => {
    let dead = false;
    Promise.resolve().then(() => {
      if (dead) return;
      try {
        const raw = localStorage.getItem(READER_KEY);
        if (raw === null) return;
        const n = Number(raw);
        if (Number.isInteger(n) && n >= 0 && n < READER_STEPS.length) setReaderStep(n);
      } catch {
        /* private mode — default size */
      }
    });
    return () => {
      dead = true;
    };
  }, []);
  const bumpReader = (delta: number) => {
    const n = Math.min(READER_STEPS.length - 1, Math.max(0, readerStep + delta));
    if (n === readerStep) return;
    tap(6);
    setReaderStep(n);
    try {
      localStorage.setItem(READER_KEY, String(n));
    } catch {
      /* private mode — size lives for this note only */
    }
  };

  // Entrance choreography (timings from UX motion research):
  // content-surface band 250–400ms, ease-out, ~200ms total stagger spread,
  // ~20% shorter on mobile, transform+opacity only, skipped for reduced motion.
  useGSAP(
    () => {
      if (loading || !post) return;
      if (reduced) return;
      const scope = pageRef.current;
      if (!scope) return;
      const els = gsap.utils.toArray<HTMLElement>(".post-anim", scope);
      if (!els.length) return;

      const mobile = window.matchMedia("(max-width: 768px)").matches;
      gsap.fromTo(
        els,
        { y: mobile ? 8 : 12, opacity: 0 },
        {
          y: 0,
          opacity: 1,
          duration: mobile ? 0.24 : 0.3,
          ease: "power2.out",
          stagger: { amount: mobile ? 0.15 : 0.2 },
          clearProps: "transform,opacity",
        },
      );
    },
    { scope: pageRef, dependencies: [loading, post?.fullSlug, reduced], revertOnUpdate: true },
  );

  useEffect(() => {
    scrollToY(0, true);
  }, [fullSlug]);

  useEffect(() => {
    if (!fullSlug) {
      setLoading(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    setError(null);
    getPostByFullSlug(fullSlug)
      .then((p) => {
        if (!cancelled) {
          setPost(p ?? null);
          setLoading(false);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err.message);
          setLoading(false);
        }
      });
    return () => { cancelled = true; };
  }, [fullSlug]);

  useEffect(() => {
    if (!post?.fullSlug) return;
    import("../blog/github").then(({ fetchLastUpdated }) => {
      fetchLastUpdated(post.fullSlug).then(setLastUpdated);
    });
  }, [post?.fullSlug]);

  const readingTime = useMemo(() => {
    if (!post?.content) return 0;
    const words = post.content.trim().split(/\s+/).length;
    return Math.max(1, Math.ceil(words / 200));
  }, [post?.content]);

  const ogImage = useMemo(() => {
    if (!post?.content) return undefined;
    /* vault embeds are wikilinks: ![[Pasted image ….png]] */
    const wiki = post.content.match(/!\[\[([^|\]]+?)(?:\|\d+)?\]\]/);
    const md = post.content.match(/!\[.*?\]\((.+?)\)/);
    const raw = (wiki ? wiki[1] : md ? md[1] : "").trim();
    if (!raw) return undefined;
    if (/^https?:\/\//i.test(raw)) return raw;
    if (!IMG_EXT.test(raw)) return undefined;
    const file = raw.split("/").pop();
    const path = `Notes/${post.dir ? `${post.dir}/` : ""}attachement/${file}`;
    const encoded = path.split("/").map(encodeURIComponent).join("/");
    return `https://raw.githubusercontent.com/${OWNER}/${REPO}/${BRANCH}/${encoded}`;
  }, [post?.content, post?.dir]);

  const excerpt = useMemo(() => {
    if (!post?.content) return "";
    return extractExcerpt(post.content);
  }, [post?.content]);

  const headings = useMemo(() => {
    if (!post?.content) return [];
    return extractHeadings(post.content);
  }, [post?.content]);

  /* the page <h1> stands down when the note opens with its own title —
     the markdown heading already says it (see leadsWithTitle) */
  const showTitle =
    !!post?.content && !!post.title && !leadsWithTitle(post.content, post.title);

  const backTo = from ? `/blog?path=${from}` : "/blog";

  /* nav key falls back to the note's own folder so direct visits get prev/next */
  const dirKey = from || post?.dir || "";
  const [dirPosts, setDirPosts] = useState<BlogPostType[]>([]);
  useEffect(() => {
    let dead = false;
    if (!dirKey) return;
    getPostsInDir(dirKey).then((ps) => {
      if (!dead) setDirPosts(ps);
    });
    return () => {
      dead = true;
    };
  }, [dirKey]);

  const currentIdx = dirPosts.findIndex((p) => p.fullSlug === fullSlug);
  const prev = currentIdx > 0 ? dirPosts[currentIdx - 1] : null;
  const next =
    currentIdx >= 0 && currentIdx < dirPosts.length - 1
      ? dirPosts[currentIdx + 1]
      : null;

  /* "more in this folder" — the siblings nearest this note */
  const [siblings, setSiblings] = useState<BlogPostType[]>([]);
  useEffect(() => {
    let dead = false;
    if (!post?.dir) return;
    getPostsInDir(post.dir).then((ps) => {
      if (!dead) setSiblings(ps);
    });
    return () => {
      dead = true;
    };
  }, [post?.dir]);

  const related = useMemo(() => {
    const i = siblings.findIndex((p) => p.fullSlug === fullSlug);
    if (i === -1) return siblings.filter((p) => p.fullSlug !== fullSlug).slice(0, 4);
    return [
      ...siblings.slice(Math.max(0, i - 2), i),
      ...siblings.slice(i + 1, i + 3),
    ];
  }, [siblings, fullSlug]);

  /* wiki links that point at this note */
  const [backlinks, setBacklinks] = useState<{ from: string[]; titles: Record<string, string> }>({
    from: [],
    titles: {},
  });
  useEffect(() => {
    let dead = false;
    if (!post?.fullSlug) return;
    getBacklinks(post.fullSlug).then((r) => {
      if (!dead) setBacklinks(r);
    });
    return () => {
      dead = true;
    };
  }, [post?.fullSlug]);

  /* ← / → and a horizontal swipe walk the folder like a gallery;
     overlays and inputs keep the keys */
  const navigate = useNavigate();
  useEffect(() => {
    const go = (slug: string) => navigate(`/blog/post/${slug}${from ? `?from=${from}` : ""}`);
    const blocked = () => {
      const el = document.activeElement;
      if (
        el &&
        (el.tagName === "INPUT" ||
          el.tagName === "TEXTAREA" ||
          (el as HTMLElement).isContentEditable)
      )
        return true;
      if (document.body.style.overflow === "hidden") return true;
      return false;
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (blocked()) return;
      const target = e.key === "ArrowLeft" ? prev : e.key === "ArrowRight" ? next : null;
      if (!target) return;
      e.preventDefault();
      go(target.fullSlug);
    };
    /* touch: a deliberate horizontal drag flips to the neighbouring note —
       vertical scrolling and taps must never trip it */
    let startX = 0;
    let startY = 0;
    let tracking = false;
    const onTouchStart = (e: TouchEvent) => {
      if (e.touches.length !== 1 || blocked()) return;
      startX = e.touches[0].clientX;
      startY = e.touches[0].clientY;
      tracking = true;
    };
    const onTouchEnd = (e: TouchEvent) => {
      if (!tracking) return;
      tracking = false;
      const dx = e.changedTouches[0].clientX - startX;
      const dy = e.changedTouches[0].clientY - startY;
      if (Math.abs(dx) < 64 || Math.abs(dx) < Math.abs(dy) * 1.5) return;
      if (window.getSelection()?.toString()) return;
      const target = dx < 0 ? next : prev;
      if (!target) return;
      go(target.fullSlug);
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("touchstart", onTouchStart, { passive: true });
    window.addEventListener("touchend", onTouchEnd, { passive: true });
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("touchstart", onTouchStart);
      window.removeEventListener("touchend", onTouchEnd);
    };
  }, [prev, next, from, navigate]);

  const remarkPlugin = useMemo(
    () => (post?.dir ? remarkObsidianImages("Notes/" + post.dir) : remarkObsidianImages("")),
    [post?.dir],
  );

  /* real slug index so [[Notes/…/0.Intro|0.Intro]] resolves case-preserved;
     async setState in a callback keeps the compiler/lint happy */
  const [slugIndex, setSlugIndex] = useState<SlugIndex | null>(null);
  useEffect(() => {
    let dead = false;
    getPosts().then((ps) => {
      if (dead) return;
      setSlugIndex(buildSlugIndex(ps));
    });
    return () => {
      dead = true;
    };
  }, []);

  /* stable plugin/component arrays — inline literals made ReactMarkdown
     rebuild its whole processor on every parent re-render */
  type MdProps = Parameters<typeof ReactMarkdown>[0];

  /* rehype-raw's parse5 pass is ~120KB of BlogPost's chunk — only notes that
     really carry raw tags need it, so the plugin is pulled in on demand.
     The render gate below keeps such notes on the skeleton for the (cached,
     ms-scale) import instead of flashing an unprocessed body. False positives
     from the tag regex are harmless: they just keep today's full pipeline. */
  const needsRaw = !!post?.content && /<\/?[a-zA-Z][\s\S]*?>/.test(post.content);
  const [rawPlugin, setRawPlugin] = useState<NonNullable<MdProps["rehypePlugins"]>[number] | null>(null);
  useEffect(() => {
    if (!needsRaw || rawPlugin) return;
    let dead = false;
    import("rehype-raw").then(({ default: rehypeRaw }) => {
      if (!dead) setRawPlugin(() => rehypeRaw);
    });
    return () => {
      dead = true;
    };
  }, [needsRaw, rawPlugin]);

  const remarkPlugins = useMemo<NonNullable<MdProps["remarkPlugins"]>>(
    () => [
      remarkGfm,
      remarkBreaks,
      [
        remarkWikiLink,
        {
          pageResolver: makeWikiResolver(slugIndex),
          hrefTemplate: (link: string) => `/blog/post/${link}`,
          permalinks: slugIndex ? [...slugIndex.byPath.values()] : [],
          wikiLinkClassName: "wiki-link internal",
        },
      ],
      [remarkCallouts, calloutOptions],
      remarkPlugin,
    ],
    [remarkPlugin, slugIndex],
  );
  const rehypePlugins = useMemo<NonNullable<MdProps["rehypePlugins"]>>(
    () => {
      const plugins: NonNullable<MdProps["rehypePlugins"]> = [rehypeMermaid];
      /* before prism: it strips `run-` from the fence's language so the
         python grammar is what gets highlighted */
      plugins.push(rehypeRunnable);
      if (needsRaw && rawPlugin) plugins.push(rawPlugin);
      plugins.push([rehypePrism, { ignoreMissing: true }]);
      return plugins;
    },
    [needsRaw, rawPlugin],
  );
  const mdComponents = useMemo(
    (): Components => ({
      pre: (props) => <CodeBlock {...props} />,
      img: (props) => <ImageWithFallback {...props} />,
      h2: ({ children, ...props }) => {
        const text = extractText(children);
        const id = slugify(text);
        return <h2 id={id} className="scroll-mt-6" {...props}>{children}<HeadingHash id={id} text={text} /></h2>;
      },
      h3: ({ children, ...props }) => {
        const text = extractText(children);
        const id = slugify(text);
        return <h3 id={id} className="scroll-mt-6" {...props}>{children}<HeadingHash id={id} text={text} /></h3>;
      },
      h4: ({ children, ...props }) => {
        const text = extractText(children);
        const id = slugify(text);
        return <h4 id={id} className="scroll-mt-6" {...props}>{children}<HeadingHash id={id} text={text} /></h4>;
      },
      code({ className, children, ...props }) {
        return (
          <code className={className} {...props}>
            {children}
          </code>
        );
      },
      a: ({ href = "", className, children, ...props }) => {
        if (className?.includes("wiki-link")) {
          /* plugin keeps the raw [[path|alias]] text — show the alias,
             or the basename for bare links, and route internally */
          const raw = typeof children === "string" ? children : extractText(children);
          const pipe = raw.lastIndexOf("|");
          const label =
            pipe !== -1
              ? raw.slice(pipe + 1)
              : raw.includes("/")
                ? raw.slice(raw.lastIndexOf("/") + 1)
                : raw;
          return (
            <Link
              to={href}
              className={className}
              title={className.includes("new") ? `${href} — no such note` : href}
              {...props}
            >
              {label || raw}
            </Link>
          );
        }
        if (/^https?:\/\//.test(href)) {
          return (
            <a href={href} className={className} target="_blank" rel="noopener noreferrer" {...props}>
              {children}
            </a>
          );
        }
        if (href.startsWith("/")) {
          /* markdown-style links between notes get the same chip treatment
             as [[wikilinks]] — an index note full of them reads as a menu,
             not a wall of underlines */
          if (href.startsWith("/blog/post/")) {
            const raw =
              typeof children === "string" ? children : extractText(children);
            const pipe = raw.lastIndexOf("|");
            const label = pipe !== -1 ? raw.slice(pipe + 1) : raw;
            return (
              <Link
                to={href}
                className={`${className ?? ""} wiki-link internal`.trim()}
                {...props}
              >
                {label || children}
              </Link>
            );
          }
          return (
            <Link to={href} className={className} {...props}>
              {children}
            </Link>
          );
        }
        return (
          <a href={href} className={className} {...props}>
            {children}
          </a>
        );
      },
      /* custom rehype-raw tag: spread keeps it out of the intrinsic map */
      ...mermaidComponents,
    }),
    [],
  );

  const handleShare = async () => {
    if (!post) return;
    const url = window.location.href;
    try {
      if (typeof navigator.share === "function") {
        await navigator.share({ title: post.title, text: post.title, url });
        tap(12);
      } else {
        await navigator.clipboard.writeText(url);
        tap(8);
        void notify("success", "Link copied to clipboard");
      }
    } catch {
      // Share sheet dismissed or clipboard unavailable — nothing to report.
    }
  };

  if (loading || (needsRaw && !rawPlugin)) return <Skeleton />;

  if (error || !post) {
    return (
      <>
      <SEOHead title="Post not found" description={excerpt || "Blog post not found"} path={`/blog/post/${fullSlug || ""}`} robots="noindex" />
      <section className="section-padding pt-10 min-h-screen">
        <div className="w-full h-full md:px-10 max-w-md mx-auto text-center">
          <h1 className="text-3xl font-bold mb-3">This note isn't here</h1>
          <p className="text-white-50/70 mb-2">
            {error ?? `No note matches "${fullSlug ?? ""}".`}
          </p>
          <p className="text-white-50/45 text-sm mb-8">
            It may have been renamed, moved, or never written.
          </p>
          <div className="flex flex-wrap justify-center gap-3">
            <Link
              to={backTo}
              className="chip chip-filter px-4 py-2 text-sm rounded-full transition-colors"
            >
              &larr; Back to blog
            </Link>
            <Link
              to="/graph"
              className="chip px-4 py-2 text-sm rounded-full bg-black-200 text-blue-50 hover:bg-black-50 hover:text-foreground transition-colors"
            >
              Browse the graph
            </Link>
          </div>
        </div>
      </section>
      </>
    );
  }

  return (
    <>
      <SEOHead
        title={`${post.title} — Blog`}
        description={excerpt}
        path={`/blog/post/${post.fullSlug}`}
        type="article"
        image={ogImage}
        datePublished={lastUpdated ?? undefined}
        dateModified={lastUpdated ?? undefined}
      />
      <ReadingProgress />
      <BackToTop />
      <section className="section-padding pt-5 min-h-screen">
      <div ref={pageRef} className="w-full h-full md:px-10 max-w-6xl mx-auto">
        <Link
          to={backTo}
          className="post-anim text-blue-50 hover:text-foreground transition-colors inline-flex items-center gap-2 mb-4 sm:mb-6 px-2 py-2 -mx-2 -my-2 active:opacity-70"
        >
          &larr; Back
        </Link>
        <div className="flex gap-6 lg:gap-8 xl:gap-12">
          <div className="flex-1 min-w-0 max-w-3xl xl:max-w-4xl">
            {showTitle && (
              <h1 className="post-anim text-2xl md:text-3xl font-bold leading-tight text-foreground mb-4">
                {post.title}
              </h1>
            )}
            <div className="post-anim flex items-center gap-x-3 gap-y-1.5 sm:gap-4 text-xs sm:text-sm text-white-50 mb-4 flex-wrap">
              <span className="inline-flex items-center gap-1.5">
                <Clock className="size-4" />
                {readingTime} min read
              </span>
              {lastUpdated && (
                <span className="text-white-50/60">
                  {new Date(lastUpdated).toLocaleDateString("en-US", {
                    month: "short",
                    day: "numeric",
                    year: "numeric",
                  })}
                </span>
              )}
              {views !== null && (
                <span className="inline-flex items-center gap-1 text-white-50/60">
                  <Eye className="size-3.5" />
                  {views}
                </span>
              )}
              <ReadAloud />
              <div className="flex items-center gap-1.5 bg-black-200 border border-black-50 rounded-lg px-1.5 sm:px-2 py-1 sm:py-1.5">
                <button
                  onClick={handleShare}
                  className="flex items-center gap-1.5 px-2 py-1.5 sm:px-2.5 sm:py-2 rounded-md text-xs text-white-50/60 hover:text-foreground hover:bg-black-100 transition-colors"
                  title="Share"
                >
                  <Share2 className="size-4" />
                  <span className="hidden sm:inline">Share</span>
                </button>
              </div>
              <div
                className="flex items-center gap-0.5 bg-black-200 border border-black-50 rounded-lg px-1 py-0.5 sm:py-1"
                role="group"
                aria-label="Text size"
              >
                <button
                  type="button"
                  onClick={() => bumpReader(-1)}
                  disabled={readerStep === 0}
                  aria-label="Smaller text"
                  title="Smaller text"
                  className="p-1.5 sm:p-2 rounded-md text-white-50/60 hover:text-foreground hover:bg-black-100 disabled:opacity-30 transition-colors"
                >
                  <AArrowDown className="size-4" />
                </button>
                <button
                  type="button"
                  onClick={() => bumpReader(1)}
                  disabled={readerStep === READER_STEPS.length - 1}
                  aria-label="Larger text"
                  title="Larger text"
                  className="p-1.5 sm:p-2 rounded-md text-white-50/60 hover:text-foreground hover:bg-black-100 disabled:opacity-30 transition-colors"
                >
                  <AArrowUp className="size-4" />
                </button>
              </div>
            </div>
            {post.dir && (
              <div className="post-anim flex flex-wrap gap-2 mb-5 sm:mb-8">
                {post.dir.split("/").filter(Boolean).map((tag) => (
                  <MotionLink
                    key={tag}
                    to={`/blog?tag=${encodeURIComponent(tag)}`}
                    {...PRESS}
                    className="chip px-3.5 py-1.5 text-xs rounded-full bg-black-200/80 text-blue-50/70 hover:bg-blue-500/15 hover:text-blue-50 border border-black-50/50 hover:border-blue-50/30"
                  >
                    {tag}
                  </MotionLink>
                ))}
              </div>
            )}
            {headings.length > 0 && (
              <details className="post-anim lg:hidden mb-3 sm:mb-4 rounded-xl border border-black-50 bg-black-100/60 overflow-hidden group">
                <summary className="px-4 py-3 text-sm font-medium text-white-50 cursor-pointer flex items-center justify-between select-none list-none [&::-webkit-details-marker]:hidden">
                  Table of contents
                  <ChevronDown className="size-4 text-white-50/50 transition-transform group-open:rotate-180" />
                </summary>
                <ul className="px-4 pb-3 pt-1 border-t border-black-50 space-y-0.5">
                  {headings.map((h) => (
                    <li key={h.id}>
                      <a
                        href={`#${h.id}`}
                        onClick={(e) => {
                          e.preventDefault();
                          const el = document.getElementById(h.id);
                          if (el) {
                            const top =
                              el.getBoundingClientRect().top + window.scrollY - 96;
                            window.scrollTo({ top, behavior: "smooth" });
                          }
                        }}
                        className={`block py-2 text-sm text-white-50/60 hover:text-foreground transition-colors active:text-foreground ${
                          h.level === 3 ? "pl-4" : ""
                        }`}
                      >
                        {h.text}
                      </a>
                    </li>
                  ))}
                </ul>
              </details>
            )}
            <article
              className="post-anim prose prose-invert max-w-none blog-content mt-2"
              style={
                {
                  "--reader-fs": READER_STEPS[readerStep].base,
                  "--reader-fs-md": READER_STEPS[readerStep].md,
                } as React.CSSProperties
              }
            >
              {post.content && (
                <ReactMarkdown
                  remarkPlugins={remarkPlugins}
                  rehypePlugins={rehypePlugins}
                  components={mdComponents}
                >
                  {post.content}
                </ReactMarkdown>
              )}
            </article>
            {(backlinks.from.length > 0 || related.length > 0) && (
              <div className="post-anim mt-12 grid gap-4 md:grid-cols-2">
                {backlinks.from.length > 0 && (
                  <section className="rounded-2xl border border-black-50 bg-black-100/40 p-5">
                    <h3 className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wider text-white-50/45 mb-4">
                      <Link2 className="size-3.5" />
                      Linked from
                    </h3>
                    <ul className="space-y-2.5">
                      {backlinks.from.slice(0, 6).map((src) => {
                        const srcDir = src.split("/").slice(0, -1).join("/");
                        return (
                          <li key={src}>
                            <Link
                              to={`/blog/post/${src}${srcDir ? `?from=${srcDir}` : ""}`}
                              className="group flex items-baseline gap-2"
                            >
                              <span className="min-w-0 truncate text-sm text-white-50/70 group-hover:text-foreground transition-colors">
                                {backlinks.titles[src] || src.split("/").pop()}
                              </span>
                              {srcDir && (
                                <span className="hidden sm:block min-w-0 truncate shrink-0 text-[11px] text-white-50/30">
                                  {srcDir.split("/").pop()}
                                </span>
                              )}
                            </Link>
                          </li>
                        );
                      })}
                    </ul>
                  </section>
                )}
                {related.length > 0 && (
                  <section className="rounded-2xl border border-black-50 bg-black-100/40 p-5">
                    <h3 className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wider text-white-50/45 mb-4">
                      <FolderOpen className="size-3.5" />
                      More in {post.dir.split("/").pop() || "this folder"}
                    </h3>
                    <ul className="space-y-2.5">
                      {related.map((p) => (
                        <li key={p.fullSlug}>
                          <Link
                            to={`/blog/post/${p.fullSlug}${post.dir ? `?from=${post.dir}` : ""}`}
                            className="group flex items-baseline gap-2"
                          >
                            <span className="min-w-0 truncate text-sm text-white-50/70 group-hover:text-foreground transition-colors">
                              {p.title}
                            </span>
                          </Link>
                        </li>
                      ))}
                    </ul>
                  </section>
                )}
              </div>
            )}
            <div className="post-anim mt-16 hidden sm:flex items-center gap-4 text-[11px] text-white-50/35 select-none">
              <div className="h-px flex-1 bg-black-50" />
              <span className="flex items-center gap-1.5">
                <kbd className="inline-flex items-center justify-center min-w-5 h-5 px-1 font-mono rounded border border-black-50 bg-black-100 text-white-50/50">
                  ←
                </kbd>
                <kbd className="inline-flex items-center justify-center min-w-5 h-5 px-1 font-mono rounded border border-black-50 bg-black-100 text-white-50/50">
                  →
                </kbd>
                to browse this folder
              </span>
              <div className="h-px flex-1 bg-black-50" />
            </div>
            <div className="post-anim mt-4 pt-8 border-t border-black-50 flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
              {prev ? (
                <Link
                  to={`/blog/post/${prev.fullSlug}${from ? `?from=${from}` : ""}`}
                  className="flex items-center gap-2 px-4 py-3 rounded-xl border border-black-50 bg-black-100/50 hover:bg-black-200/50 hover:border-blue-50/30 transition-[background-color,border-color,transform] duration-150 text-white-50 hover:text-foreground w-full md:max-w-[45%] group active:scale-[0.98]"
                >
                  <ArrowLeft className="size-4 shrink-0 group-hover:-translate-x-0.5 transition-transform" />
                  <span className="truncate text-sm">{prev.title}</span>
                </Link>
              ) : (
                <div className="hidden md:block" />
              )}
              {next ? (
                <Link
                  to={`/blog/post/${next.fullSlug}${from ? `?from=${from}` : ""}`}
                  className="flex items-center gap-2 justify-end md:justify-start px-4 py-3 rounded-xl border border-black-50 bg-black-100/50 hover:bg-black-200/50 hover:border-blue-50/30 transition-[background-color,border-color,transform] duration-150 text-white-50 hover:text-foreground w-full md:max-w-[45%] md:ml-auto group active:scale-[0.98]"
                >
                  <span className="truncate text-sm">{next.title}</span>
                  <ArrowRight className="size-4 shrink-0 group-hover:translate-x-0.5 transition-transform" />
                </Link>
              ) : (
                <div className="hidden md:block" />
              )}
            </div>
          </div>
          <aside className="post-anim hidden lg:block w-48 xl:w-52 shrink-0">
            <TableOfContents headings={headings} />
          </aside>
        </div>
      </div>
    </section>
    </>
  );
};

function extractText(children: React.ReactNode): string {
  if (typeof children === "string") return children;
  if (Array.isArray(children)) return children.map(extractText).join("");
  if (children && typeof children === "object" && "props" in children) {
    const el = children as { props?: { children?: React.ReactNode } };
    return extractText(el.props?.children);
  }
  return "";
}

export default BlogPost;
