import './export-panel.css';
import { exportGame } from './export-game.js';

const $ = (id) => document.getElementById(id);

function gameFilename(title) {
  const name = title
    .normalize()
    .replace(/\.html?$/i, '')
    .replace(/[^\p{L}\p{N}\p{M}’',_-]+/gu, ' ')
    .trim();
  if (!/[\p{L}\p{N}]/u.test(name)) return 'Mon jeu.html';
  return (/^(con|prn|aux|nul|com\d|lpt\d)$/i.test(name) ? '_' : '') + name + '.html';
}

export function setupExport({ project, assets, pause, notify }) {
  const panel = $('export-panel');
  const download = $('export-download');
  const progress = $('export-progress');
  const error = $('export-error');
  let session;

  function setBusy(busy) {
    download.disabled = busy;
    progress.hidden = !busy;
    progress.value = 0;
    $('export-status').hidden = !busy;
    if (busy) progress.focus();
  }

  $('export-game').onclick = () => {
    pause();
    session = Symbol();
    $('export-name').textContent = gameFilename(project().title);
    error.textContent = '';
    setBusy(false);
    panel.showModal();
  };
  $('export-close').onclick = () => panel.close();
  download.onclick = async () => {
    // Closing or reopening the dialog cancels the previous download.
    const current = session;
    const active = () => panel.open && session === current;
    error.textContent = '';
    setBusy(true);
    try {
      const file = await exportGame(project(), assets(), {
        onProgress(percent) {
          if (!active()) throw new DOMException('Export annulé', 'AbortError');
          progress.value = percent;
        },
      });
      if (!active()) return;
      const link = document.createElement('a');
      link.download = $('export-name').textContent;
      link.href = URL.createObjectURL(file);
      setTimeout(() => URL.revokeObjectURL(link.href), 10000);
      link.click();
      panel.close();
      notify('Téléchargement de « ' + link.download + ' » lancé.');
    } catch (reason) {
      if (!active()) return;
      setBusy(false);
      error.textContent = reason.message || 'Impossible de préparer le jeu. Réessaie dans un instant.';
      download.focus();
    }
  };
}
