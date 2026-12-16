// SILLAGE - la couleur musicale de chaque mer. Ce fichier est la partition ; son.js est l'orchestre qui la joue.
// Deux choses ne changent jamais d'une mer à l'autre : le tempo (100 battements par minute, le rythme de nage, que le pied marque
// sur chaque temps) et le thème de Nao (quatre phrases qui descendent, se reposent, puis remontent). Tout le reste change de
// lumière : le mode, les accords, l'instrument qui chante, celui qui court, les percussions, la taille de la salle.
//   Récif du Couchant    ré majeur            des cloches et un arpège de corde : la bande-son d'origine, au réglage près
//   Baie des Lanternes   si mineur            une sirène au loin, un célesta qui s'allume note à note, des gouttes : la nuit
//   Passe des Glaces     ré lydien            cloches de verre et pizzicatos de givre, la glace craque sur les temps : la vitesse
//   Forêt d'Émeraude     ré mixolydien        flûte de roseau, marimba, peaux à la main et graines : le bois qui danse
//   Cité Engloutie       ré, mode antique     aulos et lyre, tympanon, sistre, conque et gong : la ville qui se souvient
// Aucun affichage et aucune dépendance au navigateur : essais/essai_musique.mjs relit toute la partition hors du jeu.
//
// Comment lire une mer :
//   accords       huit accords de deux mesures. basse : note grave ; nappe : quatre voix tenues ; jeu : les notes de l'arpège ;
//                 appel : les deux notes de l'instrument lointain. Tout en numéros MIDI (69 = la du diapason).
//   phrases       le thème, [pas, note, durée en pas] ; 32 pas par accord.
//   percussions   une grille par ligne, un caractère par double croche : x fort, o moyen, - effleuré, . silence.
//                 des : l'intensité de course à partir de laquelle la ligne entre ; dernier : réservée au dernier tour.
//   melodie       qui chante le thème ; des : à partir de quelle intensité ; pointe : l'instrument qui pique chaque attaque ;
//                 avance : les secondes dont une voix lente part en avance pour tomber sur le temps.
//   annonce, vague   le roulement et la signature de la reprise, toutes les huit mesures ; la signature sonne aussi sur le « GO ».
//   volume        un dernier réglage pour que toutes les mers sonnent aussi fort les unes que les autres.
//   instruments   leur place dans la pièce : sec (devant), echo, salle (au fond), large (écart gauche-droite), fin (s pour s'éteindre).

const midiDe = (f) => Math.round(69 + 12 * Math.log2(f / 440));
const classe = (n) => ((n % 12) + 12) % 12;

/** La note placée « crans » degrés plus bas dans le mode : la seconde voix du thème. */
export function sous(midi, crans, mode) { let n = midi, c = 0; while (c < crans) { n--; if (mode.includes(classe(n))) c++; } return n; }
/** La quinte au-dessus de la basse si elle appartient à l'accord, sinon l'octave. */
export function quinteOuOctave(accord) { return accord.nappe.some((n) => classe(n - accord.basse) === 7) ? 7 : 12; }
/** La note d'un accord la plus proche d'une fréquence : le battement de Nao joue alors toujours juste avec l'harmonie. */
export function dansAccord(f, notes) {
  const vise = midiDe(f); let choix = vise, ecart = 99;
  for (const n of notes) { let d = classe(n - vise); if (d > 6) d -= 12; if (Math.abs(d) < ecart) { ecart = Math.abs(d); choix = vise + d; } }
  return 440 * Math.pow(2, (choix - 69) / 12);
}
/** Un petit motif qui monte (un tour bouclé, un secret, une esquive), pris dans l'accord : chaque note va à la note de l'accord
    la plus proche, sans jamais répéter la précédente ni redescendre. */
export function gravir(motif, notes) {
  const accord = new Set(notes.map(classe)); let avant = -1;
  return motif.map((f) => {
    const vise = midiDe(f); let choix = 0, ecart = 99;
    for (let m = Math.max(avant + 1, vise - 6); ecart > m - vise; m++) if (accord.has(classe(m)) && Math.abs(m - vise) < ecart) { ecart = Math.abs(m - vise); choix = m; }
    avant = choix;
    return 440 * Math.pow(2, (choix - 69) / 12);
  });
}

/** La force de chaque signe des grilles de percussions. */
export const ACCENT = { x: 1, o: 0.62, '-': 0.36, '.': 0 };

