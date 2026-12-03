/**
 * The sound side of the voice lesson (teacher design 8, server design 6): the teacher's voice from `POST /v1/speech`
 * (an audio element for MP3, Web Audio for PCM at the `x-sample-rate` header), the browser's own voice for when the
 * server's is busy, fails or is off, and the browser's speech recognition for listening. No library; every part is
 * behind a small interface (`voice.ts`) so a test gives its own. Nothing here throws out of a function.
 */
import type { BrowserVoice, Clip, ClipSource, Recogniser, RecogniserHandlers } from './voice';
import { apiUrl } from './api-base';

/** The sample rate of PCM when the server names none (teacher design 8). */
const DEFAULT_RATE = 24_000;

interface AudioGlobals {
  readonly AudioContext?: typeof AudioContext;
  readonly webkitAudioContext?: typeof AudioContext;
  readonly SpeechRecognition?: new () => RawRecognition;
  readonly webkitSpeechRecognition?: new () => RawRecognition;
}

const g = (): AudioGlobals => globalThis as unknown as AudioGlobals;

/** One Web Audio context for the page, made when the first PCM clip is played. */
const context: { current?: AudioContext } = {};

function audioContext(): AudioContext | undefined {
  if (context.current === undefined) {
    const Ctor = g().AudioContext ?? g().webkitAudioContext;
    if (Ctor === undefined) return undefined;
    try {
      context.current = new Ctor();
    } catch {
      return undefined;
    }
  }
  return context.current;
}

/**
 * Lets the page play sound. A browser allows it only after a gesture, so the Talk button calls this when it is pressed:
 * the context is made and resumed there, before any clip plays.
 */
export function unlockAudio(): void {
  const ctx = audioContext();
  if (ctx !== undefined && ctx.state === 'suspended') void ctx.resume().catch(() => undefined);
}

/** A clip of MP3 bytes, played by an audio element. */
function mp3Clip(bytes: Uint8Array, type: string): Clip {
  const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: type !== '' ? type : 'audio/mpeg' }));
  const audio = new Audio(url);
  return {
    play: (signal) =>
      new Promise<void>((resolve, reject) => {
        if (signal.aborted) return resolve();
        const onAbort = (): void => {
          audio.pause();
          resolve();
        };
        signal.addEventListener('abort', onAbort, { once: true });
        audio.onended = () => {
          signal.removeEventListener('abort', onAbort);
          resolve();
        };
        audio.onerror = () => {
          signal.removeEventListener('abort', onAbort);
          reject(new Error('The audio could not be played.'));
        };
        audio.play().catch((e: unknown) => {
          signal.removeEventListener('abort', onAbort);
          reject(e instanceof Error ? e : new Error('The audio could not be played.'));
        });
      }),
    dispose: () => {
      audio.pause();
      URL.revokeObjectURL(url);
    },
  };
}

/** A clip of 16-bit little-endian mono PCM, played through Web Audio at `rate` samples a second. */
function pcmClip(bytes: Uint8Array, rate: number): Clip | undefined {
  const ctx = audioContext();
  if (ctx === undefined) return undefined;
  const count = Math.floor(bytes.length / 2);
  if (count === 0) return undefined;
  const view = new DataView(bytes.buffer, bytes.byteOffset, count * 2);
  const buffer = ctx.createBuffer(1, count, rate);
  const channel = buffer.getChannelData(0);
  for (let i = 0; i < count; i++) channel[i] = view.getInt16(i * 2, true) / 32768;
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  source.connect(ctx.destination);
  return {
    play: (signal) =>
      new Promise<void>((resolve) => {
        if (signal.aborted) return resolve();
        const onAbort = (): void => {
          try {
            source.stop();
          } catch {
            // it had not started
          }
          resolve();
        };
        signal.addEventListener('abort', onAbort, { once: true });
        source.onended = () => {
          signal.removeEventListener('abort', onAbort);
          resolve();
        };
        void ctx.resume().catch(() => undefined);
        source.start();
      }),
    dispose: () => source.disconnect(),
  };
}

/**
 * The teacher's voice: each sentence is fetched from `POST /v1/speech` the moment it is asked for, and the clip is whole
 * when it arrives (the next sentence's request is already out while this one plays). The first answer names the voice that
 * spoke (`x-voice`), and every later sentence asks for that same voice, so one conversation keeps one voice; when the
 * server has to fall back because that voice is busy, the voice that spoke takes over for the rest. Gives `undefined` for
 * any failure, so the lesson speaks that sentence with the browser's voice.
 */
