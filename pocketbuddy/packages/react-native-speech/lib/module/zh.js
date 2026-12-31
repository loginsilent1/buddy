"use strict";

/**
 * Opt-in Mandarin Chinese for the Kokoro engine (voices `zf_*`, `zm_*`).
 *
 *   import '@pocketbuddy/react-native-speech/zh';
 *
 * Needs the optional peer dependency `pinyin-pro`.
 */
import { chineseToKokoroPhonemes } from "./engines/kokoro/chinese.js";
import { registerKokoroG2P } from "./engines/kokoro/languageG2P.js";
registerKokoroG2P('zh', chineseToKokoroPhonemes);
export { chineseToKokoroPhonemes };
//# sourceMappingURL=zh.js.map