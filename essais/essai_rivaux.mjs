// Essai des rivaux : l'échelle des duels, la prime payée une fois, la sauvegarde, et les courses enregistrées.
// Lancer : node essais/essai_rivaux.mjs
import { readFileSync } from 'node:fs';
import { Rivaux, RIVAUX, rival, formatAvance } from '../js/rivaux.js';
import { Piste } from '../js/recif.js';

let rates = 0;
const verifier = (nom, ok, detail = '') => { if (!ok) rates++; console.log((ok ? 'ok    ' : 'RATÉ  ') + nom + (detail ? ' : ' + detail : '')); };

let sauvegarde = null;
const lire = () => sauvegarde, ecrire = (t) => { sauvegarde = t; };
const [pim, maia, kai, orage] = RIVAUX;

// L'échelle
let r = new Rivaux(lire, ecrire);
verifier('au début, seul le premier rival est ouvert', r.ouvert('pim') && !r.ouvert('maia') && !r.ouvert('kai') && !r.ouvert('orage'));
verifier('le prochain à battre est le premier', r.prochain() === pim && !r.tousBattus());
verifier('on ne peut pas défier un rival fermé', r.juger('kai', 50, 88).victoire === false && sauvegarde === null);
verifier('un rival inconnu ne casse rien', r.juger('requin', 50, 88).victoire === false && !r.ouvert('requin') && rival('requin') === null);

// Défaite, égalité, victoire
let j = r.juger('pim', 111.5, 110);
verifier('arriver après le rival, c\'est perdu', !j.victoire && j.prime === 0 && Math.abs(j.ecart - 1.5) < 1e-9 && !r.battu('pim'));
j = r.juger('pim', 110, 110);
verifier('à égalité, le rival garde son rang', !j.victoire && j.prime === 0);
j = r.juger('pim', 0, 110);
verifier('un temps nul ne gagne pas', !j.victoire);
j = r.juger('pim', 107.69, 110);
verifier('arriver avant lui : victoire, prime, et le suivant s\'ouvre', j.victoire && j.prime === pim.prime && j.suivant === maia && r.battu('pim') && r.ouvert('maia') && !r.ouvert('kai'));
verifier('l\'écart est celui des deux temps', Math.abs(j.ecart + 2.31) < 1e-9 && formatAvance(j.ecart) === 'de 2,31 s');
verifier('la victoire est rangée sur l\'appareil', sauvegarde === '{"battus":["pim"]}', sauvegarde);
j = r.juger('pim', 100, 110);
verifier('rebattre un rival ne paie pas deux fois', j.victoire && j.prime === 0 && j.suivant === null && r.battus.length === 1);

// Sauvegarde
r = new Rivaux(lire, ecrire);
verifier('la sauvegarde se relit', r.battu('pim') && r.prochain() === maia);
verifier('les voisins ne proposent que des rivaux ouverts', r.voisin('pim', 1) === maia && r.voisin('maia', 1) === null && r.voisin('maia', -1) === pim && r.voisin('pim', -1) === null);
r.juger('maia', 90, 98); r.juger('kai', 85, 88);
j = r.juger('orage', 80, 80.5);
verifier('le dernier battu, il n\'y a plus de suivant', j.victoire && j.prime === orage.prime && j.suivant === null && r.tousBattus() && r.prochain() === orage);
verifier('les quatre primes font le total annoncé', RIVAUX.reduce((t, x) => t + x.prime, 0) === 560);
for (const [nom, texte, attendu] of [
  ['sauvegarde abîmée', '{"battus":', 0], ['sauvegarde vide', '', 0], ['sauvegarde d\'un autre genre', '[1,2]', 0], ['liste qui n\'en est pas une', '{"battus":"pim"}', 0],
  ['un rival sauté dans la sauvegarde ne compte pas', '{"battus":["kai","pim"]}', 1], ['noms inconnus ignorés', '{"battus":["requin","pim","maia"]}', 2],
]) {
  const x = new Rivaux(() => texte, () => {});
  verifier(nom, x.battus.length === attendu && x.ouvert('pim'), x.battus.join(',') || 'aucun battu');
}

// La liste
verifier('quatre rivaux, du plus lent au plus rapide', RIVAUX.length === 4 && RIVAUX.every((x, k) => k === 0 || x.vise < RIVAUX[k - 1].vise));
verifier('les primes montent avec la difficulté', RIVAUX.every((x, k) => k === 0 || x.prime > RIVAUX[k - 1].prime));
verifier('chacun a un nom, une devise et une robe complète', RIVAUX.every((x) => x.nom && x.devise && ['dos', 'dosFonce', 'ventre', 'flamme', 'iris', 'irisFonce'].every((c) => Array.isArray(x.robe[c]) && x.robe[c].length === 3) && ['lueur', 'motif', 'brillance'].every((c) => typeof x.robe[c] === 'number')));
// Repères : bronze 1:45, argent 1:32, or 1:22 (voir MEDAILLES dans js/main.js).
verifier('le premier est plus lent que le bronze, le dernier plus rapide que l\'or', pim.vise > 105 && maia.vise < 105 && maia.vise > 92 && kai.vise < 92 && kai.vise > 82 && orage.vise < 82);

// Les courses enregistrées
const courses = JSON.parse(readFileSync(new URL('../modeles/rivaux.json', import.meta.url), 'utf8'));
const piste = new Piste(), L = piste.longueur, depart = piste.pointA(0);
for (const x of RIVAUX) {
  const c = courses[x.id];
  if (!c) { verifier(x.nom + ' a sa course', false); continue; }
  const n = c.images.length, p = { x: 0, y: 0, z: 0 };
  let avant = 0, somme = 0, recul = 0, saut = 0, hors = 0;
  c.images.forEach((im, i) => {
    p.x = im[0]; p.y = im[1]; p.z = im[2];
    const s = piste.projeter(p);
    let d = s - avant;
    if (d > L / 2) d -= L;
    if (d < -L / 2) d += L;
    if (i > 0) { somme += d; recul = Math.min(recul, d); saut = Math.max(saut, Math.hypot(im[0] - c.images[i - 1][0], im[1] - c.images[i - 1][1], im[2] - c.images[i - 1][2])); }
    avant = s;
    if (im.length !== 6 || im.some((v) => !Number.isFinite(v))) hors++;
  });
  const d0 = Math.hypot(c.images[0][0] - depart.x, c.images[0][1] - depart.y, c.images[0][2] - depart.z);
  verifier(x.nom + ' : son temps est celui annoncé', c.temps === x.vise, c.temps + ' s');
  verifier(x.nom + ' : les images couvrent toute la course', Math.abs((n + 1) * c.pas - c.temps) < 0.01 && c.pas > 0.088 && c.pas < 0.112, n + ' images, une toutes les ' + c.pas + ' s');
  verifier(x.nom + ' : part de la ligne et boucle trois tours', d0 < 2.5 && somme > L * 3 - 20 && somme < L * 3 + 2, 'à ' + d0.toFixed(2) + ' m de la ligne, ' + somme.toFixed(0) + ' m sur ' + (L * 3).toFixed(0));
  verifier(x.nom + ' : avance sans à-coup', recul > -0.5 && saut < 2.2 && hors === 0, 'plus grand pas ' + saut.toFixed(2) + ' m');
}
verifier('aucune course en trop dans le fichier', Object.keys(courses).length === RIVAUX.length);

console.log(rates ? rates + ' vérification(s) ratée(s)' : 'tout est bon');
process.exit(rates ? 1 : 0);
