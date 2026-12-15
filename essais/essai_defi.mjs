// Essai du défi du jour : tirage par la date, niveaux, paiement une fois par jour, série, sauvegarde. Lancer : node essais/essai_defi.mjs
import { Defis, DEFIS, PRIMES, numeroDuJour, defiNumero, formatReste } from '../js/defi.js';

let rates = 0;
const verifier = (nom, ok, detail = '') => { if (!ok) rates++; console.log((ok ? 'ok    ' : 'RATÉ  ') + nom + (detail ? ' : ' + detail : '')); };

// Un appareil de test : une sauvegarde en mémoire et une horloge qu'on avance à la main.
let sauvegarde = null, date = new Date(2026, 11, 15, 9, 30);
const lire = () => sauvegarde, ecrire = (t) => { sauvegarde = t; }, maintenant = () => new Date(date);
const lendemain = (n = 1) => { date = new Date(date.getFullYear(), date.getMonth(), date.getDate() + n, 9, 30); };
const course = (o = {}) => ({ anneaux: 0, chaine: 0, chocs: 9, propres: 0, meilleurTour: Infinity, ...o });
// La course qui réussit, ou rate, le défi d'un jour donné à un niveau donné.
const gagnante = (d, niveau) => { const c = d.cibles[niveau]; return course({ anneaux: 30, chaine: 8, chocs: 0, propres: 6, meilleurTour: 20 }); };
const perdante = () => course();

// Tirage
const j0 = numeroDuJour(date);
let memes = 0, vus = new Set();
for (let j = j0; j < j0 + 60; j++) { if (defiNumero(j).id === defiNumero(j + 1).id) memes++; vus.add(defiNumero(j).id); }
verifier('jamais le même défi deux jours de suite', memes === 0);
verifier('tous les défis passent', vus.size === DEFIS.length, vus.size + ' sur ' + DEFIS.length);
verifier('le jour change à minuit, heure de l\'appareil', numeroDuJour(new Date(2026, 11, 15, 23, 59)) === j0 && numeroDuJour(new Date(2026, 11, 16, 0, 1)) === j0 + 1);
verifier('chaque défi a 4 cibles et des textes', DEFIS.every((d) => d.cibles.length === 4 && d.cibles.every((c) => d.texte(c).length > 10 && d.suivi(0, c).length > 3)));
console.log('  ' + [0, 1, 2, 3, 4].map((k) => defiNumero(j0 + k).nom).join(' → '));

// Premier jour, joueur sans médaille
let D = new Defis(lire, ecrire, maintenant);
let d = D.duJour(0);
verifier('défi du jour décrit', d.nom && d.texte && !d.fait && d.serie === 0, d.nom + ' — ' + d.texte);
verifier('prime du niveau 0 sans série', d.prime === PRIMES.niveaux[0] && d.bonus === 0, String(d.prime));
verifier('compte à rebours jusqu\'à minuit', Math.abs(d.reste - 14.5 * 3600000) < 1000, formatReste(d.reste));
let r = D.finir(perdante(), 0);
verifier('course ratée : rien payé, défi toujours ouvert', !r.reussi && r.prime === 0 && !D.fait, r.texte);
r = D.finir(gagnante(defiNumero(j0), 0), 0);
verifier('course réussie : payé', r.reussi && r.prime === PRIMES.niveaux[0] && D.fait && r.serie === 1, r.texte + ' +' + r.prime);
r = D.finir(gagnante(defiNumero(j0), 0), 0);
verifier('deuxième réussite du jour : pas payée deux fois', r.reussi && r.deja && r.prime === 0);
verifier('suivi après réussite', D.suivre(perdante(), 0).etat === 'fait');
verifier('meilleur essai gardé', D.duJour(0).essai.length > 0, D.duJour(0).essai);

// Sauvegarde relue
D = new Defis(lire, ecrire, maintenant);
verifier('sauvegarde relue', D.fait && D.serie === 1 && D.duJour(0).fait);

