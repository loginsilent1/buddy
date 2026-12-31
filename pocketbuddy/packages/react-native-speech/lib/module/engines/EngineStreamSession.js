"use strict";

/**
 * EngineStreamSession — pipelined synth + play loop over a
 * StreamingChunker.
 *
 * This is the core of Tier 3 streaming: the loop never resets
 * between "batches" — it just keeps pulling chunks from the chunker
 * as they become ready, synthesizing up to LOOKAHEAD chunks ahead while
 * the current one plays, each sized to what can be synthesized while the
 * audio queued before it plays (#83). Gaps remain where text arrives
 * slower than playback, or synthesis is slower than playback.
 *
 * Used by all neural engines via dependency injection:
 *   - `synthesizeChunk(text) → TAudio`  (`AudioBuffer` by default)
 *   - `playAudio(audio) → void`  (resolves when audio finishes)
 *   - `stopPlayback()` — abort native playback
 *
 * Engines whose audio stays native (ids, not samples) also pass
 * `hasAudio`, `discard` and `onCancel`.
 *
 * OS engine does not use this — SpeechStream falls back to the
 * adaptive batcher there.
 */

import { StreamingChunker } from "./StreamingChunker.js";
import { assertMaxFirstChunkHoldMs } from "../utils/firstClause.js";
import { createComponentLogger } from "../utils/logger.js";
const log = createComponentLogger('EngineStream', 'Engine');
/** Chunks synthesized ahead of the playing one (#83). */
const LOOKAHEAD = 2;
/** The next chunk may always be this many times the last one, so chunks still grow when synthesis is slower than playback. */
const MIN_GROWTH = 2;
/**
 * A chunk whose synthesis took longer than this times its audio is slow:
 * no next chunk can be ready when it ends (#153).
 */
const SLOW_CHUNK = 1.1;

// Unknown shapes (JS callers without hasAudio) are treated as playable.
function defaultHasAudio(audio) {
  const samples = audio?.samples;
  return samples == null || samples.length > 0;
}

// Ms of audio in an AudioBuffer; 0 for other shapes (no pacing data).
function audioMs(audio) {
  const a = audio;
  const n = a?.samples?.length;
  return typeof n === 'number' && a.sampleRate ? n / a.sampleRate * 1000 : 0;
}
export class EngineStreamSession {
  cancelled = false;
  /** Set when runLoop exits; a fetch chained behind it must not synthesize. */
  loopEnded = false;
  stopSignalResolver = null;
  firstError = null;
  sessionStartTs = Date.now();
  chunkCount = 0;
  lastChunkEndTs = null;
  /** Synthesis ms per char and length of the last synthesized chunk. */
  synthMsPerChar = null;
  lastChunkChars = 0;
  /** The last synthesized chunk was slow (SLOW_CHUNK). */
  lastChunkSlow = false;
  /** Start and length of the latest chunk handed to synthesis. */
  lastSynthStart = null;
  /** Called when a chunk is handed to synthesis (the first-chunk hold). */
  onSynthStart = null;
  /** When the playing chunk ends (epoch ms). */
  playingUntil = 0;
  /** Ms of synthesized audio waiting to play. */
  queuedMs = 0;
  constructor(config) {
    assertMaxFirstChunkHoldMs(config.maxFirstChunkHoldMs);
    this.config = config;
    this.hasAudio = config.hasAudio ?? defaultHasAudio;
    this.chunker = new StreamingChunker(config.maxChunkSize, config.firstChunk, config.firstChunkMaxWords);
    this.chunker.setChunkCap(() => this.nextChunkCap());
    this.loopPromise = this.runLoop();
  }
  append(text) {
    if (this.cancelled) {
      return;
    }
    this.chunker.append(text);
  }
  async finalize() {
    this.chunker.finalize();
    await this.loopPromise;
    if (this.firstError) {
      throw this.firstError;
    }
  }
  async cancel() {
    if (this.cancelled) {
      return;
    }
    this.cancelled = true;
    if (this.config.onCancel) {
      try {
        this.config.onCancel();
      } catch (err) {
        log.warn('onCancel failed during cancel:', err);
      }
    }
    this.chunker.cancel();
    if (this.stopSignalResolver) {
      this.stopSignalResolver();
      this.stopSignalResolver = null;
    }
    // An ended loop plays nothing; the shared player may be a newer utterance's.
    if (!this.loopEnded) {
      try {
        await this.config.stopPlayback();
      } catch (err) {
        log.warn('stopPlayback failed during cancel:', err);
      }
    }
    await this.loopPromise.catch(() => {});
  }
  rel() {
    return Date.now() - this.sessionStartTs;
  }
  discard(audio) {
    if (!this.config.discard) {
      return;
    }
    try {
      this.config.discard(audio);
    } catch (err) {
      log.warn('discard failed:', err);
    }
  }

