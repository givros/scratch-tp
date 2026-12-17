import { defineConfig } from 'vite';
import { standalonePlayer } from './tools/standalone-player.mjs';

export default defineConfig({
  plugins: [standalonePlayer()],
  build: {
    license: { fileName: 'third-party-licenses.md' },
  },
});
