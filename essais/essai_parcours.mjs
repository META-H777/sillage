// Essai du parcours enrichi : la galerie secrète, les veines de courant, les perles, les anneaux décalés.
// Lancer : node essais/essai_parcours.mjs
import { Piste, MONDE, hauteur, hauteurAvant, distance, distGalerie, GALERIE, GALERIE_FOND, veines, veineA, VEINE, perles, anneaux, COURANT, RAYON_PERLE, ELAN_PERLE, GLISSE_PERLE } from '../js/recif.js';
import { Moteur, DEG, clamp, deltaAngle, commandesVides } from '../js/nage.js';
import { Pilote } from '../js/pilote.js';

let rates = 0;
const verifier = (nom, ok, detail = '') => { if (!ok) rates++; console.log((ok ? 'ok    ' : 'RATÉ  ') + nom + (detail ? ' : ' + detail : '')); };
const piste = new Piste(), DT = 1 / 60, f = (v, n = 2) => v.toFixed(n);

/** Un nageur qui vise une suite de points : il bat en rythme et passe au point suivant quand il arrive à « pres » mètres. */
function nager(depart, cap, vitesse, cibles, { secondes = 14, pres = 2.2, battre = true, elans = [] } = {}) {
  const m = new Moteur(); m.monde = MONDE;
  m.reset(depart.x, depart.y, depart.z, cap); m.armerDepart(); m.speed = vitesse;
  let chocs = 0, k = 0, t = 0;
  m.evenements.choc = (angle) => { if (angle >= m.T.frontalAngle) chocs++; };
  const trace = [], cotes = elans.map(() => null);
  for (; t < secondes && k < cibles.length; t += DT) {
    const c = commandesVides(), q = cibles[k];
    m.breath = m.T.breathCapacity;
    if (!m.airborne) {
      const tx = q.x - m.pos.x, ty = q.y - m.pos.y, tz = q.z - m.pos.z, plat = Math.hypot(tx, tz);
      c.sx = clamp(deltaAngle(m.yaw, Math.atan2(-tx, tz) / DEG) / 22, -1, 1);
      c.sy = clamp(deltaAngle(m.pitch, clamp(Math.atan2(ty, Math.max(0.01, plat)) / DEG, -55, 55)) / 15, -1, 1);
      if (battre && m.clock - m.lastKickTime >= m.T.beatPeriod - 0.5 / 60) c.kick = true;
    }
    m.pas(c, DT);
    trace.push({ x: m.pos.x, y: m.pos.y, z: m.pos.z, v: m.vitesseMonde, air: m.airborne });
    // Les perles données poussent comme en jeu : un élan à chaque passage.
    elans.forEach((a, i) => {
      const lx = m.pos.x - a.p.x, ly = m.pos.y - a.p.y, lz = m.pos.z - a.p.z, axe = lx * a.t.x + ly * a.t.y + lz * a.t.z;
      if (cotes[i] !== null && Math.sign(axe) !== Math.sign(cotes[i]) && Math.abs(axe) < 3 && Math.sqrt(Math.max(0, lx * lx + ly * ly + lz * lz - axe * axe)) < a.rayon) m.elan(ELAN_PERLE, GLISSE_PERLE);
      cotes[i] = axe;
    });
    // Un point est passé quand on le frôle, ou quand on l'a dépassé (à pleine vitesse on ne fait pas demi-tour).
    const suivant = cibles[k + 1] || { x: q.x + (q.x - (cibles[k - 1] || depart).x), y: q.y, z: q.z + (q.z - (cibles[k - 1] || depart).z) };
    const depasse = (m.pos.x - q.x) * (suivant.x - q.x) + (m.pos.z - q.z) * (suivant.z - q.z) > 0 && Math.hypot(q.x - m.pos.x, q.y - m.pos.y, q.z - m.pos.z) < 6;
    if (Math.hypot(q.x - m.pos.x, q.y - m.pos.y, q.z - m.pos.z) < pres || depasse) k++;
  }
  return { m, chocs, atteints: k, temps: t, trace };
}
/** Vrai si la trace traverse le disque de la perle (ou de l'anneau). */
function traverse(trace, a) {
  let avant = null;
  for (const p of trace) {
    const lx = p.x - a.p.x, ly = p.y - a.p.y, lz = p.z - a.p.z, axe = lx * a.t.x + ly * a.t.y + lz * a.t.z;
    const cote = Math.sqrt(Math.max(0, lx * lx + ly * ly + lz * lz - axe * axe));
    if (avant !== null && Math.sign(axe) !== Math.sign(avant) && Math.abs(axe) < 3 && cote < a.rayon) return true;
    avant = axe;
  }
  return false;
}
const surLaLigne = (s, lat = 0) => { const p = piste.pointA(s), t = piste.tangenteA(s), l = Math.hypot(t.x, t.z) || 1; return { x: p.x + t.z / l * lat, y: p.y, z: p.z - t.x / l * lat, cap: Math.atan2(-t.x, t.z) / DEG }; };