  /** Discard whatever a pending prefetch eventually yields. */
  discardPrefetch(prefetch) {
    prefetch.then(next => {
      if (next) {
        this.discard(next.audio);
      }
    }, () => {});
  }
  createStopSignal() {
    return new Promise(resolve => {
      this.stopSignalResolver = () => resolve(null);
    });
  }
  raceWithStop(promise, stopSignal) {
    return Promise.race([promise, stopSignal]);
  }
  async runLoop() {
    const {
      synthesizeChunk,
      playAudio,
      playbackOptions,
      postProcess
    } = this.config;
    const stopSignal = this.createStopSignal();
    // Discarded if the loop ends early (cancel or error).
    let currentAudio = null;
    const pending = [];
    log.info(`stream session started, t+0ms`);
    try {
      // Bootstrap: pull chunks until we find one that produces audio.
      // Engines may legitimately return an empty buffer for no-content
      // chunks (e.g. an isolated horizontal rule converted to `.`); we
      // skip those rather than ending the whole session.
      const bootstrap = await this.fetchNextWithAudio(synthesizeChunk, stopSignal);
      if (!bootstrap) {
        return;
      }
      const firstSlow = this.lastChunkSlow;
      let currentChunk = bootstrap.chunk;
      currentAudio = bootstrap.audio;
      let chunkIdx = 0;

      // Main loop: play current chunk while synthesizing next.
      while (true) {
        if (this.cancelled) {
          return;
        }
        if (chunkIdx === 0 && firstSlow && this.config.firstChunk === 'clause' && (this.config.maxFirstChunkHoldMs ?? 0) > 0) {
          this.fillLookahead(pending, synthesizeChunk, stopSignal);
          await this.holdFirstChunk(currentAudio, pending[0], stopSignal);
          if (this.cancelled) {
            return;
          }
        }
        const chunkStartTs = Date.now();
        this.chunkCount++;
        const gapFromPrev = this.lastChunkEndTs !== null ? chunkStartTs - this.lastChunkEndTs : null;
        log.info(`chunk#${this.chunkCount} START: ${currentChunk.text.length} chars` + (gapFromPrev !== null ? `, gap_since_prev=${gapFromPrev}ms` : '') + `, offset=${currentChunk.startIndex}, t+${this.rel()}ms`);
        const audio = currentAudio;
        const ms = audioMs(audio);
        this.queuedMs -= ms;
        this.playingUntil = chunkStartTs + ms;
        if (postProcess) {
          postProcess(audio);
        }
        this.emitProgress(currentChunk, chunkIdx);

        // Either callback may have stopped the session; `finally` discards the chunk.
        if (this.cancelled) {
          return;
        }
        this.fillLookahead(pending, synthesizeChunk, stopSignal);

        // Play current chunk (concurrent with prefetch). The player owns
        // the audio from here, so the finally block must not discard it.
        currentAudio = null;
        await this.raceWithStop(playAudio(audio, playbackOptions), stopSignal);
        if (this.cancelled) {
          return;
        }
        this.lastChunkEndTs = Date.now();
        log.info(`chunk#${this.chunkCount} DONE: play=${this.lastChunkEndTs - chunkStartTs}ms, t+${this.rel()}ms`);

        // Get prefetched result.
        const next = await pending.shift();
        if (!next) {
          return;
        }
        currentChunk = next.chunk;
        currentAudio = next.audio;
        chunkIdx++;
      }
    } catch (err) {
      if (this.cancelled) {
        return;
      }
      const error = err instanceof Error ? err : new Error(String(err));
      if (!this.firstError) {
        this.firstError = error;
      }
      log.error(`stream session error: ${error.message}`);
    } finally {
      this.loopEnded = true;
      this.config.endUtterance?.().catch(err => {
        log.warn('endUtterance failed:', err);
      });
      if (currentAudio !== null) {
        this.discard(currentAudio);
      }
      for (const p of pending) {
        this.discardPrefetch(p);
      }
      log.info(`stream session ended: chunks=${this.chunkCount}, elapsed=${this.rel()}ms`);
    }
  }

  /**
   * Keep LOOKAHEAD chunks fetched + synthesizing in the background, one
   * after another. Each skips no-audio chunks until it finds one with
   * audio (or the chunker drains).
   */
  fillLookahead(pending, synthesizeChunk, stopSignal) {
    while (pending.length < LOOKAHEAD) {
      const prev = pending[pending.length - 1];
      const fetch = () => this.fetchNextWithAudio(synthesizeChunk, stopSignal);
      const next = prev ? prev.then(fetch) : fetch();
      // Observed when awaited; avoids an unhandled rejection on early return.
      next.catch(() => {});
      pending.push(next);
    }
  }

