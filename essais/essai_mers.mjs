// Essai des mers : chaque circuit est contrôlé comme le récif l'a été. Tracé (longueur, virages, rien dans la ligne),
// course complète au pilote automatique (sans choc, anneaux), élans (veines et perles dans l'eau libre),
// et « rien ne reste planté » avec un pilotage au hasard.
// node essais/essai_mers.mjs            → toutes les mers
// node essais/essai_mers.mjs glaces     → une seule ; ajouter « plan » pour la voir dessinée
import { choisirCircuit, Piste, MONDE, hauteur, distance, distPiste, anneaux, perles, veines, bornes, ARCHES, COLONNES } from '../js/recif.js';
import { Moteur, DEG, commandesVides } from '../js/nage.js';
import { Pilote } from '../js/pilote.js';
import { CIRCUITS } from '../js/circuits.js';
import { MERS } from '../js/mers.js';

const DT = 1 / 60;
let rates = 0;
const verifier = (nom, ok, detail = '') => { console.log((ok ? 'ok    ' : 'RATÉ  ') + nom + (detail ? ' : ' + detail : '')); if (!ok) rates++; };
function hasard(graine) { let a = graine >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

/** Une course entière du pilote automatique sur le circuit en cours. */
export function courir(tours) {
  const piste = new Piste(), m = new Moteur();
  m.monde = MONDE;
  const d0 = piste.pointA(0), t0 = piste.tangenteA(0);
  m.reset(d0.x, d0.y, d0.z, Math.atan2(-t0.x, t0.z) / DEG);
  m.armerDepart();
  const pilote = new Pilote(m, piste), portes = anneaux(piste), cote = portes.map(() => null), parTour = [];
  let chocs = 0, sauts = 0, passes = 0, dernierS = piste.projeter(m.pos), progres = 0, fait = 0, debut = 0, t = 0, vmax = 0, plusBas = 0, soufflePire = 100, coince = false;
  m.evenements.choc = () => chocs++;
  m.evenements.saut = () => sauts++;
  while (fait < tours && t < 400) {
    m.pas(pilote.lire(), DT); t += DT;
    vmax = Math.max(vmax, m.vitesseMonde); plusBas = Math.min(plusBas, m.pos.y); soufflePire = Math.min(soufflePire, m.breath);
    const s = piste.projeter(m.pos);
    let ds = s - dernierS;
    if (ds > piste.longueur / 2) ds -= piste.longueur;
    if (ds < -piste.longueur / 2) ds += piste.longueur;
    progres += ds; dernierS = s;
    portes.forEach((g, i) => {
      const lx = m.pos.x - g.p.x, ly = m.pos.y - g.p.y, lz = m.pos.z - g.p.z, le = lx * g.t.x + ly * g.t.y + lz * g.t.z;
      const lat = Math.sqrt(Math.max(0, lx * lx + ly * ly + lz * lz - le * le));
      if (cote[i] !== null && Math.sign(le) !== Math.sign(cote[i]) && Math.abs(le) < 3 && lat < g.rayon) passes++;
      cote[i] = le;
    });
    if (Math.floor(progres / piste.longueur) > fait) { fait++; parTour.push(t - debut); debut = t; }
    if (distance(m.pos.x, m.pos.y, m.pos.z) < 0.2) { coince = true; break; }
  }
  return { temps: t, finie: fait === tours, parTour, chocs, sauts, passes, vmax, plusBas, soufflePire, coince };
}

/** Le plus petit rayon de virage de la ligne idéale, à plat, mesuré sur 12 m de corde. */
function rayonMini(piste) {
  const n = piste.points.length, K = 4;
  let mini = Infinity, ou = 0;
  for (let i = 0; i < n; i++) {
    const a = piste.points[(i - K + n) % n], b = piste.points[i], c = piste.points[(i + K) % n];
    const ab = Math.hypot(b.x - a.x, b.z - a.z), bc = Math.hypot(c.x - b.x, c.z - b.z), ca = Math.hypot(a.x - c.x, a.z - c.z);
    const aire = Math.abs((b.x - a.x) * (c.z - a.z) - (b.z - a.z) * (c.x - a.x)) / 2;
    const r = aire < 1e-6 ? Infinity : ab * bc * ca / (4 * aire);
    if (r < mini) { mini = r; ou = piste.cumul[i] / piste.longueur; }
  }
  return { mini, ou };
}

function securiteFond(m) {
  const sol = hauteur(m.pos.x, m.pos.z) + m.T.radius * 0.6;
  if (m.pos.y < sol && sol < 0.5) { m.pos.y = sol; if (!m.airborne && m.pitch < 0) m.pitch = 0; }
}
/** Pilotage au hasard : rend le plus long moment passé sans avancer d'un demi-mètre. */
function folie(piste, graine, secondes) {
  const h = hasard(graine), m = new Moteur(); m.monde = MONDE;
  const s0 = h() * piste.longueur, p = piste.pointA(s0), t = piste.tangenteA(s0);
  m.reset(p.x, p.y + 2 - h() * 4, p.z, Math.atan2(-t.x, t.z) / DEG + (h() - 0.5) * 90); m.armerDepart(); m.speed = 8 + h() * 10;
  let pire = 0, depuis = 0, ax = m.pos.x, ay = m.pos.y, az = m.pos.z, ou = '', enAir = 0, pireAir = 0, sx = 0, sy = 0, jusqua = 0, dehors = 0;
  const b = bornes();
  for (let k = 0; k < secondes * 60; k++) {
    const tt = k * DT;
    if (tt >= jusqua) { sx = h() * 2 - 1; sy = h() * 2 - 1; jusqua = tt + 0.3 + h() * 1.4; }
    const c = commandesVides(); c.sx = sx; c.sy = sy; c.kick = h() < 0.03; c.spin = h() < 0.004 ? (h() < 0.5 ? -1 : 1) : 0;
    m.pas(c, DT); securiteFond(m);
    if (Math.hypot(m.pos.x - ax, m.pos.y - ay, m.pos.z - az) > 0.5) { ax = m.pos.x; ay = m.pos.y; az = m.pos.z; depuis = 0; }
    else { depuis += DT; if (depuis > pire) { pire = depuis; ou = [m.pos.x.toFixed(1), m.pos.y.toFixed(1), m.pos.z.toFixed(1), m.airborne ? 'en l\'air' : 'dans l\'eau'].join(' '); } }
    enAir = m.airborne ? enAir + DT : 0; pireAir = Math.max(pireAir, enAir);
    if (m.pos.x < b.x0 || m.pos.x > b.x1 || m.pos.z < b.z0 || m.pos.z > b.z1) dehors++;
    if (!Number.isFinite(m.pos.x + m.pos.y + m.pos.z + m.speed)) return { pire: Infinity, ou: 'position perdue', pireAir, dehors };
  }
  return { pire, ou, pireAir, dehors };
}

function plan(piste) {
  const b = bornes(), W = 96, H = 34, g = [];
  for (let j = 0; j < H; j++) {
    let l = '';
    for (let i = 0; i < W; i++) {
      const x = b.x1 - i / (W - 1) * (b.x1 - b.x0), z = b.z1 - j / (H - 1) * (b.z1 - b.z0), h = hauteur(x, z);
      l += h > 0 ? '#' : h > -3 ? '+' : h > -9 ? '.' : h > -14 ? ' ' : '~';
    }
    g.push(l.split(''));
  }
  const poser = (x, z, c) => { const i = Math.round((b.x1 - x) / (b.x1 - b.x0) * (W - 1)), j = Math.round((b.z1 - z) / (b.z1 - b.z0) * (H - 1)); if (g[j] && g[j][i] !== undefined) g[j][i] = c; };
  piste.points.forEach((q, i) => poser(q.x, q.z, String(Math.floor(piste.cumul[i] / piste.longueur * 10))));
  for (const a of ARCHES) poser(a.x, a.z, 'A');
  for (const c of COLONNES) poser(c.x, c.z, 'O');
  console.log(g.map((l) => l.join('')).join('\n'));
}

const demande = process.argv.slice(2).filter((a) => a !== 'plan');
const mesures = {};
for (const mer of MERS) {
  if (!mer.pret || (demande.length && !demande.includes(mer.id))) continue;
  const def = CIRCUITS[mer.id] || null, c = choisirCircuit(def), piste = new Piste(), tours = c.tours;
  console.log('\n— ' + mer.nom + ' (' + tours + ' tours de ' + piste.longueur.toFixed(1) + ' m) —');
  if (process.argv.includes('plan')) plan(piste);
  if (def) {
    const r = rayonMini(piste);
    verifier('aucun virage sous 18 m de rayon', r.mini >= 18, r.mini.toFixed(1) + ' m à ' + (r.ou * 100).toFixed(0) + ' % du tour');
    const b = bornes();
    verifier('le circuit tient dans son fond', piste.points.every((p) => p.x > b.x0 + 15 && p.x < b.x1 - 15 && p.z > b.z0 + 15 && p.z < b.z1 - 15), 'x ' + b.x0.toFixed(0) + ' à ' + b.x1.toFixed(0) + ', z ' + b.z0.toFixed(0) + ' à ' + b.z1.toFixed(0));
  }
  // La ligne idéale est dans l'eau libre, à 2,5 m au moins de tout ce qui est solide.
  let serre = Infinity, ouSerre = 0, sec = 0;
  piste.points.forEach((p, i) => { const d = distance(p.x, p.y, p.z); if (d < serre) { serre = d; ouSerre = piste.cumul[i] / piste.longueur; } if (hauteur(p.x, p.z) > p.y - 2) sec++; });
  verifier('la ligne idéale passe au large de tout', serre >= (def ? 2.5 : 1.5) && sec === 0, 'au plus près ' + serre.toFixed(2) + ' m à ' + (ouSerre * 100).toFixed(0) + ' % du tour');
  // Le chenal est fermé par ses parois : à 13 m de la ligne idéale, le fond est remonté d'au moins 5 m.
  if (def) {
    let ouvert = 0;
    for (let i = 0; i < piste.points.length; i += 3) {
      const p = piste.points[i], t = piste.tangenteA(piste.cumul[i]), l = Math.hypot(t.x, t.z) || 1;
      for (const cote of [-1, 1]) { let haut = -99; for (let d = 6; d <= 26; d += 1) haut = Math.max(haut, hauteur(p.x + t.z / l * d * cote, p.z - t.x / l * d * cote)); if (haut < hauteur(p.x, p.z) + 5) ouvert++; }
    }
    verifier('le chenal a des parois des deux côtés, partout', ouvert === 0, ouvert + ' trou(s)');
  }
  // Anneaux, perles et veines dans l'eau libre.
  const ann = anneaux(piste), per = perles(piste), vei = veines();
  verifier('10 anneaux dans l\'eau libre', ann.length === 10 && ann.every((a) => distance(a.p.x, a.p.y, a.p.z) > 1.6 && a.p.y < -1), ann.map((a) => distance(a.p.x, a.p.y, a.p.z).toFixed(1)).join(' '));
  verifier('10 perles atteignables', per.length === 10 && per.every((q) => distance(q.p.x, q.p.y, q.p.z) > 0.8 && q.p.y < 2.6), per.map((q) => distance(q.p.x, q.p.y, q.p.z).toFixed(1)).join(' '));
  let pireVeine = Infinity; for (const v of vei) for (const q of v.pts) pireVeine = Math.min(pireVeine, distance(q.x, q.y, q.z));
  verifier('les veines coulent dans l\'eau libre', vei.length >= 3 && pireVeine > 1.2, vei.length + ' veines, au plus près ' + pireVeine.toFixed(2) + ' m, longueurs ' + vei.map((v) => v.longueur.toFixed(0)).join(' '));
  // Course au pilote automatique.
  const r = courir(tours);
  verifier('course finie sans un choc', r.finie && r.chocs === 0 && !r.coince, r.temps.toFixed(2) + ' s (tours ' + r.parTour.map((x) => x.toFixed(2)).join(' ') + '), chocs ' + r.chocs + ', sauts ' + r.sauts + ', anneaux ' + r.passes + ' / ' + tours * 10 + ', pointe ' + r.vmax.toFixed(1) + ' m/s, plus bas ' + r.plusBas.toFixed(1) + ' m, souffle au pire ' + r.soufflePire.toFixed(0));
  if (!def) verifier('le récif n\'a pas bougé : 57,90 s', Math.abs(r.temps - 57.9) < 0.011, r.temps.toFixed(3));
  mesures[mer.id] = r.temps;
  // Rien ne reste planté.
  let pire = 0, ou = '', pireAir = 0, dehors = 0;
  for (let g = 1; g <= 60; g++) { const f = folie(piste, g * 7919, 30); if (f.pire > pire) { pire = f.pire; ou = f.ou + ' (graine ' + g + ')'; } pireAir = Math.max(pireAir, f.pireAir); dehors += f.dehors; }
  verifier('pilotage au hasard : rien ne reste planté', pire < 1.0 && pireAir < 6, 'plus long arrêt ' + pire.toFixed(2) + ' s' + (pire > 0.3 ? ' vers ' + ou : '') + ', plus long vol ' + pireAir.toFixed(1) + ' s');
  verifier('pilotage au hasard : personne ne sort du monde', dehors === 0, dehors + ' image(s) hors du fond');
}
choisirCircuit(null);
console.log('\ntemps du pilote : ' + Object.entries(mesures).map(([k, v]) => k + ' ' + v.toFixed(2) + ' s').join(', '));
console.log(rates ? rates + ' essai(s) raté(s)' : 'tout est bon');
process.exit(rates ? 1 : 0);
