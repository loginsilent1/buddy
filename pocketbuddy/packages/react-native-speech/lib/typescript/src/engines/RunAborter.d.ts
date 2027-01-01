import type { OnnxInferenceSession, OnnxTensor } from '../types/OnnxRuntime';
type Outputs = Record<string, OnnxTensor>;
/**
 * Ends an engine's in-flight model runs on stop() or release(), so the
 * next utterance's first run does not share the CPU with an abandoned
 * one (#97).
 *
 * Each run gets an AbortSignal. onnxruntime-react-native terminates a
 * run on abort only with the binding patch in docs/USAGE.md; without it
 * the signal is ignored and the run completes as before. The 1.23
 * bridge binding (no `globalThis.OrtApi`) gets no signal at all, since
 * it serialises run options for the native module.
 */
export declare class RunAborter {
    private readonly controllers;
    /** Resolves to the run's outputs, or null if the run was aborted. */
    run(session: OnnxInferenceSession, feeds: Record<string, OnnxTensor>): Promise<Outputs | null>;
    abortAll(): void;
}
export {};
//# sourceMappingURL=RunAborter.d.ts.map