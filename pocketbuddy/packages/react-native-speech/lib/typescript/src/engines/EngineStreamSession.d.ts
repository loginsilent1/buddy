/**
 * EngineStreamSession — pipelined synth + play loop over a
 * StreamingChunker.
 *
 * This is the core of Tier 3 streaming: the loop never resets
 * between "batches" — it just keeps pulling chunks from the chunker
 * as they become ready, synthesizing up to LOOKAHEAD chunks ahead while
 * the current one plays, each sized to what can be synthesized while the
 * audio queued before it plays (#83). Gaps remain where text arrives
 * slower than playback, or synthesis is slower than playback.
 *
 * Used by all neural engines via dependency injection:
 *   - `synthesizeChunk(text) → TAudio`  (`AudioBuffer` by default)
 *   - `playAudio(audio) → void`  (resolves when audio finishes)
 *   - `stopPlayback()` — abort native playback
 *
 * Engines whose audio stays native (ids, not samples) also pass
 * `hasAudio`, `discard` and `onCancel`.
 *
 * OS engine does not use this — SpeechStream falls back to the
 * adaptive batcher there.
 */
import type { AudioBuffer, ChunkProgressEvent, FirstChunkMode } from '../types';
import type { PlaybackOptions } from './NeuralAudioPlayer';
export interface EngineStreamSessionBaseConfig<TAudio = AudioBuffer> {
    synthesizeChunk: (text: string) => Promise<TAudio>;
    playAudio: (audio: TAudio, options?: PlaybackOptions) => Promise<void>;
    /** Called by `cancel()` while the loop runs; not once it has ended (#112). */
    stopPlayback: () => Promise<void>;
    /** Called once when the loop ends, however it ends. */
    endUtterance?: () => Promise<void>;
    maxChunkSize: number;
    firstChunk?: FirstChunkMode;
    firstChunkMaxWords?: number;
    /** See `SynthesisOptions.maxFirstChunkHoldMs`. Default 0 (off). */
    maxFirstChunkHoldMs?: number;
    playbackOptions?: PlaybackOptions;
    postProcess?: (audio: TAudio) => void;
    onChunkProgress?: (event: ChunkProgressEvent) => void;
    /**
     * Called exactly once for every synthesized chunk that will never be
     * played: results that arrive after `cancel()`, skipped no-audio
     * chunks, and a prefetched chunk left over when the loop ends early.
     * Never called for a chunk that was handed to `playAudio`.
     */
    discard?: (audio: TAudio) => void;
    /**
     * Called synchronously at the start of `cancel()`, before
     * `stopPlayback`, so the engine can abort native synthesis.
     */
    onCancel?: () => void;
}
export type EngineStreamSessionConfig<TAudio = AudioBuffer> = EngineStreamSessionBaseConfig<TAudio> & ([TAudio] extends [AudioBuffer] ? {
    /**
     * Whether a synthesized chunk has audio to play. Chunks without
     * audio are skipped (and passed to `discard`). Default:
     * `samples.length > 0`.
     */
    hasAudio?: (audio: TAudio) => boolean;
} : {
    /**
     * Whether a synthesized chunk has audio to play. Chunks without
     * audio are skipped (and passed to `discard`). Required when the
     * audio type is not `AudioBuffer`.
     */
    hasAudio: (audio: TAudio) => boolean;
});
export interface EngineStreamHandle {
    append(text: string): void;
    finalize(): Promise<void>;
    cancel(): Promise<void>;
}
export declare class EngineStreamSession<TAudio = AudioBuffer> implements EngineStreamHandle {
    private readonly chunker;
    private readonly config;
    private readonly hasAudio;
    private readonly loopPromise;
    private cancelled;
    /** Set when runLoop exits; a fetch chained behind it must not synthesize. */
    private loopEnded;
    private stopSignalResolver;
    private firstError;
    private readonly sessionStartTs;
    private chunkCount;
    private lastChunkEndTs;
    /** Synthesis ms per char and length of the last synthesized chunk. */
    private synthMsPerChar;
    private lastChunkChars;
    /** The last synthesized chunk was slow (SLOW_CHUNK). */
    private lastChunkSlow;
    /** Start and length of the latest chunk handed to synthesis. */
    private lastSynthStart;
    /** Called when a chunk is handed to synthesis (the first-chunk hold). */
    private onSynthStart;
    /** When the playing chunk ends (epoch ms). */
    private playingUntil;
    /** Ms of synthesized audio waiting to play. */
    private queuedMs;
    constructor(config: EngineStreamSessionConfig<TAudio>);
    append(text: string): void;
    finalize(): Promise<void>;
    cancel(): Promise<void>;
    private rel;
    private discard;
    /** Discard whatever a pending prefetch eventually yields. */
    private discardPrefetch;
    private createStopSignal;
    private raceWithStop;
    private runLoop;
    /**
     * Keep LOOKAHEAD chunks fetched + synthesizing in the background, one
     * after another. Each skips no-audio chunks until it finds one with
     * audio (or the chunker drains).
     */
    private fillLookahead;
    /**
     * Delay a slow first chunk until the chunk after it is predicted (at the
     * first chunk's rate) to finish within the first chunk's audio, or is
     * synthesized, or the stream ends, at most `maxFirstChunkHoldMs`. Until
     * that chunk's text has arrived, keep waiting.
     */
    private holdFirstChunk;
    /**
     * Fetch chunks from the chunker, synthesizing each, until we find one
     * that produced audio. Returns null when the chunker is drained or the
     * session was cancelled.
     *
     * Engines may legitimately produce an empty `AudioBuffer` for chunks
     * that have no synthesizable content — e.g. Kitten skips a chunk that
     * tokenizes to only framing tokens (which crashes its BERT expand op).
     * Treating that as "stream done" would cut playback off mid-document,
     * so we keep pulling until we have audio.
     */
    private fetchNextWithAudio;
    /**
     * Largest next chunk whose synthesis fits in the audio queued ahead of
     * it (the rest of the playing chunk plus chunks already synthesized) at
     * the last chunk's synthesis rate, and at least MIN_GROWTH times that
     * chunk, or the same size when that chunk ended mid-phrase: the phrase
     * is cut already, and a chunk that fits beats a long wait (#137); the same
     * after the first chunk, whose audio may be too short to cover twice its
     * size, and after the chunk cut at a clause to fit after it (#153). Null
     * before the first chunk is synthesized, or when nothing is queued (also
     * the case for audio without durations): the chunker's own ramp applies.
     */
    private nextChunkCap;
    private emitProgress;
}
//# sourceMappingURL=EngineStreamSession.d.ts.map