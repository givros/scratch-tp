import { createEditor } from '../4e/src/editor.js';
import { lessons } from '../4e/src/lessons.js';
import { verifyStage } from '../4e/src/verification.js';
import { correctionWorkspace } from './programs.js';

const explanations = {
  1: 'La boucle contient les trois changements de couleur. L’attente placée après chaque changement détermine combien de temps le feu garde cette couleur.',
  2: 'Une condition vérifie les deux feux de l’axe opposé avant chaque passage au vert. Les feux d’un même axe changent ensemble avant l’attente suivante.',
  3: 'Le programme vérifie l’appel après la seconde où tous les feux sont rouges. Quand une traversée commence, le minuteur descend de 7 à 0, puis les feux 3 et 4 reprennent le cycle.',
  4: 'Le premier appel en attente décide quel passage s’ouvre. Après la traversée et la pause au rouge, le programme consulte à nouveau les appels avant de rendre le passage aux voitures.',
};

const viewer = document.getElementById('scratch');
const heading = document.getElementById('stage-title');
const explanation = document.getElementById('explanation');
const navigation = document.getElementById('program-navigation');
const score = document.getElementById('score');
const results = document.getElementById('results');
const download = document.getElementById('download');
const errorText = document.getElementById('program-error');
const tabs = [...document.querySelectorAll('[data-stage]')];

let editor;
let stage;

function showCorrection(nextStage) {
  if (nextStage === stage) return;
  stage = nextStage;
  for (const tab of tabs) {
    if (Number(tab.dataset.stage) === stage) tab.setAttribute('aria-current', 'step');
    else tab.removeAttribute('aria-current');
  }

  heading.textContent = `Étape ${stage} · ${lessons[stage].title}`;
  explanation.textContent = explanations[stage];
  navigation.hidden = stage === 1;
  errorText.hidden = true;
  download.disabled = true;
  score.textContent = '';
  results.replaceChildren();
  editor?.dispose();
  editor = null;

  try {
    editor = createEditor(viewer, { stage, readOnly: true });
    editor.load(correctionWorkspace(stage));
    editor.fit();
    const verification = verifyStage(stage, editor.getProgram());
    score.textContent = `${verification.passed} sur ${verification.results.length}`;
    results.replaceChildren(...verification.results.map(result => {
      const item = document.createElement('li');
      const label = document.createElement('strong');
      const detail = document.createElement('p');
      label.textContent = result.name;
      detail.textContent = result.passed ? result.detail : result.observation ?? verification.interruption?.observation ?? 'Critère à vérifier.';
      item.append(label, detail);
      return item;
    }));
    download.disabled = verification.passed !== verification.results.length || Boolean(verification.interruption);
  } catch (error) {
    errorText.hidden = false;
    console.error(error);
  }
}

for (const tab of tabs) {
  tab.addEventListener('click', () => showCorrection(Number(tab.dataset.stage)));
}

download.addEventListener('click', () => {
  const contents = JSON.stringify({
    format: 'intersection-scratch-lab',
    version: 2,
    stage,
    workspace: editor.save(),
  }, null, 2);
  const url = URL.createObjectURL(new Blob([contents], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = `carrefour-corrige-etape-${stage}.json`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
});

showCorrection(1);
