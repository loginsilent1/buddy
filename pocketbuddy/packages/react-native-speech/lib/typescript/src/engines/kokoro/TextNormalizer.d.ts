/**
 * Kokoro sentence chunking, plus `normalize` (the Kokoro text steps, now in
 * phonemization/engineTails).
 *
 * Based on: https://github.com/hexgrad/kokoro/blob/main/kokoro.js/src/phonemize.js
 */
export declare class TextNormalizer {
    /**
     * The Kokoro text steps (kokoro.js port), without the shared pipeline.
     * Engines call normalizeForEngine(text, 'kokoro'), which runs
     * normalizeForSpeech first.
     */
    normalize(text: string): string;
    /**
     * Split text into sentence-based chunks for streaming/processing
     * Preserves sentence boundaries for natural speech flow
     */
    chunkBySentences(text: string, maxChunkSize?: number): string[];
    /**
     * Split text into sentence-based chunks with metadata for progress tracking
     * Returns chunks with their original text positions
     *
     * @param text - The text to chunk
     * @param maxChunkSize - Maximum characters per chunk (default 500 to stay within token limits)
     * @returns Array of chunks with text and position metadata
     */
    chunkBySentencesWithMetadata(text: string, maxChunkSize?: number): TextChunk[];
}
/**
 * Represents a chunk of text with its position in the original text
 */
export interface TextChunk {
    /** The normalized/processed chunk text */
    text: string;
    /** The original text before normalization */
    originalText: string;
    /** Start index in the original text */
    startIndex: number;
    /** End index in the original text */
    endIndex: number;
}
//# sourceMappingURL=TextNormalizer.d.ts.map