export function speechClips(fetchImpl: typeof fetch = (input, init) => fetch(input, init)): ClipSource {
  /** The voice that first answered, held for every later sentence. */
  let held: string | undefined;
  /** Sentences asked for before a voice is known take their turn, so their racing requests choose one voice between them. */
  let turns: Promise<unknown> = Promise.resolve();

  const clipOf = async (text: string, signal: AbortSignal, model: string | undefined): Promise<Clip | undefined> => {
    try {
      const body = model === undefined ? { text } : { text, model };
      const res = await fetchImpl(apiUrl('/v1/speech'), { method: 'POST', headers: { 'content-type': 'application/json', accept: 'audio/*' }, body: JSON.stringify(body), signal });
      if (!res.ok) {
        await res.body?.cancel().catch(() => undefined);
        return undefined;
      }
      const named = res.headers.get('x-voice');
      if (named !== null && named !== '') {
        // the first answer names the voice; a later answer that had to fall back takes over, so the conversation settles
        // on the voice that spoke. A late answer from a voice the studio has already left never takes it back.
        if (held === undefined || (model === held && named !== held)) held = named;
      }
      const type = res.headers.get('content-type') ?? '';
      const bytes = new Uint8Array(await res.arrayBuffer());
      if (bytes.length === 0) return undefined;
      if (type.includes('audio/pcm')) {
        const rate = Number(res.headers.get('x-sample-rate'));
        return pcmClip(bytes, Number.isInteger(rate) && rate >= 8000 && rate <= 192_000 ? rate : DEFAULT_RATE);
      }
      return mp3Clip(bytes, type);
    } catch {
      return undefined;
    }
  };

  return (text, signal) => {
    if (held !== undefined) return clipOf(text, signal, held);
    const mine = turns.then(() => clipOf(text, signal, held));
    turns = mine.then(() => undefined, () => undefined);
    return mine;
  };
}

/** The browser's own voice (speech synthesis), or undefined where the browser has none. */
export function browserVoice(): BrowserVoice | undefined {
  const synth = (globalThis as unknown as { speechSynthesis?: SpeechSynthesis }).speechSynthesis;
  if (synth === undefined || typeof SpeechSynthesisUtterance === 'undefined') return undefined;
  return {
    say: (text, signal) =>
      new Promise<void>((resolve) => {
        if (signal.aborted) return resolve();
        const utterance = new SpeechSynthesisUtterance(text);
        const done = (): void => {
          signal.removeEventListener('abort', onAbort);
          resolve();
        };
        const onAbort = (): void => {
          synth.cancel();
          done();
        };
        signal.addEventListener('abort', onAbort, { once: true });
        utterance.onend = done;
        utterance.onerror = done;
        synth.speak(utterance);
      }),
  };
}

interface RawResult {
  readonly isFinal: boolean;
  readonly 0: { readonly transcript: string };
}
interface RawRecognition {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((e: { readonly results: ArrayLike<RawResult> }) => void) | null;
  onerror: ((e: { readonly error: string }) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}

/** Whether the browser can listen. */
export const canListen = (): boolean => g().SpeechRecognition !== undefined || g().webkitSpeechRecognition !== undefined;

/** The errors of speech recognition that are only "nobody spoke" or "stopped on purpose". */
const QUIET = new Set(['no-speech', 'aborted']);

/**
 * A recogniser over the browser's speech recognition, or undefined where there is none. Interim text is reported.
 * With `keep`, it stays on until `stop`: a quiet end starts another utterance, and `onText` is everything heard since
 * `start`. Without it, one utterance ends the recogniser.
 */
export function browserRecogniser(keep = false): Recogniser | undefined {
  const Ctor = g().SpeechRecognition ?? g().webkitSpeechRecognition;
  if (Ctor === undefined) return undefined;
  const rec = new Ctor();
  rec.lang = typeof navigator !== 'undefined' && navigator.language !== '' ? navigator.language : 'en-US';
  rec.continuous = keep;
  rec.interimResults = true;
  let live = false;
  let carried = '';
  let session = '';
  let wait = 0;
  const silence = (): void => {
    rec.onresult = null;
    rec.onerror = null;
    rec.onend = null;
  };
  return {
    start(h: RecogniserHandlers): void {
      live = true;
      carried = '';
      session = '';
      const heard = (): string => {
        if (carried === '') return session;
        if (session === '') return carried;
        return `${carried} ${session}`;
      };
      const arm = (): void => {
        rec.onresult = (e) => {
          let text = '';
          let final = false;
          for (let i = 0; i < e.results.length; i++) {
            const r = e.results[i] as RawResult;
            text += r[0].transcript;
            if (r.isFinal) final = true;
          }
          if (keep) {
            session = text.trim();
            h.onText(heard().trim(), false);
            return;
          }
          h.onText(text.trim(), final);
        };
        rec.onerror = (e) => {
          if (keep && live && QUIET.has(e.error)) return;
          if (keep) live = false;
          h.onEnd(QUIET.has(e.error) ? undefined : e.error);
        };
        rec.onend = () => {
          if (keep && live) {
            if (session !== '') {
              carried = carried === '' ? session : `${carried} ${session}`;
              session = '';
            }
            wait = window.setTimeout(() => {
              wait = 0;
              if (!live) return;
              try {
                rec.start();
              } catch {
                live = false;
                h.onEnd('start');
              }
            }, 200);
            return;
          }
          h.onEnd(undefined);
        };
        try {
          rec.start();
        } catch {
          live = false;
          h.onEnd('start');
        }
      };
      arm();
    },
    stop(): void {
      live = false;
      if (wait !== 0) {
        window.clearTimeout(wait);
        wait = 0;
      }
      silence();
      try {
        rec.abort();
      } catch {
        // it was not running
      }
    },
  };
}