// ------------------------------------------------------------------ Récif du Couchant : la bande-son d'origine
const RECIF = {
  mode: [2, 4, 6, 9, 11], crans: 2,     // la seconde voix : deux crans plus bas en gamme pentatonique de ré, une quarte, parfois une tierce
  balance: 0.14,                        // les doubles croches impaires traînent d'un rien (21 ms) : l'arpège balance au lieu de mitrailler
  accords: [
    { basse: 38, nappe: [57, 62, 64, 66] }, // Ré add9
    { basse: 35, nappe: [57, 59, 62, 66] }, // Si m7
    { basse: 43, nappe: [55, 59, 62, 66] }, // Sol maj7
    { basse: 45, nappe: [57, 62, 64, 69] }, // La sus4
    { basse: 42, nappe: [57, 62, 64, 66] }, // Ré / Fa#
    { basse: 40, nappe: [55, 59, 62, 64] }, // Mi m7
    { basse: 43, nappe: [55, 59, 62, 66] }, // Sol maj7
    { basse: 45, nappe: [55, 57, 62, 64] }, // La 7 sus
  ],
  // Le thème de Nao, en gamme pentatonique de ré.
  phrases: [
    [[0, 81, 6], [8, 78, 4], [14, 76, 2], [16, 74, 8], [28, 76, 4]],
    [[0, 83, 6], [8, 81, 4], [12, 78, 4], [16, 76, 10]],
    [[0, 86, 4], [6, 83, 2], [8, 81, 6], [16, 78, 4], [20, 81, 4], [24, 83, 8]],
    [[0, 81, 8], [12, 83, 4], [16, 86, 6], [24, 88, 8]],
  ],
  nappe: { onde: null, filtre: [520, 2600], houle: [0.09, 260], niveau: 1 },
  fond: 1, eau: 1, scintille: 1,
  salle: { duree: 4.2, sombre: [0.13, 2.1, 0.58], clair: [0.6, 0.55, 0.3], parois: [7, 0.009, 0.012, 0.76], voile: 6800, retour: 0.94, creux: 0.66 },
  echo: { gauche: 0.45, droite: 0.3, voile: 2400, boucle: 0.34, niveau: 0.55 },
  pied: { de: 135, a: 46, chute: 0.1, duree: 0.22, toc: 0.3, tocDe: 420, tocA: 170 },
  basse: { calme: [[0, 12, 7], [8, 12, 7]], vive: [[0, 12, 2.6], [3, 12, 2.6], [6, 12, 2.6], [8, 12, 2.6], [11, 12, 2.6], [14, 24, 2]], v: [0.11, 0.12], grain: 0.5, filtre: [380, 700] },
  arpege: { de: '', ordre: [0, 1, 2, 3, 2, 1, 3, 2], entre: 0.28, double: 0.55, v: [0.095, 0.06] },
  melodie: null,                        // les cloches du moteur
  percussions: [
    { de: 'souffle', n: 0, pas: '..x...x...x...x.', v: 0.066, des: 0.4, pan: 0.3 },
    { de: 'souffle', n: 0, pas: '.x.x.x.x.x.x.x.x', v: 0.026, des: 0.75, pan: -0.35 },
    { de: 'claque', n: 0, pas: '....x.......x...', v: 0.17, des: 0, dernier: true, fixe: true },
  ],
  annonce: [[28, 'tom', 57, 0.13], [30, 'tom', 54, 0.12], [31, 'tom', 50, 0.14]],
  vague: { ecume: 1, plus: [] },
  instruments: {},
};

// ------------------------------------------------------------------ les notes des bruitages, communes par défaut
const EFFETS = {
  gamme: [293.66, 329.63, 369.99, 440.0, 493.88, 587.33, 659.26, 739.99, 880.0],                             // le battement de Nao monte la gamme avec la chaîne
  perles: [880, 987.77, 1108.73, 1174.66, 1318.51, 1479.98, 1760, 1975.53, 2217.46, 2349.32],
  anneau: [659.26, 987.77], esquive: [659.26, 880, 1318.51], veine: [329.63, 330], tic: 1320,
  bip: [440, 587.33, 1174.66],          // le décompte tient la dominante, le « GO » tombe sur la tonique
  medailles: [659, 784, 988],
  arrivee: [62, 66, 69, 74, 76, 81],
};

