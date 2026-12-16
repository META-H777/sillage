// Essai de la musique, sans navigateur et sans rien faire entendre : relit la partition des cinq mers note par note.
//   node essais/essai_musique.mjs
// Vérifie que tout est dans le ton, que les grilles tombent juste, que chaque instrument existe et couvre ses notes, que chaque
// note fabriquée est juste et propre, et que la bande-son du récif n'a pas bougé.
import { createHash } from 'node:crypto';
import { MUSIQUES, ACCENT, sous, dansAccord, gravir, quinteOuOctave } from '../js/musiques.js';
import { Sons } from '../js/son.js';
import { FABRIQUES, hz } from '../js/instruments.js';
import { MERS } from '../js/mers.js';

let echecs = 0;
const dire = (bon, texte) => { if (!bon) echecs++; console.log((bon ? '  ok   ' : '  ÉCHEC ') + texte); };
const classe = (n) => ((n % 12) + 12) % 12, midi = (f) => 69 + 12 * Math.log2(f / 440);
const MOTEUR = ['tom', 'souffle', 'claque']; // les percussions que le moteur sait jouer seul
const F = 44100;
const TOUR = [587.33, 739.99, 880, 1174.66, 1479.98, 1760]; // le carillon de fin de tour ; le secret et la réussite en sont le début

console.log('\nLes mers et leur couleur');
const ids = (Array.isArray(MERS) ? MERS : Object.values(MERS)).map((m) => m.id);
dire(ids.length === 5 && ids.every((id) => MUSIQUES[id]), `chaque mer a sa musique : ${ids.join(', ')}`);
dire(new Set(ids.map((id) => JSON.stringify(MUSIQUES[id].accords.map((a) => a.basse)))).size === 5, 'cinq suites d\'accords différentes');
dire(new Set(ids.map((id) => (MUSIQUES[id].melodie || { de: 'cloches' }).de)).size === 5, 'cinq instruments différents pour le thème : ' + ids.map((id) => (MUSIQUES[id].melodie || { de: 'cloches' }).de).join(', '));

