// SILLAGE - le décor du récif, fabriqué par le code : fond, coraux, éponges, algues, galets, arches.
// Tout est en facettes (style low poly) avec une couleur par face. Aucune dépendance à three.js ici :
// ce fichier produit des tableaux de sommets, que rendu.js transforme en maillages.
import { clamp01, lerp, smoothstep } from './nage.js';
import { hauteur, distPiste, dansOvale, distRaccourci, ARCHES, bruit, R, L, RACCOURCI_X } from './recif.js';
import { Maillage, rocherMoussu, tubesLisses, domeLisse, doigtsLisses, varech } from './beaute.js';

/** Le « coin de beauté » : les premiers mètres après le départ, décorés avec les formes lisses. */
export const ZONE_BEAUTE = 42;

export const SECTEURS = 12;

function alea(graine) {
  let a = graine >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Palette (couleurs peintes, converties par le shader)
const SABLE = [0.88, 0.78, 0.56];
const ROCHE = [0.15, 0.19, 0.33];
const RECIF_CLAIR = [0.46, 0.36, 0.50];
const ROCHE_AIR = [0.62, 0.52, 0.50];
const MOUSSE = [0.46, 0.66, 0.36];
const CORAUX = [[1.00, 0.45, 0.30], [1.00, 0.36, 0.62], [0.66, 0.40, 0.95], [1.00, 0.72, 0.22], [0.98, 0.55, 0.75], [0.35, 0.80, 0.85]];
const ALGUE = [0.30, 0.62, 0.30];
const ALGUE_CLAIRE = [0.55, 0.80, 0.32];

const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const ton = (c, k) => [c[0] * k, c[1] * k, c[2] * k];

/** Accumule des triangles : position + couleur par sommet (rouge, vert, bleu, balancement). */
class Constructeur {
  constructor() { this.p = []; this.c = []; }
  get triangles() { return this.p.length / 9; }

  tri(a, b, c, col, sa = 0, sb = 0, sc = 0) {
    this.p.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
    const r = Math.round(clamp01(col[0]) * 255), g = Math.round(clamp01(col[1]) * 255), bl = Math.round(clamp01(col[2]) * 255);
    this.c.push(r, g, bl, Math.round(sa * 255), r, g, bl, Math.round(sb * 255), r, g, bl, Math.round(sc * 255));
  }

  /** Triangle orienté vers l'extérieur par rapport à un point intérieur. */
  triI(a, b, c, dedans, col, sa = 0, sb = 0, sc = 0) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
    const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    if (nx * (a[0] - dedans[0]) + ny * (a[1] - dedans[1]) + nz * (a[2] - dedans[2]) < 0) this.tri(a, c, b, col, sa, sc, sb);
    else this.tri(a, b, c, col, sa, sb, sc);
  }

  quadI(a, b, c, d, dedans, col, s = [0, 0, 0, 0]) {
    this.triI(a, b, c, dedans, col, s[0], s[1], s[2]);
    this.triI(a, c, d, dedans, col, s[0], s[2], s[3]);
  }

  /** Relie deux couronnes de même nombre de points. */
  relier(bas, haut, dedans, col, rng, var_ = 0.08) {
    const n = bas.length;
    for (let k = 0; k < n; k++) {
      const j = (k + 1) % n;
      this.quadI(bas[k], bas[j], haut[j], haut[k], dedans, ton(col, 1 + (rng() - 0.5) * 2 * var_));
    }
  }

  couvercle(couronne, centre, dedans, col, rng, var_ = 0.06) {
    const n = couronne.length;
    for (let k = 0; k < n; k++) this.triI(couronne[k], couronne[(k + 1) % n], centre, dedans, ton(col, 1 + (rng() - 0.5) * 2 * var_));
  }

  tableaux() { return { positions: new Float32Array(this.p), couleurs: new Uint8Array(this.c) }; }
}

function couronne(cx, cy, cz, rayon, n, rng, irreg = 0.12, angle0 = 0) {
  const pts = [];
  for (let k = 0; k < n; k++) {
    const a = angle0 + k * Math.PI * 2 / n;
    const r = rayon * (1 + (rng() - 0.5) * 2 * irreg);
    pts.push([cx + Math.cos(a) * r, cy, cz + Math.sin(a) * r]);
  }
  return pts;
}

