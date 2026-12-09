import { fileURLToPath } from 'node:url';
import { mergeConfig } from 'vite';
import workshopConfig from './vite.config.js';

export default mergeConfig(workshopConfig, {
  root: fileURLToPath(new URL('../4e-prof/', import.meta.url)),
  publicDir: fileURLToPath(new URL('./public/', import.meta.url)),
  base: './',
});