// Le niveau ne bouge pas en cours de journée, même si le joueur gagne une médaille
verifier('niveau fixé pour la journée', D.duJour(3).cible === defiNumero(j0).cibles[0]);

// Lendemain : nouveau défi, niveau recalculé, série qui continue
lendemain();
d = D.duJour(2);
verifier('lendemain : nouveau défi, pas encore fait', !d.fait && d.id === defiNumero(j0 + 1).id && d.id !== defiNumero(j0).id, d.nom);
verifier('lendemain : niveau 2', d.cible === defiNumero(j0 + 1).cibles[2]);
verifier('série de 1 jour : +10', d.serie === 1 && d.bonus === 10 && d.prime === PRIMES.niveaux[2] + 10, String(d.prime));
r = D.finir(gagnante(defiNumero(j0 + 1), 2), 2);
verifier('deuxième jour réussi : série de 2', r.reussi && r.serie === 2 && r.prime === PRIMES.niveaux[2] + 10, r.texte);
verifier('après réussite la prime affichée ne change pas', D.duJour(2).prime === PRIMES.niveaux[2] + 10 && D.duJour(2).serie === 2);

// Un jour sauté : la série repart de zéro
lendemain(2);
d = D.duJour(2);
verifier('jour sauté : série perdue', d.serie === 0 && d.bonus === 0, 'série ' + d.serie);
r = D.finir(gagnante(defiNumero(j0 + 3), 2), 2);
verifier('nouvelle série à 1', r.serie === 1 && r.prime === PRIMES.niveaux[2]);

// La prime de série est plafonnée
for (let k = 0; k < 9; k++) { lendemain(); D.finir(gagnante(defiNumero(numeroDuJour(date)), 2), 2); }
lendemain();
d = D.duJour(3);
verifier('prime de série plafonnée', d.serie === 10 && d.bonus === PRIMES.serieMax, 'série ' + d.serie + ', bonus ' + d.bonus);

// Suivi en course, défi par défi
for (const def of DEFIS) {
  let s = null, dd = new Date(2026, 0, 1);
  while (defiNumero(numeroDuJour(dd)).id !== def.id) dd = new Date(dd.getFullYear(), dd.getMonth(), dd.getDate() + 1);
  const X = new Defis(() => null, () => {}, () => dd);
  const debut = X.suivre(course({ chocs: 0 }), 1), fin = X.suivre(course({ anneaux: 30, chaine: 8, chocs: 0, propres: 6, meilleurTour: 20 }), 1);
  const rate = X.suivre(course(), 1);
  const ok = def.aLaFin ? (debut.etat === 'cours' && rate.etat === 'rate') : (debut.etat === 'cours' && fin.etat === 'bon');
  verifier('suivi « ' + def.nom + ' »', ok, debut.texte + ' → ' + (def.aLaFin ? rate.texte : fin.texte));
  verifier('  gagné à l\'arrivée', X.finir(course({ anneaux: 30, chaine: 8, chocs: 0, propres: 6, meilleurTour: 20 }), 1).prime === PRIMES.niveaux[1]);
}

// Sauvegardes abîmées ou trafiquées
for (const mauvais of ['', 'pas du json', '[]', '{"jour":"x","serie":-5,"niveau":99,"fait":"oui","meilleur":"beaucoup"}', '{"serie":1e99}']) {
  const X = new Defis(() => mauvais, () => {}, maintenant);
  const y = X.duJour(1);
  verifier('sauvegarde abîmée tolérée (' + (mauvais.slice(0, 14) || 'vide') + ')', !y.fait && y.serie === 0 && y.prime === PRIMES.niveaux[1] && Number.isFinite(y.reste));
}
verifier('durées lisibles', formatReste(5 * 3600000 + 12 * 60000) === '5 h 12' && formatReste(43 * 60000) === '43 min' && formatReste(10000) === 'moins d\'une minute');

console.log(rates ? rates + ' vérification(s) ratée(s)' : 'tout est bon');
process.exit(rates ? 1 : 0);
