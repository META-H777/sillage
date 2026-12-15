// SILLAGE - décor « lisse » : formes rondes et charnues, aux normales douces, pour le coin de beauté.
// Cible : la planche de course de référence (roches sombres moussues, varech doré, coraux tubes).
// Aucune dépendance à three.js : ce fichier produit des tableaux de sommets.
import { clamp01, smoothstep } from './nage.js';
import { bruit } from './recif.js';

const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const ton = (c, k) => [c[0] * k, c[1] * k, c[2] * k];

/** Maillage à sommets partagés : les normales sont lissées d'un triangle à l'autre. */
export class Maillage {
  constructor() { this.p = []; this.c = []; this.i = []; }
  get triangles() { return this.i.length / 3; }

  /** Ajoute un sommet (couleur peinte, poids de balancement) et renvoie son numéro. */
  sommet(x, y, z, col, balance = 0) {
    this.p.push(x, y, z);
    this.c.push(Math.round(clamp01(col[0]) * 255), Math.round(clamp01(col[1]) * 255), Math.round(clamp01(col[2]) * 255), Math.round(clamp01(balance) * 255));
    return this.p.length / 3 - 1;
  }

  tri(a, b, c) { this.i.push(a, b, c); }

  /** Relie deux couronnes de même longueur ; face visible du côté extérieur quand on monte de `bas` vers `haut`. */
  bande(bas, haut, ferme = true) {
    const n = bas.length, fin = ferme ? n : n - 1;
    for (let k = 0; k < fin; k++) {
      const j = (k + 1) % n;
      this.i.push(bas[k], haut[k], haut[j], bas[k], haut[j], bas[j]);
    }
  }

  /** Ferme une couronne sur un sommet central placé au-dessus d'elle. */
  chapeau(couronne, centre) {
    const n = couronne.length;
    for (let k = 0; k < n; k++) this.i.push(couronne[k], centre, couronne[(k + 1) % n]);
  }

  tableaux() {
    const p = this.p, idx = this.i, nor = new Float32Array(p.length);
    for (let t = 0; t < idx.length; t += 3) {
      const a = idx[t] * 3, b = idx[t + 1] * 3, c = idx[t + 2] * 3;
      const ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2];
      const vx = p[c] - p[a], vy = p[c + 1] - p[a + 1], vz = p[c + 2] - p[a + 2];
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      for (const s of [a, b, c]) { nor[s] += nx; nor[s + 1] += ny; nor[s + 2] += nz; }
    }
    for (let s = 0; s < nor.length; s += 3) {
      const l = Math.hypot(nor[s], nor[s + 1], nor[s + 2]) || 1;
      nor[s] /= l; nor[s + 1] /= l; nor[s + 2] /= l;
    }
    return { positions: new Float32Array(p), normales: nor, couleurs: new Uint8Array(this.c), indices: new Uint32Array(idx) };
  }
}

// ------------------------------------------------------------------ roche moussue
const ROCHE_SOMBRE = [0.10, 0.14, 0.24], ROCHE_CLAIRE = [0.24, 0.28, 0.38];
const MOUSSE_SOMBRE = [0.16, 0.36, 0.10], MOUSSE_CLAIRE = [0.66, 0.78, 0.16];