// ------------------------------------------------------------------ Baie des Lanternes : si mineur, la nuit
const LANTERNES = {
  mode: [11, 1, 2, 4, 6, 7, 9], crans: 2, balance: 0.2, suitAccord: true,
  accords: [
    { basse: 35, nappe: [59, 62, 66, 69], jeu: [71, 74, 78, 81, 85, 90] }, // Si m7
    { basse: 43, nappe: [55, 59, 62, 66], jeu: [71, 74, 78, 81, 86, 90] }, // Sol maj7
    { basse: 40, nappe: [55, 59, 64, 67], jeu: [71, 76, 79, 83, 86, 90] }, // Mi m
    { basse: 42, nappe: [57, 61, 66, 69], jeu: [73, 76, 81, 85, 88, 90] }, // Fa# m
    { basse: 38, nappe: [57, 62, 66, 69], jeu: [69, 74, 78, 81, 85, 90] }, // Ré
    { basse: 37, nappe: [57, 61, 64, 69], jeu: [73, 76, 81, 85, 88, 93] }, // La / Do#
    { basse: 43, nappe: [59, 62, 67, 71], jeu: [71, 74, 79, 83, 86, 90] }, // Sol
    { basse: 42, nappe: [54, 59, 64, 73], jeu: [66, 71, 76, 78, 83, 88] }, // Fa# 7 sus4, en quartes : la question avant le retour
  ],
  // Le thème une tierce plus bas : les mêmes pas, mais il se pose sur si. Le soleil est couché.
  phrases: [
    [[0, 78, 6], [8, 74, 4], [14, 73, 2], [16, 71, 8], [28, 73, 4]],
    [[0, 79, 6], [8, 78, 4], [12, 74, 4], [16, 76, 10]],
    [[0, 76, 4], [6, 79, 2], [8, 78, 6], [16, 74, 4], [20, 76, 4], [24, 78, 8]],
    [[0, 73, 8], [12, 76, 4], [16, 78, 6], [24, 81, 8]],
    [[0, 78, 6], [8, 74, 4], [14, 73, 2], [16, 69, 8], [28, 73, 4]],
    [[0, 76, 6], [8, 78, 4], [12, 76, 4], [16, 73, 10]],
    [[0, 79, 4], [6, 78, 2], [8, 74, 6], [16, 71, 4], [20, 74, 4], [24, 76, 8]],
    [[0, 76, 8], [12, 78, 4], [16, 73, 12]],
  ],
  nappe: { onde: [1, 0.28, 0.16, 0.06, 0.05, 0.03], filtre: [620, 2400], houle: [0.208, 620], niveau: 0.72 }, // des lueurs qui s'ouvrent et se referment
  volume: 0.9, fond: 1.15, eau: 0.9, scintille: 1.6,
  salle: { duree: 5, sombre: [0.1, 2.3, 0.8], clair: [0.5, 0.35, 0.34], parois: [6, 0.013, 0.017, 0.74], voile: 5200, retour: 0.94, creux: 0.66 },
  echo: { gauche: 0.9, droite: 0.6, voile: 1900, boucle: 0.44, niveau: 0.6 },
  pied: { de: 108, a: 43, chute: 0.13, duree: 0.3, toc: 0.45, tocDe: 520, tocA: 190, corps: ['goutte', 0, 0.55] }, // une goutte tombe sur chaque temps
  basse: { calme: [[0, 12, 7], [10, 12, 5]], vive: [[0, 12, 5], [6, 12, 4.6], [12, 'quinte', 3.4]], v: [0.11, 0.125], grain: 0.26, filtre: [320, 420] },
  arpege: { de: 'celesta', ordre: [0, 2, 4, 3, 5, 4, 2, 3, 1, 2, 4, 3, 5, 3, 2, 1], accents: [1.6, 0.5, 0.8, 0.52], entre: 0.14, double: 0.6, v: [0.032, 0.023] },
  melodie: { de: 'sirene', v: 1, des: 0.5, tenue: 1.02, avance: 0.05, menu: 0, pointe: { de: 'celesta', plus: 12, v: 0.3 } },
  percussions: [
    { de: 'goutte', n: 1, pas: '......x.......x.', v: 0.045, des: 0.3, pan: 0.6 },
    { de: 'goutte', n: 2, pas: '..........x................-..x.', v: 0.04, des: 0.5, pan: -0.6 },
    { de: 'souffle', n: 0, pas: 'x.o.x.o.x.o.x.o.', v: 0.034, des: 0.6, pan: -0.3 },
    { de: 'clapot', n: 0, pas: '....x.......x...', v: 0.05, des: 0.5, pan: 0 },
    { de: 'clapot', n: 0, pas: '....x.......x...', v: 0.05, des: 0, pan: 0, dernier: true },
  ],
  annonce: [[24, 'goutte', 0, 0.10, -0.5], [26, 'goutte', 1, 0.10, 0.5], [28, 'goutte', 0, 0.11, -0.4], [29, 'goutte', 1, 0.11, 0.4], [30, 'goutte', 2, 0.12, -0.3], [31, 'goutte', 2, 0.12, 0.3]],
  // La reprise : une guirlande de lanternes s'allume, du haut vers le bas.
  vague: { ecume: 0.4, plus: [[0, 'celesta', 90, 0.11, -0.6], [0.075, 'celesta', 86, 0.105, -0.4], [0.15, 'celesta', 83, 0.1, -0.2], [0.225, 'celesta', 78, 0.1, 0.2], [0.3, 'celesta', 74, 0.1, 0.4], [0.375, 'celesta', 71, 0.1, 0.6]] },
  fete: { de: 'celesta', v: 1.2 },
  instruments: {
    celesta: { sec: 1, echo: 0.5, salle: 0.5, large: 0.6, fin: 0.1 },
    sirene: { sec: 0.8, echo: 0.3, salle: 0.85, large: 0.3, fin: 0.12 },
    goutte: { sec: 1, echo: 0.35, salle: 0.4, large: 0.8, fin: 0.05 },
    clapot: { sec: 1, echo: 0, salle: 0.45, large: 0.2, fin: 0.05 },
  },
  effets: { bip: [369.99, 493.88, 987.77], arrivee: [71, 74, 78, 83, 86, 90] },
};

