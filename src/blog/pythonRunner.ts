/* Page-side client for the Pyodide worker (src/blog/pyodideWorker.ts).

   One worker for the whole session, runs serialized behind each other, and a
   watchdog armed by every message: a note with an endless loop can never
   wedge the page — the worker is terminated, the run fails with a readable
   line, and the next run simply boots a fresh one. */

export type RunPhase = "loading" | "ready" | "running";

export interface RunHandlers {
  onPhase?: (phase: RunPhase) => void;
  onOutput?: (stream: "stdout" | "stderr", text: string) => void;
}

/* first run fetches ~10MB of runtime from the CDN */
const LOAD_BUDGET_MS = 60_000;
/* silence from a running snippet means it is stuck */
const RUN_BUDGET_MS = 30_000;

interface Pending {
  handlers: RunHandlers;
  resolve: () => void;
  reject: (reason: Error) => void;
}

let worker: Worker | null = null;
let seq = 0;
let watchdog: number | null = null;
const pending = new Map<number, Pending>();
let queue: Promise<unknown> = Promise.resolve();

function disarm() {
  if (watchdog !== null) {
    window.clearTimeout(watchdog);
    watchdog = null;
  }
}

function arm(ms: number, message: string) {
  disarm();
  watchdog = window.setTimeout(() => {
    reset(new Error(message));
  }, ms);
}

/* drop the worker (it may be spinning) and fail everything in flight */
function reset(reason: Error) {
  disarm();
  const dying = worker;
  worker = null;
  if (dying) dying.terminate();
  const waiting = [...pending.values()];
  pending.clear();
  for (const entry of waiting) entry.reject(reason);
}

function onMessage(event: MessageEvent) {
  const msg = event.data as {
    type?: "phase" | "output" | "done";
    id?: number;
    phase?: RunPhase;
    stream?: "stdout" | "stderr";
    text?: string;
    ok?: boolean;
    error?: string;
  };
  if (typeof msg?.id !== "number") return;
  const entry = pending.get(msg.id);
  if (!entry) return;

  if (msg.type === "phase") {
    if (msg.phase === "loading") {
      arm(LOAD_BUDGET_MS, "Couldn't load the Python runtime in 60s — check your connection and try again.");
    } else {
      arm(RUN_BUDGET_MS, "Stopped after 30s without a word — this snippet is probably in an endless loop.");
    }
    if (msg.phase) entry.handlers.onPhase?.(msg.phase);
    return;
  }

  if (msg.type === "output") {
    arm(RUN_BUDGET_MS, "Stopped after 30s without a word — this snippet is probably in an endless loop.");
    entry.handlers.onOutput?.(msg.stream ?? "stdout", msg.text ?? "");
    return;
  }

  if (msg.type === "done") {
    pending.delete(msg.id);
    if (pending.size === 0) disarm();
    if (msg.ok) entry.resolve();
    else entry.reject(new Error(msg.error || "The snippet failed to run."));
  }
}

function getWorker(): Worker {
  if (worker) return worker;
  const fresh = new Worker(new URL("./pyodideWorker.ts", import.meta.url), {
    type: "module",
  });
  fresh.onmessage = onMessage;
  fresh.onerror = (e) =>
    reset(
      new Error(
        `The Python runner crashed: ${e.message || "the worker failed to start (is the page offline?)"}`,
      ),
    );
  fresh.onmessageerror = () =>
    reset(new Error("The Python runner sent something the page couldn't read."));
  worker = fresh;
  return fresh;
}

function execute(code: string, handlers: RunHandlers): Promise<void> {
  const id = ++seq;
  return new Promise<void>((resolve, reject) => {
    pending.set(id, { handlers, resolve, reject });
    try {
      getWorker().postMessage({ type: "run", id, code });
      arm(LOAD_BUDGET_MS, "Couldn't load the Python runtime in 60s — check your connection and try again.");
    } catch (err) {
      pending.delete(id);
      reject(
        new Error(
          `Couldn't start the Python runner: ${err instanceof Error ? err.message : String(err)}`,
        ),
      );
    }
  });
}

/* Serializes snippets so several blocks in one note can each be run: the
   console of block B never interleaves with block A's, and only one
   interpreter (one download, one watchdog) is alive at a time. */
export function runPython(code: string, handlers: RunHandlers): Promise<void> {
  const run = queue.catch(() => undefined).then(() => execute(code, handlers));
  queue = run.catch(() => undefined);
  return run;
}
