// Essai du 1 contre 1, sans réseau : deux joueurs reliés par un faux fil, qui met 80 ms à porter chaque message.
// node essais/essai_versus.mjs
import { Versus, hasardCommun, RETARD, ELAN } from '../js/versus.js';
import { nouveauCode, lireCode, LETTRES } from '../js/liaison.js';

let rates = 0;
const verifier = (nom, ok, detail = '') => { console.log((ok ? 'ok    ' : 'RATÉ  ') + nom + (detail ? ' : ' + detail : '')); if (!ok) rates++; };

// Une horloge à la main et une file de messages : tout l'essai est rejouable à l'identique.
let heure = 0;
const file = [];
const avancer = (ms) => { const fin = heure + ms; for (;;) { file.sort((a, b) => a.t - b.t); if (!file.length || file[0].t > fin) break; const e = file.shift(); heure = e.t; e.f(); } heure = fin; };
class Fil {
  constructor(decalage) { this.lie = false; this.autre = null; this.recu = () => {}; this.decalage = decalage; }
  heureHote() { return heure + this.decalage; }
  dans(h) { return h - this.heureHote(); }
  envoyer(m) { if (!this.lie) return; const copie = JSON.parse(JSON.stringify(m)), a = this.autre; file.push({ t: heure + 80, f: () => { if (a.lie) a.recu(copie); } }); }
  fermer() { this.lie = false; }
}
function paire(versionB = '3') {
  const departs = { a: null, b: null }, dits = { a: [], b: [] };
  const fa = new Fil(0), fb = new Fil(0); fa.autre = fb; fb.autre = fa;
  const a = new Versus({ version: '3', moi: { nom: 'Azur', robe: 'corail' }, partir: (dans, graine) => { departs.a = { quand: heure + dans, graine }; }, dire: (t) => dits.a.push(t) });
  const b = new Versus({ version: versionB, moi: { nom: 'Ondine', robe: 'nao' }, partir: (dans, graine) => { departs.b = { quand: heure + dans, graine }; }, dire: (t) => dits.b.push(t) });
  fa.recu = (m) => a.recevoir(m); fb.recu = (m) => b.recevoir(m);
  a.ouvrir(fa, 'ABCDE'); b.rejoindre(fb, 'ABCDE');
  fa.lie = fb.lie = true; a.etat('lie'); b.etat('lie');
  avancer(200);
  return { a, b, fa, fb, departs, dits };
}

// ---- les codes
const codes = Array.from({ length: 200 }, () => nouveauCode());
verifier('les codes font cinq signes sans lettre trompeuse', codes.every((c) => c.length === 5 && [...c].every((l) => LETTRES.includes(l)) && !/[ILO01]/.test(c)));
verifier('un code se lit tapé en minuscules, ou dans un lien collé', lireCode(' k7m2x ') === 'K7M2X' && lireCode('https://exemple.fr/sillage/?muet&duel=K7M2X') === 'K7M2X' && lireCode('abc') === '');
const h1 = hasardCommun(12345), h2 = hasardCommun(12345), h3 = hasardCommun(12346);
const s1 = [h1(), h1(), h1()], s2 = [h2(), h2(), h2()], s3 = [h3(), h3(), h3()];
verifier('la même graine donne le même hasard aux deux joueurs', s1.join() === s2.join() && s1.join() !== s3.join() && s1.every((v) => v >= 0 && v < 1));

// ---- se trouver, se dire prêt, partir ensemble
{
  const { a, b, departs } = paire();
  verifier('les deux joueurs se voient dans le salon', a.phase === 'salon' && b.phase === 'salon' && a.nomLui === 'Ondine' && b.nomLui === 'Azur' && a.lui.robe === 'nao' && b.lui.robe === 'corail');
  a.pret(); avancer(200);
  verifier('un seul prêt ne lance rien', departs.a === null && b.lui.pret === true && a.phase === 'salon');
  b.pret(); avancer(200);
  verifier('les deux prêts : le départ est donné', a.phase === 'course' && b.phase === 'course' && departs.a && departs.b);
  verifier('au même instant et avec le même hasard pour les deux', Math.abs(departs.a.quand - departs.b.quand) < 1 && departs.a.graine === departs.b.graine, 'écart ' + Math.abs(departs.a.quand - departs.b.quand).toFixed(1) + ' ms, marge ' + ELAN + ' ms');

  // ---- la course : Azur nage à 13 m/s, Ondine à 12 m/s, tout droit ; une image tous les dixièmes de seconde.
  let ecA = null, ecB = null, poseB = null;
  for (let k = 1; k <= 300; k++) {
    const t = k * 0.1;
    a.image(t, 13 * t, -5, 0, 90, 0, 0, 13 * t);
    b.image(t, 12 * t, -5, 2, 90, 0, 0, 12 * t);
    avancer(100);
    if (k === 200) { ecA = a.ecart(t, 13 * t); ecB = b.ecart(t, 12 * t); poseB = b.pose(t); }
  }
  // À t = 20 s : Azur est à 260 m, Ondine à 240 m. Ondine passera à 260 m à 21,67 s ; Azur était à 240 m à 18,46 s.
  verifier('celui qui est derrière lit son retard', ecB !== null && Math.abs(ecB - (20 - 240 / 13)) < 0.05, ecB === null ? 'rien' : ecB.toFixed(2) + ' s (attendu +1,54)');
  verifier('celui qui est devant lit son avance', ecA !== null && ecA < 0 && Math.abs(ecA + (20 - 240 / 13)) < 0.25, ecA === null ? 'rien' : ecA.toFixed(2) + ' s (attendu vers −1,54)');
  verifier('l\'autre est montré là où il était un quart de seconde plus tôt', poseB && Math.abs(poseB[1] - 13 * (20 - RETARD)) < 0.05 && Math.abs(poseB[7] - 13 * (20 - RETARD)) < 0.05, poseB ? 'x = ' + poseB[1].toFixed(2) : 'rien');

  // ---- l'arrivée
  a.finir(57.2); avancer(200);
  verifier('le premier arrivé attend le verdict', a.verdict().etat === 'devant' && b.lui.fini === 57.2 && b.verdict().etat === 'encours');
  b.finir(58.5); avancer(200);
  const va = a.verdict(), vb = b.verdict();
  verifier('le plus rapide gagne, des deux côtés', va.etat === 'gagne' && vb.etat === 'perdu' && Math.abs(va.ecart - 1.3) < 1e-6 && Math.abs(vb.ecart - 1.3) < 1e-6);
  verifier('la manche est comptée une fois', a.manches.join() === '1,0' && b.manches.join() === '0,1');

  // ---- la revanche
  b.pret(); avancer(200); a.pret(); avancer(200);
  verifier('la revanche repart de zéro', a.phase === 'course' && a.images.length === 0 && a.moi.fini === null && a.lui.fini === null && b.images.length === 0);
  b.quitter(); avancer(400);
  verifier('celui qui reste apprend que l\'autre est parti', a.lui.parti === true && !a.relie);
  a.finir(60); 
  verifier('et gagne par forfait', a.verdict().etat === 'forfait' && a.manches.join() === '2,0');
}

// ---- deux versions différentes du jeu ne jouent pas ensemble
{
  const { a, b } = paire('2');
  verifier('deux versions différentes refusent le duel', a.phase === 'erreur' && a.erreur === 'version' && b.phase === 'erreur' && b.erreur === 'version');
}

console.log(rates ? rates + ' essai(s) raté(s)' : 'tout est bon');
process.exit(rates ? 1 : 0);