// ------------------------------------------------------------------ Passe des Glaces : ré lydien, la vitesse
const GLACES = {
  mode: [2, 4, 6, 8, 9, 11, 1], crans: 2, balance: 0, suitAccord: true, // aucun balancement : droit comme une lame
  accords: [
    { basse: 38, nappe: [57, 62, 66, 69], jeu: [69, 74, 76, 78, 81, 83, 88, 90] }, // Ré
    { basse: 38, nappe: [56, 59, 64, 68], jeu: [68, 71, 76, 80, 83, 85, 88, 92] }, // Mi / Ré : la lumière du mode lydien
    { basse: 35, nappe: [57, 62, 66, 69], jeu: [69, 71, 74, 78, 81, 83, 86, 90] }, // Si m7
    { basse: 37, nappe: [56, 59, 64, 68], jeu: [68, 71, 73, 76, 80, 83, 85, 88] }, // Do# m7
    { basse: 42, nappe: [57, 61, 64, 69], jeu: [69, 73, 76, 78, 81, 85, 88, 90] }, // Fa# m7
    { basse: 40, nappe: [56, 59, 64, 68], jeu: [68, 71, 76, 78, 80, 83, 88, 90] }, // Mi
    { basse: 38, nappe: [57, 61, 66, 69], jeu: [69, 73, 76, 78, 80, 85, 88, 90] }, // Ré maj7, le sol# dans l'arpège
    { basse: 40, nappe: [56, 61, 64, 68], jeu: [71, 73, 76, 80, 83, 85, 88, 92] }, // Mi 6
  ],
  // Le thème tel quel, mais le sol# du mode lydien y passe comme un reflet, et il finit plus haut.
  phrases: [
    [[0, 81, 6], [8, 78, 4], [14, 76, 2], [16, 74, 8], [28, 76, 4]],
    [[0, 83, 6], [8, 80, 4], [12, 78, 4], [16, 76, 10]],
    [[0, 86, 4], [6, 83, 2], [8, 81, 6], [16, 78, 4], [20, 81, 4], [24, 83, 8]],
    [[0, 80, 8], [12, 83, 4], [16, 85, 6], [24, 88, 8]],
    [[0, 81, 6], [8, 78, 4], [14, 76, 2], [16, 73, 8], [28, 76, 4]],
    [[0, 83, 6], [8, 80, 4], [12, 78, 4], [16, 80, 10]],
    [[0, 85, 4], [6, 83, 2], [8, 81, 6], [16, 78, 4], [20, 80, 4], [24, 81, 8]],
    [[0, 83, 8], [12, 85, 4], [16, 88, 6], [24, 90, 8]],
  ],
  nappe: { onde: [1, 0.12, 0.42, 0.1, 0.3, 0.06, 0.2, 0.05, 0.14, 0.04, 0.1], filtre: [900, 4600], houle: [0.07, 420], niveau: 0.8 },
  fond: 0.85, eau: 0.7, scintille: 2,
  salle: { duree: 4.6, sombre: [0.22, 1.2, 0.62], clair: [0.8, 0.6, 0.6], parois: [8, 0.007, 0.009, 0.8], voile: 11000, retour: 0.86, creux: 0.6 },
  echo: { gauche: 0.45, droite: 0.3, voile: 5200, boucle: 0.36, niveau: 0.5 },
  pied: { de: 172, a: 50, chute: 0.07, duree: 0.18, toc: 0.36, tocDe: 700, tocA: 240 },
  basse: { calme: [[0, 12, 3], [4, 12, 3], [8, 12, 3], [12, 12, 3]], vive: [[0, 12, 1.4], [2, 24, 1.2], [4, 12, 1.4], [6, 24, 1.2], [8, 12, 1.4], [10, 24, 1.2], [12, 12, 1.4], [14, 24, 1.2]], v: [0.12, 0.125], grain: 0.6, filtre: [420, 900] },
  arpege: { de: 'givre', ordre: [0, 2, 1, 3, 2, 4, 3, 5, 4, 6, 5, 7, 6, 4, 5, 3], entre: 0.14, double: 0.4, v: [0.1, 0.07] }, // il file en doubles croches dès la première accélération
  melodie: { de: 'glace', v: 2.4, des: 0.55, tenue: 0, menu: 0 },
  percussions: [
    { de: 'eclat', n: 0, pas: '..x...x...x...x.', v: 0.07, des: 0.26, pan: 0.3 },
    { de: 'eclat', n: 0, pas: 'o..o-..oo..o-..o', v: 0.045, des: 0.5, pan: -0.35 },
    { de: 'eclat', n: 1, pas: '..............x...............x.', v: 0.07, des: 0.6, pan: 0.5 },
    { de: 'fissure', n: 0, pas: '....x.......x...', v: 0.1, des: 0.45, pan: 0 },
    { de: 'fissure', n: 0, pas: '....x.......x..o', v: 0.12, des: 0, pan: 0.1, dernier: true },
    { de: 'patin', n: 0, pas: '..............................x.', v: 0.05, des: 0.4, pan: -0.6 },
    { de: 'patin', n: 0, pas: '..............x.................', v: 0.05, des: 0.4, pan: 0.6 },
  ],
  annonce: [[24, 'fissure', 0, 0.08, -0.4], [26, 'fissure', 0, 0.09, 0.4], [28, 'fissure', 0, 0.11, -0.3], [29, 'fissure', 0, 0.11, 0.3], [30, 'fissure', 0, 0.13, -0.2], [31, 'fissure', 0, 0.13, 0.2]],
  vague: { ecume: 1.2, plus: [[0, 'glace', 90, 0.16, -0.5], [0.05, 'glace', 88, 0.15, 0.5], [0.1, 'glace', 85, 0.14, -0.3], [0.15, 'glace', 81, 0.14, 0.3]] },
  fete: { de: 'glace', v: 2.4 },
  instruments: {
    givre: { sec: 1, echo: 0.36, salle: 0.28, large: 0.75, fin: 0.04 },
    glace: { sec: 0.9, echo: 0.32, salle: 0.75, large: 0.4, fin: 0.1 },
    eclat: { sec: 1, echo: 0, salle: 0.12, large: 0.5, fin: 0.03 },
    fissure: { sec: 1, echo: 0.12, salle: 0.4, large: 0.4, fin: 0.05 },
    patin: { sec: 1, echo: 0, salle: 0.35, large: 0.8, fin: 0.05 },
  },
  effets: { arrivee: [74, 78, 80, 81, 85, 90] },
};