// ------------------------------------------------------------------ formes
function plateau(b, x, y, z, s, rng, col) {
  const h = (0.45 + rng() * 0.7) * s;
  const a0 = rng() * 6.28;
  const pied0 = couronne(x, y - 0.15, z, 0.2 * s, 5, rng, 0.1, a0);
  const pied1 = couronne(x, y + h, z, 0.13 * s, 5, rng, 0.1, a0);
  const sombre = ton(col, 0.55);
  b.relier(pied0, pied1, [x, y + h / 2, z], sombre, rng);
  const etages = rng() < 0.45 ? 2 : 1;
  let cx = x, cz = z, cy = y + h, r = (0.75 + rng() * 0.6) * s;
  for (let e = 0; e < etages; e++) {
    const n = 8, ep = 0.11 * s;
    const dessous = couronne(cx, cy - ep * 0.4, cz, r * 0.35, n, rng, 0.05, a0);
    const bord0 = couronne(cx, cy + ep * 0.2, cz, r, n, rng, 0.16, a0);
    const bord1 = bord0.map((p) => [cx + (p[0] - cx) * 1.03, p[1] + ep, cz + (p[2] - cz) * 1.03]);
    const dedans = [cx, cy + ep * 0.5, cz];
    b.relier(dessous, bord0, dedans, ton(col, 0.6), rng);
    b.relier(bord0, bord1, dedans, ton(col, 0.95), rng);
    b.couvercle(bord1, [cx, cy + ep * 0.75, cz], dedans, ton(col, 1.12), rng);
    cx += (rng() - 0.5) * r * 0.8; cz += (rng() - 0.5) * r * 0.8; cy += (0.3 + rng() * 0.3) * s; r *= 0.68;
  }
}

function tubes(b, x, y, z, s, rng, col) {
  const k = 3 + Math.floor(rng() * 4);
  for (let i = 0; i < k; i++) {
    const a = rng() * 6.28, d = (i === 0 ? 0 : 0.18 + rng() * 0.28) * s;
    const bx = x + Math.cos(a) * d, bz = z + Math.sin(a) * d;
    const h = (0.55 + rng() * 1.25) * s * (i === 0 ? 1.15 : 0.8);
    const r0 = (0.1 + rng() * 0.06) * s, r1 = r0 * (1.25 + rng() * 0.35);
    const tx = bx + Math.cos(a) * h * 0.14, tz = bz + Math.sin(a) * h * 0.14;
    const n = 6, a0 = rng() * 6.28;
    const bas = couronne(bx, y - 0.15, bz, r0, n, rng, 0.06, a0);
    const haut = couronne(tx, y + h, tz, r1, n, rng, 0.06, a0);
    const levre = haut.map((p) => [tx + (p[0] - tx) * 0.62, p[1], tz + (p[2] - tz) * 0.62]);
    const fond = levre.map((p) => [tx + (p[0] - tx) * 0.8, p[1] - h * 0.22, tz + (p[2] - tz) * 0.8]);
    const c = ton(col, 0.85 + rng() * 0.3);
    const dedans = [(bx + tx) / 2, y + h * 0.5, (bz + tz) / 2];
    b.relier(bas, haut, dedans, c, rng);
    b.relier(haut, levre, [tx, y + h - 0.05, tz], ton(c, 1.2), rng);
    b.relier(levre, fond, [tx, y + h + 1, tz], ton(c, 0.4), rng, 0.02);
    b.couvercle(fond, [tx, y + h * 0.78, tz], [tx, y + h + 1, tz], ton(c, 0.25), rng, 0.02);
  }
}

function cerveau(b, x, y, z, s, rng, col) {
  const n = 7, a0 = rng() * 6.28, ry = 0.62 + rng() * 0.25;
  const r = (0.45 + rng() * 0.45) * s;
  const dedans = [x, y, z];
  let precedente = couronne(x, y - 0.12, z, r * 1.02, n, rng, 0.1, a0);
  const lats = [0.42, 0.78];
  lats.forEach((lat, i) => {
    const c = couronne(x, y + Math.sin(lat * 1.5708) * r * ry, z, Math.cos(lat * 1.5708) * r, n, rng, 0.1, a0 + (i + 1) * 0.22);
    b.relier(precedente, c, dedans, ton(col, i === 0 ? 0.82 : 1.0), rng, 0.1);
    precedente = c;
  });
  b.couvercle(precedente, [x, y + r * ry, z], dedans, ton(col, 1.15), rng, 0.08);
}

