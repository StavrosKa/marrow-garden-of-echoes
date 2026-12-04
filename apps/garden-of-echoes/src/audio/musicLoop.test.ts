// The background music loop: nothing before the first turn-on, then one looping source at MUSIC_GAIN; off suspends, on
// resumes without loading again; a failed load lets the next turn-on try again.
import { describe, expect, it, vi } from 'vitest';
import { createMusicLoop, MUSIC_GAIN, type MusicContext } from './musicLoop';

function fakeContext() {
  const source = { buffer: null as unknown, loop: false, start: vi.fn(), connect: vi.fn() };
  const gain = { gain: { value: 1 }, connect: vi.fn() };
  source.connect.mockReturnValue(gain);
  const ctx = {
    destination: {} as AudioNode,
    decodeAudioData: vi.fn(async () => ({}) as AudioBuffer),
    createBufferSource: () => source as unknown as AudioBufferSourceNode,
    createGain: () => gain as unknown as GainNode,
    resume: vi.fn(async () => undefined),
    suspend: vi.fn(async () => undefined),
  } satisfies MusicContext;
  return { ctx, source, gain };
}

const okLoad = vi.fn(async () => new Response(new ArrayBuffer(8)));

describe('music loop', () => {
  it('creates and loads nothing until turned on, then loops at MUSIC_GAIN; off suspends and on resumes', async () => {
    const { ctx, source, gain } = fakeContext();
    const create = vi.fn(() => ctx);
    const load = vi.fn(okLoad);
    const music = createMusicLoop('/audio/x.mp3', create, load);
    expect(create).not.toHaveBeenCalled();
    await music.setOn(false);
    expect(create).not.toHaveBeenCalled();
    await music.setOn(true);
    expect(load).toHaveBeenCalledWith('/audio/x.mp3');
    expect(source.loop).toBe(true);
    expect(source.start).toHaveBeenCalledTimes(1);
    expect(gain.gain.value).toBe(MUSIC_GAIN);
    await music.setOn(false);
    expect(ctx.suspend).toHaveBeenCalledTimes(1);
    await music.setOn(true);
    expect(ctx.resume).toHaveBeenCalledTimes(1);
    expect(create).toHaveBeenCalledTimes(1);
    expect(load).toHaveBeenCalledTimes(1);
  });

  it('a failed load throws and the next turn-on tries again', async () => {
    const { ctx, source } = fakeContext();
    const load = vi.fn().mockRejectedValueOnce(new Error('offline')).mockImplementation(okLoad);
    const music = createMusicLoop('/a.mp3', () => ctx, load);
    await expect(music.setOn(true)).rejects.toThrow('offline');
    await music.setOn(true);
    expect(source.start).toHaveBeenCalledTimes(1);
  });
});
