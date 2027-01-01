"use strict";

/**
 * Phonon TTS Engine
 *
 * Gradium's Phonon (xn-ptts) runs entirely in native code: CPU on
 * Android (`libptts_ffi.so`), Core ML on iOS. Unlike the ONNX engines,
 * PCM never crosses into JS on the playback path: native synthesizes
 * into a buffer store and JS passes buffer ids to the player.
 *
 * - Request ids are issued natively (process-wide, monotonic). Stop and
 *   stream cancel call `cancelUpTo(max in-flight id)` synchronously.
 * - Every `synthesize()` / `synthesizeStream()` call captures a
 *   generation. A chunk result from an older generation is released,
 *   never played, even if it arrives after a newer call started.
 * - Every native synthesize and create races a watchdog. On timeout the
 *   engine is marked broken for the process (a hung native worker cannot
 *   be recovered without a restart) and reports `ERR_PHONON_TIMEOUT`.
 *   Once broken, release/destroy never wait for the native destroy: it is
 *   queued behind the hung job on the serial worker.
 *
 * Register it with `Speech.registerEngine(new PhononEngine())`, then check
 * `PhononEngine.getSupport()` (or `Speech.getEngineSupport(PHONON)`) first.
 */

import { isPhonemeInput, createMarkdownStreamBuffer } from '@pocketbuddy/react-native-speech';
import { neuralAudioPlayer, EngineStreamSession, TextChunker, assertFirstChunkMaxWords, findFirstClauseEnd, stripMarkdown, base64ToArrayBuffer, loadAssetAsText, createComponentLogger } from '@pocketbuddy/react-native-speech/engine-sdk';
import NativePhonon, { NOT_COMPILED_SUPPORT } from "./NativePhonon.js";
import { PHONON, PHONON_CONSTANTS, PHONON_LANGUAGES } from "./constants.js";
import { PhononError, PhononUnsupportedError, isNothingToSynthesize, nativeCodeOf, toPhononError } from "./errors.js";
import { buildVoices, parseVoicesJsonl } from "./voices.js";
const log = createComponentLogger('Phonon', 'Engine');
const {
  DEFAULT_MAX_CHUNK_SIZE,
  SAMPLE_RATE,
  DEFAULT_LANGUAGE,
  DEFAULT_COMPUTE_UNIT,
  WATCHDOG_MIN_MS,
  WATCHDOG_FACTOR,
  ESTIMATED_MS_PER_CHAR,
  CREATE_WATCHDOG_MS,
  CREATE_COMPILE_WATCHDOG_MS
} = PHONON_CONSTANTS;

/**
 * One synthesized chunk. The PCM stays native (`bufferId`); `pcm` is a
 * JS copy made only when the caller set `onAudioChunk`.
 */

/** Per-chunk timeline, also logged as a `[BENCH]` line. */

/** State shared by all chunks of one synthesize/stream call. */

/**
 * Set when a watchdog fires. Process-wide: a hung native worker outlives
 * any engine instance, so every instance refuses work until restart.
 */
let brokenError = null;
let signalBroken = () => {};
/** Resolves once `brokenError` is set. */
let brokenSignal = newBrokenSignal();
function newBrokenSignal() {
  return new Promise(resolve => {
    signalBroken = resolve;
  });
}
function markBroken(error) {
  brokenError = error;
  signalBroken();
}
function timeoutError(what, detail) {
  return new PhononError('ERR_PHONON_TIMEOUT', `Phonon ${what} timed out (${detail}); the engine is unavailable until the app restarts`);
}

/** Watchdog budget of a native create. */
export function phononCreateWatchdogMs(needsCompile) {
  return needsCompile ? CREATE_COMPILE_WATCHDOG_MS : CREATE_WATCHDOG_MS;
}

/** Support reasons that depend on the model on disk, so are never cached. */
const UNCACHED_REASONS = ['load-failed'];

/** Normalize 'en-US' / 'en_GB' / 'EN' to the base language code. */
export function normalizePhononLanguage(language) {
  return (language.split(/[-_]/)[0] ?? '').trim().toLowerCase();
}

/** Watchdog budget for one native synthesize of `text`. */
export function phononWatchdogMs(text) {
  return Math.max(WATCHDOG_MIN_MS, WATCHDOG_FACTOR * text.length * ESTIMATED_MS_PER_CHAR);
}

