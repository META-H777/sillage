// SILLAGE - décor « lisse » : formes rondes et charnues, aux normales douces, pour le coin de beauté.
// Cible : la planche de course de référence (roches sombres moussues, varech doré, coraux tubes).
// Aucune dépendance à three.js : ce fichier produit des tableaux de sommets.
import { clamp01, smoothstep } from './nage.js';
import { bruit, hauteur } from './recif.js';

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
const ROCHE_0 = [0.10, 0.14, 0.24], ROCHE_1 = [0.24, 0.28, 0.38];
const MOUSSE_0 = [0.16, 0.36, 0.10], MOUSSE_1 = [0.66, 0.78, 0.16];

/** Bloc arrondi, sombre, coiffé de mousse jaune-vert sur le dessus.
    « pal » change les matières (une autre mer) : { sombre, claire, mousseSombre, mousseClaire, lueur } ; lueur fait luire la mousse. */
export function rocherMoussu(M, x, y, z, s, rng, pal = null) {
  const ROCHE_SOMBRE = pal ? pal.sombre : ROCHE_0, ROCHE_CLAIRE = pal ? pal.claire : ROCHE_1;
  const MOUSSE_SOMBRE = pal ? pal.mousseSombre : MOUSSE_0, MOUSSE_CLAIRE = pal ? pal.mousseClaire : MOUSSE_1, lueur = pal ? pal.lueur || 0 : 0;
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
      anneau.push(M.sommet(px, py, pz, mix(roche, vert, mousse), mousse * lueur));
    }
    if (prec) M.bande(prec, anneau);
    prec = anneau;
  }
  const haut = 1 + (bruit(g, 4.4) - 0.5) * 0.5;
  M.chapeau(prec, M.sommet(x, cy + s * ay * haut, z, mix(MOUSSE_SOMBRE, MOUSSE_CLAIRE, 0.6), lueur));
}

// ------------------------------------------------------------------ coraux
/** Bouquet de coraux tubes : cylindres lisses, lèvre claire, intérieur sombre. */
export function tubesLisses(M, x, y, z, s, rng, col, lueur = 0) {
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
        anneau.push(M.sommet(cx + Math.cos(an) * r, y + h * t, cz + Math.sin(an) * r, ton(c, k), lueur * clamp01(t * t * k)));
      }
      if (prec) M.bande(prec, anneau);
      prec = anneau;
    }
    M.chapeau(prec, M.sommet(bx + px * 0.72, y + h * 0.72, bz + pz * 0.72, ton(c, 0.16)));
  }
}

/** Corail cerveau : dôme strié. */
export function domeLisse(M, x, y, z, s, rng, col, lueur = 0) {
  const N = 16, A = 6, g = rng() * 20, ry = 0.6 + rng() * 0.25;
  let prec = null;
  for (let r = 0; r < A; r++) {
    const lat = -0.2 + (r / A) * (Math.PI / 2 + 0.2), cl = Math.cos(lat), sl = Math.sin(lat), anneau = [];
    for (let k = 0; k < N; k++) {
      const a = k / N * 6.283;
      const strie = 0.5 + 0.5 * Math.sin(a * 11 + Math.sin(lat * 6 + g) * 2.4);
      const n = 1 + (strie - 0.5) * 0.07;
      anneau.push(M.sommet(x + cl * Math.cos(a) * s * n, y + sl * s * ry * n, z + cl * Math.sin(a) * s * n, ton(col, 0.62 + strie * 0.55 + sl * 0.12), lueur * strie));
    }
    if (prec) M.bande(prec, anneau);
    prec = anneau;
  }
  M.chapeau(prec, M.sommet(x, y + s * ry, z, ton(col, 1.1), lueur * 0.5));
}

/** Corail doigts : bouquet de tiges arrondies, plus claires au bout. */
export function doigtsLisses(M, x, y, z, s, rng, col, lueur = 0) {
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
        anneau.push(M.sommet(cx + Math.cos(an) * r * k, y + h * t, cz + Math.sin(an) * r * k, mix(ton(col, 0.6), clair, clamp01(t)), lueur * clamp01(t) * clamp01(t)));
      }
      if (prec) M.bande(prec, anneau);
      prec = anneau;
    }
    M.chapeau(prec, M.sommet(bx + px, y + h * 1.03, bz + pz, clair, lueur));
  }
}