/** Bloc arrondi, sombre, coiffé de mousse jaune-vert sur le dessus. */
export function rocherMoussu(M, x, y, z, s, rng) {
  const N = 13, A = 7;
  const g = rng() * 90, ax = 0.85 + rng() * 0.55, az = 0.85 + rng() * 0.55, ay = 0.58 + rng() * 0.32;
  const rot = rng() * 6.283, cr = Math.cos(rot), sr = Math.sin(rot);
  const cy = y + s * ay * 0.22;
  let prec = null;
  for (let r = 0; r < A; r++) {
    const lat = -0.42 + (r / A) * (Math.PI / 2 + 0.42);
    const cl = Math.cos(lat), sl = Math.sin(lat);
    const anneau = [];
    for (let k = 0; k < N; k++) {
      const a = k / N * 6.283;
      const dx = cl * Math.cos(a), dz = cl * Math.sin(a);
      const n = 1 + (bruit(dx * 1.6 + g, dz * 1.6 + sl * 1.2) - 0.5) * 0.75 + (bruit(dx * 4.1 + g, dz * 4.1 - sl * 3.0) - 0.5) * 0.22;
      const lx = dx * s * ax * n, lz = dz * s * az * n;
      const px = x + lx * cr - lz * sr, py = cy + sl * s * ay * n, pz = z + lx * sr + lz * cr;
      const mousse = smoothstep(0.3, 0.66, sl + (bruit(px * 1.4 + 3, pz * 1.4) - 0.5) * 1.0 + (bruit(px * 5.0, pz * 5.0 + py) - 0.5) * 0.5);
      const roche = mix(ROCHE_SOMBRE, ROCHE_CLAIRE, bruit(px * 2.1, pz * 2.1 + py));
      const vert = mix(MOUSSE_SOMBRE, MOUSSE_CLAIRE, clamp01(bruit(px * 3.4 + 9, pz * 3.4) * 1.6 - 0.3) * (0.4 + 0.6 * sl));
      anneau.push(M.sommet(px, py, pz, mix(roche, vert, mousse)));
    }
    if (prec) M.bande(prec, anneau);
    prec = anneau;
  }
  const haut = 1 + (bruit(g, 4.4) - 0.5) * 0.5;
  M.chapeau(prec, M.sommet(x, cy + s * ay * haut, z, mix(MOUSSE_SOMBRE, MOUSSE_CLAIRE, 0.6)));
}

// ------------------------------------------------------------------ coraux
/** Bouquet de coraux tubes : cylindres lisses, lèvre claire, intérieur sombre. */
export function tubesLisses(M, x, y, z, s, rng, col) {
  const nb = 4 + Math.floor(rng() * 5), N = 8;
  for (let i = 0; i < nb; i++) {
    const a = rng() * 6.283, d = (i === 0 ? 0 : 0.16 + rng() * 0.3) * s;
    const bx = x + Math.cos(a) * d, bz = z + Math.sin(a) * d;
    const h = (0.5 + rng() * 1.1) * s * (i === 0 ? 1.2 : 0.85);
    const r0 = (0.10 + rng() * 0.05) * s, r1 = r0 * (1.3 + rng() * 0.3);
    const px = Math.cos(a) * h * 0.16, pz = Math.sin(a) * h * 0.16; // les tubes s'écartent du centre
    const c = ton(col, 0.88 + rng() * 0.26), a0 = rng() * 6.283;
    // [part de la hauteur, rayon, éclat de la couleur]
    const profil = [[-0.12, r0 * 1.15, 0.5], [0.35, r0, 0.78], [0.85, r1 * 0.93, 1.0], [1.0, r1, 1.12], [1.03, r1 * 0.74, 1.3], [0.78, r1 * 0.58, 0.3]];
    let prec = null;
    for (const [t, r, k] of profil) {
      const cx = bx + px * t, cz = bz + pz * t, anneau = [];
      for (let j = 0; j < N; j++) {
        const an = a0 + j / N * 6.283;
        anneau.push(M.sommet(cx + Math.cos(an) * r, y + h * t, cz + Math.sin(an) * r, ton(c, k)));
      }
      if (prec) M.bande(prec, anneau);
      prec = anneau;
    }
    M.chapeau(prec, M.sommet(bx + px * 0.72, y + h * 0.72, bz + pz * 0.72, ton(c, 0.16)));
  }
}

/** Corail cerveau : dôme strié. */
export function domeLisse(M, x, y, z, s, rng, col) {
  const N = 16, A = 6, g = rng() * 20, ry = 0.6 + rng() * 0.25;
  let prec = null;
  for (let r = 0; r < A; r++) {
    const lat = -0.2 + (r / A) * (Math.PI / 2 + 0.2), cl = Math.cos(lat), sl = Math.sin(lat), anneau = [];
    for (let k = 0; k < N; k++) {
      const a = k / N * 6.283;
      const strie = 0.5 + 0.5 * Math.sin(a * 11 + Math.sin(lat * 6 + g) * 2.4);
      const n = 1 + (strie - 0.5) * 0.07;
      anneau.push(M.sommet(x + cl * Math.cos(a) * s * n, y + sl * s * ry * n, z + cl * Math.sin(a) * s * n, ton(col, 0.62 + strie * 0.55 + sl * 0.12)));
    }
    if (prec) M.bande(prec, anneau);
    prec = anneau;
  }
  M.chapeau(prec, M.sommet(x, y + s * ry, z, ton(col, 1.1)));
}

