/**
 * OS Native TTS Engine Wrapper
 *
 * Wraps the existing OS TTS functionality (AVSpeechSynthesizer on iOS, Android TTS on Android)
 * to conform to the TTSEngineInterface
 */
import type { TTSEngine, TTSEngineInterface, AudioBuffer, SynthesisOptions, SpeechInput, ReleaseResult, ChunkProgressCallback } from '../types';
export declare class OSEngine implements TTSEngineInterface<void> {
    readonly name: TTSEngine;
    private pending;
    private early;
    private chunkProgressCallback;
    private listening;
    setChunkProgressCallback(callback: ChunkProgressCallback | null): void;
    /**
     * Settle every utterance still pending. Called when the native queue is
     * stopped, so a stopped utterance emits no progress and nothing waits on it.
     */
    abandonPending(): void;
    private listen;
    private onNativeEvent;
    private apply;
    private settle;
    /**
     * Initialize the OS engine (no-op, always ready)
     */
    initialize(): Promise<void>;
    /**
     * Check if engine is ready (always true for OS TTS)
     */
    isReady(): Promise<boolean>;
    /**
     * Queue text on the OS synthesizer. Resolves once it is queued natively;
     * the OS plays it directly and returns no audio buffer.
     */
    synthesize(input: SpeechInput, options?: SynthesisOptions): Promise<AudioBuffer | void>;
    /**
     * Queue `input` natively. Resolves once it is queued, with `ended`, which
     * resolves when its audio ends (finish, error, stop) or it is abandoned.
     * `onStart` is called when its audio starts.
     */
    speakTracked(input: SpeechInput, options?: SynthesisOptions, onStart?: ChunkProgressCallback): Promise<{
        ended: Promise<void>;
    }>;
    private speakNative;
    /**
     * Get available voices for OS TTS
     */
    getAvailableVoices(language?: string): Promise<string[]>;
    /**
     * Stop current synthesis
     */
    stop(): Promise<void>;
    /**
     * Destroy engine (no-op for OS TTS)
     */
    destroy(): Promise<void>;
    /**
     * Release engine resources (no-op for OS TTS)
     * OS TTS doesn't load models into memory, so there's nothing to release
     */
    release(): Promise<ReleaseResult>;
}
//# sourceMappingURL=OSEngine.d.ts.map