function galet(b, x, y, z, s, rng, col) {
  const n = 6, a0 = rng() * 6.28;
  const sx = 0.7 + rng() * 0.6;
  const bas = couronne(x, y - 0.05, z, s, n, rng, 0.2, a0).map((p) => [x + (p[0] - x) * sx, p[1], p[2]]);
  const haut = couronne(x, y + s * 0.42, z, s * 0.6, n, rng, 0.2, a0 + 0.3).map((p) => [x + (p[0] - x) * sx, p[1], p[2]]);
  const dedans = [x, y, z];
  b.relier(bas, haut, dedans, ton(col, 0.8), rng, 0.12);
  b.couvercle(haut, [x, y + s * 0.55, z], dedans, col, rng, 0.1);
}

function etoile(b, x, y, z, s, rng, col) {
  const a0 = rng() * 6.28;
  const centre = [x, y + 0.09 * s, z];
  const pts = [];
  for (let k = 0; k < 10; k++) {
    const a = a0 + k * Math.PI / 5, r = (k % 2 === 0 ? 0.34 : 0.12) * s;
    const px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r;
    pts.push([px, hauteur(px, pz) + 0.02, pz]);
  }
  for (let k = 0; k < 10; k++) b.triI(pts[k], pts[(k + 1) % 10], centre, [x, y - 1, z], ton(col, k % 2 ? 1.1 : 0.9));
}

// Formes souples (double face, elles ondulent) --------------------------------
function algue(p, x, y, z, s, rng) {
  const H = (2.6 + rng() * 4.2) * s;
  const seg = 7;
  const a = rng() * 6.28, lx = Math.cos(a), lz = Math.sin(a);
  const w = 0.11 + rng() * 0.07;
  const courbe = (rng() - 0.5) * 1.4;
  const pt = (i) => {
    const t = i / seg;
    const off = Math.sin(t * 3.1 + a) * 0.25 * t + courbe * t * t;
    return [x + lz * off, y - 0.2 + H * t, z - lx * off];
  };
  const col = mix(ALGUE, ALGUE_CLAIRE, rng() * 0.6);
  for (let i = 0; i < seg; i++) {
    const p0 = pt(i), p1 = pt(i + 1);
    const t0 = i / seg, t1 = (i + 1) / seg;
    const w0 = w * (1 - t0 * 0.6), w1 = w * (1 - t1 * 0.6);
    const s0 = Math.pow(t0, 1.4), s1 = Math.pow(t1, 1.4);
    const c = ton(col, 0.75 + t0 * 0.5);
    const A = [p0[0] - lx * w0, p0[1], p0[2] - lz * w0], B = [p0[0] + lx * w0, p0[1], p0[2] + lz * w0];
    const C = [p1[0] + lx * w1, p1[1], p1[2] + lz * w1], D = [p1[0] - lx * w1, p1[1], p1[2] - lz * w1];
    p.tri(A, B, C, c, s0, s0, s1);
    p.tri(A, C, D, c, s0, s1, s1);
    if (i > 0) {
      // Feuille
      const cote = i % 2 === 0 ? 1 : -1;
      const fl = (0.35 + rng() * 0.35) * s;
      const tip = [p0[0] + lx * cote * fl, p0[1] + fl * 0.45, p0[2] + lz * cote * fl];
      const haut = [p0[0], p0[1] + fl * 0.42, p0[2]];
      p.tri(p0, tip, haut, ton(col, 1.1 + rng() * 0.2), s0, Math.min(1, s0 + 0.25), s0);
    }
  }
}

function herbe(p, x, y, z, s, rng) {
  const n = 4 + Math.floor(rng() * 4);
  for (let i = 0; i < n; i++) {
    const a = rng() * 6.28, d = rng() * 0.3 * s;
    const bx = x + Math.cos(a) * d, bz = z + Math.sin(a) * d;
    const h = (0.4 + rng() * 0.7) * s;
    const pa = rng() * 6.28, w = 0.045 * s;
    const col = mix(ALGUE, ALGUE_CLAIRE, rng());
    const tip = [bx + Math.cos(a) * h * 0.3, y + h, bz + Math.sin(a) * h * 0.3];
    p.tri([bx - Math.cos(pa) * w, y - 0.05, bz - Math.sin(pa) * w], [bx + Math.cos(pa) * w, y - 0.05, bz + Math.sin(pa) * w], tip, col, 0, 0, 0.7);
  }
}