  /**
   * Delay a slow first chunk until the chunk after it is predicted (at the
   * first chunk's rate) to finish within the first chunk's audio, or is
   * synthesized, or the stream ends, at most `maxFirstChunkHoldMs`. Until
   * that chunk's text has arrived, keep waiting.
   */
  async holdFirstChunk(audio, next, stopSignal) {
    const maxHold = this.config.maxFirstChunkHoldMs;
    const firstMs = audioMs(audio);
    const rate = this.synthMsPerChar;
    const heldFrom = Date.now();
    const deadline = heldFrom + maxHold;
    const first = this.lastSynthStart;
    const nextDone = next.then(() => {}, () => {});
    let timer;
    const until = ts => new Promise(resolve => {
      timer = setTimeout(resolve, Math.max(0, ts - Date.now()));
    });
    let done = false;
    nextDone.then(() => done = true);
    try {
      if (this.lastSynthStart === first) {
        await this.raceWithStop(Promise.race([nextDone, until(deadline), new Promise(resolve => this.onSynthStart = resolve)]), stopSignal);
        clearTimeout(timer);
      }
      const second = this.lastSynthStart;
      if (second && second !== first && !done && !this.cancelled) {
        const start = second.at + rate * second.chars - firstMs;
        await this.raceWithStop(Promise.race([nextDone, until(Math.min(start, deadline))]), stopSignal);
      }
    } finally {
      clearTimeout(timer);
      this.onSynthStart = null;
    }
    log.info(`chunk#1 held ${Date.now() - heldFrom}ms, t+${this.rel()}ms`);
  }

  /**
   * Fetch chunks from the chunker, synthesizing each, until we find one
   * that produced audio. Returns null when the chunker is drained or the
   * session was cancelled.
   *
   * Engines may legitimately produce an empty `AudioBuffer` for chunks
   * that have no synthesizable content — e.g. Kitten skips a chunk that
   * tokenizes to only framing tokens (which crashes its BERT expand op).
   * Treating that as "stream done" would cut playback off mid-document,
   * so we keep pulling until we have audio.
   */
  async fetchNextWithAudio(synthesizeChunk, stopSignal) {
    while (true) {
      if (this.loopEnded) {
        return null;
      }
      const chunk = await this.chunker.getNextChunk();
      if (!chunk || this.cancelled || this.loopEnded) {
        return null;
      }
      const synthStart = Date.now();
      this.lastSynthStart = {
        at: synthStart,
        chars: chunk.text.length
      };
      this.onSynthStart?.();
      const synth = synthesizeChunk(chunk.text);
      // If the stop signal wins the race the result still arrives later
      // and must be discarded; cancel() sets `cancelled` before resolving
      // the stop signal, so that late result always sees it.
      let settled = false;
      synth.then(result => {
        if (this.cancelled) {
          settled = true;
          this.discard(result);
        }
      }, () => {});
      const audio = await this.raceWithStop(synth, stopSignal);
      if (audio === null) {
        return null;
      }
      if (this.cancelled) {
        if (!settled) {
          this.discard(audio);
        }
        return null;
      }
      if (!this.hasAudio(audio)) {
        log.debug(`skipping no-audio chunk (${chunk.text.length} chars), pulling next`);
        this.discard(audio);
        continue;
      }
      const synthMs = Date.now() - synthStart;
      const ms = audioMs(audio);
      this.synthMsPerChar = synthMs / chunk.text.length;
      this.lastChunkChars = chunk.text.length;
      this.lastChunkSlow = ms > 0 && synthMs > SLOW_CHUNK * ms;
      this.chunker.setLastChunkSlow(this.lastChunkSlow);
      this.queuedMs += ms;
      return {
        chunk,
        audio
      };
    }
  }

  /**
   * Largest next chunk whose synthesis fits in the audio queued ahead of
   * it (the rest of the playing chunk plus chunks already synthesized) at
   * the last chunk's synthesis rate, and at least MIN_GROWTH times that
   * chunk, or the same size when that chunk ended mid-phrase: the phrase
   * is cut already, and a chunk that fits beats a long wait (#137); the same
   * after the first chunk, whose audio may be too short to cover twice its
   * size, and after the chunk cut at a clause to fit after it (#153). Null
   * before the first chunk is synthesized, or when nothing is queued (also
   * the case for audio without durations): the chunker's own ramp applies.
   */
  nextChunkCap() {
    const queued = Math.max(0, this.playingUntil - Date.now()) + this.queuedMs;
    if (this.synthMsPerChar === null || queued <= 0) {
      return null;
    }
    const growth = this.chunker.keepsSize ? 1 : MIN_GROWTH;
    return Math.floor(Math.max(queued / this.synthMsPerChar, growth * this.lastChunkChars));
  }
  emitProgress(chunk, chunkIndex) {
    if (!this.config.onChunkProgress) {
      return;
    }
    this.config.onChunkProgress({
      id: 0,
      chunkIndex,
      totalChunks: 0,
      chunkText: chunk.text,
      textRange: {
        start: chunk.startIndex,
        end: chunk.endIndex
      },
      progress: 0
    });
  }
}
//# sourceMappingURL=EngineStreamSession.js.map