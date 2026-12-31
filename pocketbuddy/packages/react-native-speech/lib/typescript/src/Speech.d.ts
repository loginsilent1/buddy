/**
 * React Native Speech - Multi-Engine TTS Library
 *
 * Unified API that supports multiple TTS engines:
 * - OS Native (iOS AVSpeechSynthesizer, Android TextToSpeech)
 * - Kokoro (Neural TTS - high quality, multi-language)
 * - Supertonic (Neural TTS - ultra-fast, lightweight)
 * - Kitten (Neural TTS - lightweight StyleTTS 2, English)
 * - Engine add-ons registered with `Speech.registerEngine`
 *
 * @example
 * // Initialize with Kokoro
 * await Speech.initialize({
 *   engine: TTSEngine.KOKORO,
 *   modelPath: 'file://...',
 *   voicesPath: 'file://...',
 * });
 *
 * // Speak with any engine
 * await Speech.speak('Hello world', 'af_bella', { speed: 1.0 });
 */
import TurboSpeech from './NativeSpeech';
import type { VoiceProps, VoiceOptions, EngineProps } from './NativeSpeech';
import { TTSEngine } from './types';
import type { EngineId, EngineSupport, TTSEngineInterface, KokoroConfig, KokoroVoice, SupertonicConfig, SupertonicVoice, KittenConfig, KittenVoice, SynthesisOptions, ChunkProgressEvent, ChunkProgressCallback, ReleaseResult, SpeechInput, PhonemeInput, SpeechStream as ISpeechStream, SpeechStreamOptions, StreamProgressEvent } from './types';
/**
 * Audio options that can also be given to `Speech.initialize()`. They are
 * the defaults for every `speak()` and `createSpeechStream()` on that
 * engine, until the next `initialize()`; a call's own value wins.
 */
export interface SpeechInitAudioDefaults {
    /** iOS silent-switch behavior — see `SynthesisOptions.silentMode` */
    silentMode?: 'obey' | 'respect' | 'ignore';
    /** Duck other audio while speaking — see `SynthesisOptions.ducking` */
    ducking?: boolean;
}
/**
 * Discriminated union of engine init configs.
 * `engine` is the discriminant; the remaining fields are engine-specific.
 */
export type SpeechInitConfig = ({
    engine: TTSEngine.OS_NATIVE;
} & SpeechInitAudioDefaults) | ({
    engine: TTSEngine.KOKORO;
} & KokoroConfig & SpeechInitAudioDefaults) | ({
    engine: TTSEngine.SUPERTONIC;
} & SupertonicConfig & SpeechInitAudioDefaults) | ({
    engine: TTSEngine.KITTEN;
} & KittenConfig & SpeechInitAudioDefaults) | CustomEngineInitConfig;
/**
 * Init configs of engine add-ons, keyed by engine id. Add-ons extend it
 * by declaration merging, which adds `{engine: id, ...config}` to
 * `SpeechInitConfig`:
 *
 * @example
 * declare module '@pocketbuddy/react-native-speech' {
 *   interface CustomEngineConfigs {
 *     'my-engine': MyEngineConfig;
 *   }
 * }
 */
