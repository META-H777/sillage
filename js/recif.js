// SILLAGE - le circuit « Récif du Couchant » : tracé, relief, obstacles, courant.
// Tracé : deux lignes droites de 70 m reliées par deux demi-cercles de 18 m de rayon (253 m le tour).
// Sens horaire vu du dessus, départ à l'extrémité ouest, cap au nord. Dans ce repère l'est est à x négatif.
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

/** Distance horizontale à la ligne idéale. */
export const distPiste = (x, z) => Math.abs(distSegment(x, z, -L / 2, 0, L / 2, 0) - R);
export const dansOvale = (x, z) => distSegment(x, z, -L / 2, 0, L / 2, 0) < R;
export const distRaccourci = (x, z) => distSegment(x, z, RACCOURCI_X, R - 4, RACCOURCI_X, -R + 4);

function ligneCentrale() {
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

const PAS = 0.5, X0 = -104, Z0 = -66, NX = 417, NZ = 265;
const grille = new Float32Array(NX * NZ);
for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) grille[j * NX + i] = hauteurBrute(X0 + i * PAS, Z0 + j * PAS);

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
export const ARCHES = [
  { nom: 'Arche du Couchant', x: -8, y: -1.2, z: R, plan: 'z', portee: 13.5, tube: 1.7, graine: 1, haut: [0.46, 0.66, 0.36] },
  { nom: 'Arche du Retour', x: 6, y: -1.2, z: -R, plan: 'z', portee: 13.5, tube: 1.9, graine: 2, haut: [0.78, 0.62, 0.55] },
  { nom: 'Arche du Virage', x: -(L / 2 + R), y: FOND, z: 0, plan: 'x', portee: 11.2, tube: 1.3, graine: 3, haut: [0.66, 0.44, 0.68] },
  { nom: 'Toit du raccourci A', x: RACCOURCI_X, y: -8.1, z: 5, plan: 'x', portee: 4.4, tube: 1.3, graine: 4, haut: [0.60, 0.36, 0.40] },
  { nom: 'Toit du raccourci B', x: RACCOURCI_X, y: -8.1, z: -5, plan: 'x', portee: 4.4, tube: 1.3, graine: 5, haut: [0.60, 0.36, 0.40] },
];
const A0 = -0.35;

function distArche(a, x, y, z) {
  const u = a.plan === 'x' ? x - a.x : z - a.z;   // le long de la portée
  const w = a.plan === 'x' ? z - a.z : x - a.x;   // épaisseur
  const v = y - a.y;
  const ang = Math.atan2(v, u);
  const tube = a.tube * 1.12;
  if (ang >= A0 || ang <= -Math.PI - A0) return Math.hypot(Math.hypot(u, v) - a.portee, w) - tube;
  const ex = Math.cos(A0) * a.portee * (u >= 0 ? 1 : -1), ey = Math.sin(A0) * a.portee;
  return Math.hypot(u - ex, v - ey, w) - tube;
}

// ------------------------------------------------------------------ monde solide
/** Distance signée au décor solide (fond + arches). */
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
export const COURANT = { x0: -18, x1: 22, y0: -10.5, y1: -5.5, z0: R - 4, z1: R + 4, vx: -4, vy: 0, vz: 0 };

export const MONDE = {
  courant(p, out) {
    const c = COURANT;
    if (p.x > c.x0 && p.x < c.x1 && p.y > c.y0 && p.y < c.y1 && p.z > c.z0 && p.z < c.z1) { out.x = c.vx; out.y = c.vy; out.z = c.vz; }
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

/** Anneaux : 10 par tour, le premier est la ligne de départ. */
export function anneaux(piste) {
  const liste = [];
  for (let i = 0; i < 10; i++) {
    const s = i * piste.longueur / 10 + (i === 0 ? 6 : 0);
    liste.push({ s, p: piste.pointA(s), t: piste.tangenteA(s), rayon: i === 0 ? 4.2 : 3, depart: i === 0 });
  }
  return liste;
}