/** Decode native base64 little-endian float32 PCM. */
function decodePcm(base64) {
  if (!base64) {
    return new Float32Array(0);
  }
  const buffer = base64ToArrayBuffer(base64);
  return new Float32Array(buffer, 0, Math.floor(buffer.byteLength / 4));
}
function playConfig(sampleRate, options, volume) {
  const config = {
    sampleRate
  };
  if (options.ducking !== undefined) {
    config.ducking = options.ducking;
  }
  if (options.silentMode !== undefined) {
    config.silentMode = options.silentMode;
  }
  if (volume !== undefined) {
    config.volume = Math.max(0, Math.min(1, volume));
  }
  return config;
}
function errorSupport(detail) {
  return {
    ...NOT_COMPILED_SUPPORT,
    supported: false,
    reason: 'error',
    detail
  };
}
export class PhononEngine {
  name = PHONON;

  /** Last resolved support probe; rejections are never cached. */
  static supportCache = null;
  config = null;
  loadResult = null;
  handleId = 0;
  language = DEFAULT_LANGUAGE;
  catalog = [];
  isInitialized = false;
  /** initialize() calls not yet settled (queued or running) */
  pendingInits = 0;
  /**
   * initialize() and destroy() run one at a time, in call order, so a
   * concurrent re-initialization (EngineManager: destroy + initialize)
   * never overlaps a create in flight. Never rejects.
   */
  lifecycle = Promise.resolve();
  initError = null;

  // Cancellation and re-entry
  generation = 0;
  callSeq = 0;
  inflight = new Set();
  stopResolvers = new Set();
  activeRun = null;
  activeStreamSession = null;
  chunkProgressCallback = null;
  lastMetrics = null;
  metricsListeners = new Set();
  warnedSpeed = false;
  warnedPitch = false;

  /**
   * Cheap capability probe; never loads the Phonon library and never
   * throws. A resolved probe is cached for the process; a rejection
   * reports `reason: 'error'` and is retried on the next call.
   * `supported` is true only for `reason: 'ok'`.
   */
  static async getSupport() {
    const cached = PhononEngine.supportCache;
    if (cached) {
      return {
        ...cached
      };
    }
    try {
      const info = await NativePhonon.getSupport();
      if (!info || typeof info.supported !== 'boolean' || typeof info.reason !== 'string') {
        return errorSupport('malformed support info from native');
      }
      const normalized = {
        ...NOT_COMPILED_SUPPORT,
        ...info,
        supported: info.supported && info.reason === 'ok',
        detail: info.detail ?? ''
      };
      // Native drops a load-failed record when the model changes.
      if (!UNCACHED_REASONS.includes(normalized.reason)) {
        PhononEngine.supportCache = normalized;
      }
      return {
        ...normalized
      };
    } catch (e) {
      return errorSupport(e instanceof Error ? e.message : String(e));
    }
  }

  /** Drop the cached probe (e.g. after a load failure was recorded). */
  static clearSupportCache() {
    PhononEngine.supportCache = null;
  }

  /**
   * Clear the persisted capability record (native) and the cached probe.
   * Never throws; resolves false if native could not clear the record.
   */
  static async resetSupport() {
    PhononEngine.supportCache = null;
    try {
      return await NativePhonon.resetSupport();
    } catch (e) {
      log.warn('resetSupport failed:', e);
      return false;
    } finally {
      PhononEngine.supportCache = null;
    }
  }

  /**
   * iOS: true if the model bundle still has to be compiled for Core ML,
   * so a load will take seconds. Android: always false. Never throws.
   */
  static async needsCompile(modelPath) {
    try {
      return await NativePhonon.needsCompile(modelPath);
    } catch {
      return false;
    }
  }

  /** Native memory/thread/buffer diagnostics. Never throws. */
  static async getDiagnostics() {
    try {
      return await NativePhonon.getDiagnostics();
    } catch (e) {
      log.warn('getDiagnostics failed:', e);
      return null;
    }
  }

  /** `TTSEngineInterface.getSupport`, used by `Speech.getEngineSupport`. */
  getSupport() {
    return PhononEngine.getSupport();
  }

  /** `TTSEngineInterface.resetSupport`, used by `Speech.resetEngineSupport`. */
  resetSupport() {
    return PhononEngine.resetSupport();
  }
  setChunkProgressCallback(callback) {
    this.chunkProgressCallback = callback;
  }

  /** Never throws: a throwing listener must not abort playback. */
  emitChunkProgress(event) {
    if (!this.chunkProgressCallback) {
      return;
    }
    try {
      this.chunkProgressCallback(event);
    } catch (e) {
      log.warn('chunk progress callback threw; continuing:', e);
    }
  }

