// SILLAGE - le circuit en cours : tracé, relief, obstacles, courant.
// Par défaut c'est le « Récif du Couchant » : deux lignes droites de 70 m reliées par deux demi-cercles de 18 m de rayon
// (253 m le tour). Sens horaire vu du dessus, départ à l'extrémité ouest, cap au nord. Dans ce repère l'est est à x négatif.
// Les autres mers décrivent leur circuit par un tracé libre (js/circuits.js) : « choisirCircuit » passe de l'un à l'autre,
// et tout ce qui est exporté ici (hauteur, distance, MONDE, veines, perles, anneaux, Piste…) parle alors du nouveau circuit.
// Le récif, lui, garde ses formules d'origine au chiffre près : ses rivaux enregistrés et ses records en dépendent.
import { clamp, clamp01, invLerp, smoothstep, lerp } from './nage.js';

export const L = 70;
export const R = 18;
export const RACCOURCI_X = -28;
export const FOND = -11.5;

// ------------------------------------------------------------------ bruit
const perm = new Uint8Array(512);
{
  let s = 20261214;
  const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  const p = Array.from({ length: 256 }, (_, i) => i);
  for (let i = 255; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [p[i], p[j]] = [p[j], p[i]]; }
  for (let i = 0; i < 512; i++) perm[i] = p[i & 255];
}
const fade = (t) => t * t * t * (t * (t * 6 - 15) + 10);
function grad(h, x, y) {
  switch (h & 7) {
    case 0: return x + y; case 1: return x - y; case 2: return -x + y; case 3: return -x - y;
    case 4: return x; case 5: return -x; case 6: return y; default: return -y;
  }
}
/** Bruit de Perlin 2D, entre 0 et 1, moyenne 0,5. */
export function bruit(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y);
  const xf = x - xi, yf = y - yi;
  const X = xi & 255, Y = yi & 255;
  const u = fade(xf), v = fade(yf);
  const aa = perm[perm[X] + Y], ab = perm[perm[X] + Y + 1], ba = perm[perm[X + 1] + Y], bb = perm[perm[X + 1] + Y + 1];
  const x1 = grad(aa, xf, yf) + (grad(ba, xf - 1, yf) - grad(aa, xf, yf)) * u;
  const x2 = grad(ab, xf, yf - 1) + (grad(bb, xf - 1, yf - 1) - grad(ab, xf, yf - 1)) * u;
  return clamp01(0.5 + (x1 + (x2 - x1) * v) * 0.6);
}

// ------------------------------------------------------------------ tracé
function distSegment(px, pz, ax, az, bx, bz) {
  const abx = bx - ax, abz = bz - az;
  const t = clamp01(((px - ax) * abx + (pz - az) * abz) / Math.max(1e-6, abx * abx + abz * abz));
  return Math.hypot(px - (ax + abx * t), pz - (az + abz * t));
}

// T : le tracé libre en cours (rien pour le récif, dont la forme est écrite dans les formules de ce fichier).
let T = null;

/** Distance horizontale à la ligne idéale. */
export const distPiste = (x, z) => (T ? procheTrace(x, z) : Math.abs(distSegment(x, z, -L / 2, 0, L / 2, 0) - R));
/** Le point est-il à l'intérieur de la boucle du circuit ? */
export const dansOvale = (x, z) => (T ? dedansTrace(x, z) : distSegment(x, z, -L / 2, 0, L / 2, 0) < R);
export const distRaccourci = (x, z) => (T ? Infinity : distSegment(x, z, RACCOURCI_X, R - 4, RACCOURCI_X, -R + 4));

// La Galerie des Lucioles : un canyon caché dans la paroi sud, derrière un rideau de varech. On y entre en biais depuis
// le chenal, on la suit sur 40 m, on en ressort juste avant le dernier virage. Plus longue que la ligne sud (75 m contre 66),
// mais une veine de courant la parcourt et trois perles y attendent.
const GALERIE_RECIF = [[-33, -21.5], [-23.5, -30.6], [-15, -34], [15, -34], [23.5, -30.6], [33, -21.5]];
export const GALERIE = GALERIE_RECIF.slice(); // vide sur les circuits qui n'ont pas de galerie
export const GALERIE_FOND = -9.5;
/** Nao est-il dans le passage secret du circuit (s'il en a un) ? */
export const dansSecret = (p) => !T && p.z < -27 && p.y < -3 && distGalerie(p.x, p.z) < 3;
export function distGalerie(x, z) {
  let d = Infinity;
  for (let i = 0; i < GALERIE.length - 1; i++) d = Math.min(d, distSegment(x, z, GALERIE[i][0], GALERIE[i][1], GALERIE[i + 1][0], GALERIE[i + 1][1]));
  return d;
}

function ligneCentrale() {
  if (T) return T.points.map((p) => ({ x: p.x, y: p.y, z: p.z }));
  const plat = [];
  const pas = 1.5;
  const arc = (cx, cz, de, a) => {
    const n = Math.ceil(Math.abs(a - de) * Math.PI / 180 * R / pas);
    for (let i = 0; i < n; i++) {
      const ang = (de + (a - de) * i / n) * Math.PI / 180;
      plat.push([cx + Math.cos(ang) * R, cz + Math.sin(ang) * R]);
    }
  };
  const ligne = (ax, az, bx, bz) => {
    const n = Math.ceil(Math.hypot(bx - ax, bz - az) / pas);
    for (let i = 0; i < n; i++) plat.push([ax + (bx - ax) * i / n, az + (bz - az) * i / n]);
  };
  // Écrit avec l'est à x positif, puis retourné à la fin.
  arc(-L / 2, 0, 180, 90);
  ligne(-L / 2, R, L / 2, R);
  arc(L / 2, 0, 90, -90);
  ligne(L / 2, -R, -L / 2, -R);
  arc(-L / 2, 0, 270, 180);
  return plat.map(([x, z]) => {
    let y = -6.5;
    const b = Math.sin(invLerp(-L / 2, L / 2, x) * Math.PI) ** 2;
    if (Math.abs(z - R) < 0.01) y = -6.5 - 2.0 * b;        // ligne nord : plongée vers le courant
    else if (Math.abs(z + R) < 0.01) y = -6.5 + 4.7 * b;   // ligne sud : remontée vers la surface
    return { x: -x, y, z };
  });
}

