// SILLAGE - les pierres de la Cité Engloutie : une ville minoenne noyée. Murs crème, colonnes rouges plus minces au pied qu'à la
// tête, chapiteaux bleu et or, cornes de pierre au bord des toits, fresques de dauphins.
// Tout ce qui est solide est déjà décrit dans js/circuits.js (« colonnes », « blocs », « arches », « poutres ») et dans js/recif.js,
// qui s'y cogne : ce fichier ne fait que l'habiller. Les images peintes (fresques, frises, mosaïque) sont dans js/fresques.js ;
// ici on ne connaît que leur place dans l'image (« CADRES »). Aucune dépendance à three.js : des tableaux de sommets.
import { clamp01, smoothstep } from './nage.js';
import { bruit, hauteur, distPiste, ARCHES, COLONNES, BLOCS, POUTRES } from './recif.js';
import { Maillage, varech, gerbe, retombee, caillouMoussu } from './beaute.js';

const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const ton = (c, k) => [c[0] * k, c[1] * k, c[2] * k];
const TOUR = 6.28318;

/** La matière d'une pierre, dite par le quatrième nombre de sa couleur (lue par « PIERRE » dans js/rendu.js) :
    enduit peint (0), mur en blocs appareillés (0,35), bronze et or (1). */
const ENDUIT = 0, APPAREIL = 0.35, METAL = 1;

/** Où se trouve chaque peinture dans l'image des fresques, en pixels sur 1024 × 1024 : [x, y, largeur, hauteur]. */
export const CADRES = {
  dauphins: [0, 0, 1024, 256],
  spirales: [0, 256, 1024, 64], disques: [0, 320, 1024, 64], vagues: [0, 384, 1024, 64], poissons: [0, 448, 1024, 64],
  fenetre: [0, 512, 256, 256], porte: [256, 512, 256, 256], pieuvre: [512, 512, 256, 256], loggia: [768, 512, 256, 256],
  treillis: [0, 768, 256, 256], bouclier: [256, 768, 256, 256], lis: [512, 768, 256, 256], soleil: [768, 768, 256, 256],
};

/** Des quadrilatères qui portent une image : position, normale, teinte, coordonnées dans l'image. */
export class Fresques {
  constructor() { this.p = []; this.n = []; this.c = []; this.uv = []; this.i = []; }
  get triangles() { return this.i.length / 3; }

  /** Un sommet, sa normale, sa teinte (elle multiplie l'image) et sa place dans l'image (0 à 1, l'origine en bas à gauche). */
  sommet(x, y, z, n, col, u, v) {
    this.p.push(x, y, z); this.n.push(n[0], n[1], n[2]); this.uv.push(u, v);
    this.c.push(Math.round(clamp01(col[0]) * 255), Math.round(clamp01(col[1]) * 255), Math.round(clamp01(col[2]) * 255), 0);
    return this.p.length / 3 - 1;
  }

  /** Une image tendue de o (en bas à gauche, vu de face) sur u (la largeur) et v (la hauteur). « cadre » : en pixels sur 1024. */
  poser(o, u, v, cadre, teinte = [1, 1, 1], retourne = false) {
    const nx = u[1] * v[2] - u[2] * v[1], ny = u[2] * v[0] - u[0] * v[2], nz = u[0] * v[1] - u[1] * v[0], l = Math.hypot(nx, ny, nz) || 1, n = [nx / l, ny / l, nz / l];
    const e = 0.6, x0 = (cadre[0] + e) / 1024, x1 = (cadre[0] + cadre[2] - e) / 1024, y1 = 1 - (cadre[1] + e) / 1024, y0 = 1 - (cadre[1] + cadre[3] - e) / 1024;
    const ua = retourne ? x1 : x0, ub = retourne ? x0 : x1;
    const a = this.sommet(o[0], o[1], o[2], n, teinte, ua, y0), b = this.sommet(o[0] + u[0], o[1] + u[1], o[2] + u[2], n, teinte, ub, y0);
    const c = this.sommet(o[0] + u[0] + v[0], o[1] + u[1] + v[1], o[2] + u[2] + v[2], n, teinte, ub, y1), d = this.sommet(o[0] + v[0], o[1] + v[1], o[2] + v[2], n, teinte, ua, y1);
    this.i.push(a, b, c, a, c, d);
  }

  tableaux() {
    return { positions: new Float32Array(this.p), normales: new Float32Array(this.n), couleurs: new Uint8Array(this.c), uvs: new Float32Array(this.uv), indices: new Uint32Array(this.i) };
  }
}

// ------------------------------------------------------------------ les gestes du tailleur
/** Un panneau plat, découpé en nu × nv : chaque sommet reçoit sa couleur de « peindre(x, y, z) ». o en bas à gauche vu de face. */
function panneau(M, o, u, v, nu, nv, peindre, matiere) {
  const k0 = M.p.length / 3;
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
    const a = i / nu, b = j / nv, x = o[0] + u[0] * a + v[0] * b, y = o[1] + u[1] * a + v[1] * b, z = o[2] + u[2] * a + v[2] * b;
    M.sommet(x, y, z, peindre(x, y, z), matiere);
  }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
    const a = k0 + j * (nu + 1) + i, b = a + 1, c = b + nu + 1, d = a + nu + 1;
    M.tri(a, b, c); M.tri(a, c, d);
  }
}

/** Une boîte aux arêtes franches. b : { x, z, ux, uz, long, prof, bas, sommet } ; « pas » : finesse du découpage (m).
    faces : lesquelles bâtir (« + » et « - » : devant et derrière, le long de w ; « g » et « d » : les bouts ; « h » : dessus ; « b » : dessous). */
function boite(M, b, peindre, matiere, o = {}) {
  const pas = o.pas || 3.2, faces = o.faces || '+-gdh', H = b.sommet - b.bas, ux = b.ux, uz = b.uz, wx = uz, wz = -ux;
  const nl = Math.max(1, Math.round(b.long * 2 / pas)), np = Math.max(1, Math.round(b.prof * 2 / pas)), nh = Math.max(1, Math.round(H / pas));
  const coin = (a, c, y) => [b.x + ux * b.long * a + wx * b.prof * c, y, b.z + uz * b.long * a + wz * b.prof * c];
  const le = (k) => [ux * b.long * 2 * k, 0, uz * b.long * 2 * k], pr = (k) => [wx * b.prof * 2 * k, 0, wz * b.prof * 2 * k], haut = [0, H, 0];
  // Vu de face, la droite d'une paroi de normale n est (nz, -nx) : pour +w c'est -u, pour -w c'est +u.
  if (faces.includes('+')) panneau(M, coin(1, 1, b.bas), le(-1), haut, nl, nh, peindre, matiere);
  if (faces.includes('-')) panneau(M, coin(-1, -1, b.bas), le(1), haut, nl, nh, peindre, matiere);
  if (faces.includes('d')) panneau(M, coin(1, -1, b.bas), pr(1), haut, np, nh, peindre, matiere);
  if (faces.includes('g')) panneau(M, coin(-1, 1, b.bas), pr(-1), haut, np, nh, peindre, matiere);
  if (faces.includes('h')) panneau(M, coin(-1, -1, b.sommet), le(1), pr(1), nl, np, o.dessus || peindre, matiere);
  if (faces.includes('b')) panneau(M, coin(-1, 1, b.bas), le(1), pr(-1), nl, np, peindre, matiere);
}

/** Une pièce tournée autour d'un axe qui va de a vers b. profil : [part de l'axe ou mètres, rayon, couleur ou fonction, matière] ;
    « metres » : les hauteurs du profil sont en mètres depuis a. fin : ferme le bout. arc : [début, part du tour] pour n'en faire qu'un morceau. */
function tourner(M, a, b, profil, N, o = {}) {
  const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], L = Math.hypot(dx, dy, dz) || 1, ax = dx / L, ay = dy / L, az = dz / L;
  // Deux directions en travers de l'axe.
  let px = ay > 0.99 ? 1 : -az, pz = ay > 0.99 ? 0 : ax, py = 0; const pl = Math.hypot(px, pz) || 1; px /= pl; pz /= pl;
  const qx = py * az - pz * ay, qy = pz * ax - px * az, qz = px * ay - py * ax;
  const a0 = o.arc ? o.arc[0] : o.angle || 0, part = o.arc ? o.arc[1] : 1, n = o.arc ? N + 1 : N;
  let prec = null, dernier = null;
  for (const [h, r, col, mat] of profil) {
    const t = o.metres ? h : h * L, couronne = [];
    for (let k = 0; k < n; k++) {
      const an = a0 + k / N * TOUR * part, c = Math.cos(an), s = Math.sin(an), rr = typeof r === 'function' ? r(an) : r;
      const x = a[0] + ax * t + (px * c + qx * s) * rr, y = a[1] + ay * t + (py * c + qy * s) * rr, z = a[2] + az * t + (pz * c + qz * s) * rr;
      couronne.push(M.sommet(x, y, z, typeof col === 'function' ? col(x, y, z, an, k) : col, mat || 0));
    }
    if (prec) M.bande(prec, couronne, !o.arc);
    prec = couronne; dernier = [t, col, mat];
  }
  if (o.fin) {
    const t = dernier[0] + (o.bombe || 0), x = a[0] + ax * t, y = a[1] + ay * t, z = a[2] + az * t;
    M.chapeau(prec, M.sommet(x, y, z, typeof dernier[1] === 'function' ? dernier[1](x, y, z, 0, 0) : dernier[1], dernier[2] || 0));
  }
}

