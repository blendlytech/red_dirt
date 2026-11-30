import { defineConfig } from 'vitest/config';

export default defineConfig({
  base: './',
  resolve: {
    preserveSymlinks: true,
  },
  build: {
    outDir: 'dist',
    target: 'es2022',
    sourcemap: false,
  },
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
  },
});