  /** Run a lifecycle step after every earlier initialize()/destroy(). */
  serialized(step) {
    const run = this.lifecycle.then(step);
    this.lifecycle = run.catch(() => {});
    return run;
  }

  /**
   * Initialize: support probe → (compile check) → native create.
   * Rejects `ERR_PHONON_UNSUPPORTED` without touching the native
   * library when the probe is negative. A call made while another
   * initialize() or destroy() runs waits for it; once initialized,
   * initialize() is a no-op until destroy()/release().
   */
  initialize(config) {
    this.pendingInits++;
    const run = this.serialized(() => this.initializeNow(config));
    // Registered first, so callers see isLoading=false once run settles.
    const settle = () => {
      this.pendingInits--;
    };
    run.then(settle, settle);
    return run;
  }
  get isLoading() {
    return this.pendingInits > 0;
  }
  async initializeNow(config) {
    if (this.isInitialized) {
      return;
    }
    if (brokenError) {
      throw brokenError;
    }
    this.initError = null;
    const initStart = Date.now();
    try {
      if (!config || !config.modelPath) {
        throw new Error('Phonon config with modelPath required');
      }
      const language = normalizePhononLanguage(config.language ?? DEFAULT_LANGUAGE);
      if (!PHONON_LANGUAGES.includes(language)) {
        throw new PhononError('ERR_PHONON_LANGUAGE', `Unsupported Phonon language '${config.language}'. Supported: ${PHONON_LANGUAGES.join(', ')}`);
      }
      const support = await PhononEngine.getSupport();
      if (!support.supported) {
        throw new PhononUnsupportedError(support.reason, support.detail);
      }
      const needsCompile = await PhononEngine.needsCompile(config.modelPath);
      if (needsCompile) {
        log.info('Model needs a Core ML compile; the first load is slow');
      }
      let result;
      try {
        result = await this.withWatchdog(NativePhonon.create(config.modelPath, {
          language,
          numThreads: config.numThreads ?? 0,
          computeUnit: config.computeUnit ?? DEFAULT_COMPUTE_UNIT,
          spinBudget: config.spinBudget ?? 0
        }), phononCreateWatchdogMs(needsCompile), budget => timeoutError('load', `${budget} ms`),
        // A handle created after the timeout is freed, never used.
        late => {
          NativePhonon.destroy(late.handleId).catch(() => {});
        });
      } catch (e) {
        const err = toPhononError(e);
        if (err.code === 'ERR_PHONON_UNSUPPORTED' || err.code === 'ERR_PHONON_LOAD') {
          // Native may have recorded a negative capability; re-probe.
          PhononEngine.clearSupportCache();
        }
        throw err;
      }
      this.handleId = result.handleId;
      this.loadResult = result;
      this.config = config;
      this.language = language;
      if (language !== 'none' && result.languages.length > 0 && !result.languages.includes(language)) {
        throw new PhononError('ERR_PHONON_LANGUAGE', `Model does not support language '${language}'. Supported: ${result.languages.join(', ')}`);
      }
      if (config.defaultVoice) {
        this.resolveVoice(config.defaultVoice);
      }
      if (config.voicesMetadataPath) {
        this.catalog = await this.loadCatalog(config.voicesMetadataPath);
      }
      this.isInitialized = true;
      log.info(`engine_init_ms=${Date.now() - initStart} load_ms=${result.loadMs} ` + `voices=${result.voices.length} threads=${result.numThreads} ` + `unit=${result.computeUnit} compiled=${result.compiled}`);
    } catch (error) {
      // Clean up partial initialization to allow retry.
      await this.teardown();
      this.initError = error instanceof Error ? error.message : 'Unknown error';
      if (error instanceof PhononUnsupportedError) {
        // Expected gating outcome: no console.error, so no LogBox in dev.
        log.info(`Initialization skipped: ${error.message}`);
      } else if (error instanceof PhononError && error.code === 'ERR_PHONON_LOAD') {
        log.warn('Initialization failed:', error);
      } else {
        log.error('Initialization failed:', error);
      }
      throw error;
    }
  }
  async isReady() {
    return this.isInitialized && this.handleId > 0 && brokenError === null;
  }

  /** Native load result of the current handle, or null. */
  getLoadInfo() {
    return this.loadResult ? {
      ...this.loadResult
    } : null;
  }

