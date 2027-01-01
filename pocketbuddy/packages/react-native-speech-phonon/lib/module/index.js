"use strict";

/**
 * Phonon engine add-on for @pocketbuddy/react-native-speech.
 *
 * ```ts
 * import Speech from '@pocketbuddy/react-native-speech';
 * import {PhononEngine, PHONON} from '@pocketbuddy/react-native-speech-phonon';
 *
 * Speech.registerEngine(new PhononEngine());
 * await Speech.initialize({engine: PHONON, modelPath});
 * ```
 */

export { PhononEngine, normalizePhononLanguage } from "./PhononEngine.js";
export { PHONON, PHONON_CONSTANTS, PHONON_LANGUAGES } from "./constants.js";
export { PhononError, PhononUnsupportedError, toPhononError } from "./errors.js";
export { parseVoicesJsonl, buildVoices } from "./voices.js";
//# sourceMappingURL=index.js.map