export class Piste {
  constructor() {
    this.points = ligneCentrale();
    const n = this.points.length;
    this.cumul = new Float32Array(n + 1);
    for (let i = 0; i < n; i++) {
      const a = this.points[i], b = this.points[(i + 1) % n];
      this.cumul[i + 1] = this.cumul[i] + Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z);
    }
    this.longueur = this.cumul[n];
  }

  _segment(s) {
    const n = this.points.length;
    s = ((s % this.longueur) + this.longueur) % this.longueur;
    let lo = 0, hi = n - 1;
    while (lo < hi) { const m = (lo + hi + 1) >> 1; if (this.cumul[m] <= s) lo = m; else hi = m - 1; }
    return { i: lo, t: (s - this.cumul[lo]) / Math.max(1e-6, this.cumul[lo + 1] - this.cumul[lo]) };
  }

  pointA(s, out = {}) {
    const { i, t } = this._segment(s);
    const a = this.points[i], b = this.points[(i + 1) % this.points.length];
    out.x = a.x + (b.x - a.x) * t; out.y = a.y + (b.y - a.y) * t; out.z = a.z + (b.z - a.z) * t;
    return out;
  }

  tangenteA(s, out = {}) {
    const a = this.pointA(s - 0.75), b = this.pointA(s + 0.75);
    const l = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z) || 1;
    out.x = (b.x - a.x) / l; out.y = (b.y - a.y) / l; out.z = (b.z - a.z) / l;
    return out;
  }

  /** Abscisse du point de la ligne le plus proche. */
  projeter(p) {
    const n = this.points.length;
    let best = Infinity, bestS = 0;
    for (let i = 0; i < n; i++) {
      const a = this.points[i], b = this.points[(i + 1) % n];
      const abx = b.x - a.x, aby = b.y - a.y, abz = b.z - a.z;
      const t = clamp01(((p.x - a.x) * abx + (p.y - a.y) * aby * 0.25 + (p.z - a.z) * abz) / Math.max(1e-6, abx * abx + aby * aby * 0.25 + abz * abz));
      const dx = p.x - (a.x + abx * t), dy = (p.y - (a.y + aby * t)) * 0.5, dz = p.z - (a.z + abz * t);
      const d = dx * dx + dy * dy + dz * dz;
      if (d < best) { best = d; bestS = this.cumul[i] + (this.cumul[i + 1] - this.cumul[i]) * t; }
    }
    return bestS;
  }
}

// ------------------------------------------------------------------ relief
/** Relief : un chenal ovale creusé dans un récif dont la crête affleure, plus le raccourci. */
export function hauteurBrute(X, z) {
  if (T) return reliefTrace(X, z);
  // La galerie se creuse dans le relief d'origine : là où elle ne passe pas, rien ne change.
  const h = reliefSansGalerie(X, z), dg = distGalerie(X, z);
  if (dg >= 4.8) return h;
  const n = bruit(X * 0.23 + 5.1, z * 0.23 + 77.7) - 0.5;
  return Math.min(h, lerp(GALERIE_FOND + n * 0.5, h, smoothstep(2.2, 4.8, dg)));
}

/** Le relief tel qu'il était avant la galerie : le décor s'en sert pour rester semé au même endroit. */
export function reliefSansGalerie(X, z) {
  const x = -X; // la formule d'origine est écrite avec l'est à x positif
  const d = distPiste(x, z);
  const n1 = bruit(x * 0.07 + 31.7, z * 0.07 + 11.3) - 0.5;
  const n2 = bruit(x * 0.23 + 5.1, z * 0.23 + 77.7) - 0.5;
  const n3 = bruit(x * 0.61 + 13.1, z * 0.61 + 47.9) - 0.5;
  const fond = FOND + n1 * 1.6 + n2 * 0.5;
  const crete = 1.1 + n1 * 0.8 + n2 * 0.5;
  const mur = smoothstep(5, 12.5, d);
  let h = fond + (crete - fond) * mur + n3 * (0.35 + 1.9 * mur * (1 - mur) * 2);
  if (!dansOvale(x, z) && d > 17) h = lerp(h, -15 + n1 * 2, smoothstep(17, 42, d));
  const ds = distSegment(x, z, 28, R - 4, 28, -R + 4);
  const creuse = lerp(-8 + n2 * 0.4, h, smoothstep(2.4, 5.5, ds));
  return Math.min(h, creuse);
}

// La grille du relief : 0,5 m de maille. Celle du récif couvre 208 m sur 132 ; celle d'un tracé libre suit sa boîte.
const PAS = 0.5;
let X0 = -104, Z0 = -66, NX = 417, NZ = 265;
let grille = new Float32Array(NX * NZ);
function remplirGrille() {
  if (grille.length !== NX * NZ) grille = new Float32Array(NX * NZ);
  for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) grille[j * NX + i] = hauteurBrute(X0 + i * PAS, Z0 + j * PAS);
}

/** Le relief d'avant la galerie, lu comme le serait la grille (mêmes points, même interpolation). */
export function hauteurAvant(x, z) {
  if (T || distGalerie(x, z) > 6) return hauteur(x, z);
  const fx = clamp((x - X0) / PAS, 0, NX - 1.001), fz = clamp((z - Z0) / PAS, 0, NZ - 1.001);
  const i = fx | 0, j = fz | 0, u = fx - i, v = fz - j;
  const g = (a, b) => Math.fround(reliefSansGalerie(X0 + a * PAS, Z0 + b * PAS));
  const a = g(i, j) + (g(i + 1, j) - g(i, j)) * u;
  const b = g(i, j + 1) + (g(i + 1, j + 1) - g(i, j + 1)) * u;
  return a + (b - a) * v;
}

/** Hauteur du fond, lue dans la grille (interpolation bilinéaire). */
export function hauteur(x, z) {
  const fx = clamp((x - X0) / PAS, 0, NX - 1.001), fz = clamp((z - Z0) / PAS, 0, NZ - 1.001);
  const i = fx | 0, j = fz | 0, u = fx - i, v = fz - j;
  const k = j * NX + i;
  const a = grille[k] + (grille[k + 1] - grille[k]) * u;
  const b = grille[k + NX] + (grille[k + NX + 1] - grille[k + NX]) * u;
  return a + (b - a) * v;
}