// ------------------------------------------------------------------ Forêt d'Émeraude : ré mixolydien, le bois qui danse
const EMERAUDE = {
  mode: [2, 4, 6, 7, 9, 11, 0], crans: 2, balance: 0.18, suitAccord: true,
  accords: [
    { basse: 38, nappe: [57, 62, 66, 71], jeu: [62, 66, 69, 71, 74, 76] }, // Ré 6
    { basse: 36, nappe: [55, 60, 64, 67], jeu: [64, 67, 72, 74, 76, 79], appel: [79, 84] }, // Do : le do naturel du mode mixolydien, la couleur de la terre
    { basse: 35, nappe: [55, 62, 67, 71], jeu: [62, 67, 71, 74, 79, 81] }, // Sol / Si
    { basse: 45, nappe: [57, 60, 64, 67], jeu: [64, 67, 69, 72, 76, 79], appel: [76, 81] }, // La m7
    { basse: 38, nappe: [57, 62, 66, 69], jeu: [62, 66, 69, 74, 76, 78] }, // Ré
    { basse: 36, nappe: [55, 60, 64, 71], jeu: [64, 67, 71, 74, 76, 79], appel: [79, 83] }, // Do maj7
    { basse: 43, nappe: [55, 59, 62, 67], jeu: [62, 67, 71, 74, 76, 79] }, // Sol
    { basse: 45, nappe: [57, 62, 67, 71], jeu: [64, 67, 69, 74, 76, 79], appel: [74, 79] }, // La 7 sus4, en quartes
  ],
  phrases: [
    [[0, 81, 6], [8, 78, 4], [14, 76, 2], [16, 74, 8], [28, 76, 4]],
    [[0, 84, 6], [8, 81, 4], [12, 79, 4], [16, 76, 10]],
    [[0, 86, 4], [6, 83, 2], [8, 81, 6], [16, 79, 4], [20, 81, 4], [24, 83, 8]],
    [[0, 81, 8], [12, 84, 4], [16, 86, 6], [24, 88, 8]],
    [[0, 81, 6], [8, 78, 4], [14, 76, 2], [16, 74, 8], [28, 76, 4]],
    [[0, 83, 6], [8, 79, 4], [12, 76, 4], [16, 79, 10]],
    [[0, 86, 4], [6, 88, 2], [8, 86, 6], [16, 83, 4], [20, 81, 4], [24, 79, 8]],
    [[0, 81, 8], [12, 79, 4], [16, 76, 6], [24, 81, 8]],
  ],
  nappe: { onde: [1, 0.6, 0.45, 0.2, 0.22, 0.1, 0.12, 0.06, 0.07], filtre: [460, 1900], houle: [0.11, 300], niveau: 0.72 },
  fond: 0.9, eau: 0.9, scintille: 0.6,
  salle: { duree: 2.2, sombre: [0.16, 1.9, 0.3], clair: [0.6, 0.6, 0.2], parois: [11, 0.006, 0.008, 0.84], voile: 6000, retour: 0.94, creux: 0.66 }, // un sous-bois : proche, sans queue
  echo: { gauche: 0.3, droite: 0.45, voile: 2000, boucle: 0.16, niveau: 0.42 },
  pied: { de: 122, a: 48, chute: 0.09, duree: 0.22, toc: 0.45, tocDe: 520, tocA: 190, corps: ['tronc', 0, 0.55] },
  basse: { calme: [[0, 12, 6], [10, 'quinte', 5]], vive: [[0, 12, 2.8], [3, 12, 2], [6, 'quinte', 2], [8, 12, 2.6], [11, 24, 2], [14, 'quinte', 2]], v: [0.11, 0.125], grain: 0.32, filtre: [340, 520] },
  arpege: { de: 'marimba', ordre: [0, 2, 4, 1, 3, 5, 2, 4, 0, 2, 4, 1, 3, 5, 4, 3], accents: [1.15, 0.72, 0.8, 1.1, 0.72, 0.8, 1.05, 0.75], entre: 0.14, double: 0.5, v: [0.112, 0.069] }, // 3 + 3 + 2 : le bois danse contre le pied
  melodie: { de: 'roseau', v: 1, des: 0.5, tenue: 1, avance: 0.018, menu: 0, pointe: { de: 'marimba', plus: 0, v: 0.4 } },
  percussions: [
    { de: 'peaux', n: 0, pas: 'x.....-...x.....', v: 0.125, des: 0.3, pan: -0.3 },
    { de: 'peaux', n: 1, pas: '...x..x......xx.', v: 0.115, des: 0.3, pan: 0.35 },
    { de: 'peaux', n: 2, pas: '....x..-....x..o', v: 0.09, des: 0.5, pan: 0.15 },
    { de: 'graines', n: 0, pas: 'x-o-x-o-x-o-x-o-', v: 0.075, des: 0.34, pan: 0.5 },
    { de: 'graines', n: 1, pas: '....x.......x...', v: 0.065, des: 0.6, pan: -0.5 },
    { de: 'cles', n: 0, pas: 'x.....x.....x.......x...x.......', v: 0.06, des: 0.66, pan: -0.45 },
    { de: 'claque', n: 0, pas: '....x.......x...', v: 0.12, des: 0, dernier: true, fixe: true },
  ],
  annonce: [[24, 'peaux', 1, 0.11, 0.4], [25, 'peaux', 1, 0.09, 0.4], [26, 'peaux', 0, 0.12, -0.3], [27, 'peaux', 1, 0.10, 0.3], [28, 'peaux', 2, 0.11, 0.1], [29, 'peaux', 1, 0.12, 0.3], [30, 'peaux', 0, 0.14, -0.3], [31, 'peaux', 0, 0.15, -0.2]],
  vague: { ecume: 0.8, plus: [[0, 'graines', 1, 0.12, -0.5], [0.02, 'graines', 1, 0.12, 0.5]] },
  lointain: { de: 'roseau', v: 1.8 },
  fete: { de: 'marimba', v: 1.6 },
  instruments: {
    marimba: { sec: 1, echo: 0.2, salle: 0.3, large: 0.85, fin: 0.06 },
    roseau: { sec: 0.85, echo: 0.22, salle: 0.6, large: 0.3, fin: 0.07 },
    peaux: { sec: 1, echo: 0, salle: 0.25, large: 0.9, fin: 0.05 },
    tronc: { sec: 1, echo: 0, salle: 0.1, large: 0, fin: 0.05 },
    graines: { sec: 1, echo: 0, salle: 0.15, large: 0.9, fin: 0.03 },
    cles: { sec: 1, echo: 0.1, salle: 0.4, large: 0.5, fin: 0.03 },
  },
  effets: { perles: [880, 987.77, 1046.5, 1174.66, 1318.51, 1479.98, 1760, 1975.53, 2093, 2349.32] },
};