/** Deux cornes de pierre, l'emblème de la cité : un socle et deux pointes qui s'écartent. Elles suivent (ux, uz). */
function cornes(M, x, y, z, ux, uz, s, peindre) {
  boite(M, { x, z, ux, uz, long: 0.62 * s, prof: 0.20 * s, bas: y, sommet: y + 0.22 * s }, peindre, ENDUIT, { pas: 9 });
  for (const c of [-1, 1]) {
    let prec = null;
    for (const [h, e, l] of [[0.20, 0.36, 0.24], [0.55, 0.46, 0.17], [0.95, 0.60, 0.06]]) {
      const cx = x + ux * e * s * c, cz = z + uz * e * s * c, g = l * s, p = Math.min(0.20, l * 1.1) * s, rang = [];
      for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const X = cx + ux * g * a - uz * p * b, Z = cz + uz * g * a + ux * p * b; rang.push(M.sommet(X, y + h * s, Z, peindre(X, y + h * s, Z), ENDUIT)); }
      if (prec) for (let k = 0; k < 4; k++) { const j = (k + 1) % 4; M.tri(prec[k], rang[k], rang[j]); M.tri(prec[k], rang[j], prec[j]); }
      prec = rang;
    }
    M.tri(prec[0], prec[2], prec[1]); M.tri(prec[0], prec[3], prec[2]);
  }
}

/** Une colonne de la cité : socle de pierre, fût rouge plus mince en bas, bague d'or, coussin bleu, tailloir carré. Posée ou couchée :
    elle va de a à b. Cassée, elle s'arrête sur une cassure en biais. R : le rayon contre lequel on se cogne. */
function colonne(M, a, b, R, P, o = {}) {
  const L = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), g = (o.graine || 1) * 3.7, N = o.cotes || 12;
  const teinte = (clair) => (x, y, z, an) => {
    const usee = smoothstep(0.56, 0.74, bruit(an * 1.4 + g, (x + y + z) * 0.42 + g)), vert = smoothstep(0.52, 0.80, bruit(an * 0.9 + g * 2, y * 0.5 + 7)) * 0.55;
    const c = mix(mix(P.rouge, P.rougeClair, clair + 0.35 * bruit(an * 2 + g, y * 0.9)), P.pierreClaire, usee * 0.62);
    return mix(c, P.algue, vert * (o.couchee ? 0.5 : smoothstep(0.5, -13, y)));
  };
  const socle = mix(P.pierre, P.pierreClaire, 0.5), bleu = (x, y, z, an) => mix(P.bleu, P.bleuClair, 0.25 + 0.4 * bruit(an * 2 + g, 3)), h = L - (o.cassee ? 0 : 1.72 * R);
  const fut = [[0, R * 1.24, socle], [0.22 * R, R * 1.24, socle], [0.34 * R, R * 1.04, socle], [0.36 * R, R * 0.92, bleu], [0.62 * R, R * 0.90, bleu], [0.64 * R, R * 0.74, teinte(0.1)], [h * 0.34, R * 0.78, teinte(0.2)], [h * 0.68, R * 0.86, teinte(0.35)]];
  if (o.cassee) {
    const biais = (an) => R * 0.90; // la cassure : le bord monte et descend, la pierre crème apparaît
    const pied = fut.concat([[h * 0.90, biais, teinte(0.4)]]);
    tourner(M, a, b, pied, N, { metres: true, angle: g });
    const ux = (b[0] - a[0]) / L, uy = (b[1] - a[1]) / L, uz = (b[2] - a[2]) / L, k0 = M.p.length / 3 - N, bord = [];
    for (let k = 0; k < N; k++) { const i = (k0 + k) * 3, e = (bruit(k * 0.9 + g, g) - 0.2) * R * 1.5; bord.push(M.sommet(M.p[i] + ux * e, M.p[i + 1] + uy * e, M.p[i + 2] + uz * e, P.pierreClaire, ENDUIT)); }
    M.bande(Array.from({ length: N }, (_, k) => k0 + k), bord);
    const c = h * 0.90 + R * 0.1; M.chapeau(bord, M.sommet(a[0] + ux * c, a[1] + uy * c, a[2] + uz * c, ton(P.pierre, 0.8), ENDUIT));
    return;
  }
  fut.push([h - 0.02, R * 0.96, teinte(0.45)], [h, R * 1.08, P.or, METAL], [h + 0.20 * R, R * 1.10, P.or, METAL], [h + 0.22 * R, R * 1.00, bleu], [h + 0.48 * R, R * 1.42, bleu], [h + 0.84 * R, R * 1.58, bleu], [h + 1.14 * R, R * 1.36, bleu], [h + 1.16 * R, R * 1.42, P.or, METAL], [h + 1.32 * R, R * 1.42, P.or, METAL]);
  tourner(M, a, b, fut, N, { metres: true, angle: g });
  // Le tailloir : une dalle carrée, posée droite ou penchée avec la colonne.
  const ux = (b[0] - a[0]) / L, uy = (b[1] - a[1]) / L, uz = (b[2] - a[2]) / L, B = [b[0] - ux * 0.40 * R, b[1] - uy * 0.40 * R, b[2] - uz * 0.40 * R];
  tourner(M, B, b, [[0, 0.02, socle], [0, R * 2.14, socle], [1, R * 2.14, socle]], 4, { fin: true, angle: 0.785 });
}

/** Une amphore, debout ou couchée dans le sable. */
function amphore(M, x, y, z, s, rng, P) {
  const debout = rng() < 0.35, cap = rng() * TOUR, p = debout ? 0.12 : 1.15 + rng() * 0.3, d = [Math.cos(cap) * Math.sin(p), Math.cos(p), Math.sin(cap) * Math.sin(p)];
  const terre = mix(P.rougeClair, P.pierre, 0.25 + rng() * 0.4), a = [x, y - (debout ? 0.15 * s : -0.16 * s), z], b = [a[0] + d[0] * s, a[1] + d[1] * s, a[2] + d[2] * s], bande = rng() < 0.5 ? P.bleu : ton(P.rouge, 0.8);
  tourner(M, a, b, [[0, 0.05 * s, ton(terre, 0.7)], [0.12, 0.13 * s, terre], [0.36, 0.27 * s, terre], [0.52, 0.31 * s, bande], [0.66, 0.29 * s, bande], [0.82, 0.14 * s, terre], [0.93, 0.09 * s, terre], [1.0, 0.13 * s, terre], [0.96, 0.06 * s, ton(terre, 0.2)]], 9);
}

/** Un bloc tombé d'un mur : une boîte de travers, à moitié enfouie. */
function moellon(M, x, y, z, s, rng, peindre) {
  const a = rng() * TOUR, ux = Math.cos(a), uz = Math.sin(a), l = s * (0.5 + rng() * 0.5), p = s * (0.35 + rng() * 0.3), h = s * (0.5 + rng() * 0.5), dy = (rng() - 0.5) * 0.5 * s, k0 = M.p.length / 3;
  boite(M, { x, z, ux, uz, long: l, prof: p, bas: y - 0.4 * s, sommet: y + h }, peindre, APPAREIL, { pas: 9 });
  for (let k = k0; k < M.p.length / 3; k++) M.p[k * 3 + 1] += ((M.p[k * 3] - x) * ux + (M.p[k * 3 + 2] - z) * uz) / l * dy; // il penche
}

// ---- les jardins de la Méditerranée : gorgones rouges, éponges jaunes, coraux en doigts. Légers : il y en a partout.
/** Une gorgone : un éventail de corail, plat, qui se balance. Va dans les lames, vues des deux côtés. */
function gorgone(M, x, y, z, s, rng, col) {
  const cap = rng() * TOUR, ux = Math.cos(cap), uz = Math.sin(cap), clair = mix(col, [1, 0.90, 0.78], 0.40), S = (p, q) => { const t = clamp01(q / (s * 1.5)); return M.sommet(x + ux * p, y + q, z + uz * p, mix(ton(col, 0.62), clair, t), t * 0.30); };
  const brin = (a, b, an, l, e, n) => {
    const a2 = a + Math.sin(an) * l, b2 = b + Math.cos(an) * l, pa = Math.cos(an), pb = -Math.sin(an), e2 = e * 0.70, A = S(a - pa * e, b - pb * e), B = S(a + pa * e, b + pb * e), C = S(a2 + pa * e2, b2 + pb * e2), D = S(a2 - pa * e2, b2 - pb * e2);
    M.tri(A, B, C); M.tri(A, C, D);
    if (n) for (const c of [-1, 1]) brin(a2, b2, an + c * (0.28 + rng() * 0.26), l * (0.74 + rng() * 0.18), e2, n - 1);
  };
  brin(0, -0.12 * s, (rng() - 0.5) * 0.24, 0.40 * s, 0.050 * s, 4);
}
/** Un bouquet d'éponges en vases. */
function eponges(M, x, y, z, s, rng, col) {
  const nb = 3 + Math.floor(rng() * 3), N = 6;
  for (let i = 0; i < nb; i++) {
    const a = rng() * TOUR, d = (i ? 0.18 + rng() * 0.26 : 0) * s, h = (0.5 + rng() * 0.8) * s * (i ? 0.8 : 1.15), q = (0.12 + rng() * 0.05) * s, bx = x + Math.cos(a) * d, bz = z + Math.sin(a) * d, px = Math.cos(a) * h * 0.2, pz = Math.sin(a) * h * 0.2;
    tourner(M, [bx, y - 0.1 * s, bz], [bx + px, y + h, bz + pz], [[0, q * 1.1, ton(col, 0.5)], [0.62, q * 1.15, ton(col, 0.88)], [1, q * 1.5, ton(col, 1.18)], [0.84, q * 0.8, ton(col, 0.28)]], N, { fin: true, angle: a });
  }
}
/** Un corail en doigts, plus clair au bout. */
function doigts(M, x, y, z, s, rng, col) {
  const nb = 5 + Math.floor(rng() * 4), clair = mix(col, [1, 0.95, 0.85], 0.5);
  for (let i = 0; i < nb; i++) {
    const a = rng() * TOUR, d = (i ? 0.10 + rng() * 0.24 : 0) * s, h = (0.4 + rng() * 0.8) * s, q = (0.07 + rng() * 0.04) * s, bx = x + Math.cos(a) * d, bz = z + Math.sin(a) * d;
    tourner(M, [bx, y - 0.08 * s, bz], [bx + Math.cos(a) * h * 0.34, y + h, bz + Math.sin(a) * h * 0.34], [[0, q * 1.15, ton(col, 0.55)], [0.55, q, mix(col, clair, 0.3)], [0.94, q * 0.86, clair]], 5, { fin: true, bombe: q * 0.7, angle: a });
  }
}
/** Un corail cerveau. */
function cerveau(M, x, y, z, s, rng, col) {
  const g = rng() * 20, H = s * (0.55 + rng() * 0.25), c = (k) => (a, b, d, an, i) => ton(col, (0.62 + 0.5 * (i % 2)) * k);
  tourner(M, [x, y - 0.15 * s, z], [x, y + H, z], [[0, s, c(0.7)], [0.45, s * 0.94, c(0.95)], [0.82, s * 0.58, c(1.1)]], 14, { fin: true, bombe: 0.18 * H, angle: g });
}

