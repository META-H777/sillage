// SILLAGE - le décor, fabriqué par le code : fond de sable, roches moussues, varech, coraux, arches.
// Le Récif du Couchant a sa recette d'origine (elle ne bouge plus) ; les autres mers ont la leur, en bas de ce fichier.
// Les formes sont lisses et rondes (voir beaute.js) ; seuls les brins d'herbe, galets et étoiles restent en facettes.
// Aucune dépendance à three.js ici : ce fichier produit des tableaux de sommets, que rendu.js transforme en maillages.
import { clamp01, smoothstep } from './nage.js';
import { hauteur, hauteurAvant, distPiste, dansOvale, distRaccourci, distGalerie, bornes, GALERIE, ARCHES, COLONNES, BLOCS, bruit, R, L, RACCOURCI_X } from './recif.js';
import { Maillage, rocherMoussu, tubesLisses, domeLisse, doigtsLisses, varech, lampion, cristaux, pilier, troncGeant, liane, radeau, gerbe, grandeRacine, caillouMoussu, retombee } from './beaute.js';
import { batirCite, raisDeLaCite, Fresques } from './pierres.js';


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

// ------------------------------------------------------------------ petites formes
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

// Brins d'herbe (double face, ils ondulent) --------------------------------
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

// ------------------------------------------------------------------ arches
function arche(M, a, base = [0.24, 0.25, 0.37], lueur = 0) {
  const seg = a.portee > 8 ? 18 : 13, cotes = 9;
  const ox = a.graine * 7.3;
  const a0 = -0.35, a1 = Math.PI + 0.35;
  const versMonde = (u, v, w) => (a.plan === 'x' ? [a.x + u, a.y + v, a.z + w] : a.plan === 'z' ? [a.x + w, a.y + v, a.z + u] : [a.x + u * a.ux + w * a.wx, a.y + v, a.z + u * a.uz + w * a.wz]);
  let prec = null;
  for (let s = 0; s <= seg; s++) {
    const ang = a0 + (a1 - a0) * s / seg;
    const wob = 1 + (bruit(s * 0.6 + ox, 3.3) - 0.5) * 0.2;
    const cu = Math.cos(ang) * a.portee * wob, cv = Math.sin(ang) * a.portee * wob;
    const cw = (bruit(s * 0.5 + ox, 9.1) - 0.5) * a.tube * 1.0;
    const ep = a.tube * (1 + (bruit(s * 0.9 + ox, 17.7) - 0.5) * 0.5) * (1 + 0.5 * Math.abs(Math.cos(ang)));
    const anneau = [];
    for (let k = 0; k < cotes; k++) {
      const t = k * Math.PI * 2 / cotes;
      const n = 1 + (bruit(s * 1.3 + k * 2.1 + ox, k * 1.7) - 0.5) * 0.4;
      const du = Math.cos(ang) * Math.cos(t), dv = Math.sin(ang) * Math.cos(t), dw = Math.sin(t);
      const p = versMonde(cu + du * ep * n, cv + dv * ep * n, cw + dw * ep * n);
      const dessus = smoothstep(0.05, 0.75, dv + (bruit(p[0] * 1.1 + ox, p[2] * 1.1) - 0.5) * 0.5);
      anneau.push(M.sommet(p[0], p[1], p[2], ton(mix(base, a.haut, dessus), 0.85 + bruit(p[0] * 2.3, p[2] * 2.3 + p[1]) * 0.3), lueur * dessus));
    }
    if (prec) M.bande(prec, anneau);
    prec = anneau;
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
    sable = Math.max(sable, (distRaccourci(x, z) < 2.6 && h < -7) || (distGalerie(x, z) < 2.6 && h < -7.5) ? 0.8 : 0);
    c = mix(roche, mix(SABLE, [0.96, 0.87, 0.64], n), sable);
    if (!dansOvale(x, z) && d > 20) c = mix(c, [0.16, 0.22, 0.42], smoothstep(20, 40, d));
    // La galerie secrète est une faille de nuit : roche d'encre, sable bleu. Ce sont ses lucioles qui l'éclairent.
    const dg = distGalerie(x, z);
    if (dg < 7.5) c = mix(c, mix([0.05, 0.05, 0.17], [0.17, 0.20, 0.40], sable), (1 - smoothstep(3.6, 7.5, dg)) * smoothstep(4.5, 9, d) * 0.94);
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

// ------------------------------------------------------------------ récif lisse
const TUBES = [[1.0, 0.50, 0.14], [1.0, 0.34, 0.58], [0.62, 0.36, 0.96], [1.0, 0.78, 0.22]];
const DOIGTS = [[0.62, 0.30, 0.90], [0.98, 0.40, 0.62], [0.30, 0.78, 0.84]];
const DOMES = [[0.95, 0.62, 0.22], [0.90, 0.42, 0.50], [0.52, 0.70, 0.30]];

/** Bosse douce autour d'une position du tour (0 à 1), en tenant compte du bouclage. */
function bosse(u, centre, largeur) {
  let d = Math.abs(u - centre);
  d = Math.min(d, 1 - d);
  return Math.exp(-(d / largeur) * (d / largeur));
}

/** Compose le décor de tout le circuit comme sur la planche de référence : la piste de sable reste nue,
    les coraux bas la bordent, puis viennent les blocs moussus, et le varech ferme le cadre.
    Le tour traverse trois ambiances : forêt de varech (départ et ligne sud), jardin de coraux, chaos de roches. */
const CORBEILLE = { solide: new Constructeur(), souple: new Constructeur(), lisse: new Maillage(), lames: new Maillage() };

function recifLisse(piste, rng, secteurs) {
  const Lp = piste.longueur;
  const poses = [];
  const libre = (x, z, r) => poses.every((q) => Math.hypot(q.x - x, q.z - z) > q.r + r);
  const semer = (essais, dmin, dmax, rayon, pose) => {
    for (let e = 0; e < essais; e++) {
      const s = rng() * Lp;
      const p = piste.pointA(s), t = piste.tangenteA(s), tl = Math.hypot(t.x, t.z) || 1;
      const d = (dmin + rng() * (dmax - dmin)) * (rng() < 0.5 ? -1 : 1);
      const x = p.x - t.z / tl * d, z = p.z + t.x / tl * d;
      if (distPiste(x, z) < dmin - 0.3 || distRaccourci(x, z) < 5.5) continue;
      // La galerie secrète est venue après : on décide d'après le relief d'avant (le reste du récif ne bouge pas d'un caillou),
      // et ce qui tomberait dans son canyon part à la corbeille.
      const y = hauteurAvant(x, z);
      if (y > -1.6) continue;
      const r = rayon();
      if (!libre(x, z, r * 0.8)) continue;
      const sec = distGalerie(x, z) < 4.8 + r ? CORBEILLE : secteurs[Math.min(SECTEURS - 1, Math.floor(s / Lp * SECTEURS))];
      if (pose(sec, x, y, z, r, s / Lp) !== false) poses.push({ x, z, r: r * 0.8 });
    }
  };
  const foret = (u) => 0.22 + 0.78 * Math.max(bosse(u, 0.07, 0.13), bosse(u, 0.60, 0.12));
  const jardin = (u) => 0.40 + 0.60 * Math.max(bosse(u, 0.33, 0.13), bosse(u, 0.86, 0.10));
  const chaos = (u) => 0.55 + 0.45 * Math.max(bosse(u, 0.46, 0.10), bosse(u, 0.74, 0.10));
  // Les blocs : aucun ne doit dépasser de l'eau.
  semer(250, 5.6, 12.6, () => 1.0 + rng() * 1.5, (sec, x, y, z, r, u) => { if (rng() > chaos(u) || y > -r * 0.95 - 0.8) return false; rocherMoussu(sec.lisse, x, y, z, r, rng); });
  semer(1150, 5.0, 12.8, () => 0.8, (sec, x, y, z, r, u) => { if (rng() > foret(u) || y > -4.5) return false; varech(sec.lames, x, y, z, rng, -0.6); });
  semer(470, 3.6, 9.0, () => 1.0 + rng() * 0.9, (sec, x, y, z, r, u) => { if (rng() > jardin(u) || y > -r * 2.0 - 1.0) return false; tubesLisses(sec.lisse, x, y, z, r, rng, TUBES[Math.floor(rng() * TUBES.length)]); });
  semer(160, 3.6, 10, () => 0.4 + rng() * 0.5, (sec, x, y, z, r, u) => { if (rng() > jardin(u)) return false; domeLisse(sec.lisse, x, y - 0.05, z, r, rng, DOMES[Math.floor(rng() * DOMES.length)]); });
  semer(240, 3.5, 9.0, () => 0.6 + rng() * 0.6, (sec, x, y, z, r, u) => { if (rng() > jardin(u) || y > -2.4) return false; doigtsLisses(sec.lisse, x, y, z, r, rng, DOIGTS[Math.floor(rng() * DOIGTS.length)]); });
  semer(360, 3.4, 8.0, () => 0.28 + rng() * 0.4, (sec, x, y, z, r) => rocherMoussu(sec.lisse, x, y, z, r, rng));
}

// ------------------------------------------------------------------ assemblage
/** Fabrique tout le décor. Renvoie des tableaux prêts à devenir des maillages. */
export function construireDecor(piste, recette = null) {
  if (recette) return decorLibre(piste, recette);
  const rng = alea(7);
  const secteurs = Array.from({ length: SECTEURS }, () => ({ solide: new Constructeur(), souple: new Constructeur(), lisse: new Maillage(), lames: new Maillage() }));
  const secteurDe = (x, y, z) => secteurs[Math.min(SECTEURS - 1, Math.floor(piste.projeter({ x, y, z }) / piste.longueur * SECTEURS))];

  // Petites choses posées au hasard : herbes partout, galets et étoiles de mer sur le sable de la piste.
  const essais = 4400;
  for (let i = 0; i < essais; i++) {
    const x = (rng() * 2 - 1) * (L / 2 + R + 13), z = (rng() * 2 - 1) * (R + 13);
    const d = distPiste(x, z);
    if (d > 12.8) continue;
    if (hauteurAvant(x, z) > -0.9) continue;
    const y = hauteur(x, z);
    const sec = secteurDe(x, Math.min(hauteurAvant(x, z), -4), z);
    const r = rng();
    if (distRaccourci(x, z) < 5.5) {
      if (distRaccourci(x, z) > 1.6 && r < 0.5) herbe(sec.souple, x, y, z, 0.8 + rng() * 0.6, rng);
    } else if (d < 3.2) {
      // Couloir de course : on le laisse dégagé, juste de quoi lire la vitesse sur le sable.
      if (r < 0.30) herbe(sec.souple, x, y, z, 0.7 + rng() * 0.5, rng);
      else if (r < 0.42) galet(sec.solide, x, y, z, 0.12 + rng() * 0.2, rng, [0.16, 0.19, 0.30]);
      else if (r < 0.47) etoile(sec.solide, x, y, z, 0.8 + rng() * 0.6, rng, rng() < 0.5 ? [1.0, 0.45, 0.25] : [0.95, 0.3, 0.4]);
    } else if (r < 0.22) herbe(sec.souple, x, y, z, 1 + rng() * 0.6, rng);
  }

  recifLisse(piste, alea(41), secteurs);

  // Quelques blocs sur la crête, visibles pendant les sauts.
  for (let i = 0; i < 70; i++) {
    const x = (rng() * 2 - 1) * (L / 2 + R + 16), z = (rng() * 2 - 1) * (R + 16);
    const y = hauteurAvant(x, z);
    if (y < 0.2 || Math.abs(x - RACCOURCI_X) < 6) continue;
    rocherMoussu((distGalerie(x, z) < 7.5 ? CORBEILLE : secteurDe(x, -4, z)).lisse, x, y - 0.3, z, 1 + rng() * 2.0, rng);
  }

  // Les deux bouches de la galerie se cachent derrière un rideau de varech (tiré d'un autre hasard, pour ne rien déranger).
  const rideau = alea(97);
  for (const [a, b] of [[GALERIE[0], GALERIE[1]], [GALERIE[GALERIE.length - 1], GALERIE[GALERIE.length - 2]]]) {
    const dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz), ux = dx / l, uz = dz / l;
    for (let k = 0; k < 20; k++) {
      const le = 5.0 + (k % 2) * 1.5 + rideau() * 0.6, tr = ((k >> 1) / 9 - 0.5) * 9.4 + (rideau() - 0.5) * 0.5;
      const x = a[0] + ux * le - uz * tr, z = a[1] + uz * le + ux * tr, y = hauteur(x, z);
      // Au milieu du rideau, les touffes sont plus rares : on le traverse sans perdre Nao de vue.
      if (y > -4.5 || (Math.abs(tr) < 1.6 && k % 4 !== 0)) continue;
      varech(secteurDe(x, -4, z).lames, x, y, z, rideau, -0.5);
    }
  }

  const arches = new Maillage();
  ARCHES.forEach((a) => arche(arches, a));

  let triangles = arches.triangles;
  const dalles = fond();
  dalles.forEach((d) => { triangles += d.indices.length / 3; });
  const sortie = secteurs.map((s) => {
    triangles += s.solide.triangles + s.souple.triangles + s.lisse.triangles + s.lames.triangles;
    return { solide: s.solide.tableaux(), souple: s.souple.tableaux(), lisse: s.lisse.tableaux(), lames: s.lames.tableaux() };
  });
  return { dalles, secteurs: sortie, arches: arches.tableaux(), triangles };
}

// ================================================================== les autres mers
// Même principe que le récif, mais rien n'est écrit en dur : tout se place d'après le tracé (js/circuits.js)
// et se peint d'après la recette de la mer (js/ambiances.js, « decor »).

/** Le fond d'un circuit libre : même maille que le récif, sur la boîte du circuit. */
function fondLibre(couleur, lumiere = null) {
  const b = bornes(), pas = 1.6;
  const nx = Math.round((b.x1 - b.x0) / pas), nz = Math.round((b.z1 - b.z0) / pas);
  const dallesX = Math.max(2, Math.round((b.x1 - b.x0) / 40)), dallesZ = Math.max(2, Math.round((b.z1 - b.z0) / 41));
  const dalles = Array.from({ length: dallesX * dallesZ }, () => ({ m: new Maillage(), vus: new Map(), lum: [] }));
  const H = (i, j) => hauteur(b.x0 + i * pas, b.z0 + j * pas);
  const sommet = (dalle, i, j) => {
    const cle = j * (nx + 1) + i;
    let k = dalle.vus.get(cle);
    if (k === undefined) {
      const x = b.x0 + i * pas, z = b.z0 + j * pas, h = H(i, j);
      const pente = clamp01(Math.hypot(H(i + 1, j) - H(i - 1, j), H(i, j + 1) - H(i, j - 1)) / (2 * pas) * 0.6);
      const f = couleur(x, z, h, pente);
      k = dalle.m.sommet(x, h, z, f.c, f.sable);
      if (lumiere) { const l = lumiere(x, h, z); dalle.lum.push(Math.round(clamp01(l[0]) * 255), Math.round(clamp01(l[1]) * 255), Math.round(clamp01(l[2]) * 255)); }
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
  return dalles.map((d) => { const t = d.m.tableaux(); if (lumiere) t.lumieres = new Uint8Array(d.lum); return t; });
}

/** Les trois sortes de troncs de la forêt, dans l'ordre des genres : celui qu'on contourne, l'Ancêtre, et ceux qui font la forêt. */
const TRONCS = [
  { brins: 4, cotes: 7, racines: 8, feuilles: 22, long: 1.7, couronne: [13, 12], portee: 2.7 },
  { brins: 7, cotes: 7, racines: 13, feuilles: 46, long: 2.5, couronne: [28, 26], portee: 7.0 },
  { brins: 3, cotes: 6, racines: 5, feuilles: 14, long: 2.1, couronne: [7, 8], portee: 3.2 },
];

/** Les grands rais de lumière de la forêt : où ils percent la surface (x, z), où ils touchent le fond (bx, by, bz), leur demi-largeur,
    leur force. Serrés entre les troncs, et surtout autour de l'Ancêtre, où la canopée s'ouvre. « o » : { cap, penche } du soleil. */
function semerRais(piste, o) {
  const h = alea(97), liste = [], a = o.cap * Math.PI / 180, dx = Math.sin(a) * o.penche, dz = -Math.cos(a) * o.penche;
  const poser = (s, lat, large, force) => {
    const p = piste.pointA(s), t = piste.tangenteA(s), l = Math.hypot(t.x, t.z) || 1, x = p.x + t.z / l * lat, z = p.z - t.x / l * lat;
    let y = hauteur(x, z);
    for (let k = 0; k < 2; k++) y = hauteur(x - dx * y, z - dz * y); // là où le rai touche vraiment le fond
    if (y > -3.5) return;
    liste.push({ x, z, bx: x - dx * y, by: y - 0.3, bz: z - dz * y, large, force, phase: h() });
  };
  const L = piste.longueur;
  for (let i = 0; i < 46; i++) poser((i + h()) * L / 46, (h() * 2 - 1) * 11, 0.7 + h() * 1.1, 0.45 + h() * 0.35);
  for (let i = 0; i < 14; i++) poser((0.15 + 0.26 * (i + h() * 0.8) / 14) * L, (h() * 2 - 1) * 9, 1.4 + h() * 1.2, 0.7 + h() * 0.3);
  const anc = COLONNES.find((c) => c.genre === 1), sa = anc ? piste.projeter({ x: anc.x, y: -6, z: anc.z }) : 0.77 * L;
  for (let i = 0; i < 13; i++) poser(sa + (h() - 0.5) * 46, 6.6 + (h() * 2 - 1) * 15, 1.8 + h() * 2.0, 0.85 + h() * 0.35);
  return liste;
}

function decorLibre(piste, P) {
  const rng = alea(7 + P.genre.length * 13);
  const nuit = P.genre === 'nuit', glace = P.genre === 'glace', sylve = P.genre === 'foret', cite = P.genre === 'cite';
  const rais = sylve ? semerRais(piste, P.rais) : cite ? raisDeLaCite(piste, P.rais) : null; // les grands rais de lumière : le fond s'éclaire à leur pied, js/rendu.js les dessine
  const secteurs = Array.from({ length: SECTEURS }, () => ({ solide: new Constructeur(), souple: new Constructeur(), lisse: new Maillage(), lames: new Maillage(), ...(cite ? { pierre: new Maillage(), fresques: new Fresques(), toits: new Maillage(), hautes: new Fresques(), haut: new Maillage() } : {}) }));
  const Lp = piste.longueur;
  const secteurA = (s) => secteurs[Math.min(SECTEURS - 1, Math.floor((((s % Lp) + Lp) % Lp) / Lp * SECTEURS))];
  const lueurs = []; // ce qui éclaire le fond autour de lui : { x, y, z, r, c } (voir « lumiere », plus bas)
  const feux = [];   // les fruits de lumière des lampions, pour l'affichage : x, y, z, rouge, vert, bleu, taille, phase
  const allumer = (q, col, taille) => feux.push(q.x, q.y, q.z, col[0], col[1], col[2], taille, rng());

  // Le fond : sable du chenal, parois, crête hors de l'eau, lagune, large.
  const couleur = (x, z, h, pente) => {
    const d = distPiste(x, z);
    const n = bruit(x * 0.35 + 3.1, z * 0.35 + 8.7), fin = bruit(x * 1.3 + 20, z * 1.3 + 5);
    let c, sable = 0;
    if (cite) return dalles(x, z, h, pente, d, n, fin);
    if (h > -0.15) {
      // Hors de l'eau : roche et mousse de nuit, ou neige sur la banquise (bleutée dans les creux et sur les pentes).
      c = mix(P.air, P.mousseAir, glace ? clamp01(pente * 1.6 + (0.5 - n) * 0.5) : clamp01((1 - pente) * 1.2) * smoothstep(0.1, 0.9, h) * (0.4 + n));
    } else {
      sable = clamp01(1 - pente * 2.2) * (1 - smoothstep(h < -12 ? -99 : -9.5, h < -12 ? -98 : -7.0, h));
      if (h < -12) sable = clamp01(1 - pente * 2.2);
      const roche = mix(P.roche, P.rocheClaire, smoothstep(-7.5, -0.8, h) * (0.55 + n * 0.6));
      c = mix(roche, mix(P.sable, P.sableClair, n), sable);
      // La fosse : plus on descend, plus le fond s'assombrit.
      if (h < -13) c = mix(c, ton(P.roche, 0.8), smoothstep(-13, -20, h) * 0.6);
      const dedans = dansOvale(x, z);
      if (dedans && d > 16 && h > -5) c = mix(c, mix(P.lagune, P.sableClair, n * 0.5), smoothstep(16, 22, d) * clamp01(1 - pente * 1.5));
      if (!dedans && d > 20) c = mix(c, P.large, smoothstep(20, 40, d));
      if (sylve) {
        // Sous la forêt, le feuillage gagne tout ce qui n'est pas le chemin : « sable » dit à js/rendu.js où le tapis s'arrête.
        // Çà et là la roche affleure, et chaque rai pose sa flaque de soleil.
        const tapis = smoothstep(0.40, 0.62, bruit(x * 0.17 + 41, z * 0.17 + 9)) * smoothstep(3.0, 6.5, d), paroi = smoothstep(0.22, 0.50, pente) * (1 - smoothstep(0.66, 0.80, bruit(x * 0.33 + 7, z * 0.33 + h * 0.3)) * 0.85);
        const vert = Math.max(tapis * (1 - pente * 0.5), paroi);
        // De grandes plages de couleur : ici des feuilles dorées, là un vert profond presque bleu.
        const or = smoothstep(0.54, 0.76, bruit(x * 0.085 + 17, z * 0.085 + h * 0.06 + 3)), nuitVerte = smoothstep(0.52, 0.76, bruit(x * 0.10 + 63, z * 0.10 + h * 0.08 + 29));
        const feuillage = mix(mix(P.mousse, P.mousseOr, or * 0.75), P.mousseSombre, nuitVerte * 0.8);
        c = mix(c, ton(feuillage, 0.74 + 0.42 * fin + 0.36 * smoothstep(-9, -1, h)), vert * 0.88);
        sable = 1 - vert;
        let k = 0;
        for (const r of rais) { const dx = x - r.bx, dz = z - r.bz, R2 = r.large * r.large * 3.2, q = (dx * dx + dz * dz) / R2; if (q < 1) k = Math.max(k, (1 - q) * (1 - q) * r.force); }
        c = mix(c, P.clair, k * 0.55);
      }
    }
    return { c: ton(c, 0.93 + fin * 0.14), sable };
  };

  // Le sol de la cité : des dalles, que le sable recouvre par endroits ; des quais de pierre de taille, où l'algue a pris ; au large, le fond nu.
  function dalles(x, z, h, pente, d, n, fin) {
    const dehors = !dansOvale(x, z), mur = smoothstep(0.16, 0.42, pente), vert = smoothstep(0.46, 0.76, bruit(x * 0.11 + 63, z * 0.11 + h * 0.09 + 29));
    if (h > -0.1) { // les quais, au sec : pierre pâle, herbe rase entre les dalles
      const c = mix(mix(P.air, P.pierreClaire, n), P.mousseAir, (1 - mur) * smoothstep(0.42, 0.70, bruit(x * 0.13 + 9, z * 0.13 + 4)) * 0.85);
      return { c: ton(c, 0.93 + fin * 0.14), sable: (1 - mur) * 0.45 };
    }
    let c = mix(mix(P.pierre, P.pierreClaire, n * 0.8), P.pierreOmbre, smoothstep(0.50, 0.78, bruit(x * 0.19 + 7, z * 0.19 + h * 0.2)) * (0.35 + 0.35 * mur));
    c = mix(c, P.algue, vert * (0.28 + 0.46 * mur) * smoothstep(0.5, -2.5, h));
    let sable = (1 - mur) * smoothstep(0.40, 0.60, bruit(x * 0.13 + 21, z * 0.13 + 3) * 0.75 + fin * 0.25 + smoothstep(6, 12, d) * 0.06);
    c = mix(c, mix(P.sable, P.sableClair, n), sable * 0.92);
    if (dehors && h < -2 && d > 24) { const l = smoothstep(24, 40, d); c = mix(c, P.large, l); sable = Math.max(sable, l); }
    let k = 0;
    for (const r of rais) { const dx = x - r.bx, dz = z - r.bz, R2 = r.large * r.large * 3.2, q = (dx * dx + dz * dz) / R2; if (q < 1) k = Math.max(k, (1 - q) * (1 - q) * r.force); }
    return { c: ton(mix(c, P.clair, k * 0.45), 0.93 + fin * 0.14), sable };
  }

  // Semis le long du tour : « essais » tirages entre dmin et dmax de la ligne idéale, de part et d'autre.
  const poses = [];
  const libre = (x, z, r) => poses.every((q) => Math.hypot(q.x - x, q.z - z) > q.r + r);
  const loinDesPiliers = (x, z, r) => COLONNES.every((c) => Math.hypot(c.x - x, c.z - z) > c.rayon + r + 0.6) && BLOCS.every((b) => {
    const dx = x - b.x, dz = z - b.z; return b.bas > -20 || Math.abs(dx * b.ux + dz * b.uz) > b.long + r * 0.6 || Math.abs(dx * b.wx + dz * b.wz) > b.prof + r * 0.6;
  });
  const semer = (essais, dmin, dmax, rayon, pose, hasard = rng) => {
    for (let e = 0; e < essais; e++) {
      const s = hasard() * Lp, p = piste.pointA(s), t = piste.tangenteA(s), tl = Math.hypot(t.x, t.z) || 1;
      const cote = hasard() < 0.5 ? -1 : 1, d = (dmin + hasard() * (dmax - dmin)) * cote;
      const x = p.x - t.z / tl * d, z = p.z + t.x / tl * d;
      if (distPiste(x, z) < dmin - 0.3) continue;
      const y = hauteur(x, z);
      if (y > -1.6) continue;
      const r = rayon();
      if (!libre(x, z, r * 0.8) || !loinDesPiliers(x, z, r)) continue;
      if (pose(secteurA(s), x, y, z, r, s / Lp, p.y) !== false) poses.push({ x, z, r: r * 0.8 });
    }
  };
  // La pente du fond en un point, et son sens : où va une chose qu'on y lâche.
  const pente = (x, z) => { const gx = hauteur(x + 0.6, z) - hauteur(x - 0.6, z), gz = hauteur(x, z + 0.6) - hauteur(x, z - 0.6); return { raide: Math.hypot(gx, gz) / 1.2, cap: Math.atan2(-gz, -gx) }; };
  const bossesDe = (liste, plancher) => (u) => plancher + (1 - plancher) * Math.max(...liste.map(([c, l]) => bosse(u, c, l)));
  const choisir = (liste) => liste[Math.floor(rng() * liste.length)];

  if (nuit) {
    const jardin = bossesDe([[0.18, 0.12], [0.40, 0.10]], 0.30), foret = bossesDe([[0.05, 0.08], [0.55, 0.08], [0.93, 0.07]], 0.18), fosse = bossesDe([[0.76, 0.13]], 0.0);
    // Les lampions : la signature de la baie. Deux rangées serrées bordent le chenal comme une allée de fête,
    // plus denses dans le jardin ; dans la fosse, ils descendent en grappes le long des parois.
    semer(310, 4.6, 7.4, () => 0.55, (sec, x, y, z, r, u, yLigne) => {
      const h = Math.min(1.6 + rng() * 2.6, -1.2 - y);
      if (h < 1.2) return false;
      const col = choisir(P.lampions), q = lampion(sec.lames, x, y, z, h, rng, col);
      allumer(q, col, 0.85 + rng() * 0.45);
      lueurs.push({ x: q.x, y: q.y, z: q.z, r: 4.6 + rng() * 1.6, c: col });
    });
    semer(150, 7.4, 12.0, () => 0.7, (sec, x, y, z, r, u) => {
      if (rng() > 0.35 + 0.65 * Math.max(jardin(u), fosse(u))) return false;
      const h = Math.min(2.2 + rng() * 4.2, -1.2 - y);
      if (h < 1.4) return false;
      const col = choisir(P.lampions), q = lampion(sec.lames, x, y, z, h, rng, col);
      allumer(q, col, 1.1 + rng() * 0.7);
      lueurs.push({ x: q.x, y: q.y, z: q.z, r: 5.4 + rng() * 2, c: col });
    });
    // Blocs sombres à la mousse luisante, varech aux pointes de lumière, coraux qui éclairent.
    semer(230, 5.6, 12.6, () => 1.0 + rng() * 1.5, (sec, x, y, z, r) => { if (rng() > 0.7 || y > -r * 0.95 - 0.8) return false; rocherMoussu(sec.lisse, x, y, z, r, rng, P.rocher); });
    semer(470, 5.2, 12.8, () => 0.8, (sec, x, y, z, r, u) => { if (rng() > foret(u) || y > -4.5) return false; varech(sec.lames, x, y, z, rng, -0.6, P.varech); });
    semer(380, 3.8, 9.5, () => 0.9 + rng() * 0.9, (sec, x, y, z, r, u) => { if (rng() > jardin(u) || y > -r * 2.0 - 1.0) return false; tubesLisses(sec.lisse, x, y, z, r, rng, choisir(P.coraux), 0.75); });
    semer(260, 3.6, 9.5, () => 0.6 + rng() * 0.6, (sec, x, y, z, r, u) => { if (rng() > Math.max(jardin(u), fosse(u)) || y > -2.4) return false; doigtsLisses(sec.lisse, x, y, z, r, rng, choisir(P.coraux), 0.9); });
    semer(150, 3.6, 10, () => 0.4 + rng() * 0.5, (sec, x, y, z, r) => { domeLisse(sec.lisse, x, y - 0.05, z, r, rng, choisir(P.coraux), 0.5); });
    semer(300, 3.4, 8.0, () => 0.28 + rng() * 0.4, (sec, x, y, z, r) => rocherMoussu(sec.lisse, x, y, z, r, rng, P.rocher));
  }

  if (glace) {
    const champ = bossesDe([[0.12, 0.10], [0.45, 0.10], [0.76, 0.14]], 0.30), goulet = bossesDe([[0.27, 0.09]], 0.10);
    // Gerbes de cristaux au bord du chenal, blocs de glace coiffés de neige, quelques algues polaires.
    semer(560, 4.2, 10.5, () => 0.9 + rng() * 1.3, (sec, x, y, z, r, u) => { if (rng() > Math.max(champ(u), goulet(u)) || y > -r * 1.6 - 1.2) return false; cristaux(sec.lisse, x, y, z, r, rng, choisir(P.cristaux), 0.8); });
    semer(260, 5.4, 14.0, () => 1.0 + rng() * 1.7, (sec, x, y, z, r) => { if (rng() > 0.75 || y > -r * 0.95 - 0.8) return false; rocherMoussu(sec.lisse, x, y, z, r, rng, P.rocher); });
    semer(360, 5.4, 12.8, () => 0.8, (sec, x, y, z, r, u) => { if (rng() > 0.55 * champ(u) || y > -4.5) return false; varech(sec.lames, x, y, z, rng, -1.4, P.varech); });
    semer(200, 3.6, 10, () => 0.45 + rng() * 0.6, (sec, x, y, z, r) => { domeLisse(sec.lisse, x, y - 0.05, z, r, rng, choisir(P.coraux), 0.2); });
    semer(240, 3.6, 9.0, () => 0.5 + rng() * 0.5, (sec, x, y, z, r, u) => { if (rng() > champ(u) || y > -2.4) return false; doigtsLisses(sec.lisse, x, y, z, r, rng, choisir(P.coraux), 0.3); });
    semer(380, 3.4, 8.5, () => 0.28 + rng() * 0.42, (sec, x, y, z, r) => rocherMoussu(sec.lisse, x, y, z, r, rng, P.rocher));
    semer(260, 3.4, 7.0, () => 0.3 + rng() * 0.3, (sec, x, y, z, r) => { cristaux(sec.lisse, x, y, z, r, rng, choisir(P.cristaux), 0.9); });
  }

  if (sylve) {
    const futaie = bossesDe([[0.20, 0.08], [0.34, 0.09]], 0.45), clairiere = bossesDe([[0.765, 0.085]], 0.0), tunnel = bossesDe([[0.595, 0.05]], 0.0);
    const tronc = { ...P.tronc, pied: P.varech.pied, bout: P.varech.haut, or: P.varech.or };
    // Les troncs d'abord : ce qu'on contourne, l'Ancêtre, et la forêt au pied des parois (voir « colonnes » dans js/circuits.js).
    COLONNES.forEach((c) => {
      const sec = secteurA(piste.projeter({ x: c.x, y: -6, z: c.z }));
      let pied = hauteur(c.x, c.z); // sur une pente, il s'enfonce jusqu'au point le plus bas de son pourtour
      for (let k = 0; k < 10; k++) pied = Math.min(pied, hauteur(c.x + Math.cos(k * 0.628) * c.rayon * 1.2, c.z + Math.sin(k * 0.628) * c.rayon * 1.2));
      troncGeant(sec.lisse, sec.lames, c, pied - 0.35, tronc, rng, TRONCS[c.genre]);
    });
    // Les lianes : des rideaux de feuilles de chaque côté, plus clairs autour de la Clairière et du tunnel. Elles poussent par deux.
    semer(300, 6.6, 15, () => 0.9, (sec, x, y, z, r, u) => {
      if (y > -5 || rng() > 0.56 * futaie(u) + 0.22 - 0.42 * clairiere(u) - 0.6 * tunnel(u)) return false;
      const a = rng() * 6.283, x2 = x + Math.cos(a) * 0.7, z2 = z + Math.sin(a) * 0.7;
      liane(sec.lames, x, y, z, -0.35 - y, rng, P.varech);
      liane(sec.lames, x2, hauteur(x2, z2), z2, (-0.6 - y) * (0.45 + rng() * 0.4), rng, P.varech);
    });
    semer(110, 6.0, 13, () => 0.8, (sec, x, y, z) => { if (y > -4.5 || rng() > 0.42) return false; varech(sec.lames, x, y, z, rng, -2.2, P.varech); });
    // Le sous-bois : blocs moussus là où le sol les porte, algues rouges en touffes serrées, fougères, coraux vifs.
    semer(230, 5.4, 14, () => 0.9 + rng() * 1.5, (sec, x, y, z, r) => {
      if (rng() > 0.55 || y > -r * 0.95 - 0.8 || pente(x, z).raide > 0.75) return false;
      (r > 1.5 && distPiste(x, z) < 9 ? rocherMoussu : caillouMoussu)(sec.lisse, x, y, z, r, rng, P.rocher);
    });
    semer(230, 4.6, 11.5, () => 0.6, (sec, x, y, z) => {
      const a = choisir(P.algues), nb = 1 + Math.floor(rng() * 2.4);
      for (let k = 0; k < nb; k++) { const b = rng() * 6.283, d = k * 0.55, px = x + Math.cos(b) * d, pz = z + Math.sin(b) * d; gerbe(sec.lames, px, hauteur(px, pz), pz, 0.65 + rng() * 0.5, rng, ton(a, 0.40), ton(a, 0.85 + rng() * 0.3), 8, 0.19, 2); }
    });
    semer(300, 3.8, 10.5, () => 0.5 + rng() * 0.6, (sec, x, y, z, r) => { gerbe(sec.lames, x, y, z, 0.9 + r, rng, P.varech.pied, mix(P.varech.haut, P.varech.or, rng() * 0.5), 6, 0.17, 2); });
    semer(110, 3.8, 10, () => 0.5 + rng() * 0.5, (sec, x, y, z, r, u) => { if (rng() > 0.35 + 0.5 * clairiere(u) || pente(x, z).raide > 1) return false; doigtsLisses(sec.lisse, x, y, z, r, rng, choisir(P.coraux), 0.2); });
    semer(230, 3.4, 9.5, () => 0.28 + rng() * 0.5, (sec, x, y, z, r) => { if (pente(x, z).raide > 0.9) return false; caillouMoussu(sec.lisse, x, y, z, r, rng, P.rocher); });
    // Les parois : des bouquets de larges feuilles accrochés à la pente, qui pendent vers le chenal.
    semer(520, 7.0, 17, () => 0.7, (sec, x, y, z) => {
      const q = pente(x, z);
      if (q.raide < 0.7 || y < -11.5 || rng() > 0.62) return false;
      retombee(sec.lames, x, y + 0.2, z, q.cap, 1.5 + rng() * 0.9, rng, ton(P.varech.pied, 1.25), mix(ton(P.varech.haut, 0.85), P.varech.or, rng() * 0.45));
    });
    // La canopée : des radeaux de feuilles à la surface, jamais au-dessus de la route, où l'on vient respirer et sauter.
    const ciel = alea(61);
    for (let i = 0; i < 200; i++) {
      const s = ciel() * Lp, p = piste.pointA(s), t = piste.tangenteA(s), tl = Math.hypot(t.x, t.z) || 1, cote = ciel() < 0.5 ? -1 : 1, d = (6.2 + ciel() * 11) * cote;
      const x = p.x - t.z / tl * d, z = p.z + t.x / tl * d, u = s / Lp, taille = 1.2 + ciel() * 1.5;
      if (distPiste(x, z) < 5.8 || hauteur(x, z) > -1.2 || ciel() > 0.5 + 0.5 * futaie(u) - 0.45 * clairiere(u)) continue;
      radeau(secteurA(s).lames, x, z, taille, ciel, P.varech);
    }
  }

  // La cité : toute sa pierre, ses peintures et ses jardins sont dans js/pierres.js.
  const sortieCite = {};
  if (cite) batirCite({ piste, secteurA, P, rng, semer, pente, choisir, feux, sortie: sortieCite });

  // Petites choses du sable : herbes, galets, étoiles (ou éclats de glace).
  const b = bornes();
  for (let i = 0; i < 5200; i++) {
    const x = b.x0 + rng() * (b.x1 - b.x0), z = b.z0 + rng() * (b.z1 - b.z0), d = distPiste(x, z);
    if (d > 12.8) continue;
    const y = hauteur(x, z);
    if (y > -0.9 || !loinDesPiliers(x, z, 0.3)) continue;
    const sec = secteurA(piste.projeter({ x, y: Math.min(y + 4, -4), z })), r = rng();
    if (d < 3.2) {
      if (r < 0.26 && !glace) herbe(sec.souple, x, y, z, 0.7 + rng() * 0.5, rng);
      else if (r < 0.42) galet(sec.solide, x, y, z, 0.12 + rng() * 0.2, rng, glace ? [0.62, 0.84, 0.96] : sylve ? [0.30, 0.34, 0.24] : cite ? P.pierre : [0.12, 0.14, 0.28]);
      else if (r < 0.47) etoile(sec.solide, x, y, z, 0.8 + rng() * 0.6, rng, glace ? [0.98, 0.72, 0.80] : sylve || cite ? choisir(P.coraux) : (rng() < 0.5 ? [0.40, 0.95, 1.0] : [1.0, 0.50, 0.85]));
    } else if (r < (glace ? 0.06 : sylve ? 0.34 : 0.20)) herbe(sec.souple, x, y, z, 1 + rng() * 0.6, rng);
  }

  // La crête et la berge, visibles pendant les sauts : blocs (de roche ou de glace), et quelques lampions sur l'atoll.
  for (let i = 0; i < (cite ? 0 : 520); i++) {
    const x = b.x0 + rng() * (b.x1 - b.x0), z = b.z0 + rng() * (b.z1 - b.z0), d = distPiste(x, z);
    if (d < 9 || d > 30) continue;
    const y = hauteur(x, z);
    if (y < (glace ? 0.4 : 0.15)) continue;
    const sec = secteurA(piste.projeter({ x, y: -4, z }));
    if (nuit && rng() < 0.45) { const col = choisir(P.lampions); allumer(lampion(sec.lames, x, y, z, 1.4 + rng() * 1.6, rng, col), col, 1.3 + rng() * 0.7); continue; }
    if (glace && rng() < 0.4) { cristaux(sec.lisse, x, y - 0.2, z, 1.2 + rng() * 2.2, rng, choisir(P.cristaux), 0.6); continue; }
    if (sylve && rng() < 0.62) { gerbe(sec.lames, x, y, z, 1.6 + rng() * 2.2, rng, P.varech.pied, mix(P.varech.haut, P.varech.or, rng() * 0.6), 8, 0.17); continue; } // des palmes sur la berge
    rocherMoussu(sec.lisse, x, y - 0.3, z, 0.9 + rng() * (glace ? 2.6 : 1.8), rng, P.rocher);
  }

  // Arches et piliers.
  const arches = new Maillage();
  if (sylve) {
    // Ici les arches sont des racines, rangées avec leur portion de circuit.
    const tresse = { ...P.tronc, pied: P.varech.pied, bout: P.varech.haut, or: P.varech.or };
    ARCHES.forEach((a) => { const sec = secteurA(piste.projeter({ x: a.x, y: -6, z: a.z })); grandeRacine(sec.lisse, sec.lames, a, tresse, rng); });
  } else if (!cite) ARCHES.forEach((a) => arche(arches, a, P.arche, nuit ? 0.35 : 0.12));
  if (nuit) {
    // Chaque arche porte une guirlande de lampions sous sa voûte.
    const guirlande = alea(53);
    ARCHES.forEach((a) => {
      const n = a.portee > 11 ? 9 : 5;
      for (let k = 0; k < n; k++) {
        const ang = 0.5 + (Math.PI - 1.0) * (k + 0.5) / n, r = a.portee - a.tube * 1.5;
        const u = Math.cos(ang) * r, v = Math.sin(ang) * r - 0.4 - guirlande() * 0.5;
        const x = a.x + u * a.ux, y = a.y + v, z = a.z + u * a.uz;
        if (y > -0.6 || y < hauteur(x, z) + 1) continue;
        const col = P.lampions[Math.floor(guirlande() * P.lampions.length)];
        feux.push(x, y, z, col[0], col[1], col[2], 0.9 + guirlande() * 0.4, guirlande());
      }
    });
  }
  if (P.pilier) COLONNES.forEach((c) => pilier(arches, c, hauteur(c.x, c.z) - 0.6, P.pilier, 0.25));

  // La lumière que les lampions jettent sur le fond : peinte sommet par sommet, elle ne coûte rien à l'affichage.
  const lumiere = lueurs.length ? (x, y, z) => {
    let r = 0, g = 0, bl = 0;
    for (let i = 0; i < lueurs.length; i++) {
      const l = lueurs[i], dx = x - l.x, dz = z - l.z;
      if (dx > l.r || dx < -l.r || dz > l.r || dz < -l.r) continue;
      const d2 = (dx * dx + (y - l.y) * (y - l.y) + dz * dz) / (l.r * l.r);
      if (d2 >= 1) continue;
      const k = (1 - d2) * (1 - d2) * 0.6;
      r += l.c[0] * k; g += l.c[1] * k; bl += l.c[2] * k;
    }
    return [r, g, bl];
  } : null;

  let triangles = arches.triangles;
  const sol = fondLibre(couleur, lumiere);
  sol.forEach((d) => { triangles += d.indices.length / 3; });
  const sortie = secteurs.map((s) => {
    triangles += s.solide.triangles + s.souple.triangles + s.lisse.triangles + s.lames.triangles;
    const t = { solide: s.solide.tableaux(), souple: s.souple.tableaux(), lisse: s.lisse.tableaux(), lames: s.lames.tableaux() };
    if (cite) for (const k of ['pierre', 'fresques', 'toits', 'hautes', 'haut']) { triangles += s[k].triangles; t[k] = s[k].tableaux(); }
    return t;
  });
  let pierres = null;
  if (cite) {
    const { phare, odyssee, mosaique, colosse } = sortieCite;
    triangles += odyssee.triangles + mosaique.triangles;
    for (const k of Object.keys(phare)) { triangles += phare[k].triangles; phare[k] = phare[k].tableaux(); }
    pierres = { phare, odyssee: odyssee.tableaux(), mosaique: mosaique.tableaux(), colosse };
  }
  return { dalles: sol, secteurs: sortie, arches: arches.tableaux(), triangles, lueurs: lueurs.length, feux: new Float32Array(feux), rais, cite: pierres };
}
