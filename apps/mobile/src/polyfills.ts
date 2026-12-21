// Runtime gaps between Hermes and the shared packages.
import 'react-native-url-polyfill/auto';

if (typeof globalThis.structuredClone !== 'function') {
  // The store only clones plain JSON state.
  globalThis.structuredClone = (<T>(value: T): T =>
    JSON.parse(JSON.stringify(value)) as T) as typeof structuredClone;
}