/** Une bannière : une bande d'étoffe qui pend d'une perche et flotte dans le courant. Va dans le maillage des lames. */
function banniere(M, x, y, z, ux, uz, large, long, col, bord) {
  const nv = 6; let prec = null;
  for (let j = 0; j <= nv; j++) {
    const t = j / nv, rang = [], pointe = t > 0.99 ? 0.35 : 1, c = j === 0 || j === nv ? bord : (j % 2 ? col : ton(col, 1.18));
    for (const a of [-0.5, 0, 0.5]) rang.push(M.sommet(x + ux * large * a, y - long * t * (a === 0 ? 1 : 1 - 0.10 * t * (1 - pointe) / 0.65), z + uz * large * a, c, 0.10 + 0.55 * t));
    if (prec) M.bande(rang, prec, false);
    prec = rang;
  }
}

// ------------------------------------------------------------------ la ville
/** Bâtit toute la cité. Chaque portion de circuit reçoit : « pierre » et « fresques » (ce qui trempe dans l'eau), « toits » et « hautes »
    (la pierre et les peintures qu'on ne voit qu'en sautant), « haut » (les plantes de la rive), et les jardins de js/decor.js. o : { piste, secteurA(abscisse), P (la recette), rng, semer, pente, loinDesPierres, choisir, feux } (voir js/decor.js). */