  /** Timeline of the last played chunk, or null. */
  getLastMetrics() {
    return this.lastMetrics ? {
      ...this.lastMetrics
    } : null;
  }

  /**
   * Call `listener` with the timeline of every chunk once its playback
   * ends. Returns the unsubscribe function.
   */
  onChunkMetrics(listener) {
    this.metricsListeners.add(listener);
    return () => {
      this.metricsListeners.delete(listener);
    };
  }
  getStatus() {
    return {
      isReady: this.isInitialized && brokenError === null,
      isLoading: this.isLoading,
      error: brokenError?.message ?? this.initError
    };
  }

  /**
   * Synthesize text and play it, chunk by chunk, synthesizing the next
   * chunk while the current one plays. Resolves when playback ends or
   * the call is superseded / stopped.
   */
  async synthesize(input, options) {
    this.assertUsable();
    assertFirstChunkMaxWords(options?.firstChunkMaxWords);
    if (isPhonemeInput(input)) {
      throw new Error('Phonon engine has no phoneme path; phoneme input requires ' + 'the Kokoro or Kitten engine.');
    }
    const text = input;
    if (!text || text.trim().length === 0) {
      throw new Error('Text cannot be empty');
    }
    const ctxBase = this.prepareCall(options);

    // Re-entry: cancel the previous call and wait for it to unwind
    // before starting, so two calls never interleave native requests.
    const ticket = ++this.callSeq;
    const unwound = this.unwind();
    // Captured after unwind's own generation bump: any later stop() or
    // newer call bumps it again and supersedes this one.
    const gen = this.generation;
    await unwound;
    if (ticket !== this.callSeq || gen !== this.generation) {
      return;
    }
    this.assertUsable();
    const ctx = {
      ...ctxBase,
      gen,
      wantPcm: !!options?.onAudioChunk,
      path: 'synth',
      ids: new Set()
    };
    const run = this.runSynthesis(text, options, ctx);
    this.activeRun = run;
    try {
      await run;
    } finally {
      if (this.activeRun === run) {
        this.activeRun = null;
      }
    }
  }
  synthesizeStream(options) {
    this.assertUsable();
    assertFirstChunkMaxWords(options?.firstChunkMaxWords);
    const ctxBase = this.prepareCall(options);

    // Re-entry: unwind() runs its synchronous part (generation bump,
    // native cancel, session cancel) now; the new session's first
    // native request waits until the previous call has unwound.
    ++this.callSeq;
    const previous = this.unwind();
    const ctx = {
      ...ctxBase,
      gen: this.generation,
      wantPcm: !!options?.onAudioChunk,
      path: 'stream',
      ids: new Set()
    };
    const maxChunkSize = this.config?.maxChunkSize ?? DEFAULT_MAX_CHUNK_SIZE;
    const stripMd = options?.stripMarkdown !== false;
    const mdBuffer = stripMd ? createMarkdownStreamBuffer({
      firstChunk: options?.firstChunk,
      firstChunkMaxWords: options?.firstChunkMaxWords
    }) : null;
    const playbackOptions = {
      ducking: options?.ducking,
      silentMode: options?.silentMode
    };
    const volume = options?.volume;
    const session = new EngineStreamSession({
      synthesizeChunk: async chunkText => {
        await previous;
        return this.synthesizeChunk(chunkText, ctx);
      },
      playAudio: chunk => this.playChunk(chunk, playbackOptions, volume, ctx),
      stopPlayback: () => neuralAudioPlayer.stop(),
      endUtterance: async () => {
        await neuralAudioPlayer.endUtterance?.(ctx);
      },
      hasAudio: chunk => chunk.bufferId > 0 && chunk.samples > 0,
      discard: chunk => this.releaseChunk(chunk),
      onCancel: () => this.cancelIds(ctx.ids),
      maxChunkSize,
      firstChunk: options?.firstChunk,
      firstChunkMaxWords: options?.firstChunkMaxWords,
      postProcess: options?.onAudioChunk ? chunk => this.observeChunk(chunk, options) : undefined,
      // Always bind: listeners may subscribe after the stream starts.
      onChunkProgress: event => this.emitChunkProgress(event)
    });
    this.activeStreamSession = session;
    const settle = () => {
      if (this.activeStreamSession === session) {
        this.activeStreamSession = null;
      }
    };
    return {
      append: chunkText => {
        if (mdBuffer) {
          const emit = mdBuffer.push(chunkText);
          if (emit) session.append(emit);
        } else {
          session.append(chunkText);
        }
      },
      finalize: async () => {
        if (mdBuffer) {
          const tail = mdBuffer.flush();
          if (tail) session.append(tail);
        }
        try {
          await session.finalize();
        } finally {
          settle();
        }
      },
      cancel: async () => {
        try {
          await session.cancel();
        } finally {
          settle();
        }
      }
    };
  }
  assertUsable() {
    if (brokenError) {
      throw brokenError;
    }
    if (!this.isInitialized || this.handleId <= 0) {
      throw new PhononError('ERR_PHONON_NOT_INITIALIZED', 'Phonon engine not initialized');
    }
  }

