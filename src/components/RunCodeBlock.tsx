import { useEffect, useRef, useState } from "react";
import { Loader2, Play, RotateCcw, Terminal, TriangleAlert } from "lucide-react";
import { runPython, type RunPhase } from "../blog/pythonRunner";

/* a ```run-python fence: same card as any other block, plus a Run button and
   a console panel underneath that shows what print() said (or why it didn't). */

interface Props {
  lang: string;
  source: string;
  children?: React.ReactNode;
  preProps?: Record<string, unknown>;
}

type Chunk = { stream: "stdout" | "stderr"; text: string };
type Status = RunPhase | "idle";

const STATUS_LABEL: Record<RunPhase, string> = {
  loading: "loading the python runtime…",
  ready: "starting…",
  running: "running…",
};

const RunCodeBlock = ({ lang, source, children, preProps = {} }: Props) => {
  /* the run reports back after this block may be gone (navigation) */
  const alive = useRef(false);
  const startedAt = useRef(0);

  const [copied, setCopied] = useState(false);
  const [status, setStatus] = useState<Status>("idle");
  const [chunks, setChunks] = useState<Chunk[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [elapsed, setElapsed] = useState<number | null>(null);

  const busy = status !== "idle";

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  const handleCopy = () => {
    if (copied) return;
    navigator.clipboard.writeText(source);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleRun = () => {
    if (busy) return;
    setChunks([]);
    setError(null);
    setElapsed(null);
    setStatus("loading");
    startedAt.current = performance.now();

    runPython(source, {
      onPhase: (phase) => {
        if (alive.current) setStatus(phase);
      },
      onOutput: (stream, text) => {
        if (alive.current) setChunks((prev) => [...prev, { stream, text }]);
      },
    }).then(
      () => {
        if (!alive.current) return;
        setStatus("idle");
        setElapsed(Math.round(performance.now() - startedAt.current));
      },
      (err: unknown) => {
        if (!alive.current) return;
        setStatus("idle");
        setElapsed(Math.round(performance.now() - startedAt.current));
        setError(err instanceof Error ? err.message : String(err));
      },
    );
  };

  const handleClear = () => {
    setChunks([]);
    setError(null);
    setElapsed(null);
  };

  const showConsole = busy || chunks.length > 0 || error !== null || elapsed !== null;
  const empty = !busy && chunks.length === 0 && error === null;

  return (
    <div className="relative group mb-6">
      <pre {...preProps}>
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
          type="button"
          onClick={handleRun}
          disabled={busy}
          title={
            busy
              ? "Running"
              : "Run this snippet in the browser (real CPython, via Pyodide)"
          }
          className="flex items-center gap-1.5 px-2.5 py-1.5 text-xs rounded-md font-medium border border-emerald-500/40 bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/25 disabled:opacity-70 disabled:cursor-wait transition-colors"
        >
          {busy ? (
            <Loader2 className="size-3.5 animate-spin" />
          ) : (
            <Play className="size-3.5" />
          )}
          <span>
            {status === "loading"
              ? "Loading…"
              : status === "running" || status === "ready"
                ? "Running…"
                : "Run"}
          </span>
        </button>
        <button
          data-tts="off"
          onClick={handleCopy}
          aria-live="polite"
          className="px-2.5 py-1.5 text-xs rounded-md opacity-90 md:opacity-0 md:group-hover:opacity-100 focus-visible:opacity-100 transition-opacity bg-black-50 hover:bg-black text-white-50"
        >
          {copied ? "Copied!" : "Copy"}
        </button>
      </div>

      {showConsole && (
        <section
          data-tts="off"
          className="run-console"
          aria-live="polite"
          aria-label="Console output"
        >
          <header className="run-console-bar">
            <span className="flex items-center gap-1.5 min-w-0">
              <Terminal className="size-3 shrink-0" />
              <span className="truncate">console</span>
              {busy && (
                <span className="text-white-50/45 normal-case tracking-normal">
                  — {STATUS_LABEL[status as RunPhase]}
                </span>
              )}
              {!busy && elapsed !== null && (
                <span className="text-white-50/45 normal-case tracking-normal">
                  — finished in {(elapsed / 1000).toFixed(2)}s
                </span>
              )}
            </span>
            <button
              type="button"
              onClick={handleClear}
              title="Clear output"
              className="flex items-center gap-1 px-1.5 py-0.5 rounded hover:bg-black-100 text-white-50/45 hover:text-white-50 transition-colors"
            >
              <RotateCcw className="size-3" />
              <span className="text-[10px] uppercase tracking-wider">clear</span>
            </button>
          </header>

          <div className="run-console-body">
            {empty && (
              <p className="text-white-50/45">
                finished with no output — nothing called print()
              </p>
            )}
            {chunks.map((chunk, i) => (
              <p
                key={i}
                className={
                  chunk.stream === "stderr" ? "run-line-err" : "run-line-out"
                }
              >
                {chunk.text}
              </p>
            ))}
            {error !== null && (
              <div className="run-error">
                <TriangleAlert className="size-3.5 inline-block mr-1.5 -mt-0.5 align-middle" />
                {error}
              </div>
            )}
          </div>
        </section>
      )}
    </div>
  );
};

export default RunCodeBlock;