export function batirCite(o) {
  const { piste, secteurA, P, rng, semer, pente, choisir, feux } = o;
  const secteurDe = (x, z) => secteurA(piste.projeter({ x, y: -6, z }));

  // ---- les couleurs : la pierre vieillit. Elle verdit au pied et à l'ombre, elle se tache, le sable se dépose sur les dessus.
  const tache = (x, y, z) => bruit(x * 0.33 + z * 0.21 + 5.1, y * 0.40 + z * 0.17 + 9.3);
  const pierre = (x, y, z) => {
    const c = mix(mix(P.pierre, P.pierreClaire, bruit(x * 0.17 + 3, z * 0.17 + y * 0.12)), P.pierreOmbre, smoothstep(0.60, 0.86, tache(x, y, z)) * 0.55);
    return mix(c, P.algue, smoothstep(0.46, 0.80, bruit(x * 0.24 + 40, z * 0.24 + y * 0.35)) * (0.34 + 0.40 * smoothstep(-3, -12, y)) * (y > 0.2 ? 0.45 : 1));
  };
  const dessus = (x, y, z) => mix(pierre(x, y, z), mix(P.sable, P.sableClair, 0.5), y > 0.2 ? 0.1 : 0.25 + 0.5 * bruit(x * 0.6, z * 0.6));
  const claire = (x, y, z) => mix(pierre(x, y, z), P.pierreClaire, 0.45);
  const rouge = (x, y, z) => mix(mix(P.rouge, P.rougeClair, 0.6 * bruit(x * 0.9 + y, z * 0.9 + y)), P.pierre, smoothstep(0.55, 0.8, tache(x * 1.7, y * 1.7, z * 1.7)) * 0.6);
  const bleu = (x, y, z) => mix(mix(P.bleu, P.bleuClair, 0.7 * bruit(x * 0.9 + y, z * 0.9)), P.pierre, smoothstep(0.58, 0.82, tache(x * 1.5, y * 1.5, z * 1.5)) * 0.5);

  /** Une frise qui court le long d'un mur : de a à b à plat (vue de face, de gauche à droite), entre y et y + h. « motif » : large de 16 fois sa hauteur. */
  const frise = (F, a, b, y, h, cadre, teinte) => {
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]), part = h * 4, n = Math.max(1, Math.round(L / part)), dx = (b[0] - a[0]) / n, dz = (b[1] - a[1]) / n, l = cadre[2] / 4;
    for (let i = 0; i < n; i++) F.poser([a[0] + dx * i, y, a[1] + dz * i], [dx, 0, dz], [0, h, 0], [cadre[0] + (i % 4) * l, cadre[1], l, cadre[3]], teinte);
  };
  /** La façade d'un bloc : renvoie de quoi y poser des images. cote : +1 la paroi de devant (+w), -1 celle de derrière. */
  const facade = (b, cote, saillie = 0.05) => {
    const nx = b.wx * cote, nz = b.wz * cote, dx = nz, dz = -nx, cx = b.x + nx * (b.prof + saillie), cz = b.z + nz * (b.prof + saillie); // (dx, dz) : vers la droite, vu de face
    return { nx, nz, dx, dz, point: (a, e = 0) => [cx + dx * a + nx * e, cz + dz * a + nz * e], image: (F, a, y, l, h, cadre, teinte, retourne) => F.poser([cx + dx * (a - l / 2), y, cz + dz * (a - l / 2)], [dx * l, 0, dz * l], [0, h, 0], cadre, teinte, retourne) };
  };

  // ---- les colonnes
  COLONNES.forEach((c, i) => {
    if (c.genre === 9 || c.genre === 1 || c.genre === 2) return;
    const sec = secteurDe(c.x, c.z), cassee = c.genre === 0 && c.sommet < -2;
    let pied = hauteur(c.x, c.z);
    for (let k = 0; k < 8; k++) pied = Math.min(pied, hauteur(c.x + Math.cos(k * 0.785) * c.rayon * 1.2, c.z + Math.sin(k * 0.785) * c.rayon * 1.2));
    if (c.genre === 3) pied = -9.1;
    if (c.genre === 4) pied = -4.5;
    if (c.genre === 0) { // le quai monte sous elle : un dé de pierre la met d'aplomb
      let haut = -99; for (let k = 0; k < 12; k++) haut = Math.max(haut, hauteur(c.x + Math.cos(k * 0.524) * 1.35, c.z + Math.sin(k * 0.524) * 1.35));
      boite(sec.pierre, { x: c.x, z: c.z, ux: 1, uz: 0, long: 1.30, prof: 1.30, bas: pied - 0.8, sommet: haut + 0.34 }, claire, APPAREIL, { pas: 2.6, dessus });
      boite(sec.pierre, { x: c.x, z: c.z, ux: 1, uz: 0, long: 1.42, prof: 1.42, bas: haut + 0.10, sommet: haut + 0.36 }, rouge, ENDUIT, { pas: 9, dessus });
      pied = haut + 0.42;
    }
    colonne(sec.pierre, [c.x, pied - 0.1, c.z], [c.x, c.sommet, c.z], c.rayon, P, { cassee, graine: c.graine, cotes: c.genre === 4 ? 8 : 12 });
    if (cassee) { // les tambours tombés à côté
      for (let k = 0; k < 2; k++) {
        const a = rng() * TOUR, d = 2.0 + rng() * 1.2, x = c.x + Math.cos(a) * d, z = c.z + Math.sin(a) * d, b = rng() * TOUR, y = hauteur(x, z) + 0.55, l = 1.1 + rng() * 0.8;
        tourner(sec.pierre, [x, y, z], [x + Math.cos(b) * l, y + 0.1, z + Math.sin(b) * l], [[0, 0.02, P.pierreClaire], [0, 0.78, P.pierreClaire], [0.02, 0.80, rouge], [0.98, 0.84, rouge], [1, 0.82, P.pierreClaire]], 10, { fin: true });
      }
    } else if (c.genre === 0) feux.push(c.x, c.sommet + 1.0, c.z, 1.0, 0.80, 0.42, 0.9, rng()); // une lampe flotte au-dessus du chapiteau
  });
  POUTRES.filter((p) => p.genre === 'colonne').forEach((p) => colonne(secteurDe(p.x, p.z).pierre, [p.a.x, p.a.y, p.a.z], [p.b.x, p.b.y, p.b.z], p.rayon, P, { couchee: true, graine: p.graine + 40 }));

  // ---- les blocs
  BLOCS.forEach((b) => {
    const sec = secteurDe(b.x, b.z), M = sec.pierre, F = sec.fresques, sol = Math.max(b.bas, hauteur(b.x, b.z) - 8);
    const B = { ...b, bas: b.bas > -20 ? b.bas : sol };
    if (b.genre === 'gradin') {
      // Long de 46 m : on le range par morceaux, chacun avec sa portion de circuit.
      const cote = b.x > 80 ? -1 : 1, n = 6, rangee = Math.round((b.sommet + 9.7) / 1.75), L = b.long * 2 / n; // « cote » : vers où regarde le gradin
      for (let k = 0; k < n; k++) {
        const t = (k + 0.5) / n * 2 - 1, morceau = { ...B, x: b.x + b.ux * b.long * t, z: b.z + b.uz * b.long * t, long: L / 2, bas: b.sommet - 2.0 }, s = secteurDe(morceau.x, morceau.z), devant = b.wx * cote > 0 ? '+' : '-';
        boite(s.pierre, morceau, pierre, APPAREIL, { pas: 3.8, faces: devant + 'h' + (k === 0 ? 'g' : '') + (k === n - 1 ? 'd' : ''), dessus });
        const f = facade(morceau, b.wx * cote > 0 ? 1 : -1, 0.03), g = f.point(-L / 2), d = f.point(L / 2);
        if (rangee % 2 === 0) frise(s.fresques, g, d, b.sommet - 0.62, 0.50, CADRES[rangee === 2 ? 'vagues' : 'spirales'], [1, 1, 1]);
      }
      return;
    }
    if (b.genre === 'pylone') {
      boite(M, B, claire, APPAREIL, { pas: 3 });
      for (const c of [1, -1]) { const f = facade(b, c); for (const [y, cadre] of [[-9.6, 'lis'], [-6.6, 'bouclier'], [-3.6, 'pieuvre'], [0.2, 'soleil']]) f.image(F, 0, y, 2.0, 2.0, CADRES[cadre]); frise(F, f.point(-1.1), f.point(1.1), 4.2, 0.55, CADRES.disques); }
      return;
    }
    if (b.genre === 'linteau') {
      const M = sec.toits, F = sec.hautes;
      boite(M, B, claire, APPAREIL, { pas: 3, faces: '+-gdhb' });
      for (const c of [1, -1]) { const f = facade(b, c); frise(F, f.point(-b.long), f.point(b.long), b.bas + 0.35, 1.1, CADRES.spirales); }
      for (const t of [-0.86, -0.43, 0, 0.43, 0.86]) cornes(M, b.x + b.ux * b.long * t, b.sommet, b.z + b.uz * b.long * t, b.ux, b.uz, t === 0 ? 1.9 : 1.2, claire);
      return;
    }
    if (b.genre === 'fresque') {
      boite(M, B, pierre, APPAREIL, { pas: 3.6 });
      const f = facade(b, b.wz < 0 ? 1 : -1), bas = -8.6, h = 6.4;
      for (let k = 0; k < 2; k++) f.image(F, (k - 0.5) * b.long * 0.96, bas, b.long * 0.96, h, [CADRES.dauphins[0] + k * 512, 0, 512, 256]);
      frise(F, f.point(-b.long * 0.96), f.point(b.long * 0.96), bas + h + 0.12, 0.9, CADRES.spirales); frise(F, f.point(-b.long * 0.96), f.point(b.long * 0.96), bas - 1.0, 0.9, CADRES.vagues);
      toit(M, F, b, 0.55, rouge);
      for (let k = 0; k < 5; k++) cornes(sec.toits, b.x + b.ux * b.long * (k - 2) * 0.42, b.sommet + 0.5, b.z + b.uz * b.long * (k - 2) * 0.42, b.ux, b.uz, 1.7, claire);
      return;
    }
    if (b.genre === 'podium') {
      boite(M, B, pierre, APPAREIL, { pas: 3.6, dessus });
      // Des marches devant, entre deux bras de pierre.
      const f = facade(b, b.wz > 0 ? 1 : -1, 0);
      for (let k = 0; k < 5; k++) { const [x, z] = f.point(0, 0.35 + k * 0.7); boite(M, { x, z, ux: b.ux, uz: b.uz, long: b.long * 0.62, prof: 0.36, bas: b.sommet - 4, sommet: b.sommet - 0.55 * (k + 1) }, claire, APPAREIL, { pas: 4, faces: (b.wz > 0 ? '+' : '-') + 'gdh', dessus }); }
      for (const c of [-1, 1]) { const [x, z] = f.point(c * b.long * 0.70, 1.6); boite(M, { x, z, ux: b.ux, uz: b.uz, long: b.long * 0.09, prof: 1.7, bas: b.sommet - 5, sommet: b.sommet - 0.5 }, claire, APPAREIL, { pas: 3 }); cornes(M, x, b.sommet - 0.5, z, b.ux, b.uz, 1.5, claire); feux.push(x, b.sommet + 1.5, z, 1.0, 0.78, 0.40, 1.1, rng()); }
      return;
    }
    if (b.genre === 'cella') {
      boite(M, B, pierre, APPAREIL, { pas: 3.6, faces: b.wz > 0 ? '+' : '-' });
      const f = facade(b, b.wz > 0 ? 1 : -1); for (let k = 0; k < 2; k++) f.image(F, (k - 0.5) * 8.6, -8.1, 8.6, 4.6, [CADRES.dauphins[0] + k * 512, 0, 512, 256]);
      f.image(F, -9.5, -8.9, 1.9, 5.6, CADRES.porte); f.image(F, 9.5, -8.9, 1.9, 5.6, CADRES.porte);
      frise(F, f.point(-10.4), f.point(10.4), -2.6, 0.8, CADRES.spirales);
      return;
    }
    if (b.genre === 'toit') {
      const M = b.bas > 0 ? sec.toits : sec.pierre, F = b.bas > 0 ? sec.hautes : sec.fresques;
      boite(M, B, claire, APPAREIL, { pas: 3.6, faces: '+-gdhb' });
      for (const c of [1, -1]) { const f = facade(b, c); frise(F, f.point(-b.long), f.point(b.long), b.bas + 0.08, (b.sommet - b.bas) * 0.5, CADRES.disques); frise(F, f.point(-b.long), f.point(b.long), b.bas + (b.sommet - b.bas) * 0.56, (b.sommet - b.bas) * 0.42, CADRES.spirales); }
      const n = Math.round(b.long / 1.6), bord = facade(b, b.wz > 0 || b.wx < 0 ? 1 : -1, -0.5);
      for (let k = 0; k < n; k++) { const [x, z] = bord.point(((k + 0.5) / n * 2 - 1) * b.long * 0.94); cornes(M, x, b.sommet, z, b.ux, b.uz, k === (n - 1) / 2 ? 2.0 : 1.35, claire); }
      return;
    }
    maison(sec, b, B);
  });

  /** Le bord d'un toit plat : une dalle qui déborde, rouge ou bleue, au-dessus d'une rangée de disques (le bout des poutres). */
  function toit(M, F, b, h, couleur, deborde = 0.35) {
    boite(M, { ...b, long: b.long + deborde, prof: b.prof + deborde, bas: b.sommet - 0.05, sommet: b.sommet + h }, couleur, ENDUIT, { pas: 4.5, faces: '+-gdhb', dessus: claire });
    for (const c of [1, -1]) { const f = facade(b, c, 0.04); frise(F, f.point(-b.long), f.point(b.long), b.sommet - 0.62, 0.55, CADRES.disques); }
  }

  /** Une maison : des étages de fenêtres, une porte si le pied est dégagé, un toit plat et ses cornes. Elle regarde le chenal. */
  function maison(sec, b, B) {
    const M = sec.pierre, F = sec.fresques, sorti = b.sommet > 0.4, T = sorti ? sec.toits : M, h = alea(b.graine * 31 + 7), lat = b.plus.lat || 0, cote = lat > 0 ? -1 : 1, ocre = h() < 0.28;
    const mur = ocre ? (x, y, z) => mix(pierre(x, y, z), P.rougeClair, 0.42) : pierre;
    boite(M, B, mur, APPAREIL, { pas: 3.2, faces: (cote > 0 ? '+' : '-') + 'gdh', dessus });
    toit(T, sorti ? sec.hautes : F, b, 0.5, h() < 0.6 ? rouge : bleu);
    const f = facade(b, cote), larg = b.long * 2, [px, pz] = f.point(0, 0.8), pied = Math.max(hauteur(px, pz), hauteur(...f.point(-b.long * 0.6, 0.6)), hauteur(...f.point(b.long * 0.6, 0.6)));
    const etages = Math.max(1, Math.floor((b.sommet - 0.7 - pied) / 3.1)), n = Math.max(2, Math.round(larg / 2.6));
    for (let e = 0; e < etages; e++) {
      const y = b.sommet - 0.9 - 3.1 * (e + 1) + 0.55, dernier = e === etages - 1, loggia = e === 0 && h() < 0.45;
      for (let k = 0; k < n; k++) {
        const a = ((k + 0.5) / n - 0.5) * larg * 0.94, r = h();
        if (loggia) { f.image(F, a, y - 0.1, larg * 0.94 / n, 2.5, CADRES.loggia); continue; }
        if (dernier && k === Math.floor(n / 2) && y - 0.6 < pied + 1.2) { f.image(F, a, Math.max(pied - 0.2, y - 1.0), 1.7, 2.9, CADRES.porte); continue; }
        if (r < 0.12) continue;
        f.image(F, a, y, 1.75, 2.1, CADRES[r < 0.62 ? 'fenetre' : r < 0.80 ? 'treillis' : r < 0.92 ? 'lis' : 'pieuvre']);
      }
      if (e === 0 && h() < 0.7) frise(F, f.point(-b.long), f.point(b.long), y - 0.62, 0.5, CADRES[h() < 0.5 ? 'vagues' : h() < 0.5 ? 'spirales' : 'poissons']);
    }
    // Les cornes du toit, une loge à colonnes sur les plus hautes maisons, une étoffe à la façade.
    const bord = facade(b, cote, -0.45), nc = 2 + Math.floor(h() * 2.4);
    for (let k = 0; k < nc; k++) { const [x, z] = bord.point(((k + 0.5) / nc - 0.5) * larg * 0.88); cornes(T, x, b.sommet + 0.45, z, b.ux, b.uz, 1.0 + h() * 0.4, claire); }
    if (b.sommet > 1.2) {
      const M = sec.toits;
      const y = b.sommet + 0.45, H = 2.5, l = b.long * 0.62, dec = (h() - 0.5) * b.long * 0.5, cx = b.x + b.ux * dec - f.nx * b.prof * 0.15, cz = b.z + b.uz * dec - f.nz * b.prof * 0.15;
      boite(M, { x: cx - f.nx * b.prof * 0.45, z: cz - f.nz * b.prof * 0.45, ux: b.ux, uz: b.uz, wx: b.wx, wz: b.wz, long: l, prof: b.prof * 0.35, bas: y, sommet: y + H }, mur, APPAREIL, { pas: 4, faces: '+-gd' });
      for (const t of [-0.8, 0, 0.8]) { const x = cx + b.ux * l * t + f.nx * b.prof * 0.42, z = cz + b.uz * l * t + f.nz * b.prof * 0.42; colonne(M, [x, y, z], [x, y + H, z], 0.22, P, { cotes: 6, graine: b.graine + t }); }
      boite(M, { x: cx, z: cz, ux: b.ux, uz: b.uz, long: l + 0.3, prof: b.prof * 0.85, bas: y + H, sommet: y + H + 0.45 }, h() < 0.5 ? rouge : bleu, ENDUIT, { pas: 5, faces: '+-gdhb', dessus: claire });
      cornes(M, cx, y + H + 0.45, cz, b.ux, b.uz, 1.5, claire);
    }
    if (h() < 0.5) { const a = (h() - 0.5) * larg * 0.5, [x, z] = f.point(a, 0.45), y = b.sommet - 0.2; if (y < 0.1) banniere(sec.lames, x, y, z, f.dx, f.dz, 1.1, Math.min(4.5, y - pied - 1.5), choisir([P.rouge, P.bleuClair, P.bleu]), P.or); }
  }

  // ---- les arches : un arc de pierre taillée, claveau par claveau, tenu dans le boudin contre lequel on se cogne
  ARCHES.forEach((a) => {
    const sec = secteurDe(a.x, a.z), M = sec.pierre, F = sec.fresques, seg = a.portee > 11 ? 30 : 24, a0 = -0.42, a1 = Math.PI + 0.42, r0 = a.portee - a.tube * 0.92, r1 = a.portee + a.tube * 0.92, e = a.tube * 0.92;
    const P3 = (ang, r, w) => [a.x + Math.cos(ang) * r * a.ux + w * a.wx, a.y + Math.sin(ang) * r, a.z + Math.cos(ang) * r * a.uz + w * a.wz];
    for (let s = 0; s < seg; s++) {
      const t0 = a0 + (a1 - a0) * s / seg, t1 = a0 + (a1 - a0) * (s + 1) / seg, cle = s === Math.floor(seg / 2) || (seg % 2 === 0 && s === seg / 2 - 1), k = cle ? 1.10 : 1, col = s % 2 && !cle ? (x, y, z) => mix(claire(x, y, z), P.rougeClair, 0.5) : claire;
      const q = (...coins) => { const [A, B, C, D] = coins.map((v) => M.sommet(v[0], v[1], v[2], col(v[0], v[1], v[2]), ENDUIT)); M.tri(A, B, C); M.tri(A, C, D); };
      const R1 = r1 * (cle ? 1.02 : 1), E = e * k;
      // devant (+w), derrière (-w), dessus, dessous : quatre faces par claveau
      q(P3(t1, r0, E), P3(t0, r0, E), P3(t0, R1, E), P3(t1, R1, E)); q(P3(t0, r0, -E), P3(t1, r0, -E), P3(t1, R1, -E), P3(t0, R1, -E));
      q(P3(t1, R1, E), P3(t0, R1, E), P3(t0, R1, -E), P3(t1, R1, -E)); q(P3(t0, r0, E), P3(t1, r0, E), P3(t1, r0, -E), P3(t0, r0, -E));
      if (cle) for (const t of [t0, t1]) { const c = t === t0 ? 1 : -1; q(P3(t, r0, E * c), P3(t, r0, -E * c), P3(t, R1, -E * c), P3(t, R1, E * c)); } // la clé dépasse : on voit ses flancs
    }
    // La clé de voûte porte un soleil de bronze, et les cornes de la cité.
    for (const c of [1, -1]) { const o3 = P3(Math.PI / 2, a.portee, (e * 1.1 + 0.06) * c); tourner(M, o3, [o3[0] + a.wx * 0.22 * c, o3[1], o3[2] + a.wz * 0.22 * c], [[0, a.tube * 0.86, P.or, METAL], [1, a.tube * 0.74, P.or, METAL]], 14, { fin: true, bombe: 0.14 }); }
    cornes(sec.toits, a.x, a.y + r1 * 1.02, a.z, a.ux, a.uz, 2.4, claire);
    for (const c of [-1, 1]) cornes(sec.toits, a.x + a.ux * a.portee * 0.42 * c, a.y + r1 * 0.915, a.z + a.uz * a.portee * 0.42 * c, a.ux, a.uz, 1.3, claire);
  });

  phare(); colosse(); escalier(); ligne(); quais(); decombres(); jardins(); berges();

  // ---- le Phare : un fût de 25 m de large, la frise de l'Odyssée tout autour, deux étages hors de l'eau, une coupole d'or
  function phare() {
    const c = COLONNES.find((q) => q.genre === 1); if (!c) return;
    const M = new Maillage(), F = new Fresques(), MH = new Maillage(), FH = new Fresques(), R = c.rayon, N = 48, x = c.x, z = c.z, mur = (a, b, d) => pierre(a, b, d);
    const etage = (bas, haut, r0, r1, n) => Array.from({ length: n + 1 }, (_, i) => [bas + (haut - bas) * i / n + 15.5, r0 + (r1 - r0) * i / n, mur, APPAREIL]);
    const A = [x, -15.5, z], B = [x, 30, z];
    tourner(M, A, B, [[0, R * 1.10, mur, APPAREIL], [2.2, R * 1.10, mur, APPAREIL]], N, { metres: true });
    tourner(M, A, B, [[2.2, R * 1.10, dessus, APPAREIL], [2.2, R * 0.995, dessus, APPAREIL]], N, { metres: true });
    tourner(M, A, B, etage(-13.3, 0.6, R * 0.995, R * 0.985, 4), N, { metres: true });
    // La corniche : rouge, or, bleu ; puis la terrasse, le deuxième étage, la galerie, la coupole.
    tourner(MH, A, B, [[16.0, R * 0.985, rouge], [16.1, R * 1.035, rouge], [16.6, R * 1.04, rouge], [16.62, R * 1.06, P.or, METAL], [16.9, R * 1.06, P.or, METAL], [16.92, R * 1.05, bleu], [17.8, R * 1.07, bleu], [17.82, R * 1.07, claire], [17.9, R * 0.60, dessus]], N, { metres: true });
    const r2 = 7.4, r3 = 4.2;
    tourner(MH, A, B, [...etage(2.3, 8.6, r2, r2 * 0.97, 3), [24.1, r2 * 0.97, rouge], [24.2, r2 * 1.06, rouge], [24.8, r2 * 1.07, P.or, METAL], [24.9, r2 * 0.6, dessus]], 28, { metres: true });
    tourner(MH, A, B, [...etage(9.2, 13.4, r3, r3 * 0.96, 2), [28.9, r3 * 1.12, bleu], [29.4, r3 * 1.14, P.or, METAL], [29.5, r3 * 0.3, dessus]], 20, { metres: true });
    for (let k = 0; k < 8; k++) { const a = k / 8 * TOUR + 0.2; colonne(MH, [x + Math.cos(a) * r3 * 0.84, 13.9, z + Math.sin(a) * r3 * 0.84], [x + Math.cos(a) * r3 * 0.84, 17.2, z + Math.sin(a) * r3 * 0.84], 0.30, P, { cotes: 7, graine: k }); }
    tourner(MH, A, B, [[32.7, r3 * 0.4, rouge], [32.7, r3 * 1.1, rouge], [33.2, r3 * 1.12, P.or, METAL], [33.3, r3 * 0.98, P.or, METAL], [34.6, r3 * 0.86, P.or, METAL], [35.7, r3 * 0.56, P.or, METAL], [36.3, r3 * 0.20, P.or, METAL], [37.4, 0.10, P.or, METAL]], 20, { metres: true, fin: true });
    feux.push(x, 15.6, z, 1.0, 0.86, 0.50, 4.2, 0.3); // le feu du Phare ne s'est jamais éteint
    // Des fenêtres éclairées aux étages, et des cornes au bord des terrasses.
    const image = (a, r, y, l, h, cadre) => { const nx = Math.cos(a), nz = Math.sin(a), dx = nz, dz = -nx; (y > 0 ? FH : F).poser([x + nx * r - dx * l / 2, y, z + nz * r - dz * l / 2], [dx * l, 0, dz * l], [0, h, 0], cadre); };
    for (let k = 0; k < 14; k++) image(k / 14 * TOUR, r2 * 1.0 + 0.08, 3.6, 1.9, 3.4, CADRES[k % 2 ? 'fenetre' : 'treillis']);
    for (let k = 0; k < 8; k++) image(k / 8 * TOUR, r3 * 1.0 + 0.06, 10.2, 1.5, 2.6, CADRES.fenetre);
    for (let k = 0; k < 22; k++) { const a = k / 22 * TOUR; cornes(MH, x + Math.cos(a) * R * 1.0, 2.36, z + Math.sin(a) * R * 1.0, -Math.sin(a), Math.cos(a), 1.5, claire); }
    for (let k = 0; k < 12; k++) { const a = k / 12 * TOUR; cornes(MH, x + Math.cos(a) * r2, 9.3, z + Math.sin(a) * r2, -Math.sin(a), Math.cos(a), 1.2, claire); }
    // Sous l'eau, au ras de la route : une frise de disques en haut, des spirales en bas, et douze demi-colonnes entre les peintures.
    const bandeau = (y, h, cadre) => { const n = 72; for (let k = 0; k < n; k++) { const a = k / n * TOUR, b = (k + 1) / n * TOUR, r = R * 1.0 + 0.05; F.poser([x + Math.cos(b) * r, y, z + Math.sin(b) * r], [(Math.cos(a) - Math.cos(b)) * r, 0, (Math.sin(a) - Math.sin(b)) * r], [0, h, 0], [cadre[0] + (k % 4) * 256, cadre[1], 256, cadre[3]]); } };
    bandeau(-2.4, 1.1, CADRES.spirales); bandeau(-1.2, 1.0, CADRES.disques); bandeau(-10.9, 1.1, CADRES.vagues);
    for (let k = 0; k < 20; k++) image(k / 20 * TOUR + 0.157, R + 0.07, -13.2, 1.7, 2.1, CADRES[k % 3 ? 'treillis' : 'porte']);
    o.sortie.phare = { pierre: M, fresques: F, toits: MH, hautes: FH };
    // La frise de l'Odyssée : une seule longue image, sur les trois quarts du fût qui regardent la route (voir js/fresques.js).
    const O = new Fresques(), n = 64, a0 = Math.PI * 0.36, a1 = Math.PI * 1.64, r = R + 0.10; // de l'avenue (au nord) à l'escalier (au sud), par l'est
    for (let k = 0; k <= n; k++) {
      const t = k / n, a = a0 + (a1 - a0) * t, nx = Math.cos(a), nz = Math.sin(a), col = [1, 1, 1];
      O.sommet(x + nx * r, -9.7, z + nz * r, [nx, 0, nz], col, t, 0); O.sommet(x + nx * r, -2.5, z + nz * r, [nx, 0, nz], col, t, 1);
      if (k) { const i = k * 2; O.i.push(i - 2, i - 1, i + 1, i - 2, i + 1, i); }
    }
    o.sortie.odyssee = O;
  }

  // ---- le Colosse : son socle et la mosaïque qui l'entoure (le dauphin lui-même est un modèle, voir js/faune.js)
  function colosse() {
    const c = COLONNES.find((q) => q.genre === 2); if (!c) return;
    const M = secteurDe(c.x, c.z).pierre, F = secteurDe(c.x, c.z).fresques, y = hauteur(c.x, c.z);
    let haut = y; for (let k = 0; k < 24; k++) for (const r of [3, 5.5, 8]) haut = Math.max(haut, hauteur(c.x + Math.cos(k * 0.262) * r, c.z + Math.sin(k * 0.262) * r));
    haut = Math.min(haut, y + 0.7) + 0.08;
    tourner(M, [c.x, haut - 1.6, c.z], [c.x, haut, c.z], [[0, 8.3, pierre, APPAREIL], [1, 8.3, pierre, APPAREIL]], 40);
    tourner(M, [c.x, haut - 1.6, c.z], [c.x, haut, c.z], [[1, 8.3, dessus, APPAREIL], [1, 7.4, dessus, APPAREIL]], 40);
    const D = new Fresques(), n = 40; // la mosaïque : un disque, l'image entière
    const m = D.sommet(c.x, haut + 0.02, c.z, [0, 1, 0], [1, 1, 1], 0.5, 0.5);
    for (let k = 0; k <= n; k++) { const a = k / n * TOUR; D.sommet(c.x + Math.cos(a) * 7.5, haut + 0.02, c.z + Math.sin(a) * 7.5, [0, 1, 0], [1, 1, 1], 0.5 + Math.cos(a) * 0.5, 0.5 - Math.sin(a) * 0.5); if (k) D.i.push(m, m + k + 1, m + k); }
    o.sortie.mosaique = D;
    const b = [c.x, haut - 0.1, c.z], H = c.sommet - haut + 0.1, R = c.rayon;
    tourner(M, b, [c.x, c.sommet, c.z], [[0, R * 1.18, claire, APPAREIL], [0.5 / H, R * 1.18, claire, APPAREIL], [0.52 / H, R * 1.02, claire, APPAREIL], [(H - 0.8) / H, R * 0.94, claire, APPAREIL], [(H - 0.78) / H, R * 1.02, P.or, METAL], [(H - 0.55) / H, R * 1.04, P.or, METAL], [(H - 0.53) / H, R * 1.10, bleu], [1, R * 1.06, bleu]], 24, { fin: true });
    for (let k = 0; k < 12; k++) { const a = k / 12 * TOUR, b2 = (k + 1) / 12 * TOUR, r = R * 1.03; F.poser([c.x + Math.cos(b2) * r, haut + 0.7, c.z + Math.sin(b2) * r], [(Math.cos(a) - Math.cos(b2)) * r, 0, (Math.sin(a) - Math.sin(b2)) * r], [0, 1.5, 0], CADRES[k % 3 === 0 ? 'soleil' : k % 3 === 1 ? 'lis' : 'bouclier']); }
    o.sortie.colosse = { x: c.x, y: c.sommet, z: c.z };
  }

  // ---- le grand escalier : des marches en travers du chenal, qui montent avec le fond, entre deux rampes
  function escalier() {
    const L = piste.longueur, u0 = 0.556, u1 = 0.606, n = 11, demi = 6.4;
    for (let k = 0; k < n; k++) {
      const s = (u0 + (u1 - u0) * k / (n - 1)) * L, p = piste.pointA(s), t = piste.tangenteA(s), l = Math.hypot(t.x, t.z) || 1, tx = t.x / l, tz = t.z / l, pas = (u1 - u0) * L / (n - 1), q = piste.pointA(s + pas * 0.6);
      const y = hauteur(q.x, q.z) + 0.16, sec = secteurA(s), cx = p.x + tx * pas * 0.75, cz = p.z + tz * pas * 0.75;
      // ux suit le travers du chenal : la face « - » (vers -w) regarde celui qui arrive.
      const b = { x: cx, z: cz, ux: tz, uz: -tx, wx: -tx, wz: -tz, long: demi, prof: pas * 0.76, bas: y - 1.5, sommet: y };
      boite(sec.pierre, b, claire, APPAREIL, { pas: 3.2, faces: '+gdh', dessus });
      boite(sec.pierre, { ...b, x: cx - tx * pas * 0.68, z: cz - tz * pas * 0.68, prof: pas * 0.13, bas: y - 0.10, sommet: y + 0.05 }, () => ton(P.pierreClaire, 1.1), ENDUIT, { pas: 9, faces: '+gdh' });
      const av = facade(b, 1, 0.04); frise(sec.fresques, av.point(-demi), av.point(demi), y - 0.56, 0.46, CADRES[k % 2 ? 'vagues' : 'spirales']);
      for (const c of [-1, 1]) boite(sec.pierre, { ...b, x: cx + tz * (demi + 0.5) * c, z: cz - tx * (demi + 0.5) * c, long: 0.5, sommet: y + 0.75 }, rouge, ENDUIT, { pas: 4, faces: '+gdh' });
      if (k === 0 || k === n - 1 || k === 5) for (const c of [-1, 1]) { const X = cx + tz * (demi + 0.5) * c, Z = cz - tx * (demi + 0.5) * c; cornes(sec.pierre, X, y + 0.75, Z, tz, -tx, 1.5, claire); feux.push(X, y + 2.4, Z, 1.0, 0.78, 0.40, 1.0, rng()); }
    }
  }

  // ---- la ligne de départ : un damier de mosaïque en travers du chenal
  function ligne() {
    const p = piste.pointA(0), t = piste.tangenteA(0), l = Math.hypot(t.x, t.z) || 1, tx = t.x / l, tz = t.z / l, n = 14, c = 0.92, sec = secteurA(0.1); let y = -99;
    for (let i = -7; i <= 7; i++) for (const d of [-1, 0, 1]) y = Math.max(y, hauteur(p.x + tz * i * c + tx * d, p.z - tx * i * c + tz * d));
    boite(sec.pierre, { x: p.x, z: p.z, ux: tz, uz: -tx, long: n * c / 2 + 0.3, prof: c + 0.3, bas: y - 1.2, sommet: y + 0.06 }, claire, APPAREIL, { pas: 5 });
    for (let i = 0; i < n; i++) for (let j = 0; j < 2; j++) {
      const a = (i - n / 2) * c, b = (j - 1) * c, col = (i + j) % 2 ? P.bleu : P.pierreClaire;
      panneau(sec.pierre, [p.x + tz * a + tx * (b + c), y + 0.08, p.z - tx * a + tz * (b + c)], [tz * c, 0, -tx * c], [-tx * c, 0, -tz * c], 1, 1, () => col, ENDUIT);
    }
  }

  // ---- les quais : un cordon de pierre peint court tout le long, des contreforts le rythment, et des panneaux entre les contreforts
  function quais() {
    const h = alea(59), L = piste.longueur, pris = (x, z, m) => BLOCS.some((b) => { const dx = x - b.x, dz = z - b.z; return Math.abs(dx * b.ux + dz * b.uz) < b.long + m && Math.abs(dx * b.wx + dz * b.wz) < b.prof + m; }) || COLONNES.some((c) => Math.hypot(c.x - x, c.z - z) < c.rayon + (c.genre === 0 ? 0.6 : m));
    // Où le quai atteint la hauteur y, en partant du milieu du chenal vers un côté.
    const rayon = (s, cote) => { const p = piste.pointA(s), t = piste.tangenteA(s), l = Math.hypot(t.x, t.z) || 1; return { x: p.x, z: p.z, ax: t.z / l * cote, az: -t.x / l * cote, tx: t.x / l, tz: t.z / l }; };
    const auMur = (q, y) => {
      let a = 3.5; while (a < 22 && hauteur(q.x + q.ax * a, q.z + q.az * a) < y) a += 0.5;
      if (a >= 22) return null;
      let b = a - 0.5; for (let k = 0; k < 6; k++) { const m = (a + b) / 2; if (hauteur(q.x + q.ax * m, q.z + q.az * m) >= y) a = m; else b = m; }
      return a;
    };
    const en = (q, d, y, e = 0) => [q.x + q.ax * d + q.tx * e, y, q.z + q.az * d + q.tz * e];
    const motif = (u) => (u < 0.14 || u > 0.90 ? 'vagues' : u < 0.38 ? 'spirales' : u < 0.56 ? 'poissons' : u < 0.78 ? 'disques' : 'spirales');
    for (const cote of [-1, 1]) {
      // Le cordon : une face peinte, droite, et un dessus de pierre qui rentre dans le mur. Deux étages dans le grand virage et sur la place.
      for (const [y0, haut, ou] of [[-2.15, 0.95, () => true], [-6.3, 0.80, (u) => (u > 0.37 && u < 0.55) || (u > 0.76 && u < 0.95)]]) {
        let prec = null, k = 0;
        for (let s = 0; s <= L; s += 0.5) {
          const u = s / L, q = rayon(s, cote), d0 = ou(u) ? auMur(q, y0) : null, d1 = d0 === null ? null : auMur(q, y0 + haut);
          if (d0 === null || d1 === null || d1 - d0 > 4.5 || pris(...[0, 2].map((i) => en(q, d0, 0)[i]), 0.25)) { prec = null; continue; }
          const A = en(q, d0 - 0.16, y0), B = en(q, d1 + 0.55, y0 + haut);
          if (!prec) { prec = { A, B }; continue; }
          const l = Math.hypot(A[0] - prec.A[0], A[2] - prec.A[2]);
          if (l < haut * 2) continue;
          if (l > haut * 4) { prec = { A, B }; continue; }
          const sec = secteurA(s), F = sec.fresques, cadre = CADRES[motif(u)], c8 = [cadre[0] + (k++ % 8) * 128, cadre[1], 128, cadre[3]], H = [0, haut, 0];
          // Vu du chenal, la droite dépend du côté : on tend l'image de gauche à droite.
          if (cote > 0) F.poser(prec.A, [A[0] - prec.A[0], 0, A[2] - prec.A[2]], H, c8); else F.poser(A, [prec.A[0] - A[0], 0, prec.A[2] - A[2]], H, c8);
          const M = sec.pierre, p0 = [prec.A[0], y0 + haut, prec.A[2]], p1 = [A[0], y0 + haut, A[2]], t = (v) => M.sommet(v[0], v[1], v[2], dessus(v[0], v[1], v[2]), APPAREIL), a0 = t(p0), a1 = t(p1), b1 = t(B), b0 = t(prec.B);
          if (cote > 0) { M.tri(a0, a1, b1); M.tri(a0, b1, b0); } else { M.tri(a1, a0, b0); M.tri(a1, b0, b1); }
          prec = { A, B };
        }
      }
      // Les contreforts, et un panneau peint sur deux entre eux.
      const pas = 10.4, n = Math.floor(L / pas);
      for (let k = 0; k < n; k++) {
        const s = (k + 0.5) * pas, q = rayon(s, cote), sec = secteurA(s), M = sec.pierre, l = 0.85, rangs = [];
        let libre = true;
        for (const y of [-11.2, -9.4, -7.7, -6.6, -5.0, -3.3, -2.2, -0.6, 0.9]) { const d = auMur(q, y); if (d === null) { libre = false; break; } rangs.push([d, y]); }
        if (libre && rangs.every(([d]) => { const [x, , z] = en(q, d, 0); return !pris(x, z, 1.1); }) && rangs[8][0] - rangs[0][0] < 15) {
          const creux = 0.80, t = (d, y, e) => { const v = en(q, d, y, e); return M.sommet(v[0], v[1], v[2], claire(v[0], v[1], v[2]), APPAREIL); };
          for (let i = 0; i < 8; i++) {
            const [d0, y0] = rangs[i], [d1, y1] = rangs[i + 1], g = cote > 0 ? -l : l, dr = -g; // g : la gauche, vu du chenal
            M.tri(t(d0 - creux, y0, g), t(d0 - creux, y0, dr), t(d1 - creux, y1, dr)); M.tri(t(d0 - creux, y0, g), t(d1 - creux, y1, dr), t(d1 - creux, y1, g));
            for (const e of [g, dr]) { const a = t(d0 - creux, y0, e), b = t(d1 - creux, y1, e), c = t(d1 + 0.5, y1, e), dd = t(d0 + 0.5, y0, e); if (e === g) { M.tri(a, b, c); M.tri(a, c, dd); } else { M.tri(a, c, b); M.tri(a, dd, c); } }
          }
          const [x, , z] = en(q, rangs[8][0] + 0.2, 0); cornes(sec.toits, x, 1.2, z, q.tx, q.tz, 1.3, claire);
        }
        // Le panneau : un cadre épais, posé à mi-mur entre deux contreforts.
        const s2 = s + pas / 2, q2 = rayon(s2, cote), yb = -6.2, yh = -3.9, db = auMur(q2, yb), dh = auMur(q2, yh);
        if (h() < 0.42 || db === null || dh === null || dh - db > 3 || (s2 / L > 0.37 && s2 / L < 0.55) || (s2 / L > 0.76 && s2 / L < 0.95)) continue;
        const [x, , z] = en(q2, (db + dh) / 2, 0); if (pris(x, z, 1.7)) continue;
        const e = 0.50, g = cote > 0 ? -1.15 : 1.15, O = en(q2, db - e, yb, g), U = [-q2.tx * g * 2, 0, -q2.tz * g * 2], V = [q2.ax * (dh - db), yh - yb, q2.az * (dh - db)], sec2 = secteurA(s2);
        sec2.fresques.poser(O, U, V, CADRES[['lis', 'pieuvre', 'bouclier', 'soleil'][Math.floor(h() * 4)]]);
        const W = [q2.ax * 0.7, -0.2, q2.az * 0.7], col = () => P.pierreClaire, plus = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], moins = (a) => [-a[0], -a[1], -a[2]];
        panneau(sec2.pierre, plus(O, W), moins(W), V, 1, 1, col, ENDUIT); panneau(sec2.pierre, plus(O, U), W, V, 1, 1, col, ENDUIT); panneau(sec2.pierre, plus(O, V), U, W, 1, 1, col, ENDUIT);
      }
    }
  }

  // ---- ce qui est tombé : blocs, amphores, bouts de mur
  function decombres() {
    const R = o.P.rocher;
    semer(230, 4.4, 12.5, () => 0.5 + rng() * 0.7, (sec, x, y, z, r) => { if (rng() > 0.62 || pente(x, z).raide > 0.55) return false; moellon(sec.pierre, x, y, z, r, rng, claire); });
    semer(150, 3.8, 10.5, () => 0.5, (sec, x, y, z) => { if (pente(x, z).raide > 0.7) return false; const n = 1 + Math.floor(rng() * 2.6); for (let k = 0; k < n; k++) { const a = rng() * TOUR, d = k * 0.7, px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d; amphore(sec.pierre, px, hauteur(px, pz), pz, 0.9 + rng() * 0.6, rng, P); } });
    semer(80, 6.5, 15, () => 0.9 + rng() * 1.0, (sec, x, y, z, r) => { if (rng() > 0.6 || y > -r * 0.95 - 0.8 || pente(x, z).raide > 0.9) return false; caillouMoussu(sec.lisse, x, y, z, r, rng, R); });
  }

  // ---- la mer a repris la ville : posidonies entre les dalles, gorgones rouges et éponges sur les pierres, algues qui pendent des toits
  function jardins() {
    semer(420, 3.6, 13, () => 0.6, (sec, x, y, z) => { if (rng() > 0.35 + 0.65 * smoothstep(0.42, 0.66, bruit(x * 0.09 + 11, z * 0.09 + 5)) || pente(x, z).raide > 1.2) return false; gerbe(sec.lames, x, y, z, 1.1 + rng() * 1.0, rng, P.varech.pied, mix(P.varech.haut, P.varech.or, rng() * 0.5), 7, 0.10, 3); });
    semer(330, 4.2, 14, () => 0.5 + rng() * 0.4, (sec, x, y, z) => { if (y > -2.6 || rng() > 0.30 + 0.70 * smoothstep(0.44, 0.64, bruit(x * 0.08 + 31, z * 0.08 + 17))) return false; gorgone(sec.lames, x, y, z, 0.9 + rng() * 1.1, rng, choisir([P.coraux[0], P.coraux[2], P.coraux[1], [0.62, 0.22, 0.52]])); });
    semer(150, 4.2, 13, () => 0.6 + rng() * 0.7, (sec, x, y, z, r) => { if (rng() > 0.7 || y > -2.4) return false; doigts(sec.lisse, x, y, z, r * 1.3, rng, choisir(P.coraux)); });
    semer(120, 4.4, 12, () => 0.6 + rng() * 0.6, (sec, x, y, z, r) => { if (rng() > 0.6 || y > -3.4) return false; eponges(sec.lisse, x, y, z, r * 1.1, rng, choisir([P.coraux[1], P.coraux[3], P.coraux[0]])); });
    semer(100, 4.0, 11, () => 0.5 + rng() * 0.6, (sec, x, y, z, r) => { cerveau(sec.lisse, x, y, z, r, rng, choisir(P.coraux)); });
    semer(120, 9.0, 14, () => 0.8, (sec, x, y, z) => { if (y > -5.5 || rng() > 0.22) return false; varech(sec.lames, x, y, z, rng, -1.8, P.varech); });
    // Des rideaux d'algues au bord des toits.
    BLOCS.forEach((b) => {
      if (b.genre !== 'maison' || b.sommet > 3.4) return;
      const cote = (b.plus.lat || 0) > 0 ? -1 : 1, f = facade(b, cote, 0.3), n = 1 + Math.floor(rng() * 2.2), sec = secteurDe(b.x, b.z), cap = Math.atan2(f.nz, f.nx);
      for (let k = 0; k < n; k++) { const [x, z] = f.point((rng() - 0.5) * b.long * 1.7); retombee(sec.lames, x, Math.min(b.sommet + 0.3, -0.3), z, cap, 1.0 + rng() * 0.9, rng, ton(P.varech.pied, 1.3), mix(P.varech.haut, P.varech.or, rng() * 0.6), 4); }
    });
  }

  // ---- hors de l'eau : ce que l'on voit en sautant. Les maisons du haut, des cyprès, et le palais au coeur de l'île.
  function berges() {
    const h = alea(211), blocs = [], libre = (x, z, r) => blocs.every((q) => Math.hypot(q.x - x, q.z - z) > q.r + r) && BLOCS.every((b) => Math.hypot(b.x - x, b.z - z) > b.boite + r) && COLONNES.every((c) => Math.hypot(c.x - x, c.z - z) > c.rayon + r);
    const dalle = (x, z, ux, uz, long, prof, bas, sommet, couleur) => { const sec = secteurDe(x, z), b = { x, z, ux, uz, wx: uz, wz: -ux, long, prof, bas, sommet }; boite(sec.toits, b, couleur || claire, APPAREIL, { pas: 5, faces: '+-gdh' }); boite(sec.toits, { ...b, long: long + 0.3, prof: prof + 0.3, bas: sommet, sommet: sommet + 0.45 }, h() < 0.6 ? rouge : bleu, ENDUIT, { pas: 9, faces: '+-gdhb', dessus: claire }); return [sec, b]; };
    const fenetres = ([sec, b], y, l, hh) => { for (const c of [1, -1]) { const f = facade(b, c), n = Math.max(1, Math.round(b.long * 2 / 2.8)); for (let k = 0; k < n; k++) f.image(sec.hautes, ((k + 0.5) / n - 0.5) * b.long * 1.9, y, l, hh, CADRES[(k + c) % 3 ? 'fenetre' : 'treillis']); } };
    // Le palais : des terrasses qui s'étagent vers le milieu de l'île.
    const px = 34, pz = 4;
    for (const [dx, dz, l, p, s] of [[0, 0, 12, 8, 5.2], [-1, 1, 8, 5.5, 8.8], [-2, 2, 4.6, 3.6, 12.2], [14, -6, 4, 6, 4.2], [-15, 7, 4.4, 5, 4.6], [6, 13, 6, 3.4, 3.8], [-8, -13, 5, 3.6, 4.4], [17, 10, 3, 3, 7.2]]) {
      const r = dalle(px + dx, pz + dz, 1, 0, l, p, 0, s); blocs.push({ x: px + dx, z: pz + dz, r: Math.hypot(l, p) }); fenetres(r, s - 2.7, 1.7, 2.0); if (s < 5.5) fenetres(r, s - 5.4 > 1 ? s - 5.4 : 1.2, 1.7, 2.0);
      for (let k = -1; k <= 1; k += 2) for (const c of [-1, 1]) cornes(r[0].toits, px + dx + l * 0.8 * k, s + 0.45, pz + dz + (p - 0.2) * c, 1, 0, 1.4, claire);
    }
    for (const s of [-1, 1]) for (let k = 0; k < 6; k++) { const x = px - 10 + k * 4, z = pz + 9.6 * s; colonne(secteurDe(x, z).toits, [x, 1.0, z], [x, 5.0, z], 0.5, P, { cotes: 8, graine: k }); }
    // Le long des quais : des maisons basses, des bouts de mur, des cyprès.
    let poses = 0;
    for (let i = 0; i < 900 && poses < 46; i++) {
      const s = h() * piste.longueur, p = piste.pointA(s), t = piste.tangenteA(s), l = Math.hypot(t.x, t.z) || 1, d = (19 + h() * 17) * (h() < 0.62 ? 1 : -1), x = p.x + t.z / l * d, z = p.z - t.x / l * d;
      if (distPiste(x, z) < 18.5 || hauteur(x, z) < 1.0 || !libre(x, z, 4.6)) continue;
      const lo = 2.2 + h() * 2.0, pr = 2.0 + h() * 1.2, so = 2.8 + h() * 3.6; fenetres(dalle(x, z, t.x / l, t.z / l, lo, pr, 0, so), so - 2.6, 1.5, 1.8); blocs.push({ x, z, r: 4.6 }); poses++;
    }
    for (let i = 0; i < 520; i++) {
      const s = h() * piste.longueur, p = piste.pointA(s), t = piste.tangenteA(s), l = Math.hypot(t.x, t.z) || 1, d = (15 + h() * 22) * (h() < 0.6 ? 1 : -1), x = p.x + t.z / l * d, z = p.z - t.x / l * d;
      if (distPiste(x, z) < 14.5 || hauteur(x, z) < 1.0 || !libre(x, z, 0.9)) continue;
      const sec = secteurDe(x, z), y = hauteur(x, z) - 0.2, r = h();
      if (r < 0.46) cypres(sec.haut, x, y, z, 3.2 + h() * 3.6, h); else if (r < 0.80) gerbe(sec.haut, x, y, z, 1.2 + h() * 1.3, h, ton(P.varech.pied, 1.6), mix([0.46, 0.58, 0.24], P.varech.or, h()), 8, 0.14, 2); else moellon(sec.toits, x, y + 0.2, z, 0.8 + h() * 1.2, h, claire);
      blocs.push({ x, z, r: 0.9 });
    }
  }
  function cypres(M, x, y, z, H, h) {
    const g = h() * 9, vert = (a, b, c, an) => mix([0.10, 0.22, 0.13], [0.28, 0.42, 0.18], clamp01(bruit(an * 1.6 + g, b * 0.9) * 1.1 - 0.1 + (b - y) / H * 0.2));
    tourner(M, [x, y, z], [x, y + H, z], [[0, 0.10 * H, vert], [0.16, 0.145 * H, vert], [0.46, 0.12 * H, vert], [0.78, 0.06 * H, vert]], 7, { fin: true, bombe: H * 0.22, angle: g });
  }
}

