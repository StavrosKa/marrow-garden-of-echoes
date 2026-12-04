// The background music: one jazz loop, off until the player turns it on with the corner button. It plays through Web Audio,
// because an <audio loop> leaves a short gap at the seam in some browsers. Nothing is fetched or created before the first
// turn-on, and that turn-on is a click, so the browser lets the context start. Off suspends the context; on resumes it.

/** The part of an AudioContext the loop uses, so the tests pass a fake. */
export interface MusicContext {
  readonly destination: AudioNode;
  decodeAudioData(data: ArrayBuffer): Promise<AudioBuffer>;
  createBufferSource(): AudioBufferSourceNode;
  createGain(): GainNode;
  resume(): Promise<void>;
  suspend(): Promise<void>;
}

/** The loop's gain: low, so the lantern and echo notes stay on top. */
export const MUSIC_GAIN = 0.3;

export interface MusicLoop {
  setOn(on: boolean): Promise<void>;
}

export function createMusicLoop(url: string, createContext: () => MusicContext, load = fetch): MusicLoop {
  let context: MusicContext | null = null;
  let on = false;

  async function begin(ctx: MusicContext): Promise<void> {
    const data = await (await load(url)).arrayBuffer();
    const source = ctx.createBufferSource();
    source.buffer = await ctx.decodeAudioData(data);
    source.loop = true;
    const gain = ctx.createGain();
    gain.gain.value = MUSIC_GAIN;
    source.connect(gain).connect(ctx.destination);
    source.start();
  }

  return {
    async setOn(next: boolean): Promise<void> {
      on = next;
      if (!next) {
        await context?.suspend();
        return;
      }
      if (context === null) {
        context = createContext();
        try {
          await begin(context);
        } catch (error) {
          // A failed load leaves no context, so the next turn-on tries again.
          context = null;
          on = false;
          throw error;
        }
        // Turned off again while the file loaded.
        if (!on) await context.suspend();
        return;
      }
      await context.resume();
    },
  };
}