  /** Resolve voice/language for a call and warn about ignored options. */
  prepareCall(options) {
    if (options?.speed !== undefined && options.speed !== 1 && !this.warnedSpeed) {
      this.warnedSpeed = true;
      log.warn('speed is not supported by Phonon v0.4.0; ignored');
    }
    if (options?.pitch !== undefined && options.pitch !== 1 && !this.warnedPitch) {
      this.warnedPitch = true;
      log.warn('pitch is not supported by Phonon; ignored');
    }
    const voice = this.resolveVoice(options?.voiceId ?? this.config?.defaultVoice ?? '');
    const language = this.resolveLanguage(options?.language);
    return {
      voice,
      language
    };
  }

  /**
   * `''` lets native use upstream's default voice. Any other id must be
   * one of the model's voices (matched case-insensitively).
   */
  resolveVoice(voiceId) {
    if (!voiceId) {
      return '';
    }
    const voices = this.loadResult?.voices ?? [];
    if (voices.includes(voiceId)) {
      return voiceId;
    }
    const folded = voiceId.toLowerCase();
    const match = voices.find(v => v.toLowerCase() === folded);
    if (match) {
      return match;
    }
    throw new PhononError('ERR_PHONON_VOICE', voices.length > 0 ? `Unknown Phonon voice '${voiceId}'. Available: ${voices.join(', ')}` : `Unknown Phonon voice '${voiceId}': this model has no voices`);
  }
  resolveLanguage(requested) {
    if (!requested) {
      return this.language;
    }
    const language = normalizePhononLanguage(requested);
    if (language === 'none') {
      return language;
    }
    const supported = this.loadResult?.languages ?? [];
    if (!supported.includes(language)) {
      throw new PhononError('ERR_PHONON_LANGUAGE', `Unsupported Phonon language '${requested}'. Supported: ${[...supported, 'none'].join(', ')}`);
    }
    return language;
  }

  /**
   * Re-entry: cancel whatever this engine is doing and resolve once it
   * has unwound. The synchronous part (generation bump, native cancel,
   * session cancel) runs before this returns. Never rejects.
   */
  unwind() {
    const previousRun = this.activeRun;
    if (!previousRun && !this.activeStreamSession) {
      return Promise.resolve();
    }
    // stop() awaits the cancelled session's loop.
    const stopped = this.stop();
    return Promise.all([stopped, previousRun?.catch(() => {})]).then(() => {});
  }
  createStopSignal() {
    let resolver;
    const signal = new Promise(resolve => {
      resolver = () => resolve(null);
    });
    this.stopResolvers.add(resolver);
    return {
      signal,
      dispose: () => this.stopResolvers.delete(resolver)
    };
  }
  async runSynthesis(text, options, ctx) {
    const utteranceId = Date.now();
    const {
      signal: stopSignal,
      dispose
    } = this.createStopSignal();
    const cleanText = options?.stripMarkdown === false ? text : stripMarkdown(text);
    const maxChunkSize = this.config?.maxChunkSize ?? DEFAULT_MAX_CHUNK_SIZE;
    const chunks = TextChunker.chunkBySentences(cleanText, maxChunkSize);
    if (options?.firstChunk === 'clause') {
      splitFirstClause(chunks, options.firstChunkMaxWords);
    }
    log.debug(`Split into ${chunks.length} chunks`);
    const playbackOptions = {
      ducking: options?.ducking,
      silentMode: options?.silentMode
    };
    const stale = () => ctx.gen !== this.generation;

    // Prefetched next chunk; released if the loop ends before using it.
    let next = null;
    try {
      for (let chunkIndex = 0; chunkIndex < chunks.length; chunkIndex++) {
        if (stale()) {
          return;
        }
        const chunk = chunks[chunkIndex];
        const pending = next ?? this.synthesizeChunk(chunk.text, ctx);
        next = null;
        const audio = await raceWithStop(pending, stopSignal);
        if (audio === null) {
          // Stop won; synthesizeChunk releases the stale result itself.
          return;
        }
        if (stale()) {
          this.releaseChunk(audio);
          return;
        }
        if (audio.bufferId <= 0 || audio.samples <= 0) {
          log.debug(`chunk ${chunkIndex} produced no audio; skipping`);
          continue;
        }
        const nextChunk = chunks[chunkIndex + 1];
        if (nextChunk) {
          next = this.synthesizeChunk(nextChunk.text, ctx);
          // Observed when awaited; avoids an unhandled rejection on early exit.
          next.catch(() => {});
        }
        if (options?.onAudioChunk) {
          this.observeChunk(audio, options);
        }
        this.emitChunkProgress({
          id: utteranceId,
          chunkIndex,
          totalChunks: chunks.length,
          chunkText: chunk.text,
          textRange: {
            start: chunk.startIndex,
            end: chunk.endIndex
          },
          progress: Math.round(chunkIndex / chunks.length * 100)
        });
        // The callbacks above may have called stop().
        if (stale()) {
          this.releaseChunk(audio);
          return;
        }
        await raceWithStop(this.playChunk(audio, playbackOptions, options?.volume, ctx), stopSignal);
      }
    } finally {
      dispose();
      // Optional: cores before 2.11 have no endUtterance.
      neuralAudioPlayer.endUtterance?.(ctx).catch(() => {});
      if (next) {
        next.then(c => this.releaseChunk(c), () => {});
      }
    }
  }

