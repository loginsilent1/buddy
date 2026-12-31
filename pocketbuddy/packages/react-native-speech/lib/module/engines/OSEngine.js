"use strict";

/**
 * OS Native TTS Engine Wrapper
 *
 * Wraps the existing OS TTS functionality (AVSpeechSynthesizer on iOS, Android TTS on Android)
 * to conform to the TTSEngineInterface
 */

import NativeSpeech from "../NativeSpeech.js";
import { isPhonemeInput } from "../types/index.js";

/** An utterance handed to the native queue that has not ended yet. */

export class OSEngine {
  name = 'os-native';
  pending = [];
  // Events whose id no pending utterance has yet: native can emit them
  // before its speak() promise resolves.
  early = new Map();
  chunkProgressCallback = null;
  listening = false;
  setChunkProgressCallback(callback) {
    this.chunkProgressCallback = callback;
  }

  /**
   * Settle every utterance still pending. Called when the native queue is
   * stopped, so a stopped utterance emits no progress and nothing waits on it.
   */
  abandonPending() {
    const pending = this.pending;
    this.pending = [];
    this.early.clear();
    pending.forEach(u => u.end());
  }
  listen() {
    if (this.listening) {
      return;
    }
    this.listening = true;
    NativeSpeech.onStart(({
      id
    }) => this.onNativeEvent(id, 'start'));
    const ended = ({
      id
    }) => this.onNativeEvent(id, 'end');
    NativeSpeech.onFinish(ended);
    NativeSpeech.onError(ended);
    NativeSpeech.onStopped(ended);
  }
  onNativeEvent(id, event) {
    const utterance = this.pending.find(u => u.nativeId === id);
    if (utterance) {
      this.apply(utterance, event);
    } else if (this.pending.some(u => u.nativeId === undefined)) {
      this.early.set(id, [...(this.early.get(id) ?? []), event]);
    }
  }
  apply(utterance, event) {
    if (event === 'end') {
      this.settle(utterance);
      return;
    }
    // Android resumes a paused utterance with a second onStart.
    if (utterance.started) {
      return;
    }
    utterance.started = true;
    const progress = {
      id: utterance.nativeId,
      chunkIndex: 0,
      totalChunks: 1,
      chunkText: utterance.text,
      textRange: {
        start: 0,
        end: utterance.text.length
      },
      progress: 0
    };
    this.chunkProgressCallback?.(progress);
    utterance.onStart?.(progress);
  }
  settle(utterance) {
    const i = this.pending.indexOf(utterance);
    if (i >= 0) {
      this.pending.splice(i, 1);
    }
    utterance.end();
  }

  /**
   * Initialize the OS engine (no-op, always ready)
   */
  async initialize() {
    // OS TTS is always available, no initialization needed
  }

  /**
   * Check if engine is ready (always true for OS TTS)
   */
  async isReady() {
    return true;
  }

  /**
   * Queue text on the OS synthesizer. Resolves once it is queued natively;
   * the OS plays it directly and returns no audio buffer.
   */
  async synthesize(input, options) {
    await this.speakTracked(input, options);
    // OS TTS doesn't return audio buffer, it plays directly
    return undefined;
  }

  /**
   * Queue `input` natively. Resolves once it is queued, with `ended`, which
   * resolves when its audio ends (finish, error, stop) or it is abandoned.
   * `onStart` is called when its audio starts.
   */
  async speakTracked(input, options, onStart) {
    if (isPhonemeInput(input)) {
      throw new Error('OS engine has no phoneme path; phoneme input requires the ' + 'Kokoro or Kitten engine.');
    }
    const text = input;
    this.listen();
    let end;
    const ended = new Promise(resolve => {
      end = resolve;
    });
    const utterance = {
      text,
      started: false,
      onStart,
      end
    };
    this.pending.push(utterance);
    let id;
    try {
      id = await this.speakNative(text, options);
    } catch (err) {
      this.settle(utterance);
      throw err;
    }
    if (typeof id !== 'number') {
      // A native module without event ids: nothing to track.
      this.settle(utterance);
    } else if (this.pending.includes(utterance)) {
      utterance.nativeId = id;
      const early = this.early.get(id) ?? [];
      this.early.delete(id);
      early.forEach(event => this.apply(utterance, event));
      if (!this.pending.some(u => u.nativeId === undefined)) {
        this.early.clear();
      }
    }
    return {
      ended
    };
  }
  speakNative(text, options) {
    if (options) {
      return NativeSpeech.speakWithOptions(text, {
        language: options?.language,
        voice: options?.voiceId,
        pitch: options?.pitch,
        rate: options?.speed,
        // Map speed to rate
        volume: options?.volume,
        ducking: options.ducking,
        silentMode: options.silentMode
      });
    }
    return NativeSpeech.speak(text);
  }

  /**
   * Get available voices for OS TTS
   */
  async getAvailableVoices(language) {
    const voices = await NativeSpeech.getAvailableVoices(language || '');
    return voices.map(v => v.identifier);
  }

  /**
   * Stop current synthesis
   */
  async stop() {
    this.abandonPending();
    await NativeSpeech.stop();
  }

  /**
   * Destroy engine (no-op for OS TTS)
   */
  async destroy() {
    // Nothing to clean up for OS TTS
  }

  /**
   * Release engine resources (no-op for OS TTS)
   * OS TTS doesn't load models into memory, so there's nothing to release
   */
  async release() {
    // Nothing to release for OS TTS
    return {
      success: true,
      partialRelease: false,
      errors: []
    };
  }
}
//# sourceMappingURL=OSEngine.js.map