// ------------------------------------------------------------------ varech
const VARECH_0 = [0.06, 0.26, 0.08], VARECH_1 = [0.58, 0.70, 0.12], VARECH_2 = [0.84, 0.68, 0.12];

/** Touffe de grandes lames de varech qui montent vers la surface en ondulant. */
export function varech(M, x, y, z, rng, plafond, pal = null) {
  const VARECH_PIED = pal ? pal.pied : VARECH_0, VARECH_HAUT = pal ? pal.haut : VARECH_1, VARECH_OR = pal ? pal.or : VARECH_2;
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

// ------------------------------------------------------------------ formes des autres mers
/** Lampion : une tige souple qui monte du fond, avec un petit calice au bout. Le fruit de lumière lui-même est une
    image lumineuse posée par js/rendu.js (« construireLampions ») : la fonction rend l'endroit où le poser.
    Va dans le maillage des lames : la tige se balance avec le courant. */
export function lampion(M, x, y, z, h, rng, col) {
  const a = rng() * 6.283, penche = 0.25 + rng() * 0.5, tige = [0.10, 0.20, 0.24], SEG = 3;
  let prec = null;
  const axe = (t) => [x + Math.cos(a) * penche * t * t, y - 0.2 + h * t, z + Math.sin(a) * penche * t * t];
  for (let i = 0; i <= SEG; i++) {
    const t = i / SEG, [cx, cy, cz] = axe(t), anneau = [], ep = i === SEG ? 0.11 : 0.04; // le dernier anneau s'évase : le calice
    for (let j = 0; j < 3; j++) { const an = j / 3 * 6.283; anneau.push(M.sommet(cx + Math.cos(an) * ep, cy, cz + Math.sin(an) * ep, mix(tige, col, t * 0.6), 0.5 * Math.pow(t, 1.3))); }
    if (prec) M.bande(prec, anneau);
    prec = anneau;
  }
  const [bx, by, bz] = axe(1);
  return { x: bx, y: by + 0.22, z: bz };
}

/** Gerbe de cristaux : des aiguilles à six pans qui partent en éventail, claires à la pointe. « lueur » les fait briller d'elles-mêmes. */
export function cristaux(M, x, y, z, s, rng, col, lueur = 0) {
  const nb = 3 + Math.floor(rng() * 4), N = 6;
  const clair = mix(col, [1, 1, 1], 0.6);
  for (let i = 0; i < nb; i++) {
    const a = rng() * 6.283, incl = i === 0 ? rng() * 0.15 : 0.25 + rng() * 0.55;
    const h = (i === 0 ? 1.3 : 0.5 + rng() * 0.8) * s, r = (0.13 + rng() * 0.09) * s * (i === 0 ? 1.25 : 1), a0 = rng() * 6.283;
    const dx = Math.cos(a) * Math.sin(incl), dy = Math.cos(incl), dz = Math.sin(a) * Math.sin(incl);
    // Deux directions en travers de l'aiguille.
    const ux = Math.cos(a) * Math.cos(incl), uy = -Math.sin(incl), uz = Math.sin(a) * Math.cos(incl), vx = -Math.sin(a), vz = Math.cos(a);
    const bx = x + Math.cos(a) * 0.18 * s * (i === 0 ? 0 : 1), bz = z + Math.sin(a) * 0.18 * s * (i === 0 ? 0 : 1);
    let prec = null;
    for (const [t, k, e] of [[-0.12, 1.0, 0.0], [0.55, 0.92, 0.35], [0.82, 0.6, 0.8]]) {
      const anneau = [];
      for (let j = 0; j < N; j++) {
        const an = a0 + j / N * 6.283, c = Math.cos(an) * r * k, d = Math.sin(an) * r * k;
        anneau.push(M.sommet(bx + dx * h * t + ux * c + vx * d, y + dy * h * t + uy * c, bz + dz * h * t + uz * c + vz * d, ton(mix(col, clair, t), j % 2 ? 0.86 : 1.08), lueur * e));
      }
      if (prec) M.bande(prec, anneau);
      prec = anneau;
    }
    M.chapeau(prec, M.sommet(bx + dx * h, y + dy * h, bz + dz * h, clair, lueur));
  }
}

/** Pilier : un fût irrégulier qui monte du fond jusqu'à « sommet », évasé au pied, coiffé d'une calotte.
    « pal » : { bas, haut, coiffe } ; le rayon de collision est c.rayon, le fût affiché ne le dépasse pas. */
export function pilier(M, c, pied, pal, lueur = 0) {
  const N = 11, g = c.graine * 5.7, etages = Math.max(5, Math.ceil((c.sommet - pied) / 1.6));
  let prec = null;
  for (let e = 0; e <= etages; e++) {
    const t = e / etages, y = pied + (c.sommet - pied) * t;
    const evase = 1 + 0.5 * Math.pow(1 - t, 3) - 0.12 * smoothstep(0.75, 1, t), anneau = [];
    for (let k = 0; k < N; k++) {
      const a = k / N * 6.283, n = 0.90 + (bruit(Math.cos(a) * 1.7 + g, Math.sin(a) * 1.7 + y * 0.35) - 0.5) * 0.2;
      const r = c.rayon * Math.min(evase * n, t > 0.12 ? 1.0 : 9);
      const col = mix(pal.bas, pal.haut, clamp01(smoothstep(-9, 0.5, y) * 0.8 + (bruit(a * 2 + g, y * 0.8) - 0.5) * 0.4));
      anneau.push(M.sommet(c.x + Math.cos(a) * r, y, c.z + Math.sin(a) * r, y > -0.1 ? mix(col, pal.coiffe, 0.8) : col, lueur * (0.25 + 0.75 * (k % 2))));
    }
    if (prec) M.bande(prec, anneau);
    prec = anneau;
  }
  M.chapeau(prec, M.sommet(c.x, c.sommet + c.rayon * 0.35, c.z, pal.coiffe, lueur));
}

// ------------------------------------------------------------------ la forêt de varech géant
/** Une feuille de varech : un ruban lancéolé qui part de (x, y, z) au cap « cap », s'élève de « elan » mètres et retombe de « chute ».
    Creusée en gouttière. Elle va dans le maillage des lames ; b0 et b1 sont son balancement au pied et au bout. 4 triangles par tronçon. */
export function feuille(M, x, y, z, cap, long, large, elan, chute, pied, bout, b0 = 0.05, b1 = 0.6, segs = 4, vrille = 0) {
  const dx = Math.cos(cap), dz = Math.sin(cap);
  let prec = null;
  for (let i = 0; i <= segs; i++) {
    const t = i / segs, r = long * (t - 0.12 * t * t); // en se courbant, elle avance un peu moins
    const cx = x + dx * r, cy = y + elan * t - chute * t * t, cz = z + dz * r;
    const w = large * 0.5 * Math.pow(Math.sin(Math.PI * (0.07 + t * 0.90)), 0.65) * (1 - 0.22 * t);
    const v = vrille * t, wx = -dz * Math.cos(v), wy = Math.sin(v), wz = dx * Math.cos(v);
    const c = mix(pied, bout, Math.pow(t, 0.8)), bal = b0 + (b1 - b0) * Math.pow(t, 1.3);
    const rang = [
      M.sommet(cx - wx * w, cy - wy * w, cz - wz * w, ton(c, 1.12), bal),
      M.sommet(cx, cy - w * 0.34, cz, ton(c, 0.78), bal),
      M.sommet(cx + wx * w, cy + wy * w, cz + wz * w, ton(c, 1.12), bal),
    ];
    if (prec) M.bande(prec, rang, false);
    prec = rang;
  }
}

/** Un flotteur : la petite outre pleine d'air qui tient une feuille debout. 20 triangles. */
function flotteur(M, x, y, z, r, col, bal) {
  const N = 5, bas = [], haut = [];
  for (let k = 0; k < N; k++) {
    const a = k / N * 6.283, ca = Math.cos(a) * r * 0.9, sa = Math.sin(a) * r * 0.9;
    bas.push(M.sommet(x + ca, y - r * 0.5, z + sa, ton(col, 0.82), bal));
    haut.push(M.sommet(x + ca, y + r * 0.5, z + sa, ton(col, 1.08), bal));
  }
  M.bande(bas, haut);
  M.chapeau(haut, M.sommet(x, y + r * 1.15, z, ton(col, 1.2), bal));
  const dessous = M.sommet(x, y - r * 1.3, z, ton(col, 0.6), bal);
  for (let k = 0; k < N; k++) M.tri(bas[(k + 1) % N], dessous, bas[k]);
}

/** Tronc de varech géant : de grosses tiges torsadées ensemble, des racines qui courent sur le fond, des feuilles à flotteurs le long
    du fût, et une couronne de feuilles couchée sur l'eau. Le fût ne dépasse pas c.rayon, là où l'on se cogne ; le reste se traverse.
    pal : { bas, haut, mousse, flotteur, pied, bout, or }. o : { brins, cotes, racines, feuilles, long, couronne, portee }. */
export function troncGeant(lisse, lames, c, pied, pal, rng, o) {
  const R = c.rayon, H = c.sommet - pied, K = o.brins, g = c.graine * 5.7, etages = Math.max(6, Math.ceil(H / 1.5));
  const tour = (c.graine % 2 ? 1 : -1) * 0.30 / Math.max(1, R), part = Math.sin(Math.PI / K) * 1.2;
  const ecart = R * 0.98 / (1 + part), rb = ecart * part; // à quelle distance de l'axe passe chaque tige, et sa demi-épaisseur
  for (let k = 0; k < K; k++) {
    const phase = k / K * 6.283, teinte = 0.86 + rng() * 0.28;
    let prec = null;
    for (let e = 0; e <= etages; e++) {
      const t = e / etages, y = pied + H * t, ang = phase + tour * (y - pied) + Math.sin(y * 0.5 + k * 1.9) * 0.10;
      const ouvre = 1 + 0.30 * Math.pow(1 - t, 5) + 0.22 * smoothstep(0.88, 1, t), r0 = rb * (0.93 + 0.07 * Math.sin(y * 1.25 + k * 2.1 + g)) * (1 - 0.30 * smoothstep(0.9, 1, t));
      const px = c.x + Math.cos(ang) * ecart * ouvre, pz = c.z + Math.sin(ang) * ecart * ouvre, anneau = [];
      for (let j = 0; j < o.cotes; j++) {
        const a = j / o.cotes * 6.283, r = r0 * (1 + (bruit(a * 1.3 + g + k, y * 0.7) - 0.5) * 0.14);
        const dehors = Math.cos(a - ang);                                                   // 1 vers l'extérieur du tronc, -1 dans les creux entre deux tiges
        let col = mix(pal.bas, pal.haut, clamp01(smoothstep(-13, -0.5, y) * 0.75 + (bruit(a * 1.7 + g, y * 0.5 + k) - 0.5) * 0.7));
        const mousse = smoothstep(0.50, 0.68, bruit(px * 0.7 + Math.cos(a) * 0.8 + g, y * 0.42 + Math.sin(a) * 0.8)) * (0.45 + 0.4 * (1 - t));
        col = mix(ton(col, teinte), pal.mousse, mousse);
        anneau.push(lisse.sommet(px + Math.cos(a) * r, y, pz + Math.sin(a) * r, ton(col, 0.66 + 0.34 * smoothstep(-0.9, 0.5, dehors))));
      }
      if (prec) lisse.bande(prec, anneau);
      prec = anneau;
    }
    // La cime : chaque tige s'effile et s'écarte des autres, comme les doigts d'une main.
    const a = phase + tour * H;
    for (const [monte, loin, reste] of [[0.45, 1.36, 0.60], [0.80, 1.62, 0.34]]) {
      const px = c.x + Math.cos(a) * ecart * loin, pz = c.z + Math.sin(a) * ecart * loin, anneau = [];
      for (let j = 0; j < o.cotes; j++) { const b = j / o.cotes * 6.283; anneau.push(lisse.sommet(px + Math.cos(b) * rb * reste, c.sommet + monte * R * 0.8, pz + Math.sin(b) * rb * reste, mix(ton(pal.haut, teinte), pal.mousse, monte * 0.9))); }
      lisse.bande(prec, anneau);
      prec = anneau;
    }
    lisse.chapeau(prec, lisse.sommet(c.x + Math.cos(a) * ecart * 1.8, c.sommet + R * 0.80, c.z + Math.sin(a) * ecart * 1.8, pal.mousse));
  }
  // Les racines : elles quittent le pied du tronc et s'en vont mourir dans le sable.
  for (let i = 0; i < o.racines; i++) {
    const a0 = (i + rng() * 0.6) / o.racines * 6.283, h0 = (0.55 + rng() * 0.55) * R, loin = R * (1.1 + rng() * 1.0), vire = (rng() - 0.5) * 0.9, gros = R * (0.17 + rng() * 0.08);
    let prec = null;
    for (let e = 0; e <= 5; e++) {
      const t = e / 5, a = a0 + vire * t * t, d = R * 0.72 + loin * t, px = c.x + Math.cos(a) * d, pz = c.z + Math.sin(a) * d;
      const py = hauteur(px, pz) + h0 * Math.pow(1 - t, 2.4) + 0.04 - 0.25 * t * t, r = gros * (1.15 - 0.95 * t), anneau = [];
      for (let j = 0; j < 5; j++) {
        const an = j / 5 * 6.283, up = Math.cos(an) * r, tr = Math.sin(an) * r;
        anneau.push(lisse.sommet(px + Math.sin(a) * tr, py + up, pz - Math.cos(a) * tr, mix(ton(pal.bas, 1.25), pal.mousse, clamp01(Math.cos(an)) * (0.35 + 0.45 * t))));
      }
      if (prec) lisse.bande(prec, anneau);
      prec = anneau;
    }
  }
  // Les feuilles du fût, en spirale, chacune tenue par son flotteur.
  const bas = pied + 2.2, haut = -0.9;
  for (let i = 0; i < o.feuilles; i++) {
    const y = bas + (haut - bas) * (i + rng() * 0.8) / o.feuilles, cap = g + i * 2.4 + rng() * 0.5, jour = smoothstep(-13, 0, y);
    const px = c.x + Math.cos(cap) * R * 0.95, pz = c.z + Math.sin(cap) * R * 0.95, long = o.long * (0.75 + rng() * 0.5);
    const bout = mix(ton(pal.bout, 0.55 + 0.45 * jour), pal.or, rng() * 0.55 * jour);
    flotteur(lames, px + Math.cos(cap) * 0.10, y, pz + Math.sin(cap) * 0.10, 0.10 + rng() * 0.05, ton(pal.flotteur, 0.6 + 0.4 * jour), 0.05);
    feuille(lames, px + Math.cos(cap) * 0.16, y + 0.10, pz + Math.sin(cap) * 0.16, cap, long, 0.30 + rng() * 0.16, 0.45 + rng() * 0.6, 0.5 + rng() * 0.8, ton(pal.pied, 1.2), bout, 0.04, 0.42, 3, (rng() - 0.5) * 1.2);
  }
  // La couronne. Au-dessus, de longues feuilles couchées sur l'eau ; dessous, d'autres qui pendent et habillent le haut du fût.
  const [dessus, dessous] = o.couronne;
  for (let i = 0; i < dessus; i++) {
    // Une sur trois se dresse au milieu ; les autres retombent et se couchent sur l'eau.
    const dresse = i % 3 === 0, cap = g + (i + rng() * 0.5) / dessus * 6.283, y0 = c.sommet + R * (dresse ? 0.45 : 0.30);
    const elan = dresse ? 1.5 + rng() * 0.9 + R * 0.5 : 0.6 + rng() * 0.7, fin = dresse ? y0 + 0.3 - rng() * 0.8 : -0.20 - rng() * 0.15, loin = o.portee * (dresse ? 0.50 + rng() * 0.25 : 0.78 + rng() * 0.4) + R * 0.5;
    feuille(lames, c.x + Math.cos(cap) * R * 0.5, y0, c.z + Math.sin(cap) * R * 0.5, cap, loin, 0.66 + rng() * 0.34 + R * 0.06, elan, elan + y0 - fin, ton(pal.bout, 0.62), mix(pal.bout, pal.or, rng() * 0.7), 0.02, dresse ? 0.5 : 0.34, 4, (rng() - 0.5) * 0.5);
  }
  for (let i = 0; i < dessous; i++) {
    const cap = g + (i + rng() * 0.8) / dessous * 6.283, y0 = -0.10 - rng() * 1.1;
    feuille(lames, c.x + Math.cos(cap) * R * 0.8, y0, c.z + Math.sin(cap) * R * 0.8, cap, o.portee * (0.40 + rng() * 0.35), 0.42 + rng() * 0.24 + R * 0.05, 0.1 + rng() * 0.3, 1.1 + rng() * 1.5 + R * 0.25, ton(pal.bout, 0.50), mix(ton(pal.bout, 0.9), pal.or, rng() * 0.6), 0.03, 0.42, 3, (rng() - 0.5) * 0.9);
  }
}

/** Liane de varech géant : une tige fine qui monte jusqu'à la surface, et une feuille à chaque hauteur, d'un côté puis de l'autre. */
export function liane(M, x, y, z, H, rng, pal) {
  const n = Math.max(4, Math.ceil(H / 2)), g = rng() * 6.283, amp = 0.30 + rng() * 0.55, or = rng() * 0.6;
  const axe = (t) => [x + Math.sin(t * 3.1 + g) * amp * t, y - 0.2 + H * t, z + Math.cos(t * 2.6 + g * 1.7) * amp * t], bal = (t) => 0.75 * Math.pow(t, 1.25);
  let prec = null;
  for (let i = 0; i <= n; i++) {
    const t = i / n, [cx, cy, cz] = axe(t), anneau = [], ep = 0.075 - 0.035 * t;
    for (let j = 0; j < 3; j++) { const a = j / 3 * 6.283; anneau.push(M.sommet(cx + Math.cos(a) * ep, cy, cz + Math.sin(a) * ep, mix(pal.pied, pal.haut, 0.25 + 0.4 * t), bal(t))); }
    if (prec) M.bande(prec, anneau);
    prec = anneau;
  }
  const nb = Math.round(H * 1.25);
  for (let i = 0; i < nb; i++) {
    const t = (i + 0.6) / nb, [cx, cy, cz] = axe(t), b = bal(t), cap = g + i * 2.4;
    feuille(M, cx, cy, cz, cap, 1.0 + rng() * 1.0, 0.30 + rng() * 0.18, 0.35 + rng() * 0.6, 0.55 + rng() * 0.9, mix(pal.pied, pal.haut, 0.15 + 0.3 * t), mix(mix(pal.pied, pal.haut, 0.45 + 0.55 * t), pal.or, or * t), b, Math.min(1, b + 0.2), 2, (rng() - 0.5) * 1.4);
  }
}

/** Radeau de feuilles : ce que les lianes étalent à la surface. D'en dessous, une dentelle sombre sur le jour. */
export function radeau(M, x, z, s, rng, pal) {
  const nb = 6 + Math.floor(rng() * 4);
  for (let i = 0; i < nb; i++) {
    const cap = rng() * 6.283, d = rng() * 0.7 * s;
    feuille(M, x + Math.cos(cap + 2) * d, -0.16 - rng() * 0.10, z + Math.sin(cap + 2) * d, cap, s * (0.8 + rng() * 0.7), 0.40 + rng() * 0.26, 0.34 + rng() * 0.14, 0.30 + rng() * 0.12, ton(pal.haut, 0.6), mix(pal.haut, pal.or, rng() * 0.8), 0.25, 0.45, 2);
  }
  for (let i = 0; i < 5; i++) {
    const cap = rng() * 6.283, d = rng() * s;
    feuille(M, x + Math.cos(cap) * d, -0.15, z + Math.sin(cap) * d, cap, 0.25 + rng() * 0.6, 0.26 + rng() * 0.20, 0, 0.9 + rng() * 1.9, ton(pal.haut, 0.45), mix(pal.haut, pal.or, rng() * 0.7), 0.2, 0.75, 2, (rng() - 0.5) * 1.6);
  }
}

/** Touffe basse : fougères de mer ou algues rouges, des feuilles en gerbe au ras du fond. */
export function gerbe(M, x, y, z, s, rng, pied, bout, nb = 6, large = 0.18, segs = 3) {
  const g = rng() * 6.283;
  for (let i = 0; i < nb; i++) {
    const cap = g + (i + rng() * 0.6) / nb * 6.283;
    feuille(M, x + Math.cos(cap) * 0.06 * s, y - 0.06, z + Math.sin(cap) * 0.06 * s, cap, s * (0.65 + rng() * 0.45), large * s * (0.8 + rng() * 0.5), s * (0.75 + rng() * 0.5), s * (0.55 + rng() * 0.6), pied, bout, 0, 0.30, segs, (rng() - 0.5) * 0.6);
  }
}

/** Grande racine : une arche faite de trois tiges qui s'enroulent l'une autour de l'autre. Elle tient dans le boudin de l'arche
    (a.tube), celui contre lequel on se cogne. Des feuilles pendent dessous. */
export function grandeRacine(M, lames, a, pal, rng) {
  const a0 = -0.35, a1 = Math.PI + 0.35, seg = a.portee > 11 ? 30 : 24, N = 6, g = a.graine * 7.3;
  const monde = (u, v, w) => [a.x + u * a.ux + w * a.wx, a.y + v, a.z + u * a.uz + w * a.wz];
  for (let k = 0; k < 3; k++) {
    let prec = null;
    for (let s = 0; s <= seg; s++) {
      const ang = a0 + (a1 - a0) * s / seg, tw = ang * 5.2 + k * 2.094 + g, rho = a.tube * 0.54;
      const R = a.portee + Math.cos(tw) * rho, w = Math.sin(tw) * rho, ep = a.tube * 0.55 * (0.9 + (bruit(s * 0.8 + g, k * 5.1) - 0.5) * 0.34), anneau = [];
      for (let j = 0; j < N; j++) {
        const t = j / N * 6.283, c = Math.cos(t), du = Math.cos(ang) * c, dv = Math.sin(ang) * c, dw = Math.sin(t);
        const p = monde(Math.cos(ang) * R + du * ep, Math.sin(ang) * R + dv * ep, w + dw * ep);
        const dessus = smoothstep(0.0, 0.8, dv + (bruit(p[0] * 0.9 + g, p[2] * 0.9) - 0.5) * 0.9);
        const creux = 0.72 + 0.28 * smoothstep(-0.8, 0.6, Math.cos(t - tw));
        anneau.push(M.sommet(p[0], p[1], p[2], ton(mix(mix(pal.bas, pal.haut, 0.25 + 0.5 * bruit(s * 0.7, k + g)), a.haut, dessus * 0.9), creux)));
      }
      if (prec) M.bande(prec, anneau);
      prec = anneau;
    }
  }
  const nb = a.portee > 11 ? 26 : 18;
  for (let i = 0; i < nb; i++) {
    const ang = 0.45 + (Math.PI - 0.9) * (i + rng() * 0.7) / nb, R = a.portee - a.tube * 0.85, [x, y, z] = monde(Math.cos(ang) * R, Math.sin(ang) * R, (rng() - 0.5) * a.tube * 1.4);
    if (y > -0.4) continue;
    feuille(lames, x, y, z, rng() * 6.283, 0.35 + rng() * 0.5, 0.26 + rng() * 0.20, 0, 0.9 + rng() * 1.3, pal.pied, mix(pal.bout, pal.or, rng() * 0.6), 0.05, 0.5, 3, (rng() - 0.5) * 1.4);
  }
  for (let i = 0; i < 12; i++) {
    const cote = i % 2 ? 1 : -1, lat = cote * a.portee * (0.60 + rng() * 0.32), [x, , z] = monde(lat, 0, (rng() - 0.5) * a.tube * 1.2);
    const haut = a.y + Math.sqrt(Math.max(0, a.portee * a.portee - lat * lat)), bas = hauteur(x, z) - 0.2, N3 = 4, ep = 0.07 + rng() * 0.09, ph = rng() * 6.283;
    if (haut - bas < 1.5) continue;
    let prec = null;
    for (let e = 0; e <= N3; e++) {
      const t = e / N3, y = bas + (haut - bas) * t, anneau = [], bx = x + Math.sin(t * 4 + ph) * 0.18 * Math.sin(t * Math.PI), bz = z + Math.cos(t * 3 + ph) * 0.18 * Math.sin(t * Math.PI), r = ep * (1 + 0.9 * Math.pow(1 - t, 4));
      for (let j = 0; j < 4; j++) { const an = j / 4 * 6.283; anneau.push(M.sommet(bx + Math.cos(an) * r, y, bz + Math.sin(an) * r, mix(mix(pal.bas, pal.haut, 0.6), pal.mousse, rng() * 0.6))); }
      if (prec) M.bande(prec, anneau);
      prec = anneau;
    }
  }
}

/** Petit bloc moussu du sous-bois : la même idée que « rocherMoussu », en deux fois moins de triangles, pour les pierres qu'on voit de loin. */
export function caillouMoussu(M, x, y, z, s, rng, pal) {
  const N = 8, A = 4, g = rng() * 90, ax = 0.85 + rng() * 0.5, az = 0.85 + rng() * 0.5, ay = 0.55 + rng() * 0.3;
  let prec = null;
  for (let r = 0; r < A; r++) {
    const lat = -0.3 + r / A * (Math.PI / 2 + 0.3), cl = Math.cos(lat), sl = Math.sin(lat), anneau = [];
    for (let k = 0; k < N; k++) {
      const a = k / N * 6.283, dx = cl * Math.cos(a), dz = cl * Math.sin(a), n = 1 + (bruit(dx * 1.6 + g, dz * 1.6 + sl) - 0.5) * 0.8;
      const mousse = smoothstep(0.25, 0.7, sl + (bruit(dx * 2.2 + g, dz * 2.2) - 0.5) * 0.9);
      anneau.push(M.sommet(x + dx * s * ax * n, y + s * 0.1 + sl * s * ay * n, z + dz * s * az * n, mix(mix(pal.sombre, pal.claire, bruit(dx * 3 + g, dz * 3)), mix(pal.mousseSombre, pal.mousseClaire, sl * 0.8), mousse)));
    }
    if (prec) M.bande(prec, anneau);
    prec = anneau;
  }
  M.chapeau(prec, M.sommet(x, y + s * (ay + 0.1), z, mix(pal.mousseSombre, pal.mousseClaire, 0.7)));
}

/** Retombée : un bouquet de larges feuilles accroché à une paroi. Elles se penchent vers le vide, puis pendent.
    « cap » : le sens de la pente, du haut de la paroi vers le chenal. */
export function retombee(M, x, y, z, cap, s, rng, pied, bout, nb = 5) {
  const ux = Math.cos(cap), uz = Math.sin(cap);
  for (let i = 0; i < nb; i++) {
    const k = (i + rng() * 0.7) / nb - 0.5, d = k * 1.1 * s + (rng() - 0.5) * 0.2;
    feuille(M, x - uz * d - ux * 0.25, y + (rng() - 0.3) * 0.5 * s, z + ux * d - uz * 0.25, cap + k * 1.5, s * (0.42 + rng() * 0.34), s * (0.30 + rng() * 0.12), s * (0.16 + rng() * 0.26), s * (1.0 + rng() * 0.9), ton(pied, 0.8 + rng() * 0.4), mix(bout, pied, rng() * 0.3), 0.02, 0.38, 3, (rng() - 0.5) * 0.9);
  }
}
