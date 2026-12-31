"use strict";

/**
 * Building blocks for engine add-ons:
 * `import {EngineStreamSession} from '@pocketbuddy/react-native-speech/engine-sdk'`.
 *
 * @experimental May change in a minor release until a second add-on
 * exists; add-ons should pin a tilde range (`~2.7.0`). The engine
 * contract itself (`TTSEngineInterface`, `EngineId`, `Speech.registerEngine`,
 * ...) is exported from the package root. See docs/USAGE.md
 * "Engine add-on API".
 */

export { EngineStreamSession } from "./engines/EngineStreamSession.js";
export { NeuralAudioPlayer, neuralAudioPlayer } from "./engines/NeuralAudioPlayer.js";
export { TextChunker } from "./utils/TextChunker.js";
export { StreamingChunker } from "./engines/StreamingChunker.js";
export { assertFirstChunkMaxWords, findFirstClauseEnd } from "./utils/firstClause.js";
export { stripMarkdown } from "./utils/stripMarkdown.js";
export { base64ToArrayBuffer, loadAssetAsText } from "./utils/AssetLoader.js";
export { createComponentLogger } from "./utils/logger.js";
//# sourceMappingURL=engine-sdk.js.map