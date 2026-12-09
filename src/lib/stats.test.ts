import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/* must match PERSIST_KEY in ./stats.ts — the whole point of the versioned key
   is that it can be bumped to invalidate a stale figure in visitors' browsers */
const PERSIST_KEY = "portfolio:live-stats:v2";
const GITHUB_PROFILE_TOTAL = 3010;

const json = (body: unknown, ok = true, status = 200) =>
  ({ ok, status, json: async () => body }) as unknown as Response;

const installLocalStorage = () => {
  const store = new Map<string, string>();
  vi.stubGlobal("localStorage", {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
    removeItem: (k: string) => void store.delete(k),
    clear: () => store.clear(),
    key: (i: number) => [...store.keys()][i] ?? null,
    get length() {
      return store.size;
    },
  });
  return store;
};

const installFetch = () => {
  const fetchMock = vi.fn(async (input: unknown) => {
    const url = String(input);
    if (url.startsWith("/api/leetcode")) return json({ solved: 383 });
    if (url.startsWith("/api/github/contributions")) return json({ total: GITHUB_PROFILE_TOTAL });
    if (url.includes("api.github.com/search/issues")) return json({ total_count: 67 });
    return json({ error: "not found" }, false, 404);
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
};

/** fresh module instance per test — stats.ts caches in module scope */
const loadStats = () => import("./stats").then((m) => m.fetchLiveStats());

describe("fetchLiveStats", () => {
  beforeEach(() => {
    vi.resetModules();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("reads contributions from the profile calendar, not an all-time commit search", async () => {
    const fetchMock = installFetch();

    const stats = await loadStats();

    expect(stats.contributions).toBe(GITHUB_PROFILE_TOTAL);
    const urls = fetchMock.mock.calls.map(([input]) => String(input));
    expect(urls).toContain("/api/github/contributions");
    // regression guard: the old implementation searched every commit ever made
    expect(urls.some((u) => u.includes("search/commits"))).toBe(false);
  });

  it("persists the figure under the versioned cache key", async () => {
    const store = installLocalStorage();
    installFetch();

    await loadStats();

    const raw = store.get(PERSIST_KEY);
    expect(raw).toBeTruthy();
    expect(JSON.parse(raw as string).contributions).toBe(GITHUB_PROFILE_TOTAL);
  });

  it("serves a fresh cached figure without touching the network", async () => {
    const store = installLocalStorage();
    store.set(
      PERSIST_KEY,
      JSON.stringify({
        t: Date.now(),
        leetcodeSolved: 123,
        contributions: 2999,
        openSourcePrs: 42,
      }),
    );
    const fetchMock = installFetch();

    const stats = await loadStats();

    expect(stats).toEqual({ leetcodeSolved: 123, contributions: 2999, openSourcePrs: 42 });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("refetches when the cache has expired", async () => {
    const store = installLocalStorage();
    store.set(
      PERSIST_KEY,
      JSON.stringify({
        t: Date.now() - 7 * 60 * 60 * 1000, // older than the 6h TTL
        leetcodeSolved: 1,
        contributions: 1,
        openSourcePrs: 1,
      }),
    );
    installFetch();

    const stats = await loadStats();

    expect(stats.contributions).toBe(GITHUB_PROFILE_TOTAL);
  });

  it("falls back to the Worker's floor when the endpoint is unavailable", async () => {
    installLocalStorage();
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => json({ error: "unavailable" }, false, 502)),
    );

    const stats = await loadStats();

    expect(stats.contributions).toBe(2595);
    expect(stats.leetcodeSolved).toBe(150);
    expect(stats.openSourcePrs).toBeGreaterThan(0);
  });

  it("never persists a fallback as if it were real data", async () => {
    const store = installLocalStorage();
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => json({ error: "unavailable" }, false, 502)),
    );

    await loadStats();

    expect(store.get(PERSIST_KEY)).toBeUndefined();
  });
});
