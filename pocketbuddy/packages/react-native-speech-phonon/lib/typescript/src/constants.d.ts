/**
 * Phonon TTS Engine Constants
 */
import type { PhononLanguage } from './types';
/** Engine id to pass to `Speech.initialize({engine: PHONON, ...})`. */
export declare const PHONON = "phonon";
export declare const PHONON_CONSTANTS: {
    /** Default maximum characters per chunk for sentence-level chunking */
    readonly DEFAULT_MAX_CHUNK_SIZE: 250;
    /** Model output sample rate in Hz (used when native reports 0) */
    readonly SAMPLE_RATE: 24000;
    /** Default model language */
    readonly DEFAULT_LANGUAGE: PhononLanguage;
    /** Default iOS compute unit for the flow LM */
    readonly DEFAULT_COMPUTE_UNIT: "neuralEngine";
    /** Floor of the per-request watchdog */
    readonly WATCHDOG_MIN_MS: 10000;
    /** Multiplier over the estimated synth time */
    readonly WATCHDOG_FACTOR: 4;
    /**
     * Estimated audio per input character (matches the native sink
     * pre-reservation). Supported devices synthesize at least in real time,
     * so this also bounds the expected synth time.
     */
    readonly ESTIMATED_MS_PER_CHAR: 90;
    /** Budget of a native create (Android ~0.6 s, iOS compiled: seconds) */
    readonly CREATE_WATCHDOG_MS: 120000;
    /** Budget of a native create that has to compile Core ML first (iOS) */
    readonly CREATE_COMPILE_WATCHDOG_MS: 600000;
};
/** Languages the Phonon FFI accepts (`ptts_set_language`). */
export declare const PHONON_LANGUAGES: readonly PhononLanguage[];
//# sourceMappingURL=constants.d.ts.map