  /**
   * Synthesize one chunk natively. Never rejects for a stale generation:
   * a late or failed result of a superseded call is released and comes
   * back empty.
   */
  async synthesizeChunk(text, ctx) {
    const empty = (requestId = 0) => ({
      requestId,
      bufferId: 0,
      samples: 0,
      sampleRate: this.loadResult?.sampleRate || SAMPLE_RATE,
      durationSec: 0,
      result: null,
      chars: text.length
    });
    const stale = () => ctx.gen !== this.generation;
    if (stale()) {
      return empty();
    }
    if (brokenError) {
      throw brokenError;
    }
    const requestId = NativePhonon.allocRequestId();
    if (requestId <= 0) {
      throw new PhononUnsupportedError('not-compiled', 'phononAllocRequestId returned no id');
    }
    this.inflight.add(requestId);
    ctx.ids.add(requestId);
    let res;
    try {
      res = await this.withWatchdog(NativePhonon.synthesize(this.handleId, requestId, text, ctx.voice, ctx.language), phononWatchdogMs(text), budget => {
        NativePhonon.cancelUpTo(requestId);
        return timeoutError('synthesis', `request ${requestId}, ${text.length} chars, ${budget} ms`);
      }, late => {
        if (late.bufferId > 0) {
          NativePhonon.releaseBuffer(late.bufferId);
        }
      });
    } catch (e) {
      if (stale()) {
        // Cancelled or released underneath (typically INVALID_HANDLE).
        log.debug(`ignoring error of stale request ${requestId}: ${nativeCodeOf(e) ?? e}`);
        return empty(requestId);
      }
      if (isNothingToSynthesize(e)) {
        log.debug(`nothing to synthesize in ${JSON.stringify(text)}; skipping`);
        return empty(requestId);
      }
      throw toPhononError(e);
    } finally {
      this.inflight.delete(requestId);
      ctx.ids.delete(requestId);
    }
    if (res.cancelled || stale() || res.bufferId <= 0 || res.samples <= 0) {
      if (res.bufferId > 0) {
        NativePhonon.releaseBuffer(res.bufferId);
      }
      return empty(requestId);
    }
    const sampleRate = res.sampleRate || this.loadResult?.sampleRate || SAMPLE_RATE;
    const chunk = {
      requestId,
      bufferId: res.bufferId,
      samples: res.samples,
      sampleRate,
      durationSec: res.samples / sampleRate,
      result: res,
      chars: text.length
    };
    if (ctx.wantPcm) {
      try {
        chunk.pcm = decodePcm(await NativePhonon.copyBuffer(res.bufferId));
      } catch (e) {
        if (!stale()) {
          NativePhonon.releaseBuffer(res.bufferId);
          throw toPhononError(e);
        }
      }
      if (stale()) {
        NativePhonon.releaseBuffer(res.bufferId);
        return empty(requestId);
      }
    }
    return chunk;
  }

