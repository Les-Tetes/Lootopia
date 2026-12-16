import { fileURLToPath } from 'node:url';

import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

import type { Plugin } from 'vite';

// The entry chunk is loaded on every screen. Keep heavy libraries (forms, zod, map) in lazy chunks:
// raise this budget only on purpose, in a reviewed change.
const ENTRY_CHUNK_BUDGET_KB = 400;

const entryChunkBudget: Plugin = {
  name: 'entry-chunk-budget',
  generateBundle(_options, bundle) {
    for (const output of Object.values(bundle)) {
      if (output.type !== 'chunk' || !output.isEntry) {
        continue;
      }
      const sizeKb = Buffer.byteLength(output.code) / 1000;
      if (sizeKb > ENTRY_CHUNK_BUDGET_KB) {
        throw new Error(
          `Entry chunk ${output.fileName} is ${sizeKb.toFixed(0)} kB, over its budget of ${String(ENTRY_CHUNK_BUDGET_KB)} kB.`,
        );
      }
    }
  },
};

export default defineConfig({
  plugins: [react(), tailwindcss(), entryChunkBudget],
  resolve: {
    // `@/` points to `src/`, as in the shadcn/ui components (components.json).
    alias: { '@': fileURLToPath(new URL('src', import.meta.url)) },
  },
  server: {
    port: 5173,
    proxy: {
      '/api': 'http://localhost:3000',
      '/health': 'http://localhost:3000',
    },
  },
});