for (const id of ids) {
  const M = MUSIQUES[id], noms = Object.keys(M.instruments), E = M.effets;
  console.log('\n' + id);
  // ---- harmonie. Le récif chante en gamme de cinq notes mais ses accords sont en ré majeur entier.
  const mode = id === 'recif' ? [2, 4, 6, 7, 9, 11, 1] : M.mode, dedans = (n) => mode.includes(classe(n));
  const faux = [];
  M.accords.forEach((a, i) => { for (const n of [a.basse, ...a.nappe, ...(a.jeu || []), ...(a.appel || [])]) if (!dedans(n)) faux.push(`accord ${i + 1} : ${n}`); });
  M.phrases.forEach((p, i) => p.forEach(([, n]) => { if (!dedans(n)) faux.push(`phrase ${i + 1} : ${n}`); if (!dedans(sous(n, M.crans, M.mode))) faux.push(`seconde voix ${i + 1}`); }));
  for (const f of [...E.gamme, ...E.perles, ...E.anneau, ...E.esquive, ...E.bip]) if (!dedans(Math.round(midi(f))) || Math.abs(midi(f) - Math.round(midi(f))) > 0.03) faux.push('bruitage ' + f);
  for (const n of E.arrivee) if (!dedans(n)) faux.push('arrivée ' + n);
  dire(!faux.length, 'toutes les notes sont dans le mode' + (faux.length ? ' : ' + faux.slice(0, 6).join(', ') : ''));
  dire(M.accords.length === 8 && M.accords.every((a) => a.nappe.length === 4), 'huit accords de quatre voix');
  dire([4, 8].includes(M.phrases.length) && M.phrases.every((p) => p.every(([pas, , long], i) => pas >= 0 && pas + long <= 34 && (!i || pas >= p[i - 1][0] + 2))), `${M.phrases.length} phrases, dans la mesure`);
  // ---- frottements : une note tenue du thème ne doit pas être à un demi-ton d'une voix de la nappe, dans la même octave
  if (id !== 'recif') {
    const frotte = [];
    M.accords.forEach((a, i) => { for (const [pas, n, long] of M.phrases[i % M.phrases.length]) if (long >= 4) for (const v of a.nappe) if (Math.abs(v - n) === 1) frotte.push(`accord ${i + 1}, pas ${pas}`); });
    dire(!frotte.length, 'le thème ne frotte contre aucune voix tenue' + (frotte.length ? ' : ' + frotte.join(', ') : ''));
    const serres = M.accords.flatMap((a, i) => a.nappe.flatMap((x, j) => a.nappe.slice(j + 1).filter((y) => Math.abs(x - y) === 1).map(() => i + 1)));
    dire(!serres.length, 'aucun demi-ton dans la nappe');
    dire(M.accords.every((a) => { const q = a.basse + 12 + quinteOuOctave(a); return a.nappe.every((v) => Math.abs(v - q) !== 1); }), 'la quinte de la basse ne heurte pas la nappe');
    dire(M.accords.every((a) => E.gamme.every((f, i) => { const n = Math.round(midi(dansAccord(f, a.nappe))), p = i ? Math.round(midi(dansAccord(E.gamme[i - 1], a.nappe))) : 0; return a.nappe.some((v) => classe(v) === classe(n)) && n >= p; })), 'le battement de Nao joue toujours une note de l\'accord, et monte avec la chaîne');
    let ecart = 0;
    const justes = M.accords.every((a) => [TOUR, E.anneau, E.esquive, E.medailles].every((motif) => gravir(motif, a.nappe).every((f, i, L) => {
      const n = Math.round(midi(f)); ecart = Math.max(ecart, Math.abs(n - Math.round(midi(motif[i]))));
      return a.nappe.some((v) => classe(v) === classe(n)) && (!i || f > L[i - 1]);
    })));
    dire(justes && ecart <= 5, `anneau, esquive, médailles et fin de tour montent dans l'accord qui sonne (décalés de ${ecart} demi-tons au plus)`);
  }
  // ---- rythme
  const grilles = M.percussions.every((p) => [16, 32].includes(p.pas.length) && [...p.pas].every((c) => c in ACCENT));
  dire(grilles, `${M.percussions.length} grilles de percussions de 16 ou 32 pas`);
  dire(M.annonce.every(([p]) => p >= 0 && p < 32) && M.basse.calme.concat(M.basse.vive).every(([p]) => p >= 0 && p < 16), 'basse et annonce tombent dans la mesure');
  dire(M.echo.gauche <= 1 && M.echo.droite <= 1 && M.echo.boucle < 0.6 && [M.echo.gauche, M.echo.droite].every((e) => Math.abs(e / 0.15 - Math.round(e / 0.15)) < 1e-6), 'l\'écho tombe sur la grille et s\'éteint');
  // ---- instruments : chacun existe, couvre ses notes à moins de six demi-tons, et sert à quelque chose
  const usage = new Map(), sert = (de, n) => { if (!usage.has(de)) usage.set(de, []); usage.get(de).push(n); };
  M.percussions.forEach((p) => sert(p.de, p.n)); M.annonce.forEach(([, de, n]) => sert(de, n)); M.vague.plus.forEach(([, de, n]) => sert(de, n));
  if (M.pied.corps) sert(M.pied.corps[0], M.pied.corps[1]);
  if (M.arpege.de) M.accords.forEach((a) => a.jeu.forEach((n) => sert(M.arpege.de, n)));
  if (M.arpege.de) dire(M.accords.every((a) => M.arpege.ordre.every((v) => v < a.jeu.length)), 'l\'arpège trouve toutes ses notes');
  if (M.melodie) M.phrases.forEach((p) => p.forEach(([, n]) => { sert(M.melodie.de, n); sert(M.melodie.de, sous(n, M.crans, M.mode)); if (M.melodie.pointe) sert(M.melodie.pointe.de, n + M.melodie.pointe.plus); }));
  if (M.lointain) M.accords.forEach((a) => (a.appel || []).forEach((n) => sert(M.lointain.de, n)));
  if (M.fete) { E.arrivee.forEach((n) => sert(M.fete.de, n)); if (M.fete.plus) sert(M.fete.plus[0], M.fete.plus[1]); }
  const inconnus = [...usage.keys()].filter((d) => !MOTEUR.includes(d) && (!noms.includes(d) || !FABRIQUES[d])), oisifs = noms.filter((n) => !usage.has(n));
  dire(!inconnus.length && !oisifs.length, `${noms.length} instruments, tous fabriqués et tous joués` + (inconnus.length ? ' ; inconnus : ' + inconnus : '') + (oisifs.length ? ' ; inutiles : ' + oisifs : ''));
  let loin = 0, quoi = '', valeurs = 0, faussees = [], sales = [];
  const t0 = performance.now(); let pire = 0;
  for (const nom of noms) {
    const L = FABRIQUES[nom](F), nums = L.map(([m]) => m);
    for (const n of usage.get(nom) || []) { const d = Math.min(...nums.map((m) => Math.abs(m - n))); if (d > loin) { loin = d; quoi = nom + ' ' + n; } }
    for (const [m, recette] of L) {
      const t1 = performance.now(), d = recette(); pire = Math.max(pire, performance.now() - t1); valeurs += d.length;
      let crete = 0, moyenne = 0, fou = false; for (const x of d) { if (!Number.isFinite(x)) fou = true; crete = Math.max(crete, Math.abs(x)); moyenne += x; }
      if (fou || Math.abs(crete - 1) > 1e-3 || Math.abs(moyenne / d.length) > 0.01 || Math.abs(d[d.length - 1]) > 0.02 || Math.abs(d[0]) > 0.25) sales.push(nom + ' ' + m);
      if (m > 40) { // justesse : l'énergie à la note juste doit dépasser celle à 25 centièmes de part et d'autre (un chœur bat de ± 9)
        const f = hz(m), n = Math.min(d.length, Math.floor(F * 0.9)), i0 = Math.min(Math.floor(F * 0.08), d.length - n), e = (g) => { let a = 0, b = 0; for (let i = 0; i < n; i++) { const w = 0.5 - 0.5 * Math.cos(2 * Math.PI * i / n), p = 2 * Math.PI * g * i / F; a += d[i0 + i] * w * Math.cos(p); b += d[i0 + i] * w * Math.sin(p); } return a * a + b * b; };
        if (!(e(f) > e(f * 1.0145) && e(f) > e(f / 1.0145))) faussees.push(nom + ' ' + m);
      }
    }
  }
  if (noms.length) {
    dire(loin <= 5, `aucune note transposée de plus de cinq demi-tons (au pire ${loin} : ${quoi})`);
    dire(!faussees.length, 'chaque note fabriquée est juste' + (faussees.length ? ' ; fausses : ' + faussees.join(', ') : ''));
    dire(!sales.length, 'aucun claquement, aucune valeur folle' + (sales.length ? ' : ' + sales.join(', ') : ''));
    const mo = valeurs * 4 / 1e6;
    dire(mo < 9, `${mo.toFixed(1)} Mo de notes en mémoire, fabriquées en ${Math.round(performance.now() - t0)} ms (contrôles compris), ${Math.round(pire)} ms pour la plus longue`);
  }
}

