import { describe, expect, it, vi } from 'vitest';
import { logText, logger, plain } from '../src/log';
import { RoomError } from '../src/net/room';

describe('the log', () => {
  it('says what an error is, also one with a type of its own', () => {
    expect(plain(new RoomError('no'))).toBe('RoomError: no');
    expect(plain(Object.assign(new Error('gone'), { type: 'peer-unavailable' }))).toBe('Error (peer-unavailable): gone');
    const loop: Record<string, unknown> = {};
    loop.self = loop;
    expect(plain(loop)).toBe('[object Object]');
    expect(plain(undefined)).toBe('undefined');
  });
  it('keeps the latest lines for copying', () => {
    const quiet = vi.spyOn(console, 'debug').mockImplementation(() => {});
    const log = logger('net');
    for (let i = 0; i < 700; i++) log.debug(`line ${i}`);
    quiet.mockRestore();
    const lines = logText().split('\n');
    expect(lines).toHaveLength(600);
    expect(lines.at(-1)).toMatch(/DEBUG net: line 699$/);
  });
});
