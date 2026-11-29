/**
 * @prompt-studio/storage - Storage layer for Prompt Studio
 */
export * from './types.js';
export * from './json-adapter.js';
// Factory functions
import { JSONStorageRepository } from './json-adapter.js';
export function createStorageRepository(config) {
    if (config.type !== 'json') {
        throw new Error(`${config.type} adapter not available. Use type: "json" instead.`);
    }
    return new JSONStorageRepository(config);
}
/**
 * Create a JSON file storage repository
 */
export function createJSONRepository(path) {
    return new JSONStorageRepository({ type: 'json', path });
}
//# sourceMappingURL=index.js.map