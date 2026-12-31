/**
 * Number → words, for every text rule on the speech path (one module).
 *
 * `numberToWords` defaults to the hyphenated style ("twenty-one",
 * "twelve hundred"). The Kokoro tail asks for `{joiner: ' ',
 * groupHundreds: false}`, its kokoro.js-era style ("twenty one", "one
 * thousand two hundred").
 */
export interface NumberWordsStyle {
    /** Between tens and ones: "-" (default) or " ". */
    joiner?: string;
    /** Read 1100–1900 as "eleven hundred" … (default) rather than "one thousand one hundred". */
    groupHundreds?: boolean;
}
export declare function numberToWords(input: number | string, { joiner, groupHundreds }?: NumberWordsStyle): string;
export declare function floatToWords(value: number | string, decimalSep?: string): string;
export declare function ordinalSuffix(n: number): string;
//# sourceMappingURL=numberWords.d.ts.map