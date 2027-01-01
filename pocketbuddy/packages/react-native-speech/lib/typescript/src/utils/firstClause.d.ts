/**
 * First-clause boundary detection for `firstChunk: 'clause'` streaming.
 * Shared by `StreamingChunker` and `createMarkdownStreamBuffer` so both
 * cut the first chunk at the same place.
 */
/**
 * Regex matching sentence-ending punctuation. Two alternations because
 * ASCII and CJK behave differently:
 *
 * - ASCII `[.!?]+` **requires** trailing whitespace. Without it we can't
 *   tell whether a terminal `.` is end-of-sentence or a mid-stream token
 *   that will grow into `3.14`, `Dr.`, `...`, etc. Waiting for the next
 *   whitespace is the reliable commit signal.
 *
 * - CJK `[。！？]+` **does not** require trailing whitespace. These
 *   characters are unambiguous sentence boundaries (not used inside
 *   words the way `.` is), and Chinese/Japanese prose typically runs
 *   sentences together with no space. Requiring whitespace would mean
 *   nothing ever flushes during a CJK stream — strictly worse than the
 *   per-sentence fallback the stream is meant to replace.
 *
 * `finalize()` flushes the tail regardless, so a stream that ends
 * without any matching punctuation still completes correctly.
 */
/**
 * Sentence-final marks that are unambiguous on their own, so no space is
 * needed after them: CJK `。！？．`, Devanagari danda `।` and double danda
 * `॥`, Arabic `؟`, Urdu `۔`.
 */
export declare const UNSPACED_SENTENCE_ENDS = "\u3002\uFF01\uFF1F\uFF0E\u0964\u0965\u061F\u06D4";
export declare const SENTENCE_END_RE: RegExp;
/** Han, kana and CJK compatibility ideographs. */
/** Kana, CJK ideographs and compatibility ideographs: scripts written without spaces. */
export declare const CJK_CHARS = "\u3040-\u30FF\u3400-\u9FFF\uF900-\uFAFF";
/** Default upper bound on first-chunk words when no boundary has appeared. */
export declare const DEFAULT_FIRST_CHUNK_MAX_WORDS = 12;
/** End of the last clause mark (ASCII or CJK) at or before `limit`, or -1. */
export declare function lastClauseEnd(text: string, limit: number): number;
/** End of the last whitespace-terminated word at or before `limit`, or -1. */
export declare function lastWordEnd(text: string, limit: number): number;
/**
 * End (after its whitespace) of the first word whose last character is at
 * `limit - 1` or later: the word that crosses `limit`, or the next one
 * when a word ends exactly there. -1 while that word is still incomplete.
 */
export declare function nextWordEnd(text: string, limit: number): number;
/**
 * End of the first clause mark (ASCII or CJK) that ends after `from` and
 * at or before `max`, with no sentence end before it; -1 otherwise.
 */
export declare function nextClauseEnd(text: string, from: number, max: number): number;
/**
 * Whether `text` ends at a sentence end (not an abbreviation's period) or
 * a clause mark.
 */
export declare function endsAtBreak(text: string): boolean;
/**
 * End of the last CJK character within `limit`, for text written without
 * spaces when it has no punctuation to cut at either. -1 if there is none.
 */
export declare function lastCjkCharEnd(text: string, limit: number): number;
/** Throws unless `value` is `undefined` or an integer >= 1. */
export declare function assertFirstChunkMaxWords(value: unknown): void;
/** Throws unless `value` is `undefined` or a finite number >= 0. */
export declare function assertMaxFirstChunkHoldMs(value: unknown): void;
/**
 * End offset of the first clause in `text`: the earliest of
 *   - a sentence end,
 *   - an ASCII clause mark (`, ; : — –` + whitespace) after at least
 *     `CLAUSE_MIN_WORDS` words,
 *   - a CJK clause mark (`，；：、`) after at least `CLAUSE_MIN_CJK_CHARS`
 *     CJK characters,
 *   - the end of the `maxWords`-th whitespace-terminated word.
 * Returns -1 when none is present yet.
 */
export declare function findFirstClauseEnd(text: string, maxWords?: number): number;
//# sourceMappingURL=firstClause.d.ts.map