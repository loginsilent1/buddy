/**
 * NativePhonon - the only module that touches the `RNSpeechPhonon` TurboModule.
 *
 * Every method checks that its native counterpart exists, so JS without
 * the linked native module (or new JS on an older native build, e.g. an
 * OTA update) degrades to `not-compiled` instead of throwing a TypeError.
 * Tests mock this module rather than the TurboModule.
 *
 * Native ids (request, handle, buffer) are plain JS numbers; they are
 * issued natively and stay well below 2^53.
 */
import type { PhononDiagnostics, PhononLoadOptions, PhononLoadResult, PhononPlayConfig, PhononSupportInfo, PhononSynthResult } from './NativeSpeechPhonon';
/** Rejection code when Phonon is not in this native build. */
export declare const PHONON_NOT_COMPILED = "PHONON_NOT_COMPILED";
/** Support info reported when the native methods are missing. */
export declare const NOT_COMPILED_SUPPORT: Readonly<PhononSupportInfo>;
/** Diagnostics reported when the native methods are missing. */
export declare const NOT_COMPILED_DIAGNOSTICS: Readonly<PhononDiagnostics>;
/** True if this native build exposes the Phonon methods at all. */
export declare function isPresent(): boolean;
/**
 * Cheap capability probe. Resolves `not-compiled` when the native method
 * is missing; native rejections propagate to the caller.
 */
export declare function getSupport(): Promise<PhononSupportInfo>;
export declare function needsCompile(modelDir: string): Promise<boolean>;
export declare function create(modelDir: string, options: PhononLoadOptions): Promise<PhononLoadResult>;
/**
 * Synchronous. Returns a process-wide, monotonic request id (>= 1), or 0
 * when Phonon is not compiled in.
 */
export declare function allocRequestId(): number;
export declare function synthesize(handleId: number, requestId: number, text: string, voice: string, language: string): Promise<PhononSynthResult>;
/** Synchronous. Cancels every request id <= upToRequestId. */
export declare function cancelUpTo(upToRequestId: number): boolean;
/** Synchronous. Cancels every id issued so far. */
export declare function cancelAll(): boolean;
/** Plays and consumes the buffer. */
export declare function playBuffer(bufferId: number, config: PhononPlayConfig): Promise<void>;
/** Base64 little-endian float32 copy; the buffer stays in the store. */
export declare function copyBuffer(bufferId: number): Promise<string>;
/** Synchronous and idempotent. */
export declare function releaseBuffer(bufferId: number): boolean;
export declare function destroy(handleId: number): Promise<void>;
/** Resolves all-zero diagnostics (`libraryLoaded:false`) when not compiled. */
export declare function getDiagnostics(): Promise<PhononDiagnostics>;
/**
 * Clears the persisted capability record and the native cached probe.
 * Resolves false when the native method is missing (nothing to clear).
 */
export declare function resetSupport(): Promise<boolean>;
declare const NativePhonon: {
    isPresent: typeof isPresent;
    getSupport: typeof getSupport;
    needsCompile: typeof needsCompile;
    create: typeof create;
    allocRequestId: typeof allocRequestId;
    synthesize: typeof synthesize;
    cancelUpTo: typeof cancelUpTo;
    cancelAll: typeof cancelAll;
    playBuffer: typeof playBuffer;
    copyBuffer: typeof copyBuffer;
    releaseBuffer: typeof releaseBuffer;
    destroy: typeof destroy;
    getDiagnostics: typeof getDiagnostics;
    resetSupport: typeof resetSupport;
};
export default NativePhonon;
//# sourceMappingURL=NativePhonon.d.ts.map