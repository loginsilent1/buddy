/**
 * TTS Engine Manager
 *
 * Manages multiple TTS engines and provides a unified interface
 */
import type { EngineId, TTSEngineInterface, EngineStatus } from '../types';
type AnyEngine = TTSEngineInterface<unknown>;
declare class TTSEngineManager {
    private engines;
    private defaultEngine;
    private initialized;
    /**
     * Register a TTS engine
     */
    registerEngine<TConfig>(engine: TTSEngineInterface<TConfig>): void;
    /**
     * Get an engine by name
     */
    getEngine(name: EngineId): AnyEngine;
    /**
     * Check if engine is registered
     */
    hasEngine(name: EngineId): boolean;
    /**
     * Get all registered engines
     */
    getAvailableEngines(): EngineId[];
    /**
     * Set default engine
     */
    setDefaultEngine(name: EngineId): void;
    /**
     * Get default engine
     */
    getDefaultEngine(): EngineId;
    /**
     * Initialize an engine (lazy initialization)
     */
    initializeEngine<TConfig>(name: EngineId, config?: TConfig): Promise<void>;
    /**
     * Force re-initialization of an engine with new config
     * Destroys existing engine state and re-initializes
     */
    reinitializeEngine<TConfig>(name: EngineId, config?: TConfig): Promise<void>;
    /**
     * Check if engine is initialized
     */
    isEngineInitialized(name: EngineId): boolean;
    /**
     * Get engine status
     */
    getEngineStatus(name: EngineId): Promise<EngineStatus>;
    /**
     * Destroy all engines
     */
    destroyAll(): Promise<void>;
}
export declare const engineManager: TTSEngineManager;
export {};
//# sourceMappingURL=EngineManager.d.ts.map