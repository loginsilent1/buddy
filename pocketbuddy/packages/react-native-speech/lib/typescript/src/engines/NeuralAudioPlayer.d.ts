/**
 * Neural Audio Player
 *
 * Handles playback of PCM audio data from neural TTS engines
 * Provides a unified interface for playing synthesized audio
 */
import type { AudioPlayerEventProps } from '../NativeAudioPlayer';
import type { AudioBuffer } from '../types';
export interface PlaybackOptions {
    /**
     * If `true`, audio from other apps will be temporarily lowered (ducked) while speech is active.
     * @default false
     */
    ducking?: boolean;
    /**
     * Determines how speech audio interacts with the device's silent (ringer) switch.
     * @platform iOS
     *
     * - `obey`: (Default) Does not change the app's audio session. Speech follows the system default.
     * - `respect`: Speech will be silenced by the ringer switch. Use for non-critical audio.
     * - `ignore`: Speech will play even if the ringer is off. Use for critical audio when ducking is not desired.
     */
    silentMode?: 'obey' | 'respect' | 'ignore';
}
/**
 * Neural Audio Player class
 * Manages playback of neural TTS audio
 */
export declare class NeuralAudioPlayer {
    private isCurrentlyPlaying;
    private playGen;
    /**
     * A playback ran since the last native stop. Native can hold a pause between
     * chunks (iOS: the headphones went away), so stop() reaches native until then;
     * native ignores a stop with nothing to stop.
     */
    private nativeMayHold;
    /** The utterance whose held chunk keeps Android's audio focus until a native stop. */
    private focusOwner;
    /** The utterance whose chunks are playing, until it ends or stops. */
    private openUtterance;
    /** A pause between two chunks: the next chunk waits on it (#134). */
    private gapPause;
    private readonly gapListeners;
    /** The playback in flight is still waiting on a gap pause, not started. */
    private awaitingStart;
    /** Id of the last chunk native started, for the gap pause events. */
    private lastChunkId;
    private trackingIds;
    /**
     * Play an audio buffer
     * @param audioBuffer - Audio buffer from neural TTS engine
     * @param options - Playback options
     * @param utterance - Token of the utterance this chunk belongs to: keep
     *   audio focus when the chunk ends, for the next one (Android). The
     *   caller then calls `endUtterance(utterance)` when the utterance ends.
     */
    play(audioBuffer: AudioBuffer, options?: PlaybackOptions, utterance?: object): Promise<void>;
    /**
     * Track a playback that the caller starts natively (e.g. an engine
     * add-on playing through the native PCM sink), so `stop()` and
     * `pause()` reach native while it is pending.
     * @param start - Starts playback; resolves when it finishes or is stopped
     * @param utterance - Token of the utterance this chunk belongs to, so a
     *   pause between its chunks holds the next one; the caller then calls
     *   `endUtterance(utterance)` when the utterance ends.
     */
    playNative(start: () => Promise<void>, utterance?: object): Promise<void>;
    /**
     * Stop current playback
     */
    stop(): Promise<void>;
    /**
     * End of an utterance played with its token: release the audio focus it
     * kept, unless a newer utterance has played since (it then owns it) or a
     * playback is in flight.
     */
    endUtterance(utterance: object): Promise<void>;
    /**
     * Start of a new utterance or stream: end a pause native still holds from
     * the previous one (it then reports onStopped). A playback in flight is left
     * to the engine, which replaces it.
     */
    endHeldPause(): Promise<void>;
    /**
     * Pause current playback. Between two chunks of an utterance, the next
     * chunk is held until `resume()` (or dropped by `stop()`).
     */
    pause(): Promise<boolean>;
    /**
     * Resume paused playback
     */
    resume(): Promise<boolean>;
    /** onPause for a pause between chunks, which native never sees. */
    onGapPause(listener: (e: AudioPlayerEventProps) => void): {
        remove: () => void;
    };
    /** onResume for the end of a pause between chunks. */
    onGapResume(listener: (e: AudioPlayerEventProps) => void): {
        remove: () => void;
    };
    /** onStopped for a pause between chunks that ends without resume(). */
    onGapStopped(listener: (e: AudioPlayerEventProps) => void): {
        remove: () => void;
    };
    /** Ends a pause between chunks without playing what it held. */
    private endGapPause;
    private emitGap;
    private trackChunkIds;
    /**
     * Check if audio is currently playing
     */
    isSpeaking(): Promise<boolean>;
    /**
     * Get event emitters for playback events
     */
    get events(): {
        onStart: import("react-native/Libraries/Types/CodegenTypesNamespace").EventEmitter<AudioPlayerEventProps>;
        onFinish: import("react-native/Libraries/Types/CodegenTypesNamespace").EventEmitter<AudioPlayerEventProps>;
        onError: import("react-native/Libraries/Types/CodegenTypesNamespace").EventEmitter<AudioPlayerEventProps>;
        onProgress: import("react-native/Libraries/Types/CodegenTypesNamespace").EventEmitter<import("..").ProgressEventProps>;
        onPause: import("react-native/Libraries/Types/CodegenTypesNamespace").EventEmitter<AudioPlayerEventProps>;
        onResume: import("react-native/Libraries/Types/CodegenTypesNamespace").EventEmitter<AudioPlayerEventProps>;
        onStopped: import("react-native/Libraries/Types/CodegenTypesNamespace").EventEmitter<AudioPlayerEventProps>;
    };
}
export declare const neuralAudioPlayer: NeuralAudioPlayer;
//# sourceMappingURL=NeuralAudioPlayer.d.ts.map