console.log('\nLe récif');
const { effets, volume, ...recif } = MUSIQUES.recif;
const empreinte = createHash('sha256').update(JSON.stringify([recif, effets])).digest('hex').slice(0, 16);
dire(volume === 1 && empreinte === '9aff228ef5cf58e6', `la partition d'origine est intacte (${empreinte})`); // changée exprès ? recopier ici la nouvelle empreinte
// Les petits motifs du joueur : intacts au récif et sous le thème enregistré du menu, calés sur l'accord ailleurs.
const faux = (mer, pas, themeJoue = false) => Object.assign(Object.create(Sons.prototype), { couleur: MUSIQUES[mer], actif: true, themeJoue, ctx: { currentTime: 5 }, tPas: 5, pas });
dire([0, 40, 100, 250].every((pas) => faux('recif', pas).motif(TOUR) === TOUR && faux('recif', pas).accorder(660) === 660 && faux('cite', pas, true).motif(TOUR) === TOUR), 'les motifs du joueur y restent comme ils sont écrits, et sous le thème du menu aussi');
dire(faux('cite', 70).motif(TOUR).every((f) => MUSIQUES.cite.accords[2].nappe.some((v) => classe(v) === classe(Math.round(midi(f))))), 'dans la Cité, le carillon suit l\'accord du moment');

console.log(echecs ? `\n${echecs} échec(s)\n` : '\nTout est bon.\n');
process.exit(echecs ? 1 : 0);
