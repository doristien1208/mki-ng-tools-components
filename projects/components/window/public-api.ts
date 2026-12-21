/*
 * Public API of the window entry point.
 */

// Framework-free core: state, geometry and strategies.
export * from './src/core/types';
export * from './src/core/geometry';
export * from './src/core/placement';
export * from './src/core/eviction';
export * from './src/core/window-store';

// Angular layer.
export * from './src/config';
export * from './src/providers';
export * from './src/window-ref';
export * from './src/window-manager';
export * from './src/drag-handle';
export * from './src/window-frame';
export * from './src/window-dock';
export * from './src/window-host';
