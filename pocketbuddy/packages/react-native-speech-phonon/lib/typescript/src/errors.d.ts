/**
 * Phonon error mapping.
 *
 * Native rejections carry `PHONON_<ERR>` codes; the engine surfaces them
 * as `PhononError`s with stable `ERR_PHONON_*` codes. Cancellation is
 * never an error (native resolves `cancelled: true`).
 */
export type PhononErrorCode = 'ERR_PHONON_UNSUPPORTED' | 'ERR_PHONON_LOAD' | 'ERR_PHONON_NOT_INITIALIZED' | 'ERR_PHONON_INTERNAL' | 'ERR_PHONON_BUFFER_LIMIT' | 'ERR_PHONON_VOICE' | 'ERR_PHONON_LANGUAGE' | 'ERR_PHONON_SYNTH' | 'ERR_PHONON_TIMEOUT';
export declare class PhononError extends Error {
    readonly code: PhononErrorCode;
    /** The native `PHONON_*` code this error was mapped from, if any. */
    readonly nativeCode?: string;
    readonly cause?: unknown;
    constructor(code: PhononErrorCode, message: string, options?: {
        nativeCode?: string;
        cause?: unknown;
    });
}
/**
 * Phonon cannot run on this build or device. `reason` is the
 * `PhononSupportInfo.reason` (e.g. `not-compiled`, `missing-cpu-features`).
 */
export declare class PhononUnsupportedError extends PhononError {
    readonly reason: string;
    readonly detail: string;
    constructor(reason: string, detail?: string);
}
/** Native code of a rejection, if it carries one. */
export declare function nativeCodeOf(e: unknown): string | undefined;
/** Native found no speakable text, e.g. emoji only. */
export declare function isNothingToSynthesize(e: unknown): boolean;
/**
 * Map any rejection to a `PhononError`. `PhononError`s pass through;
 * unknown codes and plain errors become `ERR_PHONON_INTERNAL`.
 */
export declare function toPhononError(e: unknown): PhononError;
//# sourceMappingURL=errors.d.ts.map