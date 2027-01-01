/**
 * Digits → Chinese numerals: 3.5 → 三点五, 40% → 百分之四十, 1,000 → 一千; a
 * four-digit year is read digit by digit (2013年 → 二零一三年). Full-width
 * digits count as digits.
 */
export declare function numbersToChinese(text: string): string;
/** One numbered-tone pinyin syllable (`zhong1`, `lv4`, `de5`) → Kokoro v1.0 IPA. */
export declare function pinyinSyllableToIpa(syllable: string): string;
/**
 * Mandarin text (may contain digits, punctuation and Latin words) → one
 * Kokoro v1.0 phoneme string. `phonemizeOther` phonemizes the non-Chinese
 * runs (the English path).
 */
export declare function chineseToKokoroPhonemes(text: string, phonemizeOther: (text: string) => Promise<string>): Promise<string>;
//# sourceMappingURL=chinese.d.ts.map