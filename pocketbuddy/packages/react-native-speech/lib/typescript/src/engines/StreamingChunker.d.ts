/**
 * StreamingChunker — incremental sentence-aware text splitter for
 * streaming TTS.
 *
 * Text is pushed in via `append()` as it arrives (e.g. LLM tokens).
 * The consumer loop calls `getNextChunk()` which resolves as soon as
 * a complete sentence is available, or returns `null` when the stream
 * is finalized and the buffer is drained.
 *
 * All returned chunks carry absolute character offsets into the total
 * appended text so progress events can map directly to the consumer's
 * accumulated buffer.
 */
import type { FirstChunkMode } from '../types';
import type { TextChunk } from '../utils/TextChunker';
export { findFirstClauseEnd } from '../utils/firstClause';
export declare class StreamingChunker {
    private buffer;
    private absoluteOffset;
    private finalized;
    private cancelled;
    private maxChunkSize;
    private firstChunk;
    private firstChunkMaxWords;
    private firstTaken;
    /** Size limit for the next chunk while ramping up; null once the ramp ends. */
    private rampCap;
    /** The last chunk was cut between two words of a phrase (#137). */
    private midPhrase;
    /** Chunks cut so far. */
    private taken;
    /** The last chunk followed the first and was cut at a clause to fit the consumer cap (#153). */
    private fitClause;
    /** The last chunk synthesized slower than it plays (`setLastChunkSlow`). */
    private lastSlow;
    /** Reading the 1x cap for chunk 2 after a slow first chunk (#158). */
    private slowFit;
    /** Consumer's size limit, read when a chunk is cut (`setChunkCap`). */
    private chunkCap;
    private waiter;
    constructor(maxChunkSize?: number, firstChunk?: FirstChunkMode, firstChunkMaxWords?: number);
    append(text: string): void;
    finalize(): void;
    cancel(): void;
    /**
     * Returns the next chunk of complete sentence(s) up to
     * `maxChunkSize`. Blocks (via promise) until a sentence boundary
     * appears in the buffer, more text arrives, or finalize/cancel is
     * called.
     *
     * Returns `null` when the stream is fully consumed (finalized + buffer
     * drained) or cancelled.
     */
    getNextChunk(): Promise<TextChunk | null>;
    /**
     * Non-blocking peek: returns the next chunk if one is ready right
     * now, or `undefined` (not `null`) if the consumer should wait.
     * `null` means stream is done.
     */
    tryPeek(): TextChunk | null | undefined;
    /**
     * With `firstChunk: 'clause'`, limit the chunks after the first to
     * `cap()` chars, read when each chunk is cut, e.g. to what can be
     * synthesized while the queued audio plays (#83). It cuts like the ramp:
     * at a clause mark in its second half, else after whole sentences. A
     * null result, or null `cap`, sets no limit. After a slow first chunk
     * `cap` may be read twice per cut, once with `keepsSize` true (#158).
     */
    setChunkCap(cap: (() => number | null) | null): void;
    /**
     * Whether the last chunk ended between two words: a first chunk cut at
     * `firstChunkMaxWords`, or a chunk after it cut at a word to fit the
     * consumer cap.
     */
    get endsMidPhrase(): boolean;
    /**
     * Whether the next chunk should be sized to fit rather than grow past
     * the last one: the last chunk ended mid-phrase (#137), or, unless it
     * synthesized slower than it plays, was the first chunk (`firstChunk:
     * 'clause'`) or followed it and was cut at a clause to fit (#153). A
     * `setChunkCap` callback reads it to choose its growth: the chunker
     * also sets it while reading the 1x cap after a slow first chunk (#158).
     */
    get keepsSize(): boolean;
    /**
     * Tells the chunker whether the last chunk synthesized slower than it
     * plays. After such a first chunk, no next chunk can fit in its audio, so
     * that one is cut at a clause mark, never at a word (#153).
     */
    setLastChunkSlow(slow: boolean): void;
    /** Total chars appended so far. */
    get totalAppended(): number;
    /** With `firstChunk: 'clause'`, only the first chunk has been cut. */
    private get afterFirstChunk();
    /**
     * Try to produce a result synchronously. Returns `undefined` when
     * the consumer should block.
     */
    private tryTake;
    /** With `firstChunk: 'clause'`, only the first chunk may end at a clause boundary. */
    private extractReadyChunk;
    /**
     * The tighter of the ramp cap and the consumer's, and whether the
     * consumer's is the one that applies; null when neither is below
     * maxChunkSize.
     */
    private currentCap;
    /**
     * While ramping: sentences up to the cap; else, once the buffer reaches
     * the cap, the last clause mark in its second half, or, when the consumer's
     * cap applies and the last chunk ended mid-phrase, or was a first chunk
     * that ended at a break, synthesized no slower than it plays, with a word
     * end at MIN_WORD_FIT or later within the cap: the last word end within
     * it, or the end of the word that crosses it when that word ends the
     * sentence or a clause (#137, #153); after any other first chunk that
     * ended at a break, the next clause mark past the cap; else the first
     * sentence alone, however long.
     * Null (no sentence end yet) leaves the cut to the soft cut.
     */
    private extractRamped;
    /**
     * After a first chunk that ended at a break but synthesized slower than
     * it plays: whole sentences, else a clause mark in the second half, that
     * fit the consumer's cap at 1x the first chunk and are at least
     * MIN_SLOW_FIT long (#158). Null leaves chunk 2 to the 2x growth.
     */
    private extractSlowFit;
    private extractFirstClause;
    /**
     * Extract complete sentence(s) from the front of the buffer, up to
     * `limit` (default `maxChunkSize`). A first sentence longer than that
     * comes alone, unless `allowLonger` is false. Returns null if no
     * sentence boundary is found.
     */
    private extractSentences;
    /** End of the sentences `extractSentences` would take, or -1. */
    private sentencesEnd;
    /**
     * For a buffer with no sentence end that has reached `maxChunkSize`:
     * cut at the last clause mark within it, else at the last word end, so
     * a long run of clauses doesn't wait for the stream to end (#48). A
     * clause mark in the first half loses to a word end: a tiny chunk would
     * play out before the next one is synthesized.
     */
    private extractSoftCut;
    /** Remove the first `end` chars of the buffer as a chunk. */
    private take;
    /**
     * Drain whatever remains. Returns null if buffer is empty.
     */
    private extractRemainder;
    /**
     * Wake the blocked consumer if one is waiting.
     */
    private wake;
}
//# sourceMappingURL=StreamingChunker.d.ts.map