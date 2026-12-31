"use strict";

/**
 * GPL-free phonemization pipeline.
 *
 * Shared by neural TTS engines (Kokoro, Kitten) that need a dict-based
 * phonemizer plus hans00/phonemize OOV fallback.
 */

export { loadDict, loadNativeDict, clearDictCache } from "./dict.js";
export { JsDictSource } from "./JsDictSource.js";
export { NativeDictSource, openNativeDict } from "./NativeDictSource.js";
export { HansPhonemizer } from "./HansPhonemizer.js";
export { normalizeForSpeech, normalizeForEngine } from "./normalizeForSpeech.js";
export { numberToWords, floatToWords } from "./numberWords.js";
//# sourceMappingURL=index.js.map