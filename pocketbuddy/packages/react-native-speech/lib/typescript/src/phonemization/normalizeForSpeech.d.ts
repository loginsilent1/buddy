/**
 * normalizeForSpeech — shared English text cleanup for LLM-generated input.
 *
 * Runs per chunk (after markdown stripping and sentence chunking). Engines
 * call normalizeForEngine (bottom), which runs this shared pipeline and then
 * the engine's own steps (./engineTails). It verbalizes things both engines
 * previously dropped or garbled because the phonemizer only understands
 * letters:
 *
 *   - typographic quotes/apostrophes  ("don’t" → "don't")
 *   - emails and URLs                 ("a@b.com" → "a at b dot com")
 *   - Latin abbreviations             ("e.g." → "for example")
 *   - symbols                         ("&" → "and", "2 + 2 = 4")
 *   - ordinals, percentages, units    ("5th", "12%", "2GB")
 *   - letter/digit tokens             ("GPT-4o" → "GPT 4 o")
 *   - dotted acronyms                 ("U.S." → "U-S-", spelled by the
 *                                      phonemizer's letter-sequence layer)
 *
 * Every step is idempotent on its own output, so the engine tails can still
 * run their (overlapping) expansions safely.
 */
export declare function normalizeQuotes(text: string): string;
export declare function verbalizeEmailsAndUrls(text: string): string;
export declare function expandLatinAbbreviations(text: string): string;
export declare function verbalizeSymbols(text: string): string;
export declare function expandClockTimes(text: string): string;
export declare function spellTimeSuffixes(text: string): string;
export declare function expandScaledCurrency(text: string): string;
export declare function expandYearRanges(text: string): string;
export declare function expandNumericForms(text: string): string;
/** "v2.1.0" / "version 1.2.3.4" → "version 2 point 1 point 0" (before IPs). */
export declare function expandVersions(text: string): string;
/** "one kilograms" / "1 minutes" → singular. */
export declare function singularizeUnits(text: string): string;
/**
 * Number + single scale letter with no space: "7B", "10K", "2.5M".
 * Stricter than the Kitten preprocessor's rule (which allows a space and
 * so turned "B 2 B" and "3 T-shirts" into billion/trillion).
 */
export declare function expandTightScaleSuffixes(text: string): string;
export declare function splitAlphanumeric(text: string): string;
export declare function markDottedAcronyms(text: string): string;
export declare function normalizeForSpeech(text: string): string;
/**
 * The full text → words path for an engine: the shared pipeline, then the
 * engine's own steps (engineTails).
 */
export declare function normalizeForEngine(text: string, engine: 'kitten' | 'kokoro'): string;
//# sourceMappingURL=normalizeForSpeech.d.ts.map