// ------------------------------------------------------------------ arches
// Chaque arche est un demi-tore debout : centre, plan (« x » ou « z »), rayon de portée, rayon du tube.
const ARCHES_RECIF = [
  { nom: 'Arche du Couchant', x: -8, y: -1.2, z: R, plan: 'z', portee: 13.5, tube: 1.7, graine: 1, haut: [0.46, 0.66, 0.36] },
  { nom: 'Arche du Retour', x: 6, y: -1.2, z: -R, plan: 'z', portee: 13.5, tube: 1.9, graine: 2, haut: [0.78, 0.62, 0.55] },
  { nom: 'Arche du Virage', x: -(L / 2 + R), y: FOND, z: 0, plan: 'x', portee: 11.2, tube: 1.3, graine: 3, haut: [0.66, 0.44, 0.68] },
  { nom: 'Toit du raccourci A', x: RACCOURCI_X, y: -8.1, z: 5, plan: 'x', portee: 4.4, tube: 1.3, graine: 4, haut: [0.60, 0.36, 0.40] },
  { nom: 'Toit du raccourci B', x: RACCOURCI_X, y: -8.1, z: -5, plan: 'x', portee: 4.4, tube: 1.3, graine: 5, haut: [0.60, 0.36, 0.40] },
  // Les côtes de la galerie : trois arceaux de roche par-dessus le canyon.
  { nom: 'Côte de la galerie A', x: -12, y: -6.4, z: -34, plan: 'z', portee: 5.0, tube: 1.1, graine: 6, haut: [0.40, 0.34, 0.60] },
  { nom: 'Côte de la galerie B', x: 0, y: -6.0, z: -34, plan: 'z', portee: 5.2, tube: 1.2, graine: 7, haut: [0.46, 0.32, 0.58] },
  { nom: 'Côte de la galerie C', x: 12, y: -6.4, z: -34, plan: 'z', portee: 5.0, tube: 1.1, graine: 8, haut: [0.40, 0.34, 0.60] },
];
/** Les arches du circuit en cours. Chacune porte ses deux axes à plat : (ux, uz) le long de la portée, (wx, wz) dans l'épaisseur. */
export const ARCHES = [];
/** Les colonnes du circuit en cours : des fûts droits plantés dans le chenal (x, z, rayon, sommet), à contourner. */
export const COLONNES = [];
/** Les blocs du circuit en cours : murs, gradins, maisons. Une boîte droite, tournée à plat : centre (x, z), demi-longueur « long »
    le long de (ux, uz), demi-profondeur « prof » le long de (wx, wz), du pied « bas » au « sommet ». */
export const BLOCS = [];
/** Les poutres du circuit en cours : des colonnes penchées ou couchées, d'un bout (a) à l'autre (b), de rayon « rayon ». */
export const POUTRES = [];
const A0 = -0.35;

function distBloc(b, x, y, z) {
  const dx = x - b.x, dz = z - b.z;
  const u = Math.abs(dx * b.ux + dz * b.uz) - b.long, w = Math.abs(dx * b.wx + dz * b.wz) - b.prof, v = Math.max(b.bas - y, y - b.sommet);
  return Math.min(Math.max(u, v, w), 0) + Math.hypot(Math.max(u, 0), Math.max(v, 0), Math.max(w, 0));
}

function distPoutre(p, x, y, z) {
  const a = p.a, ux = p.b.x - a.x, uy = p.b.y - a.y, uz = p.b.z - a.z, dx = x - a.x, dy = y - a.y, dz = z - a.z;
  const t = clamp01((dx * ux + dy * uy + dz * uz) / Math.max(1e-6, ux * ux + uy * uy + uz * uz));
  return Math.hypot(dx - ux * t, dy - uy * t, dz - uz * t) - p.rayon;
}

function distArche(a, x, y, z) {
  const u = (x - a.x) * a.ux + (z - a.z) * a.uz;   // le long de la portée
  const w = (x - a.x) * a.wx + (z - a.z) * a.wz;   // épaisseur
  const v = y - a.y;
  const ang = Math.atan2(v, u);
  const tube = a.tube * 1.12;
  if (ang >= A0 || ang <= -Math.PI - A0) return Math.hypot(Math.hypot(u, v) - a.portee, w) - tube;
  const ex = Math.cos(A0) * a.portee * (u >= 0 ? 1 : -1), ey = Math.sin(A0) * a.portee;
  return Math.hypot(u - ex, v - ey, w) - tube;
}

// ------------------------------------------------------------------ monde solide
/** Distance signée au décor solide (fond, arches, colonnes, blocs, poutres). */
export function distance(x, y, z) {
  const e = PAS;
  const h = hauteur(x, z);
  const gx = (hauteur(x + e, z) - hauteur(x - e, z)) / (2 * e);
  const gz = (hauteur(x, z + e) - hauteur(x, z - e)) / (2 * e);
  let d = (y - h) / Math.sqrt(1 + gx * gx + gz * gz);
  for (let i = 0; i < ARCHES.length; i++) {
    const a = ARCHES[i];
    if (Math.abs(x - a.x) > a.portee + 4 || Math.abs(z - a.z) > a.portee + 4) continue;
    const da = distArche(a, x, y, z);
    if (da < d) d = da;
  }
  for (let i = 0; i < COLONNES.length; i++) {
    const c = COLONNES[i], dx = x - c.x, dz = z - c.z;
    if (Math.abs(dx) > c.rayon + 4 || Math.abs(dz) > c.rayon + 4) continue;
    const dr = Math.hypot(dx, dz) - c.rayon, dy = y - c.sommet;
    const dc = Math.min(Math.max(dr, dy), 0) + Math.hypot(Math.max(dr, 0), Math.max(dy, 0));
    if (dc < d) d = dc;
  }
  for (let i = 0; i < BLOCS.length; i++) {
    const b = BLOCS[i];
    if (Math.abs(x - b.x) > b.boite + 4 || Math.abs(z - b.z) > b.boite + 4) continue;
    const db = distBloc(b, x, y, z);
    if (db < d) d = db;
  }
  for (let i = 0; i < POUTRES.length; i++) {
    const p = POUTRES[i];
    if (Math.abs(x - p.x) > p.boite + 4 || Math.abs(z - p.z) > p.boite + 4) continue;
    const dp = distPoutre(p, x, y, z);
    if (dp < d) d = dp;
  }
  return d;
}