// ------------------------------------------------------------------ la galerie
let pire = 0, n = 0;
for (let x = -100; x <= 100; x += 1.7) for (let z = -62; z <= 62; z += 1.3) if (distGalerie(x, z) > 6) { pire = Math.max(pire, Math.abs(hauteur(x, z) - hauteurAvant(x, z))); n++; }
verifier('hors de la galerie, le relief n\'a pas bougé', pire === 0, n + ' points comparés');
let libre = Infinity, fondMax = -Infinity, long = 0;
for (let i = 0; i < GALERIE.length - 1; i++) {
  const [ax, az] = GALERIE[i], [bx, bz] = GALERIE[i + 1], l = Math.hypot(bx - ax, bz - az);
  long += l;
  for (let d = 0; d <= l; d += 0.5) {
    const x = ax + (bx - ax) * d / l, z = az + (bz - az) * d / l;
    libre = Math.min(libre, distance(x, -7.6, z));
    fondMax = Math.max(fondMax, hauteur(x, z));
  }
}
verifier('la galerie est creusée d\'un bout à l\'autre', fondMax < GALERIE_FOND + 0.6, 'fond le plus haut ' + f(fondMax) + ' m ; ' + f(long, 0) + ' m de long');
verifier('on y passe partout avec de la marge (arceaux compris)', libre > 1.4, 'au plus étroit ' + f(libre) + ' m de libre autour de l\'axe');
let creteMin = Infinity;
for (let x = -16; x <= 16; x += 1) { let c = -Infinity; for (let z = -31; z <= -23; z += 0.5) c = Math.max(c, hauteur(x, z)); creteMin = Math.min(creteMin, c); }
verifier('une paroi la cache du chenal sur toute sa longueur', creteMin > -1.5, 'crête la plus basse à ' + f(creteMin) + ' m');

// La traverser pour de vrai, depuis le chenal, et comparer à la ligne sud.
const V = veines(), P = perles(piste), sEntree = piste.projeter({ x: GALERIE[0][0], y: -6.5, z: -18 }), sSortie = piste.projeter({ x: GALERIE[GALERIE.length - 1][0], y: -6.5, z: -18 });
const dep = surLaLigne(sEntree - 8);
const route = [{ x: GALERIE[0][0], y: -7.5, z: GALERIE[0][1] }, ...V[2].pts.filter((_, i) => i % 6 === 0), { x: GALERIE[GALERIE.length - 1][0], y: -7.5, z: GALERIE[GALERIE.length - 1][1] }];
const g = nager(dep, dep.cap, 11, route, { secondes: 20, elans: P });
verifier('un nageur la traverse sans choc', g.atteints === route.length && g.chocs === 0, g.atteints + ' / ' + route.length + ' points, ' + g.chocs + ' choc(s), ' + f(g.temps) + ' s');
const pg = P.filter((p) => p.galerie);
verifier('il y prend les trois perles', pg.length === 3 && pg.every((p) => traverse(g.trace, p)), pg.map((p) => traverse(g.trace, p) ? 'prise' : 'manquée').join(' '));
const sFin = piste.projeter(g.m.pos);
verifier('le tour continue de compter : on ressort plus loin sur le circuit', sFin > sSortie - 6 && sFin < sSortie + 12, 'entré à s = ' + f(sEntree, 0) + ', ressorti à s = ' + f(sFin, 0));
// La ligne sud, sans la surface ni les sauts : même départ, tout droit au fond du chenal.
const droit = nager(dep, dep.cap, 11, [surLaLigne(sEntree + 20), surLaLigne(sEntree + 40), surLaLigne(sFin - 2)].map((q) => ({ x: q.x, y: -6.5, z: q.z })), { secondes: 20 });
verifier('avec sa veine et ses perles, la galerie fait gagner du temps malgré le détour', g.temps < droit.temps, 'galerie ' + f(g.temps) + ' s, ligne sud ' + f(droit.temps) + ' s');
const pointeG = Math.max(...g.trace.map((q) => q.v));
verifier('on y file bien plus vite que dans le chenal', pointeG > 18, 'pointe ' + f(pointeG, 1) + ' m/s');