/** Corail doigts : bouquet de tiges arrondies, plus claires au bout. */
export function doigtsLisses(M, x, y, z, s, rng, col) {
  const nb = 5 + Math.floor(rng() * 5), N = 8;
  const clair = mix(col, [1, 0.95, 0.85], 0.45);
  for (let i = 0; i < nb; i++) {
    const a = rng() * 6.283, d = (i === 0 ? 0 : 0.1 + rng() * 0.22) * s;
    const bx = x + Math.cos(a) * d, bz = z + Math.sin(a) * d;
    const h = (0.35 + rng() * 0.75) * s, r = (0.055 + rng() * 0.035) * s;
    const px = Math.cos(a) * h * 0.3, pz = Math.sin(a) * h * 0.3;
    let prec = null;
    for (const [t, k] of [[-0.1, 1.1], [0.4, 0.95], [0.8, 1.0], [0.95, 0.72]]) {
      const cx = bx + px * t * t, cz = bz + pz * t * t, anneau = [];
      for (let j = 0; j < N; j++) {
        const an = j / N * 6.283;
        anneau.push(M.sommet(cx + Math.cos(an) * r * k, y + h * t, cz + Math.sin(an) * r * k, mix(ton(col, 0.6), clair, clamp01(t))));
      }
      if (prec) M.bande(prec, anneau);
      prec = anneau;
    }
    M.chapeau(prec, M.sommet(bx + px, y + h * 1.03, bz + pz, clair));
  }
}

// ------------------------------------------------------------------ varech
const VARECH_PIED = [0.06, 0.26, 0.08], VARECH_HAUT = [0.58, 0.70, 0.12], VARECH_OR = [0.84, 0.68, 0.12];

/** Touffe de grandes lames de varech qui montent vers la surface en ondulant. */
export function varech(M, x, y, z, rng, plafond) {
  const nb = 3 + Math.floor(rng() * 4), SEG = 13;
  for (let b = 0; b < nb; b++) {
    const a = rng() * 6.283, d = rng() * 0.55;
    const bx = x + Math.cos(a) * d, bz = z + Math.sin(a) * d;
    const H = Math.min(plafond - y, 4.5 + rng() * 6);
    if (H < 2) continue;
    const w0 = 0.26 + rng() * 0.24, phase = rng() * 6.283, freq = 1.4 + rng() * 1.2, amp = 0.3 + rng() * 0.5, penche = (rng() - 0.5) * 1.5;
    const pxn = -Math.sin(a), pzn = Math.cos(a); // direction dans laquelle la lame ondule
    const haut = mix(VARECH_HAUT, VARECH_OR, rng() * 0.7), pied = ton(VARECH_PIED, 0.8 + rng() * 0.4);
    let prec = null;
    for (let i = 0; i <= SEG; i++) {
      const t = i / SEG;
      const off = Math.sin(t * freq * Math.PI + phase) * amp * t + penche * t * t;
      const vrille = a + Math.sin(phase + t * 2.4) * 0.9;
      const wx = Math.cos(vrille), wz = Math.sin(vrille);
      const w = w0 * Math.pow(Math.sin(Math.PI * (0.05 + t * 0.93)), 0.55) * (1 - 0.3 * t);
      const cx = bx + pxn * off, cy = y - 0.25 + H * t, cz = bz + pzn * off;
      const creux = w * (0.28 + 0.2 * Math.sin(t * 13 + phase)); // la lame est creusée et froncée
      const c = mix(pied, haut, Math.pow(t, 0.75)), bal = Math.pow(t, 1.25);
      const rang = [
        M.sommet(cx - wx * w, cy, cz - wz * w, ton(c, 1.14), bal),
        M.sommet(cx - wz * creux, cy + w * 0.12, cz + wx * creux, ton(c, 0.86), bal),
        M.sommet(cx + wx * w, cy, cz + wz * w, ton(c, 1.14), bal),
      ];
      if (prec) M.bande(prec, rang, false);
      prec = rang;
    }
  }
}
