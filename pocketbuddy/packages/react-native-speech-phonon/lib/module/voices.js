"use strict";

/**
 * Phonon voice metadata.
 *
 * Native reports bare voice ids (the names the voices were saved under).
 * Display metadata comes from an optional `voices.jsonl` subset of the
 * `gradium/phonon-voices` catalog: one JSON object per line with `name`
 * and `filename`, and optionally `voice_id`, `language`, `description`.
 */

/**
 * Parse a voices.jsonl document. Blank lines are skipped; malformed
 * lines and objects without a string `name` are dropped.
 */
export function parseVoicesJsonl(text) {
  const out = [];
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) {
      continue;
    }
    try {
      const obj = JSON.parse(line);
      if (obj && typeof obj.name === 'string' && obj.name.length > 0) {
        const str = k => typeof obj[k] === 'string' ? obj[k] : undefined;
        out.push({
          name: obj.name,
          filename: str('filename'),
          voice_id: str('voice_id'),
          language: str('language'),
          description: str('description'),
          gender: str('gender')
        });
      }
    } catch {
      // Ignore malformed lines; metadata is display-only.
    }
  }
  return out;
}

/** Case- and accent-insensitive key, matching upstream's catalog lookup. */
export function foldVoiceName(name) {
  return name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}

/**
 * Build `PhononVoice`s for the native voice ids, enriched from catalog
 * entries matched by folded name or `voice_id`. Order follows `ids`.
 */
export function buildVoices(ids, catalog, fallbackLanguage) {
  const byName = new Map();
  const byId = new Map();
  for (const entry of catalog) {
    byName.set(foldVoiceName(entry.name), entry);
    if (entry.voice_id) {
      byId.set(entry.voice_id, entry);
    }
  }
  return ids.map(id => {
    const entry = byName.get(foldVoiceName(id)) ?? byId.get(id);
    const voice = {
      id,
      name: entry?.name ?? id
    };
    const language = entry?.language ?? fallbackLanguage;
    if (language) {
      voice.language = language;
    }
    if (entry?.gender) {
      voice.gender = entry.gender;
    }
    if (entry?.description) {
      voice.description = entry.description;
    }
    return voice;
  });
}
//# sourceMappingURL=voices.js.map