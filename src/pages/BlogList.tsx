import { useEffect, useState, useMemo, useRef, useCallback } from "react";
import { useSearchParams, useNavigate, Link } from "react-router-dom";
import { motion } from "motion/react";
import {
  X,
  Search,
  Network,
  FileText,
  Tags,
  Cpu,
  Layers,
  Terminal,
  Globe,
  ChevronRight,
} from "lucide-react";
import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import SEOHead from "../seo/SEOHead";
import { buildBlogSchema } from "../lib/schema";
import { getPosts } from "../blog/posts";
import { buildTree, getFolderAtPath } from "../blog/tree";
import { getBlogDates } from "../blog/dates";

const MotionLink = motion.create(Link);
const PRESS = {
  whileTap: { scale: 0.94 },
  transition: { type: "spring", stiffness: 650, damping: 30 },
} as const;
import type { BlogPost } from "../blog/types";
import TitleHeader from "../components/TitleHeader";
import FileExplorer from "../components/FileExplorer";
import BackToTop from "../components/BackToTop";
import { useReducedMotion } from "../hooks/useReducedMotion";
import { scrollToY } from "../lib/smoothScroll";

const BlogList = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const currentPath = searchParams.get("path") ?? "";
  const currentTag = searchParams.get("tag") ?? "";
  const currentQuery = searchParams.get("q") ?? "";
  const viewKey = `${currentPath}::${currentTag}`;
  const [posts, setPosts] = useState<BlogPost[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const reduced = useReducedMotion();

  const updateParams = useCallback(
    (updates: Record<string, string | null>) => {
      const next = new URLSearchParams(searchParams);
      for (const [key, value] of Object.entries(updates)) {
        if (value === null || value === "") {
          next.delete(key);
        } else {
          next.set(key, value);
        }
      }
      setSearchParams(next);
    },
    [searchParams, setSearchParams],
  );

  /*
   * Search text lives in local state while typing; the URL updates on a
   * debounce. Reading the value back from useSearchParams per keystroke
   * dropped characters (the router round-trip lags the input). Refs track
   * what we pushed so browser back/forward never fights the input.
   */
  const [qInput, setQInput] = useState(currentQuery);
  const lastPushedQ = useRef(currentQuery);
  /* "?" toggles the shortcut card, "+N" opens the long tag list */
  const [showHelp, setShowHelp] = useState(false);
  const [showAllTags, setShowAllTags] = useState(false);
  useEffect(() => {
    if (qInput === currentQuery) {
      lastPushedQ.current = currentQuery;
      return;
    }
    if (currentQuery !== lastPushedQ.current) {
      /* URL changed externally (back/forward) — leave the input alone */
      lastPushedQ.current = currentQuery;
      return;
    }
    const id = window.setTimeout(() => {
      lastPushedQ.current = qInput;
      updateParams({ q: qInput || null, path: null, tag: null });
    }, 250);
    return () => window.clearTimeout(id);
  }, [qInput, currentQuery, updateParams]);

  /* "/" jumps to search, "?" opens the shortcut card (unless you're already
     typing somewhere) */
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.key !== "/" && e.key !== "?") || e.metaKey || e.ctrlKey || e.altKey) return;
      const el = document.activeElement;
      if (
        el &&
        (el.tagName === "INPUT" ||
          el.tagName === "TEXTAREA" ||
          (el as HTMLElement).isContentEditable)
      )
        return;
      e.preventDefault();
      if (e.key === "?") setShowHelp((v) => !v);
      else searchRef.current?.focus();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  /* click away closes the shortcut card */
  useEffect(() => {
    if (!showHelp) return;
    const onDown = (e: PointerEvent) => {
      if (!(e.target as HTMLElement).closest("[data-shortcuts]")) setShowHelp(false);
    };
    document.addEventListener("pointerdown", onDown);
    return () => document.removeEventListener("pointerdown", onDown);
  }, [showHelp]);

  // Remember scroll per view so returning from a post lands you where
  // you left off instead of back at the top.
  const scrollKey = `blog-scroll::${viewKey}`;
  const restoredRef = useRef(false);
  useEffect(() => {
    let timeoutId = 0;
    const save = () => {
      if (timeoutId) clearTimeout(timeoutId);
      timeoutId = window.setTimeout(() => {
        sessionStorage.setItem(scrollKey, String(window.scrollY));
      }, 150);
    };
    window.addEventListener("scroll", save, { passive: true });
    return () => {
      if (timeoutId) clearTimeout(timeoutId);
      sessionStorage.setItem(scrollKey, String(window.scrollY));
      window.removeEventListener("scroll", save);
    };
  }, [scrollKey]);
  useEffect(() => {
    if (loading || restoredRef.current) return;
    restoredRef.current = true;
    const y = Number(sessionStorage.getItem(scrollKey) ?? 0);
    if (y > 0) {
      requestAnimationFrame(() => scrollToY(y, true));
    }
  }, [loading, scrollKey]);

  useEffect(() => {
    let cancelled = false;
    getPosts()
      .then((data) => {
        if (!cancelled) {
          setPosts(data);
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
  }, []);

  // Entrance choreography (timings from UX motion research):
  // content-surface band 250–400ms, ease-out for entrances,
  // 30ms stagger rhythm capped at ~200ms total, ~20% shorter on mobile.
  useGSAP(
    () => {
      if (loading) return;
      if (reduced) return;
      const scope = rootRef.current;
      if (!scope) return;

      const mobile = typeof window !== "undefined" && window.matchMedia("(max-width: 768px)").matches;
      const dur = mobile ? 0.32 : 0.42;
      const cap = mobile ? 0.2 : 0.28;
      const intros = gsap.utils.toArray<HTMLElement>(".blog-intro", scope);
      const tiles = gsap.utils.toArray<HTMLElement>(".blog-tile, .tag-rail-item", scope);

      const tl = gsap.timeline();
      if (intros.length) {
        tl.fromTo(
          intros,
          { y: mobile ? 10 : 16, opacity: 0 },
          { y: 0, opacity: 1, duration: dur, ease: "power3.out", stagger: 0.045, clearProps: "transform,opacity" },
          0,
        );
      }
      if (tiles.length) {
        tl.fromTo(
          tiles,
          { y: mobile ? 12 : 18, opacity: 0, scale: 0.98 },
          {
            y: 0,
            opacity: 1,
            scale: 1,
            duration: dur,
            ease: "power3.out",
            stagger: (i: number) => Math.min(i * 0.035, cap),
            clearProps: "transform,opacity,scale",
          },
          0.06,
        );
      }
    },
    { scope: rootRef, dependencies: [loading, viewKey, reduced], revertOnUpdate: true },
  );

  const tagCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const post of posts) {
      for (const tag of post.dir.split("/").filter(Boolean)) {
        map.set(tag, (map.get(tag) ?? 0) + 1);
      }
    }
    return Array.from(map, ([tag, count]) => ({ tag, count })).sort(
      (a, b) => b.count - a.count || a.tag.localeCompare(b.tag),
    );
  }, [posts]);

  /* header stats: how big the vault actually is */
  const stats = useMemo(() => {
    const folders = new Set(posts.map((p) => p.dir).filter(Boolean)).size;
    return { notes: posts.length, folders, tags: tagCounts.length };
  }, [posts, tagCounts]);

  /* latest notes: real last-update dates from dates.json (build artifact —
     a slim slug → updated map, not the whole graph); without dates the
     plain tree order stands in */
  const [latestDates, setLatestDates] = useState<Record<string, string>>({});
  useEffect(() => {
    let dead = false;
    getBlogDates().then((dates) => {
      if (!dead) setLatestDates(dates);
    });
    return () => {
      dead = true;
    };
  }, []);

  /* the four destinations worth a shortcut — one line each, count kept honest
     against the posts that actually loaded */
  const CORE_TRACKS = useMemo(
    () => [
      {
        id: "system-design",
        title: "System Design & Distributed Systems",
        path: "Programing/Concepts/System design 2.0",
        icon: Cpu,
        count: 22,
        iconColor: "text-blue-400",
      },
      {
        id: "lld",
        title: "Low-Level Design & Patterns",
        path: "Programing/Concepts/LLD",
        icon: Layers,
        count: 37,
        iconColor: "text-blue-400",
      },
      {
        id: "backend",
        title: "Enterprise Java & Cloud Backend",
        path: "Programing/languages/SpringBoot",
        icon: Terminal,
        count: 29,
        iconColor: "text-emerald-400",
      },
      {
        id: "webdev",
        title: "Modern Web & Full-Stack Systems",
        path: "Programing/webdev",
        icon: Globe,
        count: 89,
        iconColor: "text-blue-400",
      },
    ],
    [],
  );

  const isRootView = !currentPath && !currentTag && !currentQuery;

  const filteredPosts = useMemo(() => {
    let result = posts;
    if (currentTag) {
      result = result.filter((p) =>
        p.dir.split("/").some((t) => t === currentTag),
      );
    }
    if (currentQuery) {
      const q = currentQuery.toLowerCase();
      result = result.filter((p) =>
        p.title.toLowerCase().includes(q) ||
        p.dir.toLowerCase().includes(q),
      );
    }
    return result;
  }, [posts, currentTag, currentQuery]);

  /* live suggestions under the search box: up to six note titles, then a
     couple of tag hits — the debounced URL still drives the list below */
  const [searchFocused, setSearchFocused] = useState(false);
  const [sugIdx, setSugIdx] = useState(-1);
  const suggestions = useMemo(() => {
    const q = qInput.trim().toLowerCase();
    if (!q) return [];
    const noteHits = posts
      .filter((p) => p.title.toLowerCase().includes(q))
      .slice(0, 6)
      .map((p) => ({ kind: "note" as const, label: p.title, slug: p.fullSlug, hint: p.dir }));
    const tagHits = tagCounts
      .filter((t) => t.tag.toLowerCase().includes(q))
      .slice(0, 3)
      .map((t) => ({ kind: "tag" as const, label: t.tag, count: t.count }));
    return [...noteHits, ...tagHits];
  }, [qInput, posts, tagCounts]);
  const activeSug = sugIdx >= 0 && sugIdx < suggestions.length ? sugIdx : -1;

  const activateSuggestion = (i: number) => {
    const s = suggestions[i];
    if (!s) return;
    setQInput("");
    if (s.kind === "note") {
      lastPushedQ.current = "";
      navigate(`/blog/post/${s.slug}`);
    } else {
      lastPushedQ.current = "";
      updateParams({ tag: s.label, path: null, q: null });
    }
    searchRef.current?.blur();
  };

  const markMatch = (label: string, q: string) => {
    const i = q ? label.toLowerCase().indexOf(q.toLowerCase()) : -1;
    if (i === -1) return label;
    return (
      <>
        {label.slice(0, i)}
        <mark className="bg-blue-500/25 text-inherit rounded px-0.5">
          {label.slice(i, i + q.length)}
        </mark>
        {label.slice(i + q.length)}
      </>
    );
  };

  const tree = buildTree(filteredPosts);
  const folder = getFolderAtPath(tree, currentPath);

  const handleNavigate = (path: string) => {
    updateParams({ path: path || null });
  };

  const setSearch = (q: string) => {
    updateParams({ q: q || null, path: null, tag: null });
  };

  const setTag = (tag: string) => {
    /* picking a category replaces the search rather than stacking on it */
    setQInput("");
    updateParams({ tag, path: null, q: null });
  };

  const clearTag = () => {
    updateParams({ tag: null });
  };

  return (
    <>
      <SEOHead
        title={currentTag ? `${currentTag} — Blog` : "Blog"}
        description="Read about programming, full-stack development, and computer science from my Obsidian vault."
        path="/blog"
        jsonLd={buildBlogSchema()}
      />
      <section className="section-padding pt-5 min-h-screen">
      <div ref={rootRef} className="w-full h-full md:px-10">
        {/* Compact header: title, one line of context, one primary action */}
        <div className="blog-intro text-center max-w-2xl mx-auto space-y-3 mb-7">
          <TitleHeader title="Engineering Notes" />

          <p className="text-xs sm:text-sm text-white-50/80 leading-relaxed font-normal max-w-lg mx-auto">
            Distributed systems, system design, low-level architecture, Java/SpringBoot
            and CS fundamentals — synced live from my Obsidian vault.
          </p>

          <div className="flex flex-wrap items-center justify-center gap-2.5 pt-0.5">
            <MotionLink
              to="/graph"
              className="chip inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs rounded-full bg-black-200 text-blue-50 border border-black-50 hover:bg-blue-500/15 hover:text-foreground transition-colors active:scale-95"
              {...PRESS}
            >
              <Network className="size-3.5 text-blue-400" />
              <span>Knowledge Graph</span>
            </MotionLink>

            {!loading && !error && stats.notes > 0 && (
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs rounded-full bg-black-200/70 text-white-50/80 border border-black-50/60">
                <span className="size-1.5 rounded-full bg-emerald-500 animate-pulse" />
                <span>{stats.notes} notes · {stats.folders} folders · {stats.tags} tags</span>
              </span>
            )}
          </div>
        </div>
        <div className="max-w-4xl mx-auto">
          {loading ? (
            <div className="space-y-2 mt-8">
              {[1, 2, 3, 4, 5].map((i) => (
                <div key={i} className="skeleton h-12 rounded-lg bg-black-200" />
              ))}
              <div className="skeleton-hint" role="status">
                still fetching notes from github…{" "}
                <button
                  type="button"
                  className="skeleton-retry"
                  onClick={() => window.location.reload()}
                >
                  retry
                </button>
              </div>
            </div>
          ) : error ? (
            <div className="text-center py-20">
              <p className="text-red-400 mb-4">Failed to load notes: {error}</p>
              <button
                onClick={() => window.location.reload()}
                className="px-5 py-3 rounded-lg border border-black-50 bg-black-100 hover:bg-black-200 text-white-50 active:scale-95 transition-transform"
              >
                Retry
              </button>
            </div>
          ) : (
            <>
              <div className="blog-intro relative mt-8 mb-4" data-shortcuts="">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-white-50/40" />
                <input
                  ref={searchRef}
                  id="blog-search"
                  type="text"
                  value={qInput}
                  onChange={(e) => {
                    setQInput(e.target.value);
                    setSugIdx(-1);
                  }}
                  onFocus={() => setSearchFocused(true)}
                  onBlur={() => setSearchFocused(false)}
                  onKeyDown={(e) => {
                    if (e.key === "Escape") {
                      if (showHelp) {
                        setShowHelp(false);
                        return;
                      }
                      setQInput("");
                      setSearch("");
                      setSugIdx(-1);
                      e.currentTarget.blur();
                    } else if (e.key === "ArrowDown" && suggestions.length) {
                      e.preventDefault();
                      setSugIdx((i) => (i + 1) % suggestions.length);
                    } else if (e.key === "ArrowUp" && suggestions.length) {
                      e.preventDefault();
                      setSugIdx((i) => (i <= 0 ? suggestions.length - 1 : i - 1));
                    } else if (e.key === "Enter") {
                      if (activeSug >= 0) {
                        e.preventDefault();
                        activateSuggestion(activeSug);
                      } else {
                        /* Enter skips the debounce — search now */
                        lastPushedQ.current = qInput;
                        updateParams({ q: qInput || null, path: null, tag: null });
                      }
                    }
                  }}
                  placeholder="Search notes..."
                  aria-label="Search notes"
                  className="w-full pl-11 pr-[4.75rem] py-3.5 rounded-xl bg-black-200 border border-black-50 text-white-50 placeholder:text-white-50/75 focus:border-blue-500/50 transition-colors text-base"
                />
                {/* right cluster: clear (or the / hint) + the shortcut card */}
                <div className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 flex items-center gap-1.5">
                  {qInput ? (
                    <button
                      type="button"
                      onClick={() => {
                        setQInput("");
                        setSearch("");
                        setSugIdx(-1);
                      }}
                      aria-label="Clear search"
                      className="pointer-events-auto p-1.5 rounded-md text-white-50/40 hover:text-white-50 hover:bg-black-100 transition-colors"
                    >
                      <X className="size-4" />
                    </button>
                  ) : (
                    <kbd className="hidden md:flex size-6 items-center justify-center rounded-md border border-black-50 bg-black-100 font-mono text-xs text-white-50/75">
                      /
                    </kbd>
                  )}
                  <button
                    type="button"
                    onClick={() => setShowHelp((v) => !v)}
                    aria-expanded={showHelp}
                    aria-label="Keyboard shortcuts"
                    title="Keyboard shortcuts (?)"
                    className="pointer-events-auto hidden md:flex size-6 items-center justify-center rounded-md border border-black-50 bg-black-100 font-mono text-xs text-white-50/75 hover:text-white-50 hover:border-blue-500/40 transition-colors"
                  >
                    ?
                  </button>
                </div>
                {showHelp && (
                  <div
                    role="dialog"
                    aria-label="Keyboard shortcuts"
                    className="absolute right-0 top-full mt-2 z-[70] w-64 rounded-xl border border-black-50 bg-black-100 p-3 shadow-2xl"
                  >
                    <div className="mb-2 flex items-center justify-between">
                      <span className="text-[10px] font-semibold uppercase tracking-wider text-white-50/75">
                        Keyboard shortcuts
                      </span>
                      <button
                        type="button"
                        onClick={() => setShowHelp(false)}
                        aria-label="Close shortcuts"
                        className="p-1 rounded text-white-50/40 hover:text-white-50 transition-colors"
                      >
                        <X className="size-3.5" />
                      </button>
                    </div>
                    <dl className="space-y-1.5 text-xs">
                      {[
                        ["/", "Focus search"],
                        ["Esc", "Clear search / close"],
                        ["↑ ↓", "Browse suggestions"],
                        ["Enter", "Open highlighted result"],
                        ["?", "Show this list"],
                      ].map(([keys, label]) => (
                        <div key={label} className="flex items-center justify-between gap-4">
                          <dt className="text-white-50/80">{label}</dt>
                          <dd>
                            <kbd className="rounded-md border border-black-50 bg-black-200 px-1.5 py-0.5 font-mono text-[11px] text-white-50/85">
                              {keys}
                            </kbd>
                          </dd>
                        </div>
                      ))}
                    </dl>
                  </div>
                )}
                {searchFocused && suggestions.length > 0 && (
                  <ul className="absolute left-0 right-0 top-full mt-2 z-[60] max-h-80 overflow-y-auto overscroll-contain rounded-xl border border-black-50 bg-black-100 shadow-2xl py-1.5">
                    {suggestions.map((s, i) => (
                      <li key={`${s.kind}:${s.label}`}>
                        <button
                          type="button"
                          /* keep the input focused so blur never races the click */
                          onMouseDown={(e) => e.preventDefault()}
                          onClick={() => activateSuggestion(i)}
                          onPointerEnter={() => setSugIdx(i)}
                          className={`w-full flex items-center gap-2.5 px-3.5 py-2.5 text-left transition-colors ${
                            i === activeSug
                              ? "bg-black-200 text-foreground"
                              : "text-white-50 hover:bg-black-200/60"
                          }`}
                        >
                          {s.kind === "note" ? (
                            <FileText className="size-3.5 shrink-0 text-blue-400/70" />
                          ) : (
                            <Tags className="size-3.5 shrink-0 text-blue-400/70" />
                          )}
                          <span className="truncate text-sm flex-1 min-w-0">
                            {markMatch(s.label, qInput.trim())}
                          </span>
                          {s.kind === "note" ? (
                            s.hint && (
                              <span className="shrink-0 text-[11px] text-white-50/35 truncate max-w-28">
                                {s.hint.split("/").pop()}
                              </span>
                            )
                          ) : (
                            <span className="shrink-0 text-[11px] tabular-nums text-white-50/35">
                              {s.count}
                            </span>
                          )}
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
              {/* One place to filter: the vault's folders as chips.
                  clicking the active chip clears it */}
              {!currentQuery && tagCounts.length > 0 && (
                <div className="blog-intro mb-6 flex flex-wrap items-center gap-1.5">
                  {(showAllTags ? tagCounts : tagCounts.slice(0, 9)).map(({ tag, count }) => {
                    const active = currentTag === tag;
                    return (
                      <button
                        key={tag}
                        type="button"
                        aria-pressed={active}
                        onClick={() => (active ? clearTag() : setTag(tag))}
                        className={`chip rounded-full px-3 text-xs ${
                          active
                            ? "chip-filter font-medium"
                            : "border border-black-50 text-white-50/80 hover:bg-black-200 hover:text-white-50"
                        }`}
                      >
                        <span className="max-w-[9rem] truncate">{tag}</span>
                        <span className="ml-1.5 text-[10px] tabular-nums text-white-50/70">{count}</span>
                      </button>
                    );
                  })}
                  {tagCounts.length > 9 && (
                    <button
                      type="button"
                      onClick={() => setShowAllTags((v) => !v)}
                      className="px-2 py-1.5 text-xs text-blue-500 hover:text-blue-400 transition-colors"
                    >
                      {showAllTags ? "Show less" : `+${tagCounts.length - 9} more`}
                    </button>
                  )}
                </div>
              )}

              {/* While searching: what is on screen, and a way out */}
              {currentQuery && (
                <div className="blog-intro mb-4 flex items-center justify-between gap-3 text-xs text-white-50/80">
                  <p className="tabular-nums">
                    {filteredPosts.length} of {posts.length} notes · “{currentQuery}”
                    {currentTag ? ` · #${currentTag}` : ""}
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      clearTag();
                      setQInput("");
                      setSearch("");
                    }}
                    className="ml-auto text-xs font-medium text-blue-500 hover:text-blue-400 hover:underline"
                  >
                    Clear search
                  </button>
                </div>
              )}

              {/* Four destinations worth a shortcut — one line each */}
              {isRootView && (
                <div className="overflow-hidden rounded-xl border border-black-50 divide-y divide-black-50">
                  {CORE_TRACKS.map((track) => {
                    const Icon = track.icon;
                    const noteCount =
                      posts.filter((p) => p.fullSlug.startsWith(track.path) || p.dir.startsWith(track.path)).length ||
                      track.count;
                    return (
                      <button
                        key={track.id}
                        type="button"
                        onClick={() => handleNavigate(track.path)}
                        className="blog-tile group flex w-full items-center gap-3 bg-black-100/50 px-4 py-3 text-left transition-colors hover:bg-black-200"
                      >
                        <Icon className={`size-4 shrink-0 ${track.iconColor}`} />
                        <span className="min-w-0 flex-1 truncate text-sm text-foreground transition-colors group-hover:text-blue-400">
                          {track.title}
                        </span>
                        <span className="shrink-0 text-[11px] tabular-nums text-white-50/80">
                          {noteCount} notes
                        </span>
                        <ChevronRight className="size-4 shrink-0 text-white-50/25 transition-colors group-hover:text-white-50/60" />
                      </button>
                    );
                  })}
                </div>
              )}

              {folder && (folder.children?.length ?? 0) > 0 ? (
                <>
                  {isRootView && (
                    <h2 className="mt-9 mb-3 text-xs font-semibold uppercase tracking-wider text-white-50/80">
                      Vault directory
                    </h2>
                  )}
                  <FileExplorer
                    folder={folder}
                    currentPath={currentPath}
                    onNavigate={handleNavigate}
                    dates={latestDates}
                  />
                </>
              ) : (
                <div className="py-14 text-center">
                  <p className="text-blue-50">
                    {currentQuery
                      ? `No notes matching "${currentQuery}".`
                      : "Folder not found."}
                  </p>
                  <div className="mt-4 flex flex-wrap justify-center gap-2">
                    {currentQuery &&
                      tagCounts
                        .filter((t) => t.tag.toLowerCase().includes(currentQuery.toLowerCase()))
                        .slice(0, 6)
                        .map(({ tag }) => (
                          <motion.button
                            key={tag}
                            onClick={() => setTag(tag)}
                            {...PRESS}
                            className="chip px-3.5 py-1.5 text-xs rounded-full bg-black-200 text-blue-50 hover:bg-black-50 hover:text-foreground transition-colors"
                          >
                            #{tag}
                          </motion.button>
                        ))}
                    <motion.button
                      onClick={() => {
                        setQInput("");
                        setSearch("");
                      }}
                      {...PRESS}
                      className="chip px-3.5 py-1.5 text-xs rounded-full border border-black-50 bg-black-100 text-white-50 hover:bg-black-200 transition-colors"
                    >
                      {currentQuery ? "Clear search" : "Back to root"}
                    </motion.button>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
        <BackToTop />
      </div>
    </section>
    </>
  );
};

export default BlogList;