function normale(x, y, z, out) {
  const e = 0.08;
  let nx = distance(x + e, y, z) - distance(x - e, y, z);
  let ny = distance(x, y + e, z) - distance(x, y - e, z);
  let nz = distance(x, y, z + e) - distance(x, y, z - e);
  const l = Math.hypot(nx, ny, nz);
  if (l < 1e-6) { nx = 0; ny = 1; nz = 0; } else { nx /= l; ny /= l; nz /= l; }
  out.nx = nx; out.ny = ny; out.nz = nz;
  return out;
}

// Courant porteur de la ligne nord : 4 m/s vers l'est.
export const COURANT = { actif: true, x0: -18, x1: 22, y0: -10.5, y1: -5.5, z0: R - 4, z1: R + 4, vx: -4, vy: 0, vz: 0 };

// ------------------------------------------------------------------ veines de courant
// Des rubans d'eau vive, étroits (1,5 m de rayon) et sinueux, à l'écart de la trajectoire : qui s'y glisse est emporté
// à 7,5 m/s de plus. Chacune est décrite par quelques points de passage (abscisse, écart de côté, profondeur), l'écart
// étant positif vers l'extérieur du circuit ; celle de la galerie est donnée directement dans le monde.
export const VEINE = { rayon: 1.5, force: 7.5, forceSecrete: 10.5, pas: 0.8 }; // la veine de la galerie pousse plus fort : le secret se mérite, et il paie
const VEINES_RECIF = [
  { nom: 'Corde du départ', piste: [[15, -3.3, -7.9], [22, -4.1, -8.8], [30, -3.9, -9.2], [37, -3.1, -8.7], [42, -3.0, -8.4]] },
  { nom: 'Veine de l\'arche', piste: [[103, 3.4, -8.9], [112, 4.3, -8.2], [122, 4.5, -7.6], [131, 3.6, -8.1], [138, 3.0, -8.6]] },
  { nom: 'Veine des lucioles', monde: [[-27, -7.7, -27.2], [-22.5, -7.6, -31.2], [-15, -7.8, -33.9], [-8, -7.5, -33.8], [-1, -7.8, -34.2], [6, -7.4, -33.8], [13, -7.7, -34.0]] },
  { nom: 'Dernière corde', piste: [[227, -3.2, -8.9], [234, -4.0, -9.5], [242, -3.9, -9.6], [248, -3.3, -9.2], [251.5, -3.2, -9.0]] },
];

function splineDe(P, pas) {
  // Catmull-Rom passant par tous les points, rééchantillonnée à pas à peu près constant.
  const pts = [], n = P.length;
  for (let i = 0; i < n - 1; i++) {
    const a = P[Math.max(0, i - 1)], b = P[i], c = P[i + 1], d = P[Math.min(n - 1, i + 2)];
    const k = Math.max(2, Math.ceil(Math.hypot(c.x - b.x, c.y - b.y, c.z - b.z) / pas));
    for (let j = 0; j < k + (i === n - 2 ? 1 : 0); j++) {
      const t = j / k, t2 = t * t, t3 = t2 * t;
      const f = (q) => 0.5 * (2 * b[q] + (c[q] - a[q]) * t + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * t2 + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * t3);
      pts.push({ x: f('x'), y: f('y'), z: f('z') });
    }
  }
  return pts;
}

let _veines = null;
/** Les veines du circuit : points (un tous les 0,8 m), direction en chaque point, longueur, boîte englobante. */
export function veines() {
  if (_veines) return _veines;
  const piste = new Piste();
  _veines = (T ? T.veines(piste) : VEINES_RECIF).map((v) => {
    const cles = v.monde ? v.monde.map(([x, y, z]) => ({ x, y, z })) : v.piste.map(([s, lat, y]) => {
      const p = piste.pointA(s), t = piste.tangenteA(s), l = Math.hypot(t.x, t.z) || 1;
      return { x: p.x + t.z / l * lat, y, z: p.z - t.x / l * lat };
    });
    const pts = splineDe(cles, VEINE.pas), n = pts.length;
    const b = { x0: Infinity, x1: -Infinity, y0: Infinity, y1: -Infinity, z0: Infinity, z1: -Infinity };
    let longueur = 0;
    pts.forEach((p, i) => {
      const q = pts[Math.min(n - 1, i + 1)], o = pts[Math.max(0, i - 1)], l = Math.hypot(q.x - o.x, q.y - o.y, q.z - o.z) || 1;
      p.tx = (q.x - o.x) / l; p.ty = (q.y - o.y) / l; p.tz = (q.z - o.z) / l;
      p.s = longueur;
      if (i < n - 1) longueur += Math.hypot(q.x - p.x, q.y - p.y, q.z - p.z);
      b.x0 = Math.min(b.x0, p.x); b.x1 = Math.max(b.x1, p.x); b.y0 = Math.min(b.y0, p.y); b.y1 = Math.max(b.y1, p.y); b.z0 = Math.min(b.z0, p.z); b.z1 = Math.max(b.z1, p.z);
    });
    return { nom: v.nom, pts, longueur, boite: b, secrete: !!(v.monde || v.secrete), force: v.force || (v.monde ? VEINE.forceSecrete : VEINE.force) };
  });
  return _veines;
}

const _dans = { veine: -1, k: 0, d: 0, part: 0 };
/** La veine qui contient le point p, s'il y en a une : son numéro, le point le plus proche, la distance à l'axe, la part parcourue (0 à 1). */
export function veineA(p, out = _dans) {
  const V = veines(), r = VEINE.rayon;
  out.veine = -1;
  for (let i = 0; i < V.length; i++) {
    const v = V[i], b = v.boite;
    if (p.x < b.x0 - r || p.x > b.x1 + r || p.y < b.y0 - r || p.y > b.y1 + r || p.z < b.z0 - r || p.z > b.z1 + r) continue;
    let best = r * r, k = -1;
    for (let j = 0; j < v.pts.length; j++) {
      const q = v.pts[j], d = (p.x - q.x) ** 2 + (p.y - q.y) ** 2 + (p.z - q.z) ** 2;
      if (d < best) { best = d; k = j; }
    }
    if (k >= 0) { out.veine = i; out.k = k; out.d = Math.sqrt(best); out.part = v.pts[k].s / v.longueur; return out; }
  }
  return out;
}