// ------------------------------------------------------------------ les veines
verifier('quatre veines, de 18 à 65 m', V.length === 4 && V.every((v) => v.longueur > 18 && v.longueur < 65), V.map((v) => v.nom + ' ' + f(v.longueur, 0) + ' m').join(' ; '));
let serre = Infinity;
V.forEach((v) => v.pts.forEach((q) => { serre = Math.min(serre, distance(q.x, q.y, q.z)); }));
verifier('leur axe est dégagé du décor', serre > 1.0, 'au plus près ' + f(serre) + ' m');
const coeur = V[1].pts[Math.floor(V[1].pts.length / 2)], c0 = { x: 0, y: 0, z: 0 };
MONDE.courant(coeur, c0);
verifier('au coeur, le courant suit la veine à pleine force', Math.abs(Math.hypot(c0.x, c0.y, c0.z) - VEINE.force) < 1e-9 && c0.x * coeur.tx + c0.y * coeur.ty + c0.z * coeur.tz > VEINE.force - 1e-9);
const bord = MONDE.courant({ x: coeur.x, y: coeur.y + VEINE.rayon * 0.95, z: coeur.z }, { x: 0, y: 0, z: 0 }), dehors = MONDE.courant({ x: coeur.x, y: coeur.y + VEINE.rayon + 0.2, z: coeur.z }, { x: 0, y: 0, z: 0 });
verifier('il faiblit au bord et s\'arrête dehors', Math.hypot(bord.x, bord.y, bord.z) < VEINE.force * 0.7 && Math.hypot(bord.x, bord.y, bord.z) > 2 && Math.hypot(dehors.x, dehors.y, dehors.z) === 0);
const nord = MONDE.courant({ x: 0, y: -8, z: 18 }, { x: 0, y: 0, z: 0 });
verifier('le courant porteur de la ligne nord n\'a pas changé', nord.x === COURANT.vx && nord.y === 0 && nord.z === 0);
V.forEach((v, i) => {
  // On y entre par le début, cap sur son axe, et on se laisse guider de point en point.
  const a = v.pts[0], cap = Math.atan2(-a.tx, a.tz) / DEG;
  const r = nager({ x: a.x - a.tx * 3, y: a.y - a.ty * 3, z: a.z - a.tz * 3 }, cap, 10, v.pts.filter((_, k) => k % 5 === 4).concat([v.pts[v.pts.length - 1]]), { pres: 1.6 });
  const dedans = r.trace.filter((p) => veineA(p).veine === i).length / r.trace.length, pointe = Math.max(...r.trace.map((p) => p.v));
  verifier('« ' + v.nom + ' » se suit d\'un bout à l\'autre', r.atteints > 0 && r.chocs === 0 && dedans > 0.75 && pointe > 15.5, Math.round(dedans * 100) + ' % du temps dedans, pointe ' + f(pointe, 1) + ' m/s, ' + r.chocs + ' choc(s)');
});

// ------------------------------------------------------------------ les perles
verifier('dix perles par tour, plus petites que les anneaux', P.length === 10 && P.every((p) => p.rayon === RAYON_PERLE) && RAYON_PERLE < 1.5);
const gene = P.filter((p) => p.p.y < -0.5 && distance(p.p.x, p.p.y, p.p.z) < 0.9);
verifier('aucune n\'est prise dans la roche', gene.length === 0, gene.map((p) => p.nom).join(', '));
P.forEach((p) => {
  if (p.galerie) return;
  // Partir de la trajectoire, vingt mètres avant, et viser la perle puis un point juste derrière elle.
  const enSaut = p.p.y > 0, raccourci = p.nom.includes('raccourci');
  const d = raccourci ? { x: p.p.x, y: -6.8, z: 11, cap: 180 } : surLaLigne(p.s - (enSaut ? 8 : 20));
  if (enSaut) d.y = -3;
  const derriere = { x: p.p.x + p.t.x * 3, y: p.p.y + p.t.y * 3, z: p.p.z + p.t.z * 3 };
  const r = nager(d, d.cap, enSaut ? 13.5 : 11, [p.p, derriere], { secondes: 6, pres: 1.0, battre: !enSaut });
  verifier('la perle « ' + p.nom + ' » se prend', traverse(r.trace, p) && r.chocs === 0, (traverse(r.trace, p) ? 'prise' : 'manquée') + ', ' + r.chocs + ' choc(s)' + (enSaut ? ', sommet du saut ' + f(Math.max(...r.trace.map((q) => q.y))) + ' m' : ''));
});

// ------------------------------------------------------------------ la trajectoire de toujours
const m = new Moteur(); m.monde = MONDE;
const pilote = new Pilote(m, piste), d0 = surLaLigne(0);
m.reset(d0.x, d0.y, d0.z, d0.cap); m.armerDepart();
let dansVeine = 0, perlesPrises = 0;
const trace = [];
for (let t = 0; t < 30; t += DT) { m.pas(pilote.lire(), DT); trace.push({ x: m.pos.x, y: m.pos.y, z: m.pos.z }); if (veineA(m.pos).veine >= 0) dansVeine++; }
P.forEach((p) => { if (traverse(trace, p)) perlesPrises++; });
verifier('qui suit la trajectoire ne touche ni veine ni perle : tout cela se mérite', dansVeine === 0 && perlesPrises === 0, dansVeine + ' pas dans une veine, ' + perlesPrises + ' perle(s)');
const A = anneaux(piste);
const ecarts = A.map((a) => { const q = piste.pointA(a.s); return Math.hypot(a.p.x - q.x, a.p.y - q.y, a.p.z - q.z); });
verifier('les grands anneaux sont décalés, mais la trajectoire y passe encore', ecarts[0] === 0 && ecarts.slice(1).every((e) => e > 0.8 && e < a_rayon(A) - 0.9), ecarts.map((e) => f(e, 1)).join(' '));
function a_rayon(l) { return Math.min(...l.map((a) => a.rayon)); }

console.log(rates ? rates + ' essai(s) raté(s)' : 'tout est bon');
process.exit(rates ? 1 : 0);