export interface CustomEngineConfigs {
}
type CustomEngineInitConfig = {
    [K in keyof CustomEngineConfigs]: {
        engine: K;
    } & CustomEngineConfigs[K] & SpeechInitAudioDefaults;
}[keyof CustomEngineConfigs];
export default class Speech {
    /**
     * The maximum number of characters allowed in a single call to the speak methods.
     */
    static readonly maxInputLength: number;
    private static currentEngine;
    /**
     * Make an engine add-on available to `Speech.initialize({engine: id})`,
     * where `id` is `engine.name`. Registering the same instance again is a
     * no-op; a different instance may replace one that has never been
     * initialized (`release()` does not lift this).
     * @throws if `engine.name` is a built-in engine id, or another instance
     *   under that id has been initialized
     * @example
     * Speech.registerEngine(new MyEngine());
     * await Speech.initialize({engine: 'my-engine', modelPath: '...'});
     */
    static registerEngine<TConfig>(engine: TTSEngineInterface<TConfig>): void;
    /**
     * Initialize Speech with a specific engine. The current engine switches
     * only when the latest call succeeds: a call superseded by a later
     * `initialize()` (started before this one finished) still resolves, but
     * does not switch the engine.
     * @param config - Configuration object with engine and engine-specific settings
     * @example
     * // Initialize with Kokoro
     * await Speech.initialize({
     *   engine: 'kokoro',
     *   modelPath: '...',
     *   voicesPath: '...',
     *   // ... other Kokoro config
     * });
     *
     * // Initialize with OS native (default)
     * await Speech.initialize({
     *   engine: 'os-native'
     * });
     */
    static initialize(config: SpeechInitConfig): Promise<void>;
    /**
     * Whether an engine can run on this build and device. Never throws and
     * never loads a model: built-in engines report `{supported: true,
     * reason: 'ok'}`, registered add-ons answer through their `getSupport()`,
     * and unregistered ids report `reason: 'unknown-engine'`.
     *
     * @example
     * const {supported, reason} = await Speech.getEngineSupport('my-engine');
     * if (!supported) console.log(`my-engine hidden: ${reason}`);
     */
    static getEngineSupport(engine: EngineId): Promise<EngineSupport>;
    /**
     * Forget an engine's persisted negative support result, so the next
     * `getEngineSupport` / `initialize` probes again. Resolves `true` for
     * engines that persist none, and `false` (never throws) if the record
     * could not be cleared.
     */
    static resetEngineSupport(engine: EngineId): Promise<boolean>;
    /**
     * Speak text — or pre-phonemized IPA — using the current engine.
     *
     * @param input - Either a text string (runs the full pipeline,
     *   including g2p) or `{ phonemes }` to feed IPA directly and
     *   short-circuit g2p. Phoneme input is supported only by the IPA
     *   neural engines (Kokoro, Kitten); the OS and Supertonic engines
     *   reject it with a clear error.
     * On a neural engine it replaces the utterance (speak or stream) the
     * engine is speaking, as `stop()` would. On the OS engine it queues
     * behind an earlier `speak()` and replaces only a stream.
     *
     * @param voiceId - Voice identifier (engine-specific)
     * @param options - Synthesis options
     * @example
     * // Text (unchanged behaviour — g2p runs)
     * await Speech.speak('Hello world', 'af_bella', { speed: 1.0 });
     *
     * // Pre-phonemized IPA — skips the engine's g2p
     * await Speech.speak({ phonemes: 'həˈloʊ wˈɜːld' }, 'af_bella');
     */
    static speak(input: SpeechInput, voiceId?: string, options?: SynthesisOptions): Promise<void>;
    /** `speak()` within an utterance already started (a stream's batches): keeps a held pause. */
    private static synthesizeOnCurrentEngine;
    /**
     * As `synthesizeOnCurrentEngine`; on the OS engine it also reports when
     * the audio starts (`onStart`) and ends (`ended`).
     */
    private static queueOnCurrentEngine;
    /**
     * Create a streaming input handle for incremental TTS.
     *
     * Feed text to the returned stream as it becomes available (e.g. from
     * an LLM token stream). The stream internally buffers and batches
     * text so that playback sounds like one continuous utterance — the
     * first sentence flushes as soon as it's complete (low latency) and
     * subsequent batches are packed up to `targetChars` characters.
     *
     * **OS engine**: each batch is one native utterance, queued as soon as
     * it is flushed (the OS speaks them in order). `onChunkProgress` and
     * `onProgress` fire when a batch's audio starts, and `finalize()`
     * resolves when the last batch's audio has ended. `firstChunk` is
     * ignored.
     *
     * The stream replaces the utterance (speak or stream) the engine is
     * speaking, as `stop()` would. `stop()` also ends the stream.
     *
     * @param voiceId - Voice identifier for the active engine
     * @param options - Synthesis options + stream-specific tuning
     * @returns A handle with `append()`, `finalize()`, and `cancel()`
     *
     * @example
     * const stream = Speech.createSpeechStream('af_bella');
     * for await (const token of llmStream) {
     *   stream.append(token);
     * }
     * await stream.finalize();
     */
    static createSpeechStream(voiceId?: string, options?: SpeechStreamOptions): ISpeechStream;
    /**
     * Get available voices for the current engine
     * @param language - Optional language filter
     * @returns Array of voice identifiers
     */
    static getVoices(language?: string): Promise<string[]>;
    /**
     * Get detailed voice information (Neural engines only)
     * @param language - Optional language filter
     * @returns Array of voice objects with metadata
     */
    static getVoicesWithMetadata<T = KokoroVoice[] | SupertonicVoice[] | KittenVoice[]>(language?: string): Promise<T>;
    /**
     * Check if the current engine is ready
     */
    static isReady(): Promise<boolean>;
    /**
     * @deprecated Use `getCurrentEngineId()`; this returns an add-on's id
     * typed as `TTSEngine`. To be removed or retyped in 3.0.
     */
    static getCurrentEngine(): TTSEngine;
    /**
     * @deprecated Use `getAvailableEngineIds()`; this lists only engines
     * constructed so far, typed as `TTSEngine[]`. To be removed or retyped
     * in 3.0.
     */
    static getAvailableEngines(): TTSEngine[];
    /**
     * Id of the current engine. It changes only once the latest `initialize()`
     * call resolves.
     */
    static getCurrentEngineId(): EngineId;
    /**
     * Ids accepted by `initialize()`: every built-in engine, then registered
     * add-ons in registration order.
     */
    static getAvailableEngineIds(): EngineId[];
    /**
     * Set callback for chunk progress events.
     * This is called when each sentence/chunk starts being spoken. On the OS
     * engine a chunk is one `speak()` call or stream batch (one OS utterance),
     * reported when its audio starts.
     *
     * @param callback - Function to call on chunk progress, or null to remove
     * @example
     * Speech.setChunkProgressCallback((event) => {
     *   console.log(`Speaking chunk ${event.chunkIndex + 1}/${event.totalChunks}`);
     *   console.log(`Current sentence: "${event.chunkText}"`);
     *   console.log(`Progress: ${event.progress}%`);
     *   // Highlight current text in UI
     *   highlightText(event.textRange.start, event.textRange.end);
     * });
     *
     * Replaces any previous callback; does not affect `onChunkProgress`
     * listeners.
     */
    static setChunkProgressCallback(callback: ChunkProgressCallback | null): void;
    /**
     * Add a chunk progress listener. Listeners stack with each other, with
     * `setChunkProgressCallback`, and with `SpeechStream.onProgress`. The
     * returned function removes only this one.
     *
     * @param callback - Function to call on chunk progress
     * @returns Function to unsubscribe the listener
     * @example
     * const unsubscribe = Speech.onChunkProgress((event) => {
     *   console.log(`Chunk ${event.chunkIndex + 1}/${event.totalChunks}: ${event.chunkText}`);
     * });
     *
     * // Later, to stop listening:
     * unsubscribe();
     */
    static onChunkProgress(callback: ChunkProgressCallback): () => void;
    /**
     * Gets a list of all available OS voices on the device
     * Only works when using OS native engine
     */
    static getAvailableVoices(language?: string): Promise<VoiceProps[]>;
    /**
     * Gets a list of all available text-to-speech engines on the device
     * @platform Android
     */
    static getEngines(): Promise<EngineProps[]>;
    /**
     * Sets the Android text-to-speech engine
     * @platform Android
     */
    static setEngine(engineName: string): Promise<void>;
    /**
     * Opens the system UI to install or update TTS voice data, for the engine set with
     * `setEngine()` or else the default engine
     * @platform Android
     */
    static openVoiceDataInstaller(): Promise<void>;
    /**
     * Resets all speech options to their default values (OS TTS only)
     */
    static reset(): void;
    /**
     * Immediately stops any ongoing synthesis.
     * Sets the stop flag synchronously, then fires native stops concurrently.
     * Works for both OS native and neural TTS engines.
     */
    static stop(): Promise<void>;
    /**
     * Release the current neural engine's resources from memory.
     * The engine can be re-initialized later with initialize().
     * OS native engine does not need releasing.
     *
     * Use this when:
     * - App goes to background and won't use TTS
     * - Switching between engines and want to free previous engine's memory
     * - Memory pressure situations
     *
     * After release(), call initialize() before using speak().
     * It does not wait for an inference that is still running; that model's
     * memory is freed when the inference ends. If initialize() for the same
     * engine starts before release() resolves, the newer initialize() wins:
     * the old model is still freed, the engine stays initialized.
     *
     * @returns ReleaseResult with success status and any errors
     *
     * @example
     * // Free memory when app goes to background
     * AppState.addEventListener('change', async (state) => {
     *   if (state === 'background') {
     *     await Speech.release();
     *   }
     * });
     *
     * // Later, when needed again
     * await Speech.initialize({ engine: 'kokoro', ... });
     */
    static release(): Promise<ReleaseResult>;
    /**
     * Pauses the current speech.
     * For neural engines, pauses audio playback (synthesis loop waits naturally).
     * For OS native engine, pauses the system synthesizer.
     */
    static pause(): Promise<boolean>;
    /**
     * Resumes previously paused speech.
     * For neural engines, resumes audio playback.
     * For OS native engine, resumes the system synthesizer.
     */
    static resume(): Promise<boolean>;
    /**
     * Checks if speech is currently being synthesized
     */
    static isSpeaking(): Promise<boolean>;
    /**
     * Speaks text with custom options (OS TTS)
     */
    static speakWithOptions(text: string, options: VoiceOptions): Promise<void>;
    static onError: import("react-native/Libraries/Types/CodegenTypesNamespace").EventEmitter<import("./NativeSpeech").EventProps>;
    /**
     * Speech started: once per utterance for the OS engine, once per chunk as
     * it starts playing for neural engines.
     */
    static onStart: import("react-native/Libraries/Types/CodegenTypesNamespace").EventEmitter<import("./NativeSpeech").EventProps>;
    /**
     * Speech finished: once per utterance for the OS engine, once per chunk as
     * it finishes playing for neural engines. For the end of a neural utterance,
     * await `speak()` or the stream's `finalize()`.
     */
    static onFinish: import("react-native/Libraries/Types/CodegenTypesNamespace").EventEmitter<import("./NativeSpeech").EventProps>;
    /** Also fires for a neural pause between two chunks (#134). */
    static onPause: typeof TurboSpeech.onPause;
    static onResume: typeof TurboSpeech.onResume;
    static onStopped: typeof TurboSpeech.onStopped;
    static onProgress: import("react-native/Libraries/Types/CodegenTypesNamespace").EventEmitter<import("./NativeSpeech").ProgressEventProps>;
}
export type { TTSEngine, EngineId, EngineSupport, KokoroVoice, KokoroConfig, SupertonicVoice, SupertonicConfig, KittenVoice, KittenConfig, SynthesisOptions, ChunkProgressEvent, ChunkProgressCallback, ReleaseResult, SpeechInput, PhonemeInput, ISpeechStream as SpeechStream, SpeechStreamOptions, StreamProgressEvent, };
//# sourceMappingURL=Speech.d.ts.map