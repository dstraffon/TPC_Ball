import { DataConnection, Peer, PeerOptions } from 'peerjs';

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

export const cleanCode = (s: string) => s.toUpperCase().replace(/[^A-Z]/g, '').slice(0, CODE_LENGTH);
const newCode = () => Array.from({ length: CODE_LENGTH }, () => LETTERS[Math.floor(Math.random() * LETTERS.length)]).join('');

function options(): PeerOptions {
  if (!OWN_SERVER) return {};
  const [host, port] = OWN_SERVER.split(':');
  return { host, port: Number(port ?? 443), secure: !port, path: '/' };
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

  constructor(private conn: DataConnection) {
    this.fast = conn.peerConnection.createDataChannel('fast', { negotiated: true, id: 100, ordered: false, maxRetransmits: 0 });
    this.fast.binaryType = 'arraybuffer';
    this.fast.onmessage = (e) => {
      this.heard = performance.now();
      if (e.data instanceof ArrayBuffer) this.onFast(e.data);
    };
    conn.on('data', (d) => {
      this.heard = performance.now();
      if (d !== PING) this.onMessage(d);
    });
    conn.on('close', () => this.close());
    conn.on('error', () => this.close());
  }
  send(m: unknown) {
    if (!this.closed && this.conn.open) void this.conn.send(m);
  }
  sendFast(b: ArrayBuffer) {
    // A backlog means a slow connection, where old news is worse than none.
    if (this.fast.readyState === 'open' && this.fast.bufferedAmount < 16000) this.fast.send(b);
  }
  /** Call often. Notices players whose browser vanished without saying so. */
  poll(now: number) {
    if (now - this.pinged > PING_EVERY) {
      this.pinged = now;
      this.send(PING);
    }
    if (now - this.heard > GONE_AFTER) this.close();
  }
  /** Lets a last message out before hanging up. */
  closeSoon() {
    setTimeout(() => this.close(), 500);
  }
  close() {
    if (this.closed) return;
    this.closed = true;
    this.conn.close();
    this.onClose();
  }
}

export interface Room {
  code: string;
  close(): void;
}

export class RoomError extends Error {}
const UNREACHABLE = 'Could not reach the matchmaking server. Check your internet connection and try again.';

/** Opens a lobby under a fresh code. */
export function hostRoom(onLink: (l: Link) => void): Promise<Room> {
  return new Promise((resolve, reject) => {
    let tries = 0;
    const attempt = () => {
      const code = newCode();
      const peer = new Peer(PREFIX + code, options());
      let open = false;
      const timer = setTimeout(() => fail(), CONNECT_WITHIN);
      const fail = () => {
        clearTimeout(timer);
        peer.destroy();
        reject(new RoomError(UNREACHABLE));
      };
      peer.on('open', () => {
        clearTimeout(timer);
        open = true;
        resolve({ code, close: () => peer.destroy() });
      });
      peer.on('connection', (conn) => conn.on('open', () => onLink(new Link(conn))));
      // The match carries on without the server, but newcomers need it back.
      peer.on('disconnected', () => {
        if (open) setTimeout(() => !peer.destroyed && peer.disconnected && peer.reconnect(), 3000);
      });
      peer.on('error', (e) => {
        if (open) return;
        if (e.type === 'unavailable-id' && ++tries < 5) {
          clearTimeout(timer);
          peer.destroy();
          attempt();
        } else fail();
      });
    };
    attempt();
  });
}

/** Connects to the lobby with this code. */
export function joinRoom(code: string): Promise<{ room: Room; link: Link }> {
  return new Promise((resolve, reject) => {
    const peer = new Peer(options());
    let done = false;
    let found = false;
    const fail = (why: string) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      peer.destroy();
      reject(new RoomError(why));
    };
    const timer = setTimeout(
      () => fail(found ? 'Found the matchmaking server, but could not connect to the host. A strict network or firewall can block this.' : UNREACHABLE),
      CONNECT_WITHIN,
    );
    peer.on('open', () => {
      if (done) return;
      found = true;
      const conn = peer.connect(PREFIX + code, { reliable: true, serialization: 'json' });
      conn.on('open', () => {
        if (done) return;
        done = true;
        clearTimeout(timer);
        resolve({ room: { code, close: () => peer.destroy() }, link: new Link(conn) });
      });
    });
    peer.on('error', (e) => fail(e.type === 'peer-unavailable' ? `There is no lobby with the code ${code}. Check it with the host.` : UNREACHABLE));
  });
}
