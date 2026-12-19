import { builtins, fonts, variable, faces } from "./domain";
import { mapKey, type Catalog } from "./coverage";
import { sessionCoverage } from "./local";
const bundled: Catalog = new Map();
type Result = { maps: Catalog; failures: string[] };
// One short-lived worker, one queued file per request, never any sample text.
export function readMaps(
  retry: boolean,
  done: (r: Result) => void,
  onlyKey?: string,
) {
  const queue: { key: string; url: string }[] = [];
  const failed = new Set<string>();
  const pending: Map<string, Set<number>> = new Map();
  for (let i = 0; i < builtins; i++) {
    for (const w of variable(i) ? [fonts[i].range[0]] : fonts[i].range) {
      const key = mapKey(i, w);
      if ((onlyKey && key !== onlyKey) || bundled.has(key)) continue;
      pending.set(key, new Set());
      for (const [, url] of faces(i, w).matchAll(/url\("([^"]+)"\)/g))
        queue.push({ key, url });
    }
  }
  let worker: Worker | undefined,
    timer = 0,
    closed = false;
  function stop() {
    closed = true;
    clearTimeout(timer);
    worker?.terminate();
  }
  function finish() {
    if (closed) return;
    stop();
    for (const [key, set] of pending)
      if (!failed.has(key) && set.size) bundled.set(key, set);
    done({
      maps: new Map([...bundled, ...sessionCoverage]),
      failures: [...failed],
    });
  }
  function abort() {
    for (const key of pending.keys()) failed.add(key);
    finish();
  }
  function next() {
    const item = queue.shift();
    if (!item) return finish();
    timer = window.setTimeout(abort, 8000);
    worker!.postMessage({ kind: "cmap", retry, ...item });
  }
  if (queue.length) {
    try {
      worker = new Worker(new URL("./font.worker.ts", import.meta.url), {
        type: "module",
      });
      worker.onmessage = ({ data }) => {
        clearTimeout(timer);
        if (data.error) failed.add(data.key);
        else for (const cp of data.points) pending.get(data.key)!.add(cp);
        next();
      };
      worker.onerror = abort;
      next();
    } catch {
      abort();
    }
  } else finish();
  return stop;
}
