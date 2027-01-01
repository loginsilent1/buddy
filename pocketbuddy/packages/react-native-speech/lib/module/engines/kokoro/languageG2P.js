"use strict";

/**
 * Optional per-language G2P for Kokoro, registered by opt-in entry points
 * (e.g. `@pocketbuddy/react-native-speech/zh`) so apps that don't use the
 * language don't bundle its dependencies.
 *
 * A G2P turns text into Kokoro phonemes; `phonemizeOther` handles runs in
 * other scripts (Latin words) with the built-in English phonemizer.
 */

const registry = new Map();
export function registerKokoroG2P(language, g2p) {
  registry.set(language, g2p);
}
export function getKokoroG2P(language) {
  return registry.get(language);
}
//# sourceMappingURL=languageG2P.js.map