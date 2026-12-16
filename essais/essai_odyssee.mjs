// Essai de l'Odyssée : les médailles des quatre épreuves, l'ouverture des mers, la sauvegarde. Aucun affichage.
// Lancer : node essais/essai_odyssee.mjs
import { MERS, mer as merDe } from '../js/mers.js';
import { Odyssee, EPREUVES, epreuve, NOMS, CLASSES, CHASSE, TRAQUE, traqueA, seuils, medaillesDe, formatScore } from '../js/odyssee.js';

let rates = 0;
const verifier = (nom, ok, detail = '') => { if (!ok) rates++; console.log((ok ? 'ok    ' : 'RATÉ  ') + nom + (detail ? ' : ' + detail : '')); };

/** Une sauvegarde de poche, et un carnet de records de course et de rivaux battus, comme le jeu en tient. */
function monde(texte = '') {
  const m = { texte, course: {}, duels: {} };
  m.neuf = () => new Odyssee(() => m.texte, (t) => { m.texte = t; }, (id) => m.course[id] || 0, (id) => m.duels[id] || 0);
  return m;
}

// ---- les règles
verifier('quatre épreuves, trois médailles', EPREUVES.length === 4 && NOMS.length === 3 && CLASSES.length === 3, EPREUVES.map((e) => e.id).join(', '));
verifier('une épreuve inconnue retombe sur la course', epreuve('nimporte').id === 'course' && epreuve('traque').id === 'traque');
const pretes = MERS.filter((m) => m.pret);
verifier('cinq mers, toutes prêtes', pretes.length === 5 && MERS.length === 5, pretes.map((m) => m.court || m.nom).join(', '));
for (const m of pretes) {
  const c = seuils(m.id, 'course'), p = seuils(m.id, 'perles'), t = seuils(m.id, 'traque');
  verifier(m.nom + ' : seuils dans l\'ordre', c[0] > c[1] && c[1] > c[2] && c[2] > 0 && p[0] < p[1] && p[1] < p[2] && p[0] > 0 && t[0] < t[1] && t[1] < t[2] && t[0] > 0,
    'course ' + c.join('/') + ' · perles ' + p.join('/') + ' · traque ' + t.join('/'));
  verifier(m.nom + ' : la Chasse ne demande pas plus d\'une perle et demie par seconde', p[2] <= CHASSE.duree * 1.5);
  verifier(m.nom + ' : une créature à traquer', !!(m.creature && m.creature.nom));
}
verifier('duel : une médaille par rival battu, trois au plus', seuils('recif', 'duel').join() === '1,2,3' && medaillesDe('recif', 'duel', 4) === 3 && medaillesDe('recif', 'duel', 2) === 2);
const [cb, ca, co] = seuils('recif', 'course');
verifier('course : il faut passer sous le seuil', medaillesDe('recif', 'course', cb + 0.01) === 0 && medaillesDe('recif', 'course', cb) === 1 && medaillesDe('recif', 'course', ca - 0.01) === 2 && medaillesDe('recif', 'course', co) === 3);
verifier('course : pas de temps, pas de médaille', medaillesDe('recif', 'course', 0) === 0 && medaillesDe('recif', 'course', NaN) === 0);
const [pb, , po] = seuils('recif', 'perles');
verifier('perles : il faut atteindre le seuil', medaillesDe('recif', 'perles', pb - 1) === 0 && medaillesDe('recif', 'perles', pb) === 1 && medaillesDe('recif', 'perles', po + 20) === 3);
/** Les règles d'une mer en chantier servent encore à la prochaine qu'on ajoutera : on les essaie en refermant la dernière le temps d'un calcul. */
const enChantier = (faire) => { const c = merDe('cite'), e = c.epreuves; c.pret = false; delete c.epreuves; try { return faire(); } finally { c.pret = true; c.epreuves = e; } };
verifier('une mer en chantier n\'a pas de seuils', enChantier(() => seuils('cite', 'perles').join()) === '0,0,0' && seuils('cite', 'perles').join() !== '0,0,0');
let avant = 0, ordre = true, atteignable = true;
MERS.forEach((m, i) => { if (m.ouvre < avant) ordre = false; avant = m.ouvre; if (m.ouvre > 12 * i) atteignable = false; });
verifier('les mers s\'ouvrent dans l\'ordre, avec les seules médailles des mers d\'avant', ordre && atteignable && MERS[0].ouvre === 0, MERS.map((m) => m.ouvre).join(' / '));
verifier('la Traque : la créature part derrière et accélère', traqueA(0).metres === -TRAQUE.avance && traqueA(0).vitesse === TRAQUE.allure && traqueA(30).vitesse > traqueA(10).vitesse && traqueA(60).metres > traqueA(30).metres);
verifier('les scores s\'écrivent', formatScore('perles', 1) === '1 perle' && formatScore('perles', 42) === '42 perles' && formatScore('traque', 75.5) === '1:15.50' && formatScore('course', 0) === '-:--.--' && formatScore('duel', 2) === '2 rivaux battus');