let pisteCommune = null; // créée à la première demande : la piste est définie plus haut, MONDE peut s'en servir
export const MONDE = {
  courant(p, out) {
    const c = COURANT;
    if (c.actif && p.x > c.x0 && p.x < c.x1 && p.y > c.y0 && p.y < c.y1 && p.z > c.z0 && p.z < c.z1) { out.x = c.vx; out.y = c.vy; out.z = c.vz; }
    // Dans une veine : emporté le long de son axe, à pleine force au coeur, moins sur les bords.
    const dv = veineA(p);
    if (dv.veine >= 0) {
      const v = veines()[dv.veine], q = v.pts[dv.k], f = v.force * (1 - 0.45 * smoothstep(0.55, 1, dv.d / VEINE.rayon));
      out.x = q.tx * f; out.y = q.ty * f; out.z = q.tz * f;
    }
    // Le courant de rappel : au large, bien au-delà des parois, l'eau ramène vers le circuit. Personne ne se perd en mer.
    const loin = distPiste(p.x, p.z) - (T ? T.marge - 9 : 33);
    if (loin > 0 && !dansOvale(p.x, p.z)) {
      pisteCommune = pisteCommune || new Piste();
      const c = pisteCommune.pointA(pisteCommune.projeter(p)), dx = c.x - p.x, dz = c.z - p.z, l = Math.hypot(dx, dz) || 1, f = Math.min(18, 2 + loin * 0.9);
      out.x += dx / l * f; out.z += dz / l * f;
    }
    return out;
  },

  /** Balayage d'une sphère : vrai si elle touche le décor avant « dist ». */
  lancer(p, rayon, d, dist, hit) {
    const libre0 = distance(p.x, p.y, p.z) - rayon;
    if (libre0 < 0) {
      normale(p.x, p.y, p.z, hit);
      if (d.x * hit.nx + d.y * hit.ny + d.z * hit.nz >= 0) return false; // on s'en éloigne déjà
      hit.distance = 0;
      return true;
    }
    if (distance(p.x + d.x * dist, p.y + d.y * dist, p.z + d.z * dist) - rayon >= 0) return false;
    let lo = 0, hi = dist;
    for (let i = 0; i < 7; i++) {
      const m = (lo + hi) / 2;
      if (distance(p.x + d.x * m, p.y + d.y * m, p.z + d.z * m) - rayon >= 0) lo = m; else hi = m;
    }
    normale(p.x + d.x * hi, p.y + d.y * hi, p.z + d.z * hi, hit);
    hit.distance = lo;
    return true;
  },

  /** La direction, à plat, qui ramène à l'eau libre un dauphin retombé sur la berge ou sur un rocher qui dépasse :
      vers l'avant de la course, et d'autant plus vers le milieu du chenal qu'il en est loin. */
  versEau(p, out) {
    pisteCommune = pisteCommune || new Piste();
    const s = pisteCommune.projeter(p), c = pisteCommune.pointA(s), t = pisteCommune.tangenteA(s);
    const dx = c.x - p.x, dz = c.z - p.z, ecart = Math.hypot(dx, dz), k = Math.min(1, ecart / 3) / Math.max(ecart, 1e-3);
    const x = t.x + dx * k * 1.5, z = t.z + dz * k * 1.5, l = Math.hypot(x, z) || 1;
    out.x = x / l; out.z = z / l;
  },
  /** La distance à la paroi la plus proche (négative dedans). */
  libre(p) { return distance(p.x, p.y, p.z); },
  degager(p, rayon) {
    const n = { nx: 0, ny: 1, nz: 0 };
    for (let i = 0; i < 2; i++) {
      const prof = rayon - distance(p.x, p.y, p.z);
      if (prof <= 0) return;
      normale(p.x, p.y, p.z, n);
      p.x += n.nx * (prof + 0.002); p.y += n.ny * (prof + 0.002); p.z += n.nz * (prof + 0.002);
    }
  },
};

/** Anneaux : 10 par tour, le premier est la ligne de départ. Les autres ne sont plus enfilés sur la trajectoire : chacun
    est décalé de côté et en hauteur (la trajectoire y passe encore, mais plus au centre), pour que le tour ondule. */
const DECALAGES = [[0, 0], [1.7, 0.5], [-1.5, -0.7], [1.2, 0.8], [-1.8, 0.4], [1.6, -0.6], [-1.3, 0.3], [0.9, 0.2], [-1.0, 0.3], [1.5, -0.5]];
export const ELAN_ANNEAU = 1;   // m/s gagnés en passant un grand anneau
export const ELAN_PERLE = 4;    // m/s gagnés en passant une perle
export const GLISSE_PERLE = 1.2; // secondes de glisse qui suivent (l'eau freine deux fois moins) : c'est elle qui fait la différence
export function anneaux(piste) {
  const liste = [], dec = (T && T.def.decalages) || DECALAGES;
  for (let i = 0; i < 10; i++) {
    const s = i * piste.longueur / 10 + (i === 0 ? 6 : 0);
    const p = piste.pointA(s), t = piste.tangenteA(s), l = Math.hypot(t.x, t.z) || 1, [lat, haut] = dec[i];
    p.x += t.z / l * lat; p.z -= t.x / l * lat; p.y += haut;
    liste.push({ s, p, t, rayon: i === 0 ? 4.2 : 3, depart: i === 0 });
  }
  return liste;
}

/** Perles : dix petits anneaux d'or (1,2 m de rayon) hors de la trajectoire — au bout des veines, contre les parois,
    au ras du sable, au-dessus de l'eau, dans le raccourci et dans la galerie. Chacune se prend une fois par tour. */
export const RAYON_PERLE = 1.2;
const PERLES_RECIF = [
  { nom: 'au bout de la corde du départ', piste: [45.5, -3.0, -8.4] },
  { nom: 'au-dessus du courant', piste: [70, 4.6, -4.4] },
  { nom: 'au ras du sable', piste: [92, -4.2, -10.2] },
  { nom: 'au bout de la veine de l\'arche', piste: [141.5, 2.9, -8.7] },
  { nom: 'dans le raccourci', monde: [RACCOURCI_X, -6.6, 0], vers: [0, 0, -1] },
  { nom: 'en plein saut', piste: [190, 0, 1.9] },
  { nom: 'dans la galerie, à l\'entrée', veine: [2, 0.56] },
  { nom: 'dans la galerie, au milieu', veine: [2, 0.70] },
  { nom: 'dans la galerie, à la sortie', veine: [2, 0.84] },
  { nom: 'au bout de la dernière corde', piste: [0.8, -3.0, -8.8] },
];
export function perles(piste) {
  return (T ? T.perles(piste) : PERLES_RECIF).map((d) => {
    let p, t;
    if (d.monde) { p = { x: d.monde[0], y: d.monde[1], z: d.monde[2] }; t = { x: d.vers[0], y: d.vers[1], z: d.vers[2] }; }
    else if (d.veine) {
      const v = veines()[d.veine[0]], q = v.pts[Math.round(d.veine[1] * (v.pts.length - 1))];
      p = { x: q.x, y: q.y, z: q.z }; t = { x: q.tx, y: q.ty, z: q.tz };
    } else {
      const [s, lat, y] = d.piste, c = piste.pointA(s), tg = piste.tangenteA(s), l = Math.hypot(tg.x, tg.z) || 1;
      p = { x: c.x + tg.z / l * lat, y, z: c.z - tg.x / l * lat }; t = { x: tg.x / l, y: 0, z: tg.z / l };
    }
    return { nom: d.nom, p, t, rayon: RAYON_PERLE, s: piste.projeter(p), galerie: !!d.veine && !T };
  });
}

