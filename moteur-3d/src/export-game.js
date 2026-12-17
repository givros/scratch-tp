import { packFile } from './files.js';
import { allScenes } from './levels.js';
import { walkBlocks } from './player.js';

// Only include resources the game can use, never tutorial progress or the
// rest of the library. A computed sound selector can reference any clip.
export function gameFile(project, assets) {
  const snapshot = { ...project };
  delete snapshot.tutorial;
  const used = new Set();
  const firstSound = project.assets?.find((asset) => asset.type === 'audio');
  let dynamicSound = false;
  for (const [index, level] of allScenes(project).entries()) {
    if (!level.objects.length) {
      if (!project.levels) throw new Error('Ajoute un objet à la scène avant d’exporter ton jeu.');
      throw new Error(
        'Le niveau ' +
          (index + 1) +
          ' est vide. Choisis-le dans « Atelier » puis « Niveaux » et ajoute un objet dans « Scène ».',
      );
    }
    for (const object of level.objects) {
      if (object.kind === 'glb') used.add(object.assetId);
      if (!firstSound || dynamicSound) continue;
      if (object.graph?.nodes.some((node) => ['playAudio', 'loopMusic'].includes(node.type))) dynamicSound = true;
      for (const top of object.script?.blocks?.blocks ?? []) {
        for (const block of walkBlocks(top)) {
          if (!['studio_playAudio', 'studio_loopMusic'].includes(block.type)) continue;
          const input = block.inputs?.sound;
          const value = input?.block ?? input?.shadow;
          if (value && value.type !== 'studio_soundMenu') dynamicSound = true;
          const id = value?.fields?.value ?? '0';
          used.add(id === '0' ? firstSound.id : id);
        }
      }
    }
  }
  if (project.assets)
    snapshot.assets = project.assets.filter((asset) => used.has(asset.id) || (dynamicSound && asset.type === 'audio'));
  return packFile(snapshot, assets);
}

function htmlText(value) {
  return value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
}

function encode(bytes) {
  if (bytes.toBase64) return bytes.toBase64();
  let binary = '';
  for (let i = 0; i < bytes.length; i += 8192) binary += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return btoa(binary);
}

// Keep binary data out of executable script and below browser string limits.
// Each chunk decodes independently so a large model never needs one huge string.
export async function gameDocument(file, title, { js, css, licenses }, onProgress) {
  const parts = [
    '<!doctype html><html lang="fr"><head><meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width, initial-scale=1">',
    "<meta http-equiv=\"Content-Security-Policy\" content=\"default-src 'none'; script-src 'unsafe-inline' 'wasm-unsafe-eval' blob:; style-src 'unsafe-inline'; worker-src blob:; connect-src data: blob:; img-src data: blob:; media-src data: blob:\">",
    '<link rel="icon" href="data:,"><title>',
    htmlText(title),
    '</title>',
    '<style>',
    css.replace(/<\/style/gi, '<\\/style'),
    '</style></head><body>',
    '<noscript>Active JavaScript dans ton navigateur pour jouer.</noscript>',
    '<div id="loading" role="status">Chargement du jeu…</div>',
    '<template id="licenses">',
    htmlText(licenses),
    '</template>',
  ];
  const chunkSize = 384 * 1024;
  for (let start = 0; start < file.size; start += chunkSize) {
    const bytes = new Uint8Array(await file.slice(start, start + chunkSize).arrayBuffer());
    parts.push('<script type="application/octet-stream">', encode(bytes), '</script>\n');
    onProgress?.(15 + Math.floor((80 * (start + bytes.length)) / file.size));
  }
  parts.push('<script>', js.replace(/<\/script/gi, '<\\/script'), '</script></body></html>');
  const html = new Blob(parts, { type: 'text/html;charset=utf-8' });
  onProgress?.(100);
  return html;
}

export async function exportGame(project, assets, { onProgress } = {}) {
  const title = project.title;
  const file = gameFile(project, assets);
  onProgress?.(5);
  const player = await import('virtual:standalone-player').catch(() => {
    throw new Error(
      'Impossible de charger le lecteur. Enregistre ton projet, vérifie ta connexion et recharge la page.',
    );
  });
  onProgress?.(15);
  return gameDocument(file, title, player, onProgress);
}
