/**
 * Engine tails: the text → words steps where Kitten and Kokoro differ today,
 * run after the shared pipeline (normalizeForSpeech) by normalizeForEngine.
 *
 * - Kitten: the kittentts.preprocess steps KittenEngine enables, in their
 *   upstream order.
 * - Kokoro: the kokoro.js-derived steps (clock times split, money,
 *   decimals digit by digit, capital possessives, dotted acronyms, numbers
 *   joined with spaces, « » for parentheses).
 *
 * Known differences kept on purpose (#33 is a pure refactor): number words
 * joined with "-" vs " ", Kokoro's "PR'S" possessive and "package-json" dotted names, « ».
 */
export declare function kittenTail(text: string): string;
export declare function kokoroTail(text: string): string;
//# sourceMappingURL=engineTails.d.ts.map