/** Le collier de la Chasse aux perles : un ruban de perles qui serpente doucement de part et d'autre de la ligne idéale,
    monte et descend, et remonte crever la surface de loin en loin : on respire en cueillant la perle du sommet.
    Aucune ne touche le décor. Un circuit peut en changer les réglages (« collier », js/circuits.js) : « ecart », la distance à laquelle
    le ruban se tient des parois ; « passage », l'eau libre exigée d'une perle à la suivante dans une remontée (0 : on ne regarde pas). */
export const COLLIER = { pas: 8, large: 2.4, onde: 0.46, haut: 0.9, houle: 0.31, arc: 14, sommet: 0.5, pente: 1.2, ecart: 2.0, passage: 0 };
export function perlesChasse(piste, R = { ...COLLIER, ...DEF.collier }) {
  const n = Math.round(piste.longueur / R.pas), liste = [], milieu = Math.floor(R.arc / 2);
  const sur = (k) => { const s = (k + 0.5) * piste.longueur / n; return { s, c: piste.pointA(s), tg: piste.tangenteA(s) }; };
  // La remontée : un toit en pente douce (« pente » mètres par perle) dont le sommet sort de l'eau.
  const toit = (d) => (d === 0 ? R.sommet : R.sommet - R.pente * Math.abs(d));
  /** La perle k, dans une remontée ou non : sa place, et si elle est le sommet d'une remontée. */
  const perle = (k, remonte) => {
    const { s, c, tg } = sur(k), l = Math.hypot(tg.x, tg.z) || 1, d = (k % R.arc) - milieu;
    let lat = R.large * Math.sin(k * R.onde + 0.6), y = Math.min(-1.4, c.y + R.haut * Math.sin(k * R.houle + 1.3));
    const monte = remonte && toit(d) > y, sommet = monte && d === 0;
    if (monte) { y = toit(d); lat *= Math.abs(d) <= 1 ? 0.25 : 0.6; }
    const poser = () => ({ x: c.x + tg.z / l * lat, y, z: c.z - tg.x / l * lat });
    let p = poser();
    for (let e = 0; e < 8 && !monte && distance(p.x, p.y, p.z) < R.ecart; e++) { lat *= 0.6; y = lerp(y, c.y, 0.5); p = poser(); }
    return { nom: 'collier ' + (k + 1), p, t: { x: tg.x / l, y: 0, z: tg.z / l }, rayon: RAYON_PERLE, s, galerie: false, saut: sommet, monte };
  };
  // Une remontée n'a lieu que là où la voie est libre jusqu'en haut, pour toutes ses perles : ni voûte, ni arche, ni pilier,
  // et pas au-dessus d'une fosse (la pente serait trop raide).
  const libre = (g) => {
    for (let k = g * R.arc; k < Math.min(n, (g + 1) * R.arc); k++) {
      const q = perle(k, true), fond = sur(k).c.y;
      if (!q.monte) continue;
      if (fond < -9 || distance(q.p.x, q.p.y, q.p.z) < 2.1 || (q.saut && distance(q.p.x, 1.6, q.p.z) < 2.1)) return false;
    }
    // Une colonne couchée entre deux perles : on ne plonge pas dessus, la remontée se fait ailleurs.
    if (R.passage) {
      for (let k = Math.max(0, g * R.arc - 1), a = perle(k, false).p; k < Math.min(n, (g + 1) * R.arc + 1); k++) {
        const b = perle(k, Math.floor(k / R.arc) === g).p;
        for (let i = 1; i <= 12; i++) if (distance(lerp(a.x, b.x, i / 12), lerp(a.y, b.y, i / 12), lerp(a.z, b.z, i / 12)) < R.passage) return false;
        a = b;
      }
    }
    return g * R.arc + milieu < n;
  };
  const remontees = [];
  for (let k = 0; k < n; k++) {
    const g = Math.floor(k / R.arc);
    if (remontees[g] === undefined) remontees[g] = libre(g);
    const q = perle(k, remontees[g]);
    delete q.monte;
    liste.push(q);
  }
  return liste;
}

// ------------------------------------------------------------------ tracés libres
// Un circuit libre est décrit par quelques points de passage qui se referment en boucle (js/circuits.js) :
//   trace     [x, z, profondeur de la ligne idéale, profondeur du fond, ouverture du chenal] ; les deux derniers sont facultatifs
//   fond      profondeur du fond quand un point ne la donne pas
//   plat/mur  demi-largeur du fond plat, et distance où la paroi atteint la crête (5 et 12,5 m sur le récif) ; « ouverture » les multiplie
//   crete     hauteur de la crête (au-dessus de 0 elle sort de l'eau), creteVar son irrégularité
//   lagune    profondeur de l'intérieur de la boucle, loin du chenal (rien : l'intérieur reste une île)
//   large     profondeur du large, à l'extérieur
//   collier   réglages du collier de la Chasse aux perles propres à ce circuit (voir COLLIER)
//   calme     part du relief accidenté qui reste sur le fond (1 : un fond de sable ; 0,2 : une chaussée)
//   terrasses hauteur d'une marche (m) : les parois montent par paliers, comme des quais. Sans lui, elles restent en pente.
//   esplanades  [{ x, z, long, prof, y }] : des rectangles (demi-longueur en x, demi-profondeur en z) où le fond est creusé jusqu'à y :
//             une place devant un monument. Sans elles, rien ne change.
//   arches    { u, lat, y, portee, tube, haut } : u est la part du tour (0 à 1), lat l'écart de côté (positif vers l'extérieur)
//   colonnes  { u, lat, rayon, sommet } ou { x, z, rayon, sommet }
//   blocs     { u, lat, long, prof, bas, sommet } ou { x, z, cap, … } : une boîte, « long » et « prof » sont ses demi-côtés.
//             Placée par (u, lat), sa longueur suit le tour ; par (x, z), elle va d'ouest en est, tournée de « cap » degrés
//   poutres   { a: [x, y, z], b: [x, y, z], rayon } : une colonne couchée ou penchée
//   veines    { nom, u, long, lat: [...], y: [...], force } : un ruban de « long » mètres à partir de u
//   perles    { nom, u, lat, y } ou { nom, veine: [numéro, part] }
// Le tour se parcourt dans le même sens que le récif (départ à l'ouest, cap au nord).
const GRAINE = [31.7, 11.3, 5.1, 77.7, 13.1, 47.9];
let _pk = 0, _pt = 0; // le segment le plus proche trouvé par procheTrace, et la part parcourue dessus

