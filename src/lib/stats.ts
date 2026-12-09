import { OPEN_SOURCE_PRS } from "../data/openSourcePrs";

const GITHUB_USER = "SachinyadavAug20";
const FALLBACK_LEETCODE = 150;
/* floor used by the Worker's own fallback calendar (src/worker.js) */
const FALLBACK_CONTRIBUTIONS = 2595;
const FALLBACK_PRS = OPEN_SOURCE_PRS.length;
const CACHE_TTL = 30 * 60 * 1000;
/* v2: the old key cached the all-time commit count for 6h — bump to invalidate */
const PERSIST_KEY = "portfolio:live-stats:v2";
const PERSIST_TTL = 6 * 60 * 60 * 1000;

export interface LiveStats {
  leetcodeSolved: number;
  /** "contributions in the last year" — same figure GitHub shows on the profile */
  contributions: number;
  openSourcePrs: number;
}

type Persisted = { t: number } & Partial<LiveStats>;

let cached: { at: number; promise: Promise<LiveStats> } | null = null;

const isFresh = (t: unknown): t is number =>
  typeof t === "number" && Date.now() - t <= PERSIST_TTL;

const readPersisted = (): Persisted | null => {
  try {
    const raw = localStorage.getItem(PERSIST_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Persisted;
    if (!isFresh(parsed.t)) return null;
    return parsed;
  } catch {
    return null;
  }
};

const writePersisted = (v: Partial<LiveStats>) => {
  try {
    const merged: Persisted = { ...readPersisted(), ...v, t: Date.now() };
    localStorage.setItem(PERSIST_KEY, JSON.stringify(merged));
  } catch {
    // private mode — stats just refetch next visit
  }
};

export function fetchLiveStats(): Promise<LiveStats> {
  // Module-level promise cache: dedupes concurrent mounts within a session.
  if (cached && Date.now() - cached.at < CACHE_TTL) return cached.promise;

  const persisted = readPersisted();
  const cachedLeetcode =
    persisted && typeof persisted.leetcodeSolved === "number" ? persisted.leetcodeSolved : null;
  const cachedContributions =
    persisted && typeof persisted.contributions === "number" ? persisted.contributions : null;
  const cachedPrs =
    persisted && typeof persisted.openSourcePrs === "number" ? persisted.openSourcePrs : null;

  if (cachedLeetcode !== null && cachedContributions !== null && cachedPrs !== null) {
    const promise = Promise.resolve({
      leetcodeSolved: cachedLeetcode,
      contributions: cachedContributions,
      openSourcePrs: cachedPrs,
    });
    cached = { at: Date.now(), promise };
    return promise;
  }

  const promise = Promise.allSettled([
    cachedLeetcode !== null ? Promise.resolve(cachedLeetcode) : fetchLeetcodeSolved(),
    cachedContributions !== null ? Promise.resolve(cachedContributions) : fetchContributions(),
    cachedPrs !== null ? Promise.resolve(cachedPrs) : fetchGitPrs(),
  ]).then(([leetcode, contributions, prs]) => {
    const stats: LiveStats = {
      leetcodeSolved:
        leetcode.status === "fulfilled" ? leetcode.value : FALLBACK_LEETCODE,
      contributions:
        contributions.status === "fulfilled" ? contributions.value : FALLBACK_CONTRIBUTIONS,
      openSourcePrs: prs.status === "fulfilled" ? prs.value : FALLBACK_PRS,
    };
    if (leetcode.status === "fulfilled") writePersisted({ leetcodeSolved: stats.leetcodeSolved });
    if (contributions.status === "fulfilled") writePersisted({ contributions: stats.contributions });
    if (prs.status === "fulfilled") writePersisted({ openSourcePrs: stats.openSourcePrs });
    return stats;
  });
  cached = { at: Date.now(), promise };
  return promise;
}

function fetchLeetcodeSolved(): Promise<number> {
  return fetch("/api/leetcode").then(async (r) => {
    if (!r.ok) throw new Error(`LeetCode API: ${r.status}`);
    const solved = (await r.json()).solved;
    if (typeof solved !== "number") throw new Error("LeetCode API: unexpected response");
    return solved;
  });
}

/* "N contributions in the last year" — the Worker scrapes GitHub's profile
   calendar, so this is the exact figure shown on the profile (rolling
   today → 1 year ago window), not an all-time commit count. */
async function fetchContributions(): Promise<number> {
  const res = await fetch("/api/github/contributions");
  if (!res.ok) throw new Error(`GitHub contributions API: ${res.status}`);
  const data = await res.json();
  if (typeof data.total !== "number") throw new Error("GitHub contributions API: unexpected response");
  return data.total;
}

async function fetchGitPrs(): Promise<number> {
  const url = `https://api.github.com/search/issues?q=author:${GITHUB_USER}+type:pr&per_page=1`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`GitHub API PR: ${res.status}`);
  const data = await res.json();
  if (typeof data.total_count !== "number") throw new Error("GitHub API PR: unexpected response");
  return data.total_count;
}
