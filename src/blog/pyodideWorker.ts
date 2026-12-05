/* Executes ```run-python snippets off the main thread. Pyodide (~10MB of wasm)
   boots here instead of on the page, so the article never blocks while it
   downloads, and a `while True:` in a note is stopped by the client killing
   this worker rather than freezing the tab. */

const PYODIDE_VERSION = "0.29.0";
const INDEX_URL = `https://cdn.jsdelivr.net/pyodide/v${PYODIDE_VERSION}/full/`;

type Stream = "stdout" | "stderr";

interface Scope {
  postMessage(message: unknown): void;
  onmessage: ((event: MessageEvent) => unknown) | null;
}

/* lib.dom types `self` as a Window (postMessage wants a targetOrigin); the
   worker global is a different shape, so narrow it once here instead of
   sprinkling casts through the file. */
const ctx = self as unknown as Scope;

/* as much of the Pyodide API as this worker touches — kept local so the
   build needs no pyodide types */
interface PyodideLike {
  setStdout(options: StdOptions): void;
  setStderr(options: StdOptions): void;
  toPy(value: unknown): unknown;
  runPython(code: string): unknown;
  runPythonAsync(
    code: string,
    options?: { globals?: unknown; filename?: string },
  ): Promise<unknown>;
}

/* `write` is the documented hook (return bytes consumed); pyodide hands the
   whole options object to the stream, so an `fsync` there flushes on Python's
   own flush() calls */
interface StdOptions {
  write?: (bytes: Uint8Array) => number;
  fsync?: () => void;
}

/* stdout/stderr callbacks close over the run in flight */
let runId = -1;
let out: Sink;
let err: Sink;

function emit(stream: Stream, text: string) {
  if (runId < 0 || !text) return;
  ctx.postMessage({ type: "output", id: runId, stream, text });
}

/* Bytes arrive per write, possibly mid-character (emoji in a label, say), so
   decode with a streaming decoder and hand complete lines to the panel — a
   console line is a paragraph there. Whatever is left is flushed when the
   run ends so a print() without a trailing newline still shows up. */
function makeSink(stream: Stream): Sink {
  const decoder = new TextDecoder();
  let held = "";
  const push = (text: string) => {
    if (text) emit(stream, text);
  };
  return {
    write(bytes: Uint8Array): number {
      held += decoder.decode(bytes, { stream: true });
      const nl = held.lastIndexOf("\n");
      if (nl >= 0) {
        push(held.slice(0, nl));
        held = held.slice(nl + 1);
      }
      return bytes.length;
    },
    fsync() {
      push(held);
      held = "";
    },
    finish() {
      held += decoder.decode();
      push(held);
      held = "";
    },
  };
}

interface Sink {
  write(bytes: Uint8Array): number;
  fsync(): void;
  finish(): void;
}

/* the interpreter is expensive to boot — keep one per worker for its whole
   life, and reset `boot` after a failure so the next run retries */
let boot: Promise<PyodideLike> | null = null;
let interpreter: PyodideLike | null = null;

async function loadPyodide(): Promise<PyodideLike> {
  if (!boot) {
    boot = (async () => {
      /* @vite-ignore — a CDN module, so Vite must not try to bundle it */
      const mod = await import(/* @vite-ignore */ `${INDEX_URL}pyodide.mjs`);
      const py: PyodideLike = await mod.loadPyodide({ indexURL: INDEX_URL });
      out = makeSink("stdout");
      err = makeSink("stderr");
      py.setStdout({ write: out.write, fsync: out.fsync });
      py.setStderr({ write: err.write, fsync: err.fsync });
      /* input() surfaces as an opaque "I/O error" from the wasm layer — a
         patched builtins.input says what actually happened instead */
      py.runPython(
        "import builtins as _b\n" +
          "def _blog_input(*_a, **_k):\n" +
          "    raise RuntimeError(" +
          "'input() is not available in blog previews — a note cannot ask you anything')\n" +
          "_b.input = _blog_input",
      );
      interpreter = py;
      return py;
    })().catch((loadError) => {
      boot = null;
      throw loadError;
    });
  }
  return boot;
}

/* Pyodide wraps the snippet in its own harness, so a traceback opens with
   frames no reader can act on (`_pyodide/_base.py`) and closes with a JS
   stack. Keep the traceback from the note's own file down. */
function explain(error: unknown): string {
  const raw = error instanceof Error ? error.message : String(error);
  const start = raw.indexOf("Traceback (most recent call last):");
  if (start < 0) {
    if (!interpreter) {
      return (
        "Couldn't download the Python runtime from the CDN — check your " +
        `connection and hit Run again.\n\n${raw.trim()}`
      );
    }
    return raw.trim();
  }

  let body = raw.slice(start);
  const frame = body.indexOf('File "blog-note.py"');
  if (frame > 0) {
    /* keep the "Traceback (most recent call last):" header line, plus the
       frame's own two-space indent so the block reads like a terminal */
    body = `${body.slice(0, body.indexOf("\n") + 1)}${body.slice(Math.max(0, frame - 2))}`;
  }
  return (
    body
      .split("\n")
      .filter((line) => !/^\s+at\s+\S+.*:\d+:\d+\)?\s*$/.test(line))
      .join("\n")
      .trim() || raw.trim()
  );
}

/* Python only hands buffered stdout back when it is flushed, so give the
   sinks a kick before we report the run finished */
function flush() {
  try {
    interpreter?.runPython("import sys\nsys.stdout.flush()\nsys.stderr.flush()");
  } catch {
    /* flushing is best-effort — never lose the run over it */
  }
  out?.finish();
  err?.finish();
}

async function execute(id: number, code: string) {
  runId = id;
  ctx.postMessage({ type: "phase", id, phase: "loading" });
  let py: PyodideLike;
  try {
    py = await loadPyodide();
  } catch (loadError) {
    ctx.postMessage({ type: "done", id, ok: false, error: explain(loadError) });
    runId = -1;
    return;
  }

  ctx.postMessage({ type: "phase", id, phase: "ready" });
  ctx.postMessage({ type: "phase", id, phase: "running" });

  /* a fresh globals dict per run — one snippet never sees the variables
     another snippet left behind */
  const globals = py.toPy({ __name__: "__main__" });
  try {
    await py.runPythonAsync(code, {
      globals,
      filename: "blog-note.py",
    });
    flush();
    /* the last write may still be queued on the event loop */
    await new Promise((resolve) => setTimeout(resolve, 30));
    flush();
    ctx.postMessage({ type: "done", id, ok: true });
  } catch (runError) {
    flush();
    ctx.postMessage({ type: "done", id, ok: false, error: explain(runError) });
  } finally {
    if (globals && typeof globals === "object" && "destroy" in globals) {
      (globals as { destroy?(): void }).destroy?.();
    }
    runId = -1;
  }
}

/* runs are queued, never concurrent: one interpreter, one watchdog, and the
   console panel a reader is watching belongs to one snippet at a time */
let chain: Promise<void> = Promise.resolve();

ctx.onmessage = (event: MessageEvent) => {
  const msg = event.data as { type?: string; id?: number; code?: string };
  if (msg?.type !== "run" || typeof msg.id !== "number") return;
  const id = msg.id;
  const code = msg.code ?? "";
  chain = chain.catch(() => undefined).then(() => execute(id, code));
};