function eventail(p, x, y, z, s, rng, col) {
  const a = rng() * 6.28, lx = Math.cos(a), lz = Math.sin(a);
  const r = (0.9 + rng() * 0.9) * s;
  const base = [x, y - 0.1, z];
  const arc = (rayon, n) => {
    const pts = [];
    for (let k = 0; k <= n; k++) {
      const t = -1.15 + 2.3 * k / n;
      const rr = rayon * (0.85 + rng() * 0.3);
      pts.push([x + lx * Math.sin(t) * rr, y + Math.cos(t) * rr * 1.05, z + lz * Math.sin(t) * rr]);
    }
    return pts;
  };
  const a1 = arc(r * 0.5, 5), a2 = arc(r, 5);
  for (let k = 0; k < 5; k++) {
    p.tri(base, a1[k], a1[k + 1], ton(col, 0.7 + rng() * 0.15), 0, 0.3, 0.3);
    const c = ton(col, 0.95 + rng() * 0.25);
    p.tri(a1[k], a2[k], a2[k + 1], c, 0.3, 0.8, 0.8);
    p.tri(a1[k], a2[k + 1], a1[k + 1], c, 0.3, 0.8, 0.3);
  }
}

function anemone(p, x, y, z, s, rng, col) {
  const n = 9, r = 0.22 * s;
  const clair = mix(col, [1, 1, 1], 0.45);
  for (let k = 0; k < n; k++) {
    const a = k * 6.28 / n + rng() * 0.3;
    const cx = x + Math.cos(a) * r * 0.6, cz = z + Math.sin(a) * r * 0.6;
    const h = (0.45 + rng() * 0.35) * s;
    const tip = [x + Math.cos(a) * r * 2.4, y + h, z + Math.sin(a) * r * 2.4];
    const w = 0.07 * s;
    const pa = a + 1.57;
    const A = [cx - Math.cos(pa) * w, y - 0.05, cz - Math.sin(pa) * w], B = [cx + Math.cos(pa) * w, y - 0.05, cz + Math.sin(pa) * w];
    const C = [x + Math.cos(a) * r * 0.2, y + 0.1 * s, z + Math.sin(a) * r * 0.2];
    p.tri(A, B, tip, k % 2 ? col : clair, 0, 0, 0.9);
    p.tri(B, C, tip, ton(col, 0.75), 0, 0, 0.9);
    p.tri(C, A, tip, ton(col, 0.9), 0, 0, 0.9);
  }
}

// ------------------------------------------------------------------ arches
function arche(b, a, rng) {
  const seg = a.portee > 8 ? 14 : 10, cotes = a.portee > 8 ? 7 : 6;
  const base = [0.46, 0.41, 0.52];
  const ox = a.graine * 7.3;
  const a0 = -0.35, a1 = Math.PI + 0.35;
  const versMonde = (u, v, w) => (a.plan === 'x' ? [a.x + u, a.y + v, a.z + w] : [a.x + w, a.y + v, a.z + u]);
  const anneaux = [], centres = [];
  for (let s = 0; s <= seg; s++) {
    const ang = a0 + (a1 - a0) * s / seg;
    const wob = 1 + (bruit(s * 0.6 + ox, 3.3) - 0.5) * 0.2;
    const cu = Math.cos(ang) * a.portee * wob, cv = Math.sin(ang) * a.portee * wob;
    const cw = (bruit(s * 0.5 + ox, 9.1) - 0.5) * a.tube * 1.0;
    centres.push(versMonde(cu, cv, cw));
    const ep = a.tube * (1 + (bruit(s * 0.9 + ox, 17.7) - 0.5) * 0.5) * (1 + 0.5 * Math.abs(Math.cos(ang)));
    const ring = [];
    for (let k = 0; k < cotes; k++) {
      const t = k * Math.PI * 2 / cotes;
      const n = 1 + (bruit(s * 1.3 + k * 2.1 + ox, k * 1.7) - 0.5) * 0.45;
      const du = Math.cos(ang) * Math.cos(t), dv = Math.sin(ang) * Math.cos(t), dw = Math.sin(t);
      ring.push({ p: versMonde(cu + du * ep * n, cv + dv * ep * n, cw + dw * ep * n), haut: smoothstep(0, 0.8, dv) });
    }
    anneaux.push(ring);
  }
  for (let s = 0; s < seg; s++) {
    const dedans = [(centres[s][0] + centres[s + 1][0]) / 2, (centres[s][1] + centres[s + 1][1]) / 2, (centres[s][2] + centres[s + 1][2]) / 2];
    for (let k = 0; k < cotes; k++) {
      const j = (k + 1) % cotes;
      const A = anneaux[s][k], B = anneaux[s][j], C = anneaux[s + 1][j], D = anneaux[s + 1][k];
      const t = (A.haut + B.haut + C.haut + D.haut) / 4;
      b.quadI(A.p, B.p, C.p, D.p, dedans, ton(mix(base, a.haut, t), 0.88 + rng() * 0.24));
    }
  }
}

