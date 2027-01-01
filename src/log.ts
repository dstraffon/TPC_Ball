/**
 * What happened, in the console and kept for later. Every line starts with
 * "[TPC", so typing that in the console's filter box hides everything else.
 * `tpcLog()` in the console returns the latest lines as text to send on. Nothing
 * here leaves the computer, and no line should hold a network address.
 */
type Level = 'debug' | 'info' | 'warn' | 'error';
export type Scope = 'game' | 'lobby' | 'net' | 'peerjs';

const KEEP = 600;
const kept: string[] = [];
const began = performance.now();

/** Makes anything readable on one line, as the browser's own objects often print as "{}". */
export function plain(x: unknown): string {
  if (typeof x === 'string') return x;
  if (x instanceof Error) {
    const type = (x as { type?: unknown }).type;
    return `${x.name}${typeof type === 'string' ? ` (${type})` : ''}: ${x.message}`;
  }
  try {
    return JSON.stringify(x) ?? String(x);
  } catch {
    return String(x);
  }
}

function keep(level: Level, scope: Scope, parts: unknown[]) {
  const at = ((performance.now() - began) / 1000).toFixed(2);
  const stack = parts.find((p) => p instanceof Error)?.stack;
  kept.push(`${at}s ${level.toUpperCase()} ${scope}: ${parts.map(plain).join(' ')}${level === 'error' && stack ? `\n${stack}` : ''}`);
  if (kept.length > KEEP) kept.shift();
  return at;
}

function write(level: Level, scope: Scope, parts: unknown[]) {
  const at = keep(level, scope, parts);
  console[level](`[TPC ${scope}] ${at}s`, ...parts);
}

/** `debug` lines only show when the console's level includes "Verbose", but are always kept. */
export const logger = (scope: Scope) => ({
  debug: (...parts: unknown[]) => write('debug', scope, parts),
  info: (...parts: unknown[]) => write('info', scope, parts),
  warn: (...parts: unknown[]) => write('warn', scope, parts),
  error: (...parts: unknown[]) => write('error', scope, parts),
});

export const logText = () => kept.join('\n');

/** Starts the log with what we run on, and catches what nobody else did. */
export function startLog(version: number) {
  const log = logger('game');
  Object.assign(window, { tpcLog: logText });
  log.info(`Version ${version} at ${location.origin === 'null' ? 'a file' : location.origin}, ${new Date().toISOString()}. Type copy(tpcLog()) to copy this log.`);
  log.info(`Browser: ${navigator.userAgent}. Online: ${navigator.onLine}. WebRTC: ${typeof RTCPeerConnection === 'function'}`);
  // The browser prints these itself, so they only need keeping.
  addEventListener('error', (e) => keep('error', 'game', ['Uncaught', e.error ?? e.message, `at ${e.filename}:${e.lineno}:${e.colno}`]));
  addEventListener('unhandledrejection', (e) => keep('error', 'game', ['Unhandled rejection', e.reason]));
  addEventListener('offline', () => log.warn('This computer went offline'));
  addEventListener('online', () => log.info('This computer is back online'));
}