  /**
   * Race a native call against the watchdog. On timeout `onTimeout`
   * builds the error (and cancels what it can), the engine is marked
   * broken for the process, and a late result goes to `onLate`.
   */
  withWatchdog(promise, budget, onTimeout, onLate) {
    return new Promise((resolve, reject) => {
      let timedOut = false;
      const timer = setTimeout(() => {
        timedOut = true;
        const error = onTimeout(budget);
        markBroken(error);
        log.error(error.message);
        reject(error);
      }, budget);
      promise.then(res => {
        if (timedOut) {
          onLate(res);
          return;
        }
        clearTimeout(timer);
        resolve(res);
      }, err => {
        if (timedOut) {
          return;
        }
        clearTimeout(timer);
        reject(err);
      });
    });
  }

  /** Play a chunk via the shared player (consumes the native buffer). */
  async playChunk(chunk, playbackOptions, volume, ctx) {
    const playStartTs = Date.now();
    try {
      const config = playConfig(chunk.sampleRate, playbackOptions, volume);
      // ctx is this call's utterance token: a pause between chunks holds the next.
      await neuralAudioPlayer.playNative(() => NativePhonon.playBuffer(chunk.bufferId, config), ctx);
    } finally {
      this.recordMetrics(chunk, ctx.path, playStartTs, Date.now());
    }
  }

  /**
   * Hand the JS copy to `onAudioChunk`, right before playback and after
   * volume, so it matches what the speaker plays. Only played chunks are
   * observed.
   */
  observeChunk(chunk, options) {
    if (!chunk.pcm || !options.onAudioChunk) {
      return;
    }
    const samples = chunk.pcm;
    const volume = options.volume;
    if (volume !== undefined && volume !== 1.0) {
      const v = Math.max(0, Math.min(1, volume));
      for (let i = 0; i < samples.length; i++) {
        const s = samples[i];
        if (s !== undefined) {
          samples[i] = Math.max(-1, Math.min(1, s * v));
        }
      }
    }
    const buffer = {
      samples,
      sampleRate: chunk.sampleRate,
      channels: 1,
      duration: chunk.durationSec
    };
    try {
      options.onAudioChunk(buffer);
    } catch (e) {
      log.warn('onAudioChunk threw; continuing synthesis:', e);
    }
  }
  recordMetrics(chunk, path, playStartTs, playEndTs) {
    const res = chunk.result;
    const metrics = {
      event: 'PHONON_CHUNK',
      path,
      requestId: chunk.requestId,
      chars: chunk.chars,
      samples: chunk.samples,
      audioSec: chunk.durationSec,
      ttfaMs: res?.ttfaMs ?? 0,
      totalMs: res?.totalMs ?? 0,
      queuedMs: res?.queuedMs ?? 0,
      startedAtMs: res?.startedAtMs ?? 0,
      finishedAtMs: res?.finishedAtMs ?? 0,
      playStartTs,
      playEndTs,
      voiceChanged: res?.voiceChanged ?? false
    };
    this.lastMetrics = metrics;
    log.info(`[BENCH] ${JSON.stringify(metrics)}`);
    for (const listener of this.metricsListeners) {
      try {
        listener({
          ...metrics
        });
      } catch (e) {
        log.warn('chunk metrics listener threw; continuing:', e);
      }
    }
  }
  releaseChunk(chunk) {
    if (chunk.bufferId > 0) {
      NativePhonon.releaseBuffer(chunk.bufferId);
    }
  }

  /** Synchronously cancel every in-flight native request of `ids`. */
  cancelIds(ids) {
    let max = 0;
    for (const id of ids) {
      if (id > max) {
        max = id;
      }
    }
    if (max > 0) {
      NativePhonon.cancelUpTo(max);
    }
  }
  async getAvailableVoices(language) {
    return this.getVoicesWithMetadata(language).map(v => v.id);
  }

  /**
   * Voices of the loaded model, with display metadata from
   * `voicesMetadataPath` when given. Voices added to the model folder
   * after `initialize()` appear only after re-initializing.
   */
  getVoicesWithMetadata(language) {
    if (!this.isInitialized || !this.loadResult) {
      throw new PhononError('ERR_PHONON_NOT_INITIALIZED', 'Phonon engine not initialized');
    }
    const voices = buildVoices(this.loadResult.voices, this.catalog, this.language === 'none' ? undefined : this.language);
    if (!language) {
      return voices;
    }
    const wanted = normalizePhononLanguage(language);
    return voices.filter(v => !v.language || normalizePhononLanguage(v.language) === wanted);
  }
  async loadCatalog(path) {
    const url = path.startsWith('/') ? `file://${path}` : path;
    try {
      return parseVoicesJsonl(await loadAssetAsText(url));
    } catch (e) {
      log.warn('Failed to load voices metadata; using voice ids:', e);
      return [];
    }
  }

