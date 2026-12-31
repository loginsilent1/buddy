/**
 * Years read as years only in a year context (#32): "in 1984" → "nineteen
 * eighty-four", "1984 people" stays a number.
 */
export declare const YEAR = "(?:1[1-9]\\d\\d|20\\d\\d)";
export declare const COUNT_NOUNS: string[];
/** True when `rest` (the text after a number) starts with a count noun. */
export declare function countNounFollows(rest: string): boolean;
/** 1984 → "nineteen eighty-four", 2005 → "two thousand five". */
export declare function yearToWords(year: number): string;
/**
 * A year behind "in/since/by/from/until/of/circa/before/after/between/
 * through" (optionally "roughly", "about", …), a month or a quarter ("Q4,
 * 2023"), plus the second year of "from 1990 to 2020"; not a count ("of
 * 2048 tokens", see COUNT_NOUNS). Runs after units, so "of 1955 ms" is already words.
 */
export declare function expandYears(text: string): string;
export declare function expandCodeDigits(text: string): string;
//# sourceMappingURL=years.d.ts.map