function compiler(def) {
  const P = def.trace.map(([x, z, y, fond, ouv]) => ({ x, y, z, fond: fond ?? def.fond ?? FOND, ouv: ouv ?? 1 }));
  const n = P.length, fin = [];
  const cr = (a, b, c, d, t) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
  for (let i = 0; i < n; i++) {
    const a = P[(i - 1 + n) % n], b = P[i], c = P[(i + 1) % n], d = P[(i + 2) % n];
    const k = Math.max(4, Math.ceil(Math.hypot(c.x - b.x, c.z - b.z) / 0.4));
    for (let j = 0; j < k; j++) {
      const t = j / k;
      fin.push({ x: cr(a.x, b.x, c.x, d.x, t), y: cr(a.y, b.y, c.y, d.y, t), z: cr(a.z, b.z, c.z, d.z, t), fond: cr(a.fond, b.fond, c.fond, d.fond, t), ouv: Math.max(0.6, cr(a.ouv, b.ouv, c.ouv, d.ouv, t)) });
    }
  }
  // Rééchantillonnage à pas constant (1,5 m, comme le récif).
  const m = fin.length, cum = new Float64Array(m + 1);
  for (let i = 0; i < m; i++) { const a = fin[i], b = fin[(i + 1) % m]; cum[i + 1] = cum[i] + Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z); }
  const total = cum[m], nb = Math.round(total / 1.5), points = [];
  for (let i = 0, k = 0; i < nb; i++) {
    const s = i * total / nb;
    while (cum[k + 1] < s) k++;
    const a = fin[k], b = fin[(k + 1) % m], t = (s - cum[k]) / Math.max(1e-9, cum[k + 1] - cum[k]);
    points.push({ x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t), z: lerp(a.z, b.z, t), fond: lerp(a.fond, b.fond, t), ouv: lerp(a.ouv, b.ouv, t) });
  }
  // Pour mesurer les distances, un point sur deux suffit (la corde s'écarte de l'arc de 6 cm au plus).
  const Q = points.filter((_, i) => i % 2 === 0);
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity, ouvMax = 1;
  for (const p of points) { x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); z0 = Math.min(z0, p.z); z1 = Math.max(z1, p.z); ouvMax = Math.max(ouvMax, p.ouv); }
  const mur = def.mur ?? 12.5, marge = mur * ouvMax + 21;
  const g = def.graine || 0;
  const c = {
    def, points, Q, marge,
    boite: { x0: x0 - marge, x1: x1 + marge, z0: z0 - marge, z1: z1 + marge },
    plat: def.plat ?? 5, mur, crete: def.crete ?? 1.1, creteVar: def.creteVar ?? 0.8, rugosite: def.rugosite ?? 1, calme: def.calme ?? 1, terrasses: def.terrasses || 0, esplanades: def.esplanades || [],
    lagune: def.lagune, large: def.large ?? -15,
    graine: GRAINE.map((v, i) => v + g * (7.31 + i * 3.17)),
    veines(piste) {
      return (def.veines || []).map((v) => ({
        nom: v.nom, force: v.force, secrete: v.secrete,
        piste: v.lat.map((lat, i) => [v.u * piste.longueur + v.long * i / (v.lat.length - 1), lat, v.y[i]]),
      }));
    },
    perles(piste) {
      return (def.perles || []).map((d) => (d.veine ? { nom: d.nom, veine: d.veine } : { nom: d.nom, piste: [d.u * piste.longueur, d.lat, d.y] }));
    },
  };
  return c;
}

/** Distance à plat au tracé libre. Range le segment le plus proche dans _pk et la part parcourue dans _pt. */
function procheTrace(x, z) {
  const Q = T.Q, n = Q.length;
  let best = Infinity;
  for (let i = 0; i < n; i++) {
    const a = Q[i], b = Q[i + 1 === n ? 0 : i + 1];
    const abx = b.x - a.x, abz = b.z - a.z;
    const t = clamp01(((x - a.x) * abx + (z - a.z) * abz) / Math.max(1e-6, abx * abx + abz * abz));
    const dx = x - (a.x + abx * t), dz = z - (a.z + abz * t), d = dx * dx + dz * dz;
    if (d < best) { best = d; _pk = i; _pt = t; }
  }
  return Math.sqrt(best);
}

/** Le point est-il à l'intérieur de la boucle ? (une demi-droite vers +x coupe le tracé un nombre impair de fois) */
function dedansTrace(x, z) {
  const Q = T.Q, n = Q.length;
  let dedans = false;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const a = Q[i], b = Q[j];
    if ((a.z > z) !== (b.z > z) && x < (b.x - a.x) * (z - a.z) / (b.z - a.z) + a.x) dedans = !dedans;
  }
  return dedans;
}

/** Le relief d'un tracé libre : le même chenal creusé dans un haut-fond que sur le récif, mais le fond, la largeur
    et la crête suivent le tracé ; l'intérieur de la boucle peut s'ouvrir en lagune. */