  /**
   * Stop playback and abort synthesis. The synchronous part (generation
   * bump, native cancel, stop signal, session cancel) runs before the
   * first await, so callers that do not await still stop immediately.
   * Never rejects.
   */
  async stop() {
    this.generation++;
    this.cancelIds(this.inflight);
    for (const resolve of this.stopResolvers) {
      resolve();
    }
    this.stopResolvers.clear();
    const session = this.activeStreamSession;
    this.activeStreamSession = null;
    neuralAudioPlayer.stop().catch(() => {});
    if (session) {
      await session.cancel().catch(() => {});
    }
  }

  /**
   * Release the native handle; the engine can be initialized again.
   * In-flight requests are cancelled; their late results are released.
   */
  async release() {
    if (!this.isInitialized && !this.isLoading) {
      log.debug('Engine already released, skipping');
      return {
        success: true,
        partialRelease: false,
        errors: []
      };
    }
    if (this.isLoading) {
      log.warn('Cannot release while engine is loading');
      return {
        success: false,
        partialRelease: false,
        errors: [{
          component: 'engine',
          error: new Error('Cannot release while loading')
        }]
      };
    }
    log.info('Releasing engine resources...');
    const errors = [];
    await this.stop();
    await this.activeRun?.catch(() => {});
    const handleId = this.handleId;
    this.resetState();
    try {
      await this.destroyHandle(handleId);
    } catch (e) {
      const err = toPhononError(e);
      if (err.code !== 'ERR_PHONON_NOT_INITIALIZED') {
        log.warn('Failed to destroy native handle:', e);
        errors.push({
          component: 'handle',
          error: err
        });
      }
    }
    return {
      success: errors.length === 0,
      partialRelease: errors.length > 0,
      errors
    };
  }

  /**
   * Tear down. Waits for a running initialize() first (see `lifecycle`),
   * so its handle is destroyed rather than left live and replaced.
   */
  destroy() {
    return this.serialized(() => this.teardown());
  }
  async teardown() {
    await this.stop();
    await this.activeRun?.catch(() => {});
    const handleId = this.handleId;
    this.resetState();
    if (handleId > 0) {
      try {
        await this.destroyHandle(handleId);
      } catch (e) {
        log.debug('destroy: native handle already gone:', e);
      }
    }
  }

  /**
   * Once broken, native destroy queues behind the hung job and never
   * settles, so it is fired and not awaited (also if the watchdog fires
   * mid-wait).
   */
  async destroyHandle(handleId) {
    const destroyed = NativePhonon.destroy(handleId).then(() => false);
    if (brokenError) {
      destroyed.catch(() => {});
      return;
    }
    const broken = await Promise.race([destroyed, brokenSignal.then(() => true)]);
    if (broken) {
      destroyed.catch(() => {});
      log.warn(`not waiting for destroy of handle ${handleId}: engine broken`);
    }
  }
  resetState() {
    this.isInitialized = false;
    this.handleId = 0;
    this.loadResult = null;
    this.config = null;
    this.catalog = [];
    this.language = DEFAULT_LANGUAGE;
    this.initError = null;
  }
}
function raceWithStop(promise, stopSignal) {
  return Promise.race([promise, stopSignal]);
}

/**
 * `firstChunk: 'clause'` for the non-stream path: split the first chunk
 * at its first clause boundary so audio starts sooner.
 */
function splitFirstClause(chunks, maxWords) {
  const first = chunks[0];
  if (!first) {
    return;
  }
  const end = findFirstClauseEnd(first.text, maxWords);
  if (end <= 0 || first.text.slice(end).trim().length === 0) {
    return;
  }
  const head = first.text.slice(0, end);
  const tail = first.text.slice(end);
  chunks.splice(0, 1, {
    text: head,
    startIndex: first.startIndex,
    endIndex: first.startIndex + head.length
  }, {
    text: tail,
    startIndex: first.startIndex + head.length,
    endIndex: first.endIndex
  });
}

/** @internal Test-only: clear the process-wide broken flag. */
export function __resetPhononBrokenStateForTests() {
  brokenError = null;
  brokenSignal = newBrokenSignal();
}
//# sourceMappingURL=PhononEngine.js.map