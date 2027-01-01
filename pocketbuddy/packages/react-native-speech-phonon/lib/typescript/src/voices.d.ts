/**
 * Phonon voice metadata.
 *
 * Native reports bare voice ids (the names the voices were saved under).
 * Display metadata comes from an optional `voices.jsonl` subset of the
 * `gradium/phonon-voices` catalog: one JSON object per line with `name`
 * and `filename`, and optionally `voice_id`, `language`, `description`.
 */
import type { PhononVoice } from './types';
export interface PhononCatalogEntry {
    name: string;
    filename?: string;
    voice_id?: string;
    language?: string;
    description?: string;
    gender?: string;
}
/**
 * Parse a voices.jsonl document. Blank lines are skipped; malformed
 * lines and objects without a string `name` are dropped.
 */
export declare function parseVoicesJsonl(text: string): PhononCatalogEntry[];
/** Case- and accent-insensitive key, matching upstream's catalog lookup. */
export declare function foldVoiceName(name: string): string;
/**
 * Build `PhononVoice`s for the native voice ids, enriched from catalog
 * entries matched by folded name or `voice_id`. Order follows `ids`.
 */
export declare function buildVoices(ids: readonly string[], catalog: readonly PhononCatalogEntry[], fallbackLanguage?: string): PhononVoice[];
//# sourceMappingURL=voices.d.ts.map