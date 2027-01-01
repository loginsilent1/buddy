/**
 * A frozen string-keyed table with no prototype, so a word from the text
 * ("constructor", "toString", "__proto__") misses instead of returning an
 * Object.prototype member.
 */
export declare function lookupTable<T>(entries: Record<string, T>): Readonly<Record<string, T>>;
//# sourceMappingURL=lookupTable.d.ts.map