// ------------------------------------------------------------------ fond
/** Couleur du fond en un point, et part de sable (pour dessiner les rides). Aucune part de hasard : le fond est lisse. */
function couleurFond(x, z, h, pente) {
  const d = distPiste(x, z);
  const n = bruit(x * 0.35 + 3.1, z * 0.35 + 8.7);
  const fin = bruit(x * 1.3 + 20, z * 1.3 + 5);
  let c, sable = 0;
  if (h > -0.15) {
    c = mix(ROCHE_AIR, MOUSSE, clamp01((1 - pente) * 1.2) * smoothstep(0.1, 0.9, h) * (0.4 + n));
  } else {
    sable = clamp01(1 - pente * 2.2) * (1 - smoothstep(-9.5, -7.0, h));
    let roche = mix(ROCHE, RECIF_CLAIR, smoothstep(-6.5, -1.0, h) * (0.55 + n * 0.6));
    // Mousse sur les replats de roche, comme sur les blocs.
    roche = mix(roche, [0.30, 0.50, 0.16], clamp01(1.15 - pente * 1.1) * smoothstep(0.35, 0.7, fin) * 0.85);
    sable = Math.max(sable, distRaccourci(x, z) < 2.6 && h < -7 ? 0.8 : 0);
    c = mix(roche, mix(SABLE, [0.96, 0.87, 0.64], n), sable);
    if (!dansOvale(x, z) && d > 20) c = mix(c, [0.16, 0.22, 0.42], smoothstep(20, 40, d));
  }
  return { c: ton(c, 0.93 + fin * 0.14), sable };
}

function fond() {
  // Maille de 1,6 m aux sommets partagés (relief lisse), découpée en dalles pour n'afficher que celles à l'écran.
  const pas = 1.6, x0 = -100, x1 = 100, z0 = -62, z1 = 62;
  const nx = Math.round((x1 - x0) / pas), nz = Math.round((z1 - z0) / pas);
  const dallesX = 5, dallesZ = 3;
  const dalles = Array.from({ length: dallesX * dallesZ }, () => ({ m: new Maillage(), vus: new Map() }));
  const H = (i, j) => hauteur(x0 + i * pas, z0 + j * pas);
  const sommet = (dalle, i, j) => {
    const cle = j * (nx + 1) + i;
    let k = dalle.vus.get(cle);
    if (k === undefined) {
      const x = x0 + i * pas, z = z0 + j * pas, h = H(i, j);
      const pente = clamp01(Math.hypot(H(i + 1, j) - H(i - 1, j), H(i, j + 1) - H(i, j - 1)) / (2 * pas) * 0.6);
      const f = couleurFond(x, z, h, pente);
      k = dalle.m.sommet(x, h, z, f.c, f.sable);
      dalle.vus.set(cle, k);
    }
    return k;
  };
  for (let j = 0; j < nz; j++) {
    for (let i = 0; i < nx; i++) {
      const d = dalles[Math.min(dallesZ - 1, Math.floor(j / nz * dallesZ)) * dallesX + Math.min(dallesX - 1, Math.floor(i / nx * dallesX))];
      const A = sommet(d, i, j), B = sommet(d, i + 1, j), C = sommet(d, i + 1, j + 1), D = sommet(d, i, j + 1);
      d.m.tri(A, C, B);
      d.m.tri(A, D, C);
    }
  }
  return dalles.map((d) => d.m.tableaux());
}

// ------------------------------------------------------------------ coin de beauté
const TUBES = [[1.0, 0.50, 0.14], [1.0, 0.34, 0.58], [0.62, 0.36, 0.96], [1.0, 0.78, 0.22]];
const DOIGTS = [[0.62, 0.30, 0.90], [0.98, 0.40, 0.62], [0.30, 0.78, 0.84]];
const DOMES = [[0.95, 0.62, 0.22], [0.90, 0.42, 0.50], [0.52, 0.70, 0.30]];