// ---- un voyage, du premier plongeon à la dernière mer
const m = monde();
let o = m.neuf();
verifier('au départ : le récif, zéro médaille sur 60', o.ici === 'recif' && o.total() === 0 && o.maximum() === 60);
verifier('au départ : seul le récif est ouvert', o.ouverte('recif') && !o.ouverte('lanternes') && !o.ouverte('glaces') && !o.ouverte('emeraude') && !o.ouverte('cite'));
verifier('il manque 3 médailles pour la Baie, 9 pour les Glaces, 18 pour la Forêt, 28 pour la Cité', o.manque('lanternes') === 3 && o.manque('glaces') === 9 && o.manque('emeraude') === 18 && o.manque('cite') === 28 && o.prochaine().id === 'lanternes');
verifier('rien à annoncer au départ', o.nouvelles().length === 0);
verifier('on ne part pas vers une mer fermée', o.aller('lanternes') === false && o.ici === 'recif');

let r = o.noter('recif', 'perles', pb);
verifier('premier score : record, une médaille', r.record && r.ancien === 0 && r.avant === 0 && r.apres === 1 && o.score('recif', 'perles') === pb);
r = o.noter('recif', 'perles', pb - 5);
verifier('un score moins bon ne remplace rien', !r.record && r.avant === 1 && r.apres === 1 && o.score('recif', 'perles') === pb);
m.course.recif = ca; // un temps d'argent au contre-la-montre
verifier('le record de course compte, lu chez le jeu', o.medailles('recif', 'course') === 2 && o.medaillesMer('recif') === 3 && o.total() === 3);
verifier('à 3 médailles la Baie des Lanternes s\'ouvre', o.ouverte('lanternes') && !o.ouverte('glaces') && o.manque('glaces') === 6 && o.prochaine().id === 'glaces');
const neuves = o.nouvelles();
verifier('l\'ouverture s\'annonce une fois', neuves.length === 1 && neuves[0].id === 'lanternes' && o.nouvelles().length === 0);
verifier('on part pour la Baie', o.aller('lanternes') === true && o.ici === 'lanternes');

