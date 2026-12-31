/**
 * Keeps track of the model inferences an engine has started, so the model
 * session is freed only after every one of them has settled. A call that
 * started an inference can end before it does (stop races, a prefetched
 * chunk abandoned on stop, a cancelled stream), so the inference itself is
 * tracked, not the call.
 */
export declare class InferenceTracker {
    private readonly running;
    track<T>(inference: Promise<T>): Promise<T>;
    /**
     * Frees a detached session: now when no inference is running (an error
     * from `free` is thrown), otherwise once every inference tracked so far
     * has settled, without waiting for them (an error is then only logged).
     * Call it after detaching the session, so nothing started later uses it.
     */
    freeWhenIdle(free: () => Promise<void>): Promise<void>;
}
//# sourceMappingURL=InferenceTracker.d.ts.map