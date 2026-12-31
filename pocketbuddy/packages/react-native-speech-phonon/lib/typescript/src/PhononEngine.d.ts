/**
 * Phonon TTS Engine
 *
 * Gradium's Phonon (xn-ptts) runs entirely in native code: CPU on
 * Android (`libptts_ffi.so`), Core ML on iOS. Unlike the ONNX engines,
 * PCM never crosses into JS on the playback path: native synthesizes
 * into a buffer store and JS passes buffer ids to the player.
 *
 * - Request ids are issued natively (process-wide, monotonic). Stop and
 *   stream cancel call `cancelUpTo(max in-flight id)` synchronously.
 * - Every `synthesize()` / `synthesizeStream()` call captures a
 *   generation. A chunk result from an older generation is released,
 *   never played, even if it arrives after a newer call started.
 * - Every native synthesize and create races a watchdog. On timeout the
 *   engine is marked broken for the process (a hung native worker cannot
 *   be recovered without a restart) and reports `ERR_PHONON_TIMEOUT`.
 *   Once broken, release/destroy never wait for the native destroy: it is
 *   queued behind the hung job on the serial worker.
 *
 * Register it with `Speech.registerEngine(new PhononEngine())`, then check
 * `PhononEngine.getSupport()` (or `Speech.getEngineSupport(PHONON)`) first.
 */
import { type TTSEngineInterface, type EngineStreamHandle, type ChunkProgressCallback, type ReleaseResult, type SpeechInput } from '@pocketbuddy/react-native-speech';
import type { PhononConfig, PhononSynthesisOptions, PhononVoice } from './types';
import type { PhononDiagnostics, PhononLoadResult, PhononSupportInfo, PhononSynthResult } from './NativeSpeechPhonon';
/**
 * One synthesized chunk. The PCM stays native (`bufferId`); `pcm` is a
 * JS copy made only when the caller set `onAudioChunk`.
 */
