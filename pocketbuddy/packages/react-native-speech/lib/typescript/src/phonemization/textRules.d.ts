/**
 * Text → words rules (most ported from kittentts.preprocess v0.8.1), used by
 * the shared pipeline (normalizeForSpeech) and the Kitten tail
 * (engineTails). Numbers become words through ./numberWords.
 */
export declare const UNIT_NAMES = "km|kg|mg|ml|gb|mb|kb|tb|hz|khz|mhz|ghz|mph|kph|\u00B0[cCfF]|[cCfF]\u00B0|ms|ns|\u00B5s";
export declare function expandOrdinals(text: string): string;
export declare function expandPercentages(text: string): string;
export declare function expandCurrency(text: string): string;
export declare function expandTime(text: string): string;
export declare function expandRanges(text: string): string;
export declare function expandModelNames(text: string): string;
export declare function expandUnits(text: string): string;
export declare function normalizeLeadingDecimals(text: string): string;
export declare function expandScientificNotation(text: string): string;
export declare function expandFractions(text: string): string;
export declare function expandDecades(text: string): string;
export declare function expandIpAddresses(text: string): string;
export declare function expandPhoneNumbers(text: string): string;
export declare function replaceNumbers(text: string, replaceFloats?: boolean): string;
export declare function removeUrls(text: string, replacement?: string): string;
export declare function removeEmails(text: string, replacement?: string): string;
export declare function removeHtmlTags(text: string): string;
export declare function removeExtraWhitespace(text: string): string;
export declare function normalizeUnicode(text: string, form?: 'NFC' | 'NFD' | 'NFKC' | 'NFKD'): string;
//# sourceMappingURL=textRules.d.ts.map