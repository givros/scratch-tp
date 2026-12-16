// Pitch contours for short synthesized effects. Times are in seconds.
const sounds = {
  coin: [
    'Pièce',
    'sine',
    [
      [0, 880, 880, 0.07],
      [0.064, 1320, 1320, 0.18],
    ],
  ],
  jump: ['Saut', 'triangle', [[0, 230, 740, 0.19]]],
  slide: ['Glissade', 'triangle', [[0, 330, 66, 0.27]]],
  boost: [
    'Turbo',
    'triangle',
    [
      [0, 80, 330, 0.42],
      [0.05, 120, 490, 0.35],
    ],
  ],
  pop: ['Bulle', 'sine', [[0, 410, 980, 0.084]]],
  bounce: [
    'Ressort',
    'sine',
    [
      [0, 160, 590, 0.11],
      [0.09, 440, 280, 0.11],
      [0.18, 300, 450, 0.14],
    ],
  ],
  mistake: [
    'Erreur',
    'triangle',
    [
      [0, 310, 170, 0.13],
      [0.14, 210, 110, 0.15],
    ],
  ],
  success: ['Victoire', 'sine', [523, 659, 784, 1046].map((hz, i) => [0.105 * i, hz, hz, 0.35])],
};
export const soundLabels = {
  soundEffect: 'jouer le son {effect}',
  playTone: 'jouer un son {wave}\nà {frequency} Hz pendant {duration} s',
  setVolume: 'fixer le volume à {volume} %%',
  stopSounds: 'arrêter tous les sons',
};
export function registerSounds({ action, num, choice, clamp }) {
  const effect = choice(
    'Son',
    Object.entries(sounds).map(([id, [label]]) => [id, label]),
  );
  const wave = choice('Onde', [
    ['sine', 'pur'],
    ['triangle', 'triangulaire'],
    ['square', 'carré'],
  ]);
  action(
    'soundEffect',
    'Effet sonore',
    'Déclenche un son court. Place ce bloc sous un événement, par exemple lors d’un contact.',
    { effect },
    ({ game }, p) => {
      const [, shape, notes] = sounds[p.effect];
      game.audio?.play(shape, notes);
    },
  );
  action(
    'playTone',
    'Jouer une note',
    'Joue une note sans bloquer les autres actions. La fréquence du la est 440 Hz.',
    { wave, frequency: num('Fréquence', 440), duration: num('Durée', 0.3) },
    ({ game }, p) => {
      const hz = clamp(p.frequency, 40, 4000);
      game.audio?.play(p.wave, [[0, hz, hz, clamp(p.duration, 0.03, 5)]]);
    },
  );
  action(
    'setVolume',
    'Volume du jeu',
    'Entre 0 et 100. Concerne uniquement les sons de cette partie.',
    { volume: num('Volume', 80) },
    ({ game }, p) => game.audio?.volume(clamp(p.volume, 0, 100) / 100),
  );
  action('stopSounds', 'Arrêter les sons', 'Coupe toutes les notes en cours.', {}, ({ game }) => game.audio?.stop());
}

let context;
export function gameAudio() {
  if (!globalThis.AudioContext) return;
  try {
    context ??= new AudioContext();
    if (context.state === 'suspended') context.resume().catch(() => {});
  } catch {
    return;
  }
  const playing = new Set();
  let volume = 0.8;
  return {
    volume(v) {
      volume = v;
    },
    play(wave, notes) {
      if (!volume || playing.size + notes.length > 12) return;
      for (const [delay, start, end, seconds] of notes) {
        const osc = context.createOscillator(),
          gain = context.createGain();
        const t = context.currentTime + delay;
        osc.type = wave;
        osc.frequency.setValueAtTime(start, t);
        osc.frequency.exponentialRampToValueAtTime(end, t + seconds);
        gain.gain.setValueAtTime(0, t);
        gain.gain.linearRampToValueAtTime(volume * (wave === 'square' ? 0.038 : 0.088), t + 0.006);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + seconds);
        osc.connect(gain).connect(context.destination);
        playing.add(osc);
        osc.onended = () => {
          playing.delete(osc);
          osc.disconnect();
          gain.disconnect();
        };
        osc.start(t);
        osc.stop(t + seconds);
      }
    },
    stop() {
      for (const osc of playing) osc.stop();
      playing.clear();
    },
  };
}