function alea(graine) {
  let a = graine >>> 0;
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

/** Les formes de la ville, pour les essais. */
export const FORMES = { boite, tourner, cornes, colonne, amphore, moellon, gorgone, eponges, doigts, cerveau };

/** Les rais de soleil de la cité : entre les colonnes de l'avenue, autour du Phare, et en couronne sur le Colosse.
    Même format que ceux de la forêt (js/decor.js, « semerRais ») ; js/rendu.js les dessine. « r » : { cap, penche } du soleil. */
export function raisDeLaCite(piste, r) {
  const h = alea(97), liste = [], a = r.cap * Math.PI / 180, dx = Math.sin(a) * r.penche, dz = -Math.cos(a) * r.penche, L = piste.longueur;
  const poser = (x, z, large, force) => {
    let y = hauteur(x, z);
    for (let k = 0; k < 2; k++) y = hauteur(x - dx * y, z - dz * y);
    if (y > -3.5) return;
    liste.push({ x, z, bx: x - dx * y, by: y - 0.3, bz: z - dz * y, large, force, phase: h() });
  };
  const cote = (s, lat, large, force) => { const p = piste.pointA(s), t = piste.tangenteA(s), l = Math.hypot(t.x, t.z) || 1; poser(p.x + t.z / l * lat, p.z - t.x / l * lat, large, force); };
  for (let i = 0; i < 40; i++) cote((i + h()) * L / 40, (h() * 2 - 1) * 11, 0.7 + h() * 1.0, 0.40 + h() * 0.30);
  COLONNES.filter((c) => c.genre === 0).forEach((c, i) => { if (i % 2) poser(c.x + 4.6 + h(), c.z + (c.z > 48 ? -1.6 : 1.6) * h() * 2, 1.0 + h() * 0.9, 0.65 + h() * 0.3); });
  const col = COLONNES.find((c) => c.genre === 2);
  if (col) for (let i = 0; i < 9; i++) { const an = i / 9 * TOUR; poser(col.x + dx * col.sommet + Math.cos(an) * (3 + 4 * h()), col.z + Math.sin(an) * (3 + 4 * h()), 1.5 + h() * 1.2, 0.75 + h() * 0.35); }
  for (let i = 0; i < 8; i++) cote((0.40 + 0.14 * (i + h() * 0.7) / 8) * L, 3 + h() * 8, 1.4 + h() * 1.4, 0.65 + h() * 0.3);
  return liste;
}