/** Compose le décor des premiers mètres comme sur la planche de référence : la piste de sable reste nue,
    les coraux bas la bordent, puis viennent les blocs moussus, et le varech ferme le cadre. */
function coinDeBeaute(piste, rng) {
  const solide = new Maillage(), lames = new Maillage();
  const poses = [];
  const libre = (x, z, r) => poses.every((q) => Math.hypot(q.x - x, q.z - z) > q.r + r);
  const semer = (essais, dmin, dmax, rayon, pose) => {
    for (let e = 0; e < essais; e++) {
      const s = ((-5 + rng() * (ZONE_BEAUTE + 9)) % piste.longueur + piste.longueur) % piste.longueur;
      const p = piste.pointA(s), t = piste.tangenteA(s), tl = Math.hypot(t.x, t.z) || 1;
      const d = (dmin + rng() * (dmax - dmin)) * (rng() < 0.5 ? -1 : 1);
      const x = p.x - t.z / tl * d, z = p.z + t.x / tl * d;
      if (distPiste(x, z) < dmin - 0.3) continue;
      const y = hauteur(x, z);
      if (y > -1.6) continue;
      const r = rayon();
      if (!libre(x, z, r * 0.8)) continue;
      if (pose(x, y, z, r) !== false) poses.push({ x, z, r: r * 0.8 });
    }
  };
  semer(46, 5.6, 12.6, () => 1.0 + rng() * 1.5, (x, y, z, r) => rocherMoussu(solide, x, y, z, r, rng));
  semer(230, 5.0, 12.8, () => 0.8, (x, y, z) => { if (y > -4.5) return false; varech(lames, x, y, z, rng, -0.6); });
  semer(90, 3.6, 9.0, () => 1.0 + rng() * 0.9, (x, y, z, r) => tubesLisses(solide, x, y, z, r, rng, TUBES[Math.floor(rng() * TUBES.length)]));
  semer(30, 3.6, 10, () => 0.4 + rng() * 0.5, (x, y, z, r) => domeLisse(solide, x, y - 0.05, z, r, rng, DOMES[Math.floor(rng() * DOMES.length)]));
  semer(44, 3.5, 9.0, () => 0.6 + rng() * 0.6, (x, y, z, r) => doigtsLisses(solide, x, y, z, r, rng, DOIGTS[Math.floor(rng() * DOIGTS.length)]));
  semer(70, 3.4, 8.0, () => 0.28 + rng() * 0.4, (x, y, z, r) => rocherMoussu(solide, x, y, z, r, rng));
  return { solide, lames };
}

