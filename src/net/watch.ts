import { logger } from '../log';

const log = logger('net');

interface Pair {
  state: string;
  nominated?: boolean;
  localCandidateId: string;
  remoteCandidateId: string;
  currentRoundTripTime?: number;
}
const tally = (xs: string[]) => {
  const n = new Map<string, number>();
  for (const x of xs) n.set(x, (n.get(x) ?? 0) + 1);
  return [...n].map(([k, c]) => `${c} ${k}`).join(', ') || 'none';
};

/**
 * Which ways of connecting each side offered, and which one is in use. "host"
 * is the same network, "srflx" is through a home router, and "relay" is through
 * a server in between. Two strict networks only meet through a relay.
 */
export async function route(pc: RTCPeerConnection): Promise<string> {
  try {
    const all = new Map<string, unknown>();
    (await pc.getStats()).forEach((v: { id: string }) => all.set(v.id, v));
    const list = [...all.values()] as { type: string; candidateType: string }[];
    const kinds = (type: string) => tally(list.filter((s) => s.type === type).map((s) => s.candidateType));
    const pairs = list.filter((s) => s.type === 'candidate-pair') as unknown as Pair[];
    const used = pairs.find((p) => p.nominated && p.state === 'succeeded') ?? pairs.find((p) => p.state === 'succeeded');
    const kind = (id: string) => (all.get(id) as { candidateType: string } | undefined)?.candidateType ?? '?';
    const how = used
      ? `using ${kind(used.localCandidateId)} to ${kind(used.remoteCandidateId)}, ${Math.round((used.currentRoundTripTime ?? 0) * 1000)} ms round trip`
      : `no working route (tried ${tally(pairs.map((p) => p.state))})`;
    return `${how}; our routes: ${kinds('local-candidate')}; theirs: ${kinds('remote-candidate')}`;
  } catch (e) {
    return `route unknown (${(e as Error).message})`;
  }
}

/** Logs how a connection comes about, and why it does not. */
export function watch(pc: RTCPeerConnection, who: string) {
  const began = performance.now();
  const since = () => `${((performance.now() - began) / 1000).toFixed(1)} s in`;
  const states = () => `ice ${pc.iceConnectionState}, gathering ${pc.iceGatheringState}, signaling ${pc.signalingState}`;
  pc.addEventListener('connectionstatechange', () => {
    const line = `${who}: connection ${pc.connectionState}, ${since()} (${states()})`;
    if (pc.connectionState === 'failed') {
      log.error(line);
      void route(pc).then((r) => log.error(`${who}: ${r}`));
    } else if (pc.connectionState === 'disconnected') log.warn(line);
    else log.info(line);
    if (pc.connectionState === 'connected') void route(pc).then((r) => log.info(`${who}: ${r}`));
  });
  pc.addEventListener('iceconnectionstatechange', () => log.debug(`${who}: ice ${pc.iceConnectionState}, ${since()}`));
  pc.addEventListener('icegatheringstatechange', () => log.debug(`${who}: gathering ${pc.iceGatheringState}, ${since()}`));
  pc.addEventListener('icecandidate', (e) => e.candidate?.type && log.debug(`${who}: found a ${e.candidate.type} route over ${e.candidate.protocol}`));
  // One dead relay of several is normal, so this alone is no warning.
  pc.addEventListener('icecandidateerror', (e) => log.debug(`${who}: route server ${e.url} answered ${e.errorCode} ${e.errorText}`));
}