function reliefTrace(x, z) {
  const d = procheTrace(x, z), Q = T.Q, a = Q[_pk], b = Q[_pk + 1 === Q.length ? 0 : _pk + 1];
  const fondIci = a.fond + (b.fond - a.fond) * _pt, ouv = a.ouv + (b.ouv - a.ouv) * _pt, g = T.graine;
  const n1 = bruit(x * 0.07 + g[0], z * 0.07 + g[1]) - 0.5;
  const n2 = bruit(x * 0.23 + g[2], z * 0.23 + g[3]) - 0.5;
  const n3 = bruit(x * 0.61 + g[4], z * 0.61 + g[5]) - 0.5;
  const fond = T.calme === 1 ? fondIci + n1 * 1.6 + n2 * 0.5 : fondIci + (n1 * 1.6 + n2 * 0.5) * T.calme;
  const crete = T.crete + n1 * T.creteVar + n2 * 0.5;
  const bord = T.mur * ouv, mur = smoothstep(T.plat * ouv, bord, d);
  let h = fond + (crete - fond) * mur + n3 * (0.35 + 1.9 * mur * (1 - mur) * 2) * T.rugosite;
  if (T.terrasses && mur > 0) {
    // Des quais : la pente devient un escalier de géant, dont le premier palier est la crête. Elle s'efface au pied, où commence la chaussée.
    const q = (crete - h) / T.terrasses, k = Math.floor(q), quai = crete - T.terrasses * (k + smoothstep(0.30, 0.82, q - k));
    h = Math.max(h + (quai - h) * smoothstep(0, 0.12, mur), fond - 0.3);
  }
  if (dedansTrace(x, z)) {
    if (T.lagune !== undefined && d > bord + 4) h = lerp(h, T.lagune + n2 * 0.8, smoothstep(bord + 4, bord + 12, d));
  } else if (d > bord + 3) h = lerp(h, T.large + n1 * 2, smoothstep(bord + 3, bord + 17, d));
  for (const e of T.esplanades) {
    const hors = Math.hypot(Math.max(0, Math.abs(x - e.x) - e.long), Math.max(0, Math.abs(z - e.z) - e.prof));
    if (hors < 7) h = Math.min(h, e.y + n2 * 0.25 + hors * 2.4);
  }
  return h;
}

// ------------------------------------------------------------------ changer de circuit
const RECIF = { id: 'recif', tours: 3 };
let DEF = RECIF;

/** Le circuit en cours, tel qu'il a été décrit (id, tours…). */
export const circuit = () => DEF;

/** La boîte du circuit, à plat : le décor y pose son fond. */
export function bornes() {
  if (!T) return { x0: -100, x1: 100, z0: -62, z1: 62 };
  const b = T.boite;
  return { x0: b.x0 + 2, x1: b.x1 - 2, z0: b.z0 + 2, z1: b.z1 - 2 };
}

/** Passe au circuit décrit par « def » (voir js/circuits.js) ; sans rien, revient au Récif du Couchant.
    Le relief est recalculé ; tout ce qui a été bâti sur l'ancien circuit (Piste, décor, anneaux…) est à refaire. */
export function choisirCircuit(def = null) {
  DEF = def && def.trace ? def : RECIF;
  T = DEF === RECIF ? null : compiler(DEF);
  _veines = null; pisteCommune = null;
  GALERIE.length = 0; ARCHES.length = 0; COLONNES.length = 0; BLOCS.length = 0; POUTRES.length = 0;
  COURANT.actif = !T;
  if (!T) {
    GALERIE.push(...GALERIE_RECIF);
    for (const a of ARCHES_RECIF) ARCHES.push(a.plan === 'x' ? { ...a, ux: 1, uz: 0, wx: 0, wz: 1 } : { ...a, ux: 0, uz: 1, wx: 1, wz: 0 });
    X0 = -104; Z0 = -66; NX = 417; NZ = 265;
  } else {
    const b = T.boite;
    X0 = Math.floor(b.x0); Z0 = Math.floor(b.z0);
    NX = Math.ceil((b.x1 - X0) / PAS) + 1; NZ = Math.ceil((b.z1 - Z0) / PAS) + 1;
  }
  remplirGrille();
  if (T) {
    // Arches et colonnes se placent d'après le tour : il faut la ligne idéale, donc le relief d'abord.
    const piste = new Piste();
    const repere = (u, lat) => {
      const s = u * piste.longueur, p = piste.pointA(s), t = piste.tangenteA(s), l = Math.hypot(t.x, t.z) || 1;
      return { x: p.x + t.z / l * lat, z: p.z - t.x / l * lat, y: p.y, tx: t.x / l, tz: t.z / l };
    };
    (DEF.arches || []).forEach((a, i) => {
      const r = repere(a.u, a.lat || 0);
      ARCHES.push({ nom: a.nom || 'Arche ' + (i + 1), x: r.x, y: a.y, z: r.z, ux: r.tz, uz: -r.tx, wx: r.tx, wz: r.tz, portee: a.portee, tube: a.tube, graine: a.graine ?? i + 1, haut: a.haut || [0.5, 0.5, 0.6] });
    });
    (DEF.colonnes || []).forEach((c, i) => {
      const r = c.x === undefined ? repere(c.u, c.lat) : c;
      COLONNES.push({ x: r.x, z: r.z, rayon: c.rayon, sommet: c.sommet, graine: c.graine ?? i + 1, genre: c.genre || 0 });
    });
    (DEF.blocs || []).forEach((b, i) => {
      const r = b.x === undefined ? repere(b.u, b.lat || 0) : { x: b.x, z: b.z, tx: -1, tz: 0 }, a = (b.cap || 0) * Math.PI / 180, ca = Math.cos(a), sa = Math.sin(a);
      const ux = r.tx * ca - r.tz * sa, uz = r.tz * ca + r.tx * sa;
      BLOCS.push({ x: r.x, z: r.z, ux, uz, wx: uz, wz: -ux, long: b.long, prof: b.prof, bas: b.bas ?? -30, sommet: b.sommet, boite: Math.hypot(b.long, b.prof), graine: b.graine ?? i + 1, genre: b.genre || 'mur', plus: b });
    });
    (DEF.poutres || []).forEach((p, i) => {
      const a = { x: p.a[0], y: p.a[1], z: p.a[2] }, b = { x: p.b[0], y: p.b[1], z: p.b[2] };
      POUTRES.push({ a, b, rayon: p.rayon, x: (a.x + b.x) / 2, z: (a.z + b.z) / 2, boite: Math.hypot(b.x - a.x, b.z - a.z) / 2 + p.rayon, graine: p.graine ?? i + 1, genre: p.genre || 'colonne' });
    });
  }
  return DEF;
}
choisirCircuit(null);