// ------------------------------------------------------------------ Cité Engloutie : le mode antique (ré, mi bémol, fa dièse)
const CITE = {
  mode: [2, 3, 6, 7, 9, 10, 0], crans: 3, balance: 0.06, suitAccord: true, // la seconde voix une quarte plus bas : la façon des anciens
  accords: [
    { basse: 38, nappe: [57, 62, 66, 69], jeu: [62, 66, 69, 74, 78, 81], appel: [57, 62] }, // Ré
    { basse: 43, nappe: [55, 58, 62, 67], jeu: [62, 67, 70, 74, 79, 82], appel: [55, 62] }, // Sol m
    { basse: 36, nappe: [55, 60, 63, 67], jeu: [63, 67, 72, 75, 79, 84], appel: [55, 60] }, // Do m
    { basse: 42, nappe: [57, 60, 66, 69], jeu: [66, 69, 72, 74, 78, 81], appel: [57, 62] }, // Ré 7 / Fa#
    { basse: 43, nappe: [58, 62, 67, 70], jeu: [67, 70, 74, 79, 82, 86], appel: [55, 62] }, // Sol m
    { basse: 39, nappe: [55, 60, 63, 67], jeu: [67, 72, 75, 79, 84, 87], appel: [60, 67] }, // Do m / Mi b
    { basse: 38, nappe: [57, 60, 66, 69], jeu: [66, 69, 74, 78, 81, 84], appel: [57, 62] }, // Ré 7
    { basse: 39, nappe: [55, 58, 62, 67], jeu: [63, 67, 70, 74, 79, 82], appel: [58, 67] }, // Mi b maj7, qui retombe d'un demi-ton sur ré : la cadence des anciens
  ],
  // Le thème une octave plus bas, une seule note changée (mi bémol) : il devient très vieux.
  phrases: [
    [[0, 69, 6], [8, 66, 4], [14, 63, 2], [16, 62, 8], [28, 66, 4]],
    [[0, 70, 6], [8, 69, 4], [12, 67, 4], [16, 67, 10]],
    [[0, 72, 4], [6, 70, 2], [8, 67, 6], [16, 63, 4], [20, 67, 4], [24, 70, 8]],
    [[0, 69, 8], [12, 72, 4], [16, 74, 6], [24, 78, 8]],
    [[0, 79, 6], [8, 74, 4], [14, 72, 2], [16, 70, 8], [28, 72, 4]],
    [[0, 75, 6], [8, 74, 4], [12, 72, 4], [16, 67, 10]],
    [[0, 69, 4], [6, 72, 2], [8, 74, 6], [16, 72, 4], [20, 69, 4], [24, 66, 8]],
    [[0, 74, 8], [12, 72, 4], [16, 70, 14]],
  ],
  nappe: { onde: [1, 0.9, 0.55, 0.3, 0.16, 0.12, 0.1, 0.12, 0.1, 0.06], filtre: [560, 2300], houle: [0.06, 220], niveau: 0.85 }, // un chœur de pierre
  volume: 0.94, fond: 1.15, eau: 1, scintille: 0.8,
  salle: { duree: 5.2, sombre: [0.12, 2.2, 0.85], clair: [0.55, 0.5, 0.42], parois: [6, 0.018, 0.021, 0.8], voile: 6200, retour: 0.94, creux: 0.66 }, // de grands murs, loin
  echo: { gauche: 0.6, droite: 0.3, voile: 2600, boucle: 0.3, niveau: 0.5 },
  pied: { de: 112, a: 44, chute: 0.12, duree: 0.26, toc: 0.34, tocDe: 480, tocA: 180, corps: ['tympanon', 0, 0.45] },
  basse: { calme: [[0, 12, 7], [8, 12, 7]], vive: [[0, 12, 2.8], [3, 12, 2.4], [6, 'quinte', 2], [8, 12, 2.8], [12, 'quinte', 2], [14, 24, 2]], v: [0.11, 0.12], grain: 0.42, filtre: [360, 560] },
  arpege: { de: 'lyre', ordre: [0, 3, 2, 4, 3, 5, 4, 3, 2, 4, 3, 5, 4, 3, 2, 1], entre: 0.14, double: 0.58, v: [0.064, 0.04], egrene: 0.9 }, // à chaque accord, la main balaie les cordes
  melodie: { de: 'aulos', v: 0.88, des: 0.5, tenue: 1.02, avance: 0.022, menu: 0, pointe: { de: 'crotale', plus: 12, v: 0.3 } },
  percussions: [
    { de: 'tympanon', n: 1, pas: '..x...x.....x...', v: 0.125, des: 0.28, pan: 0.3 },
    { de: 'tympanon', n: 2, pas: '-..-.-.-.-.-.-.-', v: 0.095, des: 0.55, pan: -0.3 },
    { de: 'sistre', n: 0, pas: '..x...x...x...x.', v: 0.095, des: 0.4, pan: -0.45 },
    { de: 'sistre', n: 1, pas: '..............x.', v: 0.09, des: 0.62, pan: 0.5 },
    { de: 'tympanon', n: 1, pas: '....x.......x.oo', v: 0.12, des: 0, pan: 0.1, dernier: true },
    { de: 'bouclier', n: 0, pas: '....x.......x...', v: 0.09, des: 0, pan: 0, dernier: true },
  ],
  annonce: [[20, 'tympanon', 0, 0.12, 0], [23, 'tympanon', 0, 0.12, 0], [26, 'tympanon', 0, 0.14, 0], [28, 'tympanon', 1, 0.1, 0.3], [29, 'tympanon', 1, 0.1, -0.3], [30, 'tympanon', 1, 0.12, 0.3], [31, 'tympanon', 1, 0.13, -0.3]],
  vague: { ecume: 0, plus: [[0, 'gong', 0, 0.22, 0]] },
  lointain: { de: 'conque', v: 1.5 },
  fete: { de: 'crotale', v: 1, plus: ['gong', 0, 0.2] },
  instruments: {
    lyre: { sec: 1, echo: 0.3, salle: 0.34, large: 0.55, fin: 0.08 },
    aulos: { sec: 0.85, echo: 0.2, salle: 0.6, large: 0.25, fin: 0.08 },
    crotale: { sec: 0.7, echo: 0.2, salle: 0.8, large: 0.5, fin: 0.1 },
    conque: { sec: 0.22, echo: 0.2, salle: 1.1, large: 0.4, fin: 0.3 },
    tympanon: { sec: 1, echo: 0, salle: 0.3, large: 0.4, fin: 0.06 },
    sistre: { sec: 1, echo: 0, salle: 0.2, large: 0.6, fin: 0.03 },
    bouclier: { sec: 0.9, echo: 0.1, salle: 0.5, large: 0.2, fin: 0.06 },
    gong: { sec: 0.8, echo: 0, salle: 0.6, large: 0, fin: 0.2 },
  },
  effets: {
    gamme: [293.66, 369.99, 392.0, 440.0, 523.25, 587.33, 739.99, 783.99, 880.0],
    perles: [880, 1046.5, 1174.66, 1479.98, 1567.98, 1760, 2093, 2349.32, 2959.96, 3135.96],
    anneau: [587.33, 880], esquive: [587.33, 880, 1174.66], veine: [293.66, 293.66], tic: 1174.66, medailles: [587.33, 739.99, 880],
    arrivee: [74, 78, 81, 86, 90, 93],
  },
};

const avecEffets = (m) => ({ volume: 1, ...m, effets: { ...EFFETS, ...(m.effets || {}) } });
/** Une couleur par mer, sous le même nom que dans mers.js. */
export const MUSIQUES = { recif: avecEffets(RECIF), lanternes: avecEffets(LANTERNES), glaces: avecEffets(GLACES), emeraude: avecEffets(EMERAUDE), cite: avecEffets(CITE) };
