import { DataConnection, Peer, PeerOptions } from 'peerjs';
import { logger, plain } from '../log';
import { route, watch } from './watch';

/**
 * Lobby codes and connections. PeerJS's free public server only introduces the
 * browsers to each other; after that, players talk directly to the host. Set
 * VITE_PEER_HOST (such as "localhost:9000") to use your own PeerServer.
 */
const OWN_SERVER: string | undefined = import.meta.env.VITE_PEER_HOST;
const PREFIX = 'tpc-ball-party-';
/** No vowels, so no accidental words, and nothing that looks like something else. */
const LETTERS = 'BCDFGHJKMNPQRSTVWXZ';
export const CODE_LENGTH = 4;
const PING_EVERY = 2000;
const GONE_AFTER = 12000;
const CONNECT_WITHIN = 20000;
const PING = '~';
/** A connection silent for this long is worth a line, as it may be about to drop. */
const QUIET_AFTER = 5000;

const log = logger('net');
const peerLog = logger('peerjs');

export const cleanCode = (s: string) => s.toUpperCase().replace(/[^A-Z]/g, '').slice(0, CODE_LENGTH);
const newCode = () => Array.from({ length: CODE_LENGTH }, () => LETTERS[Math.floor(Math.random() * LETTERS.length)]).join('');

function options(): PeerOptions {
  // PeerJS keeps its errors to itself unless asked. With ?debug in the address it tells all, which
  // includes network addresses, so that only goes to the console and not in the kept log.
  const all = new URLSearchParams(location.search).has('debug');
  const common: PeerOptions = {
    debug: all ? 3 : 2,
    logFunction: (level: number, ...parts: unknown[]) => {
      if (level === 1) peerLog.warn(...parts.map(plain));
      else if (level === 2) peerLog.info(...parts.map(plain));
      else console.debug('[TPC peerjs]', ...parts);
    },
  };
  if (!OWN_SERVER) return common;
  const [host, port] = OWN_SERVER.split(':');
  return { ...common, host, port: Number(port ?? 443), secure: !port, path: '/' };
}

/** One player's connection: an ordered channel for messages and a lossy one for the race. */
export class Link {
  onMessage: (m: unknown) => void = () => {};
  onFast: (b: ArrayBuffer) => void = () => {};
  onClose: () => void = () => {};
  private fast: RTCDataChannel;
  private heard = performance.now();
  private pinged = 0;
  private closed = false;
  private quiet = false;
  private readonly opened = performance.now();
  private readonly count = { sent: 0, got: 0, fastSent: 0, fastGot: 0, fastHeld: 0 };

  /** `who` is what the log calls them. */
  constructor(private conn: DataConnection, public who: string) {
    this.fast = conn.peerConnection.createDataChannel('fast', { negotiated: true, id: 100, ordered: false, maxRetransmits: 0 });
    this.fast.binaryType = 'arraybuffer';
    this.fast.onopen = () => log.debug(`${this.who}: race channel open`);
    // Someone leaving also counts as an error here, and that is nothing to warn about.
    this.fast.onerror = (e) => log[/User-Initiated Abort/.test(e.error?.message) ? 'debug' : 'warn'](`${this.who}: race channel error`, e.error);
    this.fast.onclose = () => !this.closed && log.debug(`${this.who}: race channel closed by the other side`);
    this.fast.onmessage = (e) => {
      this.hear();
      this.count.fastGot++;
      if (e.data instanceof ArrayBuffer) this.onFast(e.data);
    };
    conn.on('data', (d) => {
      this.hear();
      if (d === PING) return;
      this.count.got++;
      this.onMessage(d);
    });
    conn.on('close', () => this.close('the other side hung up or the connection broke'));
    conn.on('error', (e) => {
      log.error(`${this.who}: connection error`, e);
      this.close('of a connection error');
    });
  }
  private hear() {
    const now = performance.now();
    if (this.quiet) log.info(`${this.who}: heard from again after ${((now - this.heard) / 1000).toFixed(1)} s`);
    this.quiet = false;
    this.heard = now;
  }
  send(m: unknown) {
    if (!this.closed && this.conn.open) {
      if (m !== PING) this.count.sent++;
      void this.conn.send(m);
    } else if (m !== PING) log.warn(`${this.who}: could not send "${(m as { t?: string }).t}", as the connection is ${this.closed ? 'closed' : 'not open'}`);
  }
  sendFast(b: ArrayBuffer) {
    // A backlog means a slow connection, where old news is worse than none.
    if (this.fast.readyState !== 'open') return;
    if (this.fast.bufferedAmount < 16000) {
      this.count.fastSent++;
      this.fast.send(b);
    } else if (this.count.fastHeld++ % 300 === 0) log.warn(`${this.who}: connection too slow for the race, ${this.count.fastHeld} updates skipped so far`);
  }
  /** Call often. Notices players whose browser vanished without saying so. */
  poll(now: number) {
    if (now - this.pinged > PING_EVERY) {
      this.pinged = now;
      this.send(PING);
    }
    const silent = now - this.heard;
    if (silent > QUIET_AFTER && !this.quiet && !this.closed) {
      this.quiet = true;
      log.warn(`${this.who}: nothing heard for ${(silent / 1000).toFixed(1)} s (ice ${this.conn.peerConnection?.iceConnectionState}, tab ${document.visibilityState})`);
    }
    if (silent > GONE_AFTER) this.close(`nothing was heard for ${(silent / 1000).toFixed(1)} s`);
  }
  /** Lets a last message out before hanging up. */
  closeSoon() {
    setTimeout(() => this.close('we turned them away'), 500);
  }
  close(why = 'we left') {
    if (this.closed) return;
    this.closed = true;
    const c = this.count;
    log.info(
      `${this.who}: closed after ${((performance.now() - this.opened) / 1000).toFixed(0)} s because ${why}. ` +
      `Messages ${c.sent} out, ${c.got} in; race updates ${c.fastSent} out, ${c.fastGot} in, ${c.fastHeld} skipped`,
    );
    this.conn.close();
    this.onClose();
  }
}