export interface PhononChunk {
    requestId: number;
    /** 0 when the chunk has no audio (cancelled, stale or empty) */
    bufferId: number;
    samples: number;
    sampleRate: number;
    durationSec: number;
    pcm?: Float32Array;
    /** Native timings; null for an empty chunk */
    result: PhononSynthResult | null;
    chars: number;
}
/** Per-chunk timeline, also logged as a `[BENCH]` line. */
export interface PhononChunkMetrics {
    event: 'PHONON_CHUNK';
    path: 'synth' | 'stream';
    requestId: number;
    chars: number;
    samples: number;
    audioSec: number;
    ttfaMs: number;
    totalMs: number;
    queuedMs: number;
    /** Native monotonic clock */
    startedAtMs: number;
    /** Native monotonic clock */
    finishedAtMs: number;
    /** JS wall clock (Date.now) when playback was requested */
    playStartTs: number;
    /** JS wall clock when playback ended (finished or stopped) */
    playEndTs: number;
    voiceChanged: boolean;
}
/** Watchdog budget of a native create. */
export declare function phononCreateWatchdogMs(needsCompile: boolean): number;
/** Normalize 'en-US' / 'en_GB' / 'EN' to the base language code. */
export declare function normalizePhononLanguage(language: string): string;
/** Watchdog budget for one native synthesize of `text`. */
export declare function phononWatchdogMs(text: string): number;
export declare class PhononEngine implements TTSEngineInterface<PhononConfig> {
    readonly name = "phonon";
    /** Last resolved support probe; rejections are never cached. */
    private static supportCache;
    private config;
    private loadResult;
    private handleId;
    private language;
    private catalog;
    private isInitialized;
    /** initialize() calls not yet settled (queued or running) */
    private pendingInits;
    /**
     * initialize() and destroy() run one at a time, in call order, so a
     * concurrent re-initialization (EngineManager: destroy + initialize)
     * never overlaps a create in flight. Never rejects.
     */
    private lifecycle;
    private initError;
    private generation;
    private callSeq;
    private readonly inflight;
    private readonly stopResolvers;
    private activeRun;
    private activeStreamSession;
    private chunkProgressCallback;
    private lastMetrics;
    private readonly metricsListeners;
    private warnedSpeed;
    private warnedPitch;
    /**
     * Cheap capability probe; never loads the Phonon library and never
     * throws. A resolved probe is cached for the process; a rejection
     * reports `reason: 'error'` and is retried on the next call.
     * `supported` is true only for `reason: 'ok'`.
     */
    static getSupport(): Promise<PhononSupportInfo>;
    /** Drop the cached probe (e.g. after a load failure was recorded). */
    static clearSupportCache(): void;
    /**
     * Clear the persisted capability record (native) and the cached probe.
     * Never throws; resolves false if native could not clear the record.
     */
    static resetSupport(): Promise<boolean>;
    /**
     * iOS: true if the model bundle still has to be compiled for Core ML,
     * so a load will take seconds. Android: always false. Never throws.
     */
    static needsCompile(modelPath: string): Promise<boolean>;
    /** Native memory/thread/buffer diagnostics. Never throws. */
    static getDiagnostics(): Promise<PhononDiagnostics | null>;
    /** `TTSEngineInterface.getSupport`, used by `Speech.getEngineSupport`. */
    getSupport(): Promise<PhononSupportInfo>;
    /** `TTSEngineInterface.resetSupport`, used by `Speech.resetEngineSupport`. */
    resetSupport(): Promise<boolean>;
    setChunkProgressCallback(callback: ChunkProgressCallback | null): void;
    /** Never throws: a throwing listener must not abort playback. */
    private emitChunkProgress;
    /** Run a lifecycle step after every earlier initialize()/destroy(). */
    private serialized;
    /**
     * Initialize: support probe → (compile check) → native create.
     * Rejects `ERR_PHONON_UNSUPPORTED` without touching the native
     * library when the probe is negative. A call made while another
     * initialize() or destroy() runs waits for it; once initialized,
     * initialize() is a no-op until destroy()/release().
     */
    initialize(config?: PhononConfig): Promise<void>;
    private get isLoading();
    private initializeNow;
    isReady(): Promise<boolean>;
    /** Native load result of the current handle, or null. */
    getLoadInfo(): PhononLoadResult | null;
    /** Timeline of the last played chunk, or null. */
    getLastMetrics(): PhononChunkMetrics | null;
    /**
     * Call `listener` with the timeline of every chunk once its playback
     * ends. Returns the unsubscribe function.
     */
    onChunkMetrics(listener: (metrics: PhononChunkMetrics) => void): () => void;
    getStatus(): {
        isReady: boolean;
        isLoading: boolean;
        error: string | null;
    };
    /**
     * Synthesize text and play it, chunk by chunk, synthesizing the next
     * chunk while the current one plays. Resolves when playback ends or
     * the call is superseded / stopped.
     */
    synthesize(input: SpeechInput, options?: PhononSynthesisOptions): Promise<void>;
    synthesizeStream(options?: PhononSynthesisOptions): EngineStreamHandle;
    private assertUsable;
    /** Resolve voice/language for a call and warn about ignored options. */
    private prepareCall;
    /**
     * `''` lets native use upstream's default voice. Any other id must be
     * one of the model's voices (matched case-insensitively).
     */
    private resolveVoice;
    private resolveLanguage;
    /**
     * Re-entry: cancel whatever this engine is doing and resolve once it
     * has unwound. The synchronous part (generation bump, native cancel,
     * session cancel) runs before this returns. Never rejects.
     */
    private unwind;
    private createStopSignal;
    private runSynthesis;
    /**
     * Synthesize one chunk natively. Never rejects for a stale generation:
     * a late or failed result of a superseded call is released and comes
     * back empty.
     */
    private synthesizeChunk;
    /**
     * Race a native call against the watchdog. On timeout `onTimeout`
     * builds the error (and cancels what it can), the engine is marked
     * broken for the process, and a late result goes to `onLate`.
     */
    private withWatchdog;
    /** Play a chunk via the shared player (consumes the native buffer). */
    private playChunk;
    /**
     * Hand the JS copy to `onAudioChunk`, right before playback and after
     * volume, so it matches what the speaker plays. Only played chunks are
     * observed.
     */
    private observeChunk;
    private recordMetrics;
    private releaseChunk;
    /** Synchronously cancel every in-flight native request of `ids`. */
    private cancelIds;
    getAvailableVoices(language?: string): Promise<string[]>;
    /**
     * Voices of the loaded model, with display metadata from
     * `voicesMetadataPath` when given. Voices added to the model folder
     * after `initialize()` appear only after re-initializing.
     */
    getVoicesWithMetadata(language?: string): PhononVoice[];
    private loadCatalog;
    /**
     * Stop playback and abort synthesis. The synchronous part (generation
     * bump, native cancel, stop signal, session cancel) runs before the
     * first await, so callers that do not await still stop immediately.
     * Never rejects.
     */
    stop(): Promise<void>;
    /**
     * Release the native handle; the engine can be initialized again.
     * In-flight requests are cancelled; their late results are released.
     */
    release(): Promise<ReleaseResult>;
    /**
     * Tear down. Waits for a running initialize() first (see `lifecycle`),
     * so its handle is destroyed rather than left live and replaced.
     */
    destroy(): Promise<void>;
    private teardown;
    /**
     * Once broken, native destroy queues behind the hung job and never
     * settles, so it is fired and not awaited (also if the watchdog fires
     * mid-wait).
     */
    private destroyHandle;
    private resetState;
}
/** @internal Test-only: clear the process-wide broken flag. */
export declare function __resetPhononBrokenStateForTests(): void;
//# sourceMappingURL=PhononEngine.d.ts.map