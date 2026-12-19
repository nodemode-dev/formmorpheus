import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: {
    alias: [
      { find: '@src', replacement: fileURLToPath(new URL('./src', import.meta.url)) },
      { find: /^@formai\/vector(?=\/|$)/, replacement: fileURLToPath(new URL('./vendor/formvector', import.meta.url)) },
    ],
  },
  test: {
    include: ['tests/unit/**/*.test.ts'],
    environment: 'happy-dom',
    restoreMocks: true,
    testTimeout: 20000,
  },
});