export interface Room {
  code: string;
  close(): void;
}

export class RoomError extends Error {
  name = 'RoomError';
}
const UNREACHABLE = 'Could not reach the matchmaking server. Check your internet connection and try again.';

/** Opens a lobby under a fresh code. */
export function hostRoom(onLink: (l: Link) => void): Promise<Room> {
  return new Promise((resolve, reject) => {
    let tries = 0;
    const attempt = () => {
      const code = newCode();
      const peer = new Peer(PREFIX + code, options());
      let open = false;
      log.info(`Opening lobby ${code}, try ${tries + 1}, through ${OWN_SERVER ?? 'the public matchmaking server'}`);
      const timer = setTimeout(() => fail(`no answer in ${CONNECT_WITHIN / 1000} s`), CONNECT_WITHIN);
      const fail = (why: unknown) => {
        log.error(`Could not open a lobby:`, why);
        clearTimeout(timer);
        peer.destroy();
        reject(new RoomError(UNREACHABLE));
      };
      peer.on('open', () => {
        clearTimeout(timer);
        open = true;
        log.info(`Lobby ${code} is open`);
        resolve({ code, close: () => peer.destroy() });
      });
      let callers = 0;
      peer.on('connection', (conn) => {
        const who = `guest ${++callers}`;
        log.info(`${who}: wants to join, connecting`);
        watch(conn.peerConnection, who);
        // They only see that it takes long, so say here that they tried.
        const slow = setTimeout(() => {
          log.error(`${who}: still not connected after ${CONNECT_WITHIN / 1000} s. They found the lobby, but no connection came about`);
          void route(conn.peerConnection).then((r) => log.error(`${who}: ${r}`));
        }, CONNECT_WITHIN);
        const early = (e: unknown) => log.error(`${who}: failed before connecting`, e);
        conn.on('error', early);
        conn.on('close', () => clearTimeout(slow));
        conn.on('open', () => {
          clearTimeout(slow);
          conn.off('error', early);
          log.info(`${who}: connected`);
          onLink(new Link(conn, who));
        });
      });
      // The match carries on without the server, but newcomers need it back.
      peer.on('disconnected', () => {
        if (!open || peer.destroyed) return;
        log.warn(`Lobby ${code} lost the matchmaking server. The match goes on, but nobody new can join until it is back. Trying again in 3 s`);
        setTimeout(() => {
          if (peer.destroyed || !peer.disconnected) return;
          log.info('Reconnecting to the matchmaking server');
          peer.reconnect();
        }, 3000);
      });
      peer.on('error', (e) => {
        // The lobby itself is fine. Most often, a guest's call failed on our side.
        if (open) return log[e.type === 'webrtc' ? 'error' : 'warn'](`Lobby ${code} stays open after an error`, e);
        if (e.type === 'unavailable-id' && ++tries < 5) {
          clearTimeout(timer);
          log.warn(`The code ${code} is taken, trying another`);
          peer.destroy();
          attempt();
        } else fail(e);
      });
    };
    attempt();
  });
}

/** Connects to the lobby with this code. */
export function joinRoom(code: string): Promise<{ room: Room; link: Link }> {
  return new Promise((resolve, reject) => {
    const began = performance.now();
    const took = () => `${((performance.now() - began) / 1000).toFixed(1)} s`;
    log.info(`Joining lobby ${code} through ${OWN_SERVER ?? 'the public matchmaking server'}`);
    const peer = new Peer(options());
    let done = false;
    let found = false;
    let conn: DataConnection | null = null;
    const fail = (why: string, cause: unknown) => {
      if (done) return log.debug(`After joining had ended:`, cause);
      log.error(`Could not join ${code} after ${took()}, ${found ? 'while connecting to the host' : 'before reaching the matchmaking server'}:`, cause);
      // Read before the line below hangs up, as the routes go with the connection.
      if (conn?.peerConnection) void route(conn.peerConnection).then((r) => log.error(`host: ${r}`));
      done = true;
      clearTimeout(timer);
      peer.destroy();
      reject(new RoomError(why));
    };
    const timer = setTimeout(
      () => fail(found ? 'Found the matchmaking server, but could not connect to the host. A strict network or firewall can block this.' : UNREACHABLE, `no connection in ${CONNECT_WITHIN / 1000} s`),
      CONNECT_WITHIN,
    );
    peer.on('open', () => {
      if (done) return;
      found = true;
      log.info(`Reached the matchmaking server after ${took()}, calling the host`);
      const call = (conn = peer.connect(PREFIX + code, { reliable: true, serialization: 'json' }));
      watch(call.peerConnection, 'host');
      call.on('error', (e) => !done && log.error('host: failed before connecting', e));
      call.on('close', () => !done && log.warn('host: hung up before connecting'));
      call.on('open', () => {
        if (done) return;
        done = true;
        clearTimeout(timer);
        log.info(`Connected to the host after ${took()}`);
        resolve({ room: { code, close: () => peer.destroy() }, link: new Link(call, 'host') });
      });
    });
    peer.on('error', (e) => fail(e.type === 'peer-unavailable' ? `There is no lobby with the code ${code}. Check it with the host.` : UNREACHABLE, e));
    peer.on('disconnected', () => !peer.destroyed && log.debug('Off the matchmaking server, which only matters while joining'));
  });
}
