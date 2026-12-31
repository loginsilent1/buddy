/**
 * Heteronyms: words whose reading depends on part of speech ("we use it"
 * vs "the use of"). The dict holds one form per word; this table holds the
 * other one, picked from the neighbouring words. With no clear cue the
 * dict form stays.
 *
 * Forms are from misaki's POS-keyed gold dictionary (us_gold.json,
 * https://github.com/hexgrad/misaki, Apache-2.0), converted to this
 * dict's IPA notation. See docs/LICENSES.md.
 */
/** True when the word is in the table (lowercase, letters only). */
export declare function isHeteronym(word: string): boolean;
/**
 * The context form of `words[i]`, or null to keep the dict form.
 * `words` is the lowercased text with null at clause boundaries.
 */
export declare function heteronymForm(words: readonly (string | null)[], i: number): string | null;
/**
 * The lowercased words of `chunks` with null at each clause boundary.
 * Quote-only punctuation is not a boundary ('Click "Record"').
 */
export declare function contextWords(chunks: readonly {
    isPunctuation: boolean;
    text: string;
}[]): (string | null)[];
//# sourceMappingURL=heteronyms.d.ts.map