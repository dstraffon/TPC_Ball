/**
 * Calls back about 60 times a second even in a background tab, where browsers
 * stop animation frames and slow timers down. The host's tab must keep running
 * the race when they switch away.
 */
export function startTicker(fn: () => void): () => void {
  try {
    const url = URL.createObjectURL(new Blob(['setInterval(() => postMessage(0), 16)'], { type: 'text/javascript' }));
    const worker = new Worker(url);
    worker.onmessage = fn;
    return () => {
      worker.terminate();
      URL.revokeObjectURL(url);
    };
  } catch {
    const id = setInterval(fn, 16);
    return () => clearInterval(id);
  }
}