// ------------------------------------------------------------------ assemblage
/** Fabrique tout le décor. Renvoie des tableaux prêts à devenir des maillages. */
export function construireDecor(piste) {
  const rng = alea(7);
  const secteurs = Array.from({ length: SECTEURS }, () => ({ solide: new Constructeur(), souple: new Constructeur(), coraux: [], rochers: [] }));
  const secteurDe = (x, y, z) => secteurs[Math.min(SECTEURS - 1, Math.floor(piste.projeter({ x, y, z }) / piste.longueur * SECTEURS))];
  const corail = () => CORAUX[Math.floor(rng() * CORAUX.length)];

  // Répartition par tirage au hasard, puis tri selon la distance à la ligne idéale.
  const essais = 4400;
  for (let i = 0; i < essais; i++) {
    const x = (rng() * 2 - 1) * (L / 2 + R + 13), z = (rng() * 2 - 1) * (R + 13);
    const d = distPiste(x, z);
    if (d > 12.8) continue;
    const y = hauteur(x, z);
    if (y > -0.9) continue;
    const raccourci = distRaccourci(x, z) < 5.5;
    const sPiste = piste.projeter({ x, y: Math.min(y, -4), z });
    const sec = secteurs[Math.min(SECTEURS - 1, Math.floor(sPiste / piste.longueur * SECTEURS))];
    const beaute = sPiste < ZONE_BEAUTE + 4 || sPiste > piste.longueur - 5;
    const r = rng();
    if (raccourci) {
      if (distRaccourci(x, z) > 1.6 && r < 0.5) herbe(sec.souple, x, y, z, 0.8 + rng() * 0.6, rng);
      continue;
    }
    if (d < 3.2) {
      // Couloir de course : on le laisse dégagé, juste de quoi lire la vitesse sur le sable.
      if (r < 0.30) herbe(sec.souple, x, y, z, 0.7 + rng() * 0.5, rng);
      else if (r < 0.42) galet(sec.solide, x, y, z, 0.12 + rng() * 0.2, rng, [0.22, 0.24, 0.36]);
      else if (r < 0.47) etoile(sec.solide, x, y, z, 0.8 + rng() * 0.6, rng, rng() < 0.5 ? [1.0, 0.45, 0.25] : [0.95, 0.3, 0.4]);
      continue;
    }
    if (beaute) {
      // Coin de beauté : seules les herbes de l'ancien décor restent ; le reste est posé par coinDeBeaute().
      if (r < 0.2) herbe(sec.souple, x, y, z, 1 + rng() * 0.6, rng);
      continue;
    }
    const s = lerp(0.8, 1.9, clamp01((d - 3.2) / 8)) * (0.75 + rng() * 0.5);
    if (y > -3.2) {
      // Près de la surface : rien de haut, sinon les coraux dépasseraient de l'eau.
      if (r < 0.3) cerveau(sec.solide, x, y, z, s * 0.8, rng, corail());
      else if (r < 0.55) sec.rochers.push({ x, y: y - 0.25 * s, z, s: s * (0.6 + rng() * 0.6), a: rng() * 6.28, t: Math.floor(rng() * 3) });
      else if (r < 0.8) herbe(sec.souple, x, y, z, 0.8 + rng() * 0.4, rng);
      continue;
    }
    if (r < 0.15) plateau(sec.solide, x, y, z, s * 1.25, rng, rng() < 0.6 ? [1.0, 0.74, 0.24] : corail());
    else if (r < 0.27) tubes(sec.solide, x, y, z, s * 1.1, rng, rng() < 0.5 ? [1.0, 0.36, 0.62] : corail());
    else if (r < 0.36) cerveau(sec.solide, x, y, z, s, rng, corail());
    else if (r < 0.405) sec.coraux.push({ x, y, z, s: s * 1.5, a: rng() * 6.28, t: Math.floor(rng() * 5) });
    else if (r < 0.48) sec.rochers.push({ x, y: y - 0.25 * s, z, s: s * (0.7 + rng() * 0.9), a: rng() * 6.28, t: Math.floor(rng() * 3) });
    else if (r < 0.59) eventail(sec.souple, x, y, z, s, rng, rng() < 0.5 ? [0.72, 0.42, 0.95] : [1.0, 0.45, 0.60]);
    else if (r < 0.67) anemone(sec.souple, x, y, z, s, rng, rng() < 0.5 ? [0.98, 0.55, 0.75] : [0.35, 0.80, 0.85]);
    else if (r < 0.80 && d > 5.2 && d < 10) algue(sec.souple, x, y, z, 0.8 + rng() * 0.5, rng);
    else if (r < 0.95) herbe(sec.souple, x, y, z, 1 + rng() * 0.6, rng);
    else galet(sec.solide, x, y, z, 0.25 + rng() * 0.45, rng, [0.24, 0.26, 0.40]);
  }

  // Quelques blocs sur la crête, visibles pendant les sauts.
  for (let i = 0; i < 70; i++) {
    const x = (rng() * 2 - 1) * (L / 2 + R + 16), z = (rng() * 2 - 1) * (R + 16);
    const y = hauteur(x, z);
    if (y < 0.2 || Math.abs(x - RACCOURCI_X) < 6) continue;
    secteurDe(x, -4, z).rochers.push({ x, y: y - 0.3, z, s: 1 + rng() * 2.2, a: rng() * 6.28, t: 3 });
  }

  const arches = new Constructeur();
  ARCHES.forEach((a) => arche(arches, a, rng));

  const coin = coinDeBeaute(piste, alea(41));
  let triangles = arches.triangles + coin.solide.triangles + coin.lames.triangles;
  const dalles = fond();
  dalles.forEach((d) => { triangles += d.indices.length / 3; });
  const sortie = secteurs.map((s) => {
    triangles += s.solide.triangles + s.souple.triangles;
    return { solide: s.solide.tableaux(), souple: s.souple.tableaux(), coraux: s.coraux, rochers: s.rochers };
  });
  return { dalles, secteurs: sortie, arches: arches.tableaux(), beaute: { solide: coin.solide.tableaux(), lames: coin.lames.tableaux(), triangles: coin.solide.triangles + coin.lames.triangles }, triangles };
}