o = m.neuf(); // l'app se rouvre
verifier('la sauvegarde garde la mer, les scores et les annonces', o.ici === 'lanternes' && o.score('recif', 'perles') === pb && o.nouvelles().length === 0);
m.duels.recif = 4; m.duels.lanternes = 1;
verifier('quatre rivaux battus : trois médailles, pas quatre', o.medailles('recif', 'duel') === 3 && o.medailles('lanternes', 'duel') === 1);
o.noter('lanternes', 'traque', seuils('lanternes', 'traque')[1]);
o.noter('recif', 'traque', seuils('recif', 'traque')[0]);
verifier('à 9 médailles la Passe des Glaces s\'ouvre', o.total() === 10 && o.ouverte('glaces') && o.nouvelles().map((x) => x.id).join() === 'glaces', o.total() + ' médailles');
verifier('à 10 médailles la Forêt attend encore : il en manque 8', !o.ouverte('emeraude') && o.manque('emeraude') === 8 && o.prochaine().id === 'emeraude' && o.aller('emeraude') === false);
m.course.recif = co; m.course.lanternes = seuils('lanternes', 'course')[2]; m.duels.lanternes = 3;
o.noter('glaces', 'perles', seuils('glaces', 'perles')[1]);
verifier('à 18 médailles la Forêt d\'Émeraude s\'ouvre', o.total() === 18 && o.ouverte('emeraude') && o.nouvelles().map((x) => x.id).join() === 'emeraude' && o.aller('emeraude') === true, o.total() + ' médailles');
o.noter('emeraude', 'traque', seuils('emeraude', 'traque')[2]);
verifier('ses médailles comptent comme les autres', o.medaillesMer('emeraude') === 3 && o.total() === 21);
verifier('à 21 médailles la Cité attend encore : il en manque 7', !o.ouverte('cite') && o.manque('cite') === 7 && o.prochaine().id === 'cite' && o.aller('cite') === false);
o.noter('glaces', 'traque', seuils('glaces', 'traque')[2]); m.duels.glaces = 4;
verifier('à 27 médailles, toujours pas', o.total() === 27 && !o.ouverte('cite') && o.manque('cite') === 1 && o.nouvelles().length === 0, o.total() + ' médailles');
o.noter('glaces', 'perles', seuils('glaces', 'perles')[2]);
verifier('à 28 médailles la Cité Engloutie s\'ouvre', o.total() === 28 && o.ouverte('cite') && o.nouvelles().map((x) => x.id).join() === 'cite' && o.aller('cite') === true && o.ici === 'cite', o.total() + ' médailles');
verifier('c\'est la dernière : plus rien à ouvrir', o.prochaine() === null && MERS.every((x) => o.ouverte(x.id)));
o.noter('recif', 'perles', po); o.noter('recif', 'traque', seuils('recif', 'traque')[2]);
verifier('une mer en chantier reste fermée, même riche en médailles', enChantier(() => o.total() > merDe('cite').ouvre && !o.ouverte('cite') && o.prochaine() === null && o.manque('cite') === 0 && o.maximum() === 48), o.total() + ' médailles');
for (const x of MERS) { m.course[x.id] = seuils(x.id, 'course')[2]; m.duels[x.id] = 4; o.noter(x.id, 'perles', 999); o.noter(x.id, 'traque', 999); }
verifier('tout en or : 60 médailles, pas une de plus', o.total() === 60 && o.total() === o.maximum() && MERS.every((x) => o.medaillesMer(x.id) === 12), o.total() + ' médailles');
verifier('une mer inconnue n\'est pas ouverte', !o.ouverte('atlantide') && o.aller('atlantide') === false);

// ---- le passe des testeurs
const t = monde();
let p = t.neuf();
p.toutOuvrir(true);
verifier('le passe ouvre toutes les mers prêtes, sans donner de médaille', MERS.every((x) => p.ouverte(x.id) && p.manque(x.id) === 0) && p.total() === 0);
verifier('le passe n\'ouvre pas une mer en chantier', enChantier(() => !p.ouverte('cite') && p.ouverte('emeraude')));
p.aller('glaces');
p = t.neuf();
verifier('le passe se garde, la mer aussi', p.tout && p.ici === 'glaces');
p.toutOuvrir(false);
verifier('sans le passe, on revient au récif', !p.tout && p.ici === 'recif' && !p.ouverte('glaces'));

// ---- les sauvegardes abîmées
verifier('une sauvegarde illisible repart de zéro', monde('{pas du json').neuf().ici === 'recif' && monde('null').neuf().total() === 0 && monde('[]').neuf().ici === 'recif');
verifier('une mer fermée en sauvegarde ramène au récif', monde(JSON.stringify({ mer: 'glaces', scores: {} })).neuf().ici === 'recif');
verifier('une mer en chantier en sauvegarde ramène au récif', enChantier(() => monde(JSON.stringify({ mer: 'cite', tout: true })).neuf().ici) === 'recif' && monde(JSON.stringify({ mer: 'cite', tout: true })).neuf().ici === 'cite');
verifier('la mer du joueur existe toujours', merDe(monde(JSON.stringify({ mer: 'nimporte' })).neuf().ici).id === 'recif');

console.log(rates ? '\n' + rates + ' essai(s) raté(s)' : '\ntout est bon');
process.exit(rates ? 1 : 0);
