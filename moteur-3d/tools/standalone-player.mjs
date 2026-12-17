import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { build } from 'vite';
import { basisWorker } from './basis-worker.mjs';

const playerId = 'virtual:standalone-player';
const licenseFile = 'third-party-licenses.md';

// glb.js explicitly supplies the decoder URLs. Drop Three's unused defaults
// before Vite embeds a second copy of the binaries and the legacy JS decoder.
const decoderDefaults = {
  name: 'studio3d:decoder-defaults',
  enforce: 'pre',
  async load(id) {
    if (!id.endsWith('/three/examples/jsm/libs/basis/basis_transcoder.js?url')) return;
    return `export default "${await basisWorker(id.split('?')[0])}";`;
  },
  transform(code, id) {
    if (!/\/three\/examples\/jsm\/loaders\/(DRACO|KTX2)Loader\.js$/.test(id)) return;
    return code.replace(
      /new URL\(\s*['"]\.\.\/libs\/(?:draco|basis)\/[^'"]+['"],\s*import\.meta\.url\s*\)\.toString\(\)/g,
      "''",
    );
  },
};

// The same production build runs on demand during development and when
// bundling the editor. Library mode inlines assets, including JS and WASM URLs.
export async function buildPlayer(root) {
  const [{ output }] = await build({
    root,
    configFile: false,
    envDir: false,
    publicDir: false,
    logLevel: 'warn',
    plugins: [decoderDefaults],
    build: {
      write: false,
      minify: true,
      cssCodeSplit: false,
      license: { fileName: licenseFile },
      lib: { entry: resolve(root, 'src/standalone.js'), name: 'StudioGame', formats: ['iife'], fileName: 'player' },
      rolldownOptions: { output: { codeSplitting: false } },
    },
  });
  const script = output.find((file) => file.type === 'chunk');
  const style = output.find((file) => file.fileName.endsWith('.css'));
  const notices = output.find((file) => file.fileName === licenseFile);
  if (!script || !style || !notices || output.length !== 3 || script.imports.length || script.dynamicImports.length) {
    throw new Error('The offline player must contain one script, one stylesheet, licenses and no external files.');
  }
  const decoderNotices = resolve(root, 'tools/decoder-licenses.txt');
  return {
    js: script.code,
    css: style.source,
    licenses: notices.source + '\n' + (await readFile(decoderNotices, 'utf8')),
    watchFiles: [...script.moduleIds.filter((id) => id.startsWith(resolve(root, 'src') + '/')), decoderNotices],
  };
}

export function standalonePlayer() {
  let root;
  return {
    name: 'studio3d:standalone-player',
    configResolved(config) {
      root = config.root;
    },
    resolveId(id) {
      if (id === playerId) return '\0' + playerId;
    },
    async load(id) {
      if (id !== '\0' + playerId) return;
      const { js, css, licenses, watchFiles } = await buildPlayer(root);
      for (const file of watchFiles) this.addWatchFile(file);
      return `export const js = ${JSON.stringify(js)};
              export const css = ${JSON.stringify(css)};
              export const licenses = ${JSON.stringify(licenses)};`;
    },
  };
}
