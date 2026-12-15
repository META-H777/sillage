// Essai du remodelage de Nao : proportions, normales, yeux. Lancer : node essais/essai_nao.mjs
import { readFileSync } from 'node:fs';
import { sculpter, deplacer, FORME, YEUX } from '../js/nao.js';

const modele = JSON.parse(readFileSync(new URL('../modeles/nao.json', import.meta.url)));
const n0 = modele.positions.length / 3;
const s = sculpter(modele);
const n = s.positions.length / 3;

let rates = 0;
const verifier = (nom, ok, detail = '') => { if (!ok) rates++; console.log((ok ? 'ok    ' : 'RATÉ  ') + nom + (detail ? ' : ' + detail : '')); };
const etendue = (liste, axe, filtre = () => true) => {
  let a = Infinity, b = -Infinity;
  for (let i = 0; i < liste.length / 3; i++) if (filtre(i)) { a = Math.min(a, liste[i * 3 + axe]); b = Math.max(b, liste[i * 3 + axe]); }
  return [a, b];
};
const peau = (i) => s.partie[i] === 0;

verifier('toutes les listes ont la même longueur', [s.normales, s.repos, s.normalesRepos].every((l) => l.length === n * 3) && s.partie.length === n);
verifier('aucun nombre invalide', s.positions.every(Number.isFinite) && s.normales.every(Number.isFinite));
verifier('indices dans les bornes', s.indices.every((i) => i >= 0 && i < n) && s.indices.length % 3 === 0);
let pireNormale = 0;
for (let i = 0; i < n; i++) pireNormale = Math.max(pireNormale, Math.abs(1 - Math.hypot(s.normales[i * 3], s.normales[i * 3 + 1], s.normales[i * 3 + 2])));
verifier('normales de longueur 1', pireNormale < 1e-3, 'pire écart ' + pireNormale.toExponential(1));
let retournees = 0;
for (let i = 0; i < n0; i++) if (s.normales[i * 3] * modele.normales[i * 3] + s.normales[i * 3 + 1] * modele.normales[i * 3 + 1] + s.normales[i * 3 + 2] * modele.normales[i * 3 + 2] < 0) retournees++;
verifier('normales du même côté qu\'au départ', retournees < n0 * 0.01, retournees + ' retournées sur ' + n0);

const z0 = etendue(modele.positions, 2), z1 = etendue(s.positions, 2, peau);
const largeTete0 = etendue(modele.positions, 0, (i) => modele.positions[i * 3 + 2] > 0.4 && modele.positions[i * 3 + 2] < 0.65)[1];
const largeTete1 = etendue(s.positions, 0, (i) => peau(i) && s.repos[i * 3 + 2] > 0.4 && s.repos[i * 3 + 2] < 0.65)[1];
const long0 = z0[1] - z0[0], long1 = z1[1] - z1[0];
console.log('\nlongueur ' + long0.toFixed(2) + ' -> ' + long1.toFixed(2) + ' m ; demi-largeur de tête ' + largeTete0.toFixed(2) + ' -> ' + largeTete1.toFixed(2) + ' m');
console.log('tête / longueur : ' + (2 * largeTete0 / long0 * 100).toFixed(0) + ' % -> ' + (2 * largeTete1 / long1 * 100).toFixed(0) + ' %');
const bec0 = z0[1] - FORME.becDe, bec1 = z1[1] - deplacer(0, 0.09, FORME.becDe)[2];
console.log('bec ' + (bec0 * 100).toFixed(0) + ' -> ' + (bec1 * 100).toFixed(0) + ' cm');
verifier('corps plus court', long1 < long0 * 0.92);
verifier('tête plus large', largeTete1 > largeTete0 * 1.2);
verifier('bec plus court', bec1 < bec0 * 0.75);
verifier('modèle resté symétrique', Math.abs(etendue(s.positions, 0)[0] + etendue(s.positions, 0)[1]) < 0.02);

// Les yeux : deux boules, à demi dans la tête (ni noyées, ni flottantes).
const nYeux = s.partie.filter((v) => v === 1).length;
verifier('deux yeux ajoutés', nYeux > 100 && nYeux % 2 === 0, nYeux + ' points');
for (const cote of [1, -1]) {
  // Part des points de l'oeil qui sont plus loin de l'axe de la tête que la peau voisine : ceux-là dépassent.
  let dehors = 0, total = 0;
  for (let i = n0; i < n; i++) {
    if (Math.sign(s.positions[i * 3]) !== cote) continue;
    total++;
    const x = s.positions[i * 3], y = s.positions[i * 3 + 1], z = s.positions[i * 3 + 2];
    let proche = Infinity, px = 0, py = 0;
    for (let k = 0; k < n0; k++) {
      const d = (s.positions[k * 3] - x) ** 2 + (s.positions[k * 3 + 1] - y) ** 2 + (s.positions[k * 3 + 2] - z) ** 2;
      if (d < proche) { proche = d; px = s.positions[k * 3]; py = s.positions[k * 3 + 1]; }
    }
    if (Math.hypot(x, y - 0.09) > Math.hypot(px, py - 0.09)) dehors++;
  }
  const part = dehors / total;
  verifier('oeil ' + (cote > 0 ? 'gauche' : 'droit') + ' à demi sorti de la tête', part > 0.12 && part < 0.75, Math.round(part * 100) + ' % des points dépassent');
}
console.log('\nyeux : écart ' + (YEUX.ecart * 2 * 100).toFixed(0) + ' cm, diamètre ' + (YEUX.rayon * 2 * 100).toFixed(0) + ' cm, soit ' + (YEUX.rayon * 2 / (2 * largeTete1) * 100).toFixed(0) + ' % de la largeur de la tête chacun');
console.log(rates ? rates + ' vérification(s) ratée(s)' : 'tout est bon');
process.exit(rates ? 1 : 0);
