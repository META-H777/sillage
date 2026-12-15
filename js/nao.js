// SILLAGE - Nao, le personnage : son modèle de départ est un dauphin plutôt réaliste (bec long, tête étroite, oeil sur le côté).
// Ici on le remodèle en personnage de dessin animé : grosse tête ronde, bec court, corps ramassé, et deux vrais yeux
// bombés tournés vers l'avant. Aucun affichage dans ce fichier : seulement des listes de nombres. Tout se règle en haut.
// Repère du modèle : nez vers +Z, dos vers +Y, l'axe du corps passe à la hauteur AXE.

const AXE = 0.09;

/** Les proportions de Nao. 1 = le modèle de départ. */
export const FORME = {
  tete: 1.26,        // grosseur de la tête (largeur et hauteur)
  teteDe: -0.02, teteA: 0.42, // la tête grossit progressivement entre ces deux positions le long du corps
  bec: 0.66,         // longueur du bec (1 = bec de départ)
  becDe: 0.70,       // où commence le bec
  becFin: 0.80,      // part du grossissement de la tête que le bec ne suit pas : il reste fin et se détache du front
  front: 0.060,      // le front (le « melon ») se bombe vers le haut…
  frontAvant: 0.035, // …et vers l'avant
  joues: 0.10,       // les joues s'arrondissent
  corps: 0.86,       // longueur de l'arrière du corps (1 = départ)
  corpsDe: -0.05,    // d'où part le raccourcissement
  poli: 6,           // passes de polissage du dessus de la tête (le modèle de départ y est bosselé ; 0 = aucun)
};

/** Les yeux : deux boules à demi enfoncées dans la tête (positions dans le modèle remodelé). */
export const YEUX = {
  ecart: 0.182,      // demi-écart entre les deux yeux
  hauteur: 0.190,
  avancee: 0.600,
  rayon: 0.116,
  dehors: 0.30,      // au repos l'oeil regarde un peu vers l'extérieur (0 = droit devant)
};

const lisse = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const bosse = (x, centre, largeur) => { const t = Math.abs(x - centre) / largeur; return t >= 1 ? 0 : (1 - t * t) * (1 - t * t); };

/** Déplace un point du modèle de départ vers sa place dans le modèle remodelé. */
export function deplacer(x, y, z, F = FORME) {
  // Tête plus grosse ; le bec, lui, reste fin.
  const k = 1 + (F.tete - 1) * lisse(F.teteDe, F.teteA, z) * (1 - F.becFin * lisse(F.becDe - 0.02, F.becDe + 0.16, z));
  let nx = x * k, ny = AXE + (y - AXE) * k, nz = z;
  // Joues : la tête s'élargit à mi-hauteur, juste derrière le bec.
  nx *= 1 + F.joues * bosse(z, 0.52, 0.22) * bosse(y, 0.02, 0.26);
  // Front bombé : le dessus de la tête monte et avance au-dessus du bec.
  const dessus = Math.min(1, Math.max(0, (y - AXE) / 0.24)) * bosse(z, 0.64, 0.26);
  ny += F.front * dessus;
  nz += F.frontAvant * dessus;
  // Bec court, corps ramassé.
  if (z > F.becDe) nz = F.becDe + (nz - F.becDe) * F.bec + (nz - z);
  if (z < F.corpsDe) nz = F.corpsDe + (z - F.corpsDe) * F.corps;
  return [nx, ny, nz];
}

/** Une boule en triangles : positions, normales, indices (les indices partent de « base »). */
function boule(cx, cy, cz, r, base, tranches = 12, quartiers = 18) {
  const positions = [], normales = [], indices = [];
  for (let i = 0; i <= tranches; i++) {
    const a = Math.PI * i / tranches, sy = Math.cos(a), sr = Math.sin(a);
    for (let j = 0; j <= quartiers; j++) {
      const b = 2 * Math.PI * j / quartiers, nx = sr * Math.cos(b), nz = sr * Math.sin(b);
      positions.push(cx + nx * r, cy + sy * r, cz + nz * r);
      normales.push(nx, sy, nz);
    }
  }
  const l = quartiers + 1;
  for (let i = 0; i < tranches; i++) for (let j = 0; j < quartiers; j++) {
    const a = base + i * l + j, b = a + l;
    indices.push(a, b, a + 1, a + 1, b, b + 1);
  }
  return { positions, normales, indices };
}

/** Polit le dessus de la tête : chaque point glisse vers la moyenne de ses voisins. Le modèle de départ y garde les bosses
    de son ancien oeil et des facettes qui accrochent la lumière. La bouche, le ventre et le corps ne sont pas touchés. */
function polir(positions, depart, idx, groupe, passes) {
  if (!passes) return;
  const n = positions.length / 3, voisins = new Map();
  const lier = (a, b) => { if (a === b) return; if (!voisins.has(a)) voisins.set(a, new Set()); voisins.get(a).add(b); };
  for (let t = 0; t < idx.length; t += 3) {
    const a = groupe[idx[t]], b = groupe[idx[t + 1]], c = groupe[idx[t + 2]];
    lier(a, b); lier(b, a); lier(b, c); lier(c, b); lier(a, c); lier(c, a);
  }
  // Force du polissage : entière sur le front et les tempes, nulle sous la ligne de la bouche, sur le bec et derrière la tête.
  const force = new Float32Array(n);
  for (const g of voisins.keys()) {
    const y = depart[g * 3 + 1], z = depart[g * 3 + 2];
    force[g] = 0.6 * lisse(0.03, 0.13, y) * lisse(0.12, 0.32, z) * (1 - lisse(0.74, 0.84, z));
  }
  const suivant = new Float64Array(n * 3);
  for (let passe = 0; passe < passes; passe++) {
    for (const [g, liste] of voisins) {
      let x = 0, y = 0, z = 0;
      for (const v of liste) { x += positions[v * 3]; y += positions[v * 3 + 1]; z += positions[v * 3 + 2]; }
      const k = force[g], m = liste.size;
      suivant[g * 3] = positions[g * 3] + (x / m - positions[g * 3]) * k;
      suivant[g * 3 + 1] = positions[g * 3 + 1] + (y / m - positions[g * 3 + 1]) * k;
      suivant[g * 3 + 2] = positions[g * 3 + 2] + (z / m - positions[g * 3 + 2]) * k;
    }
    for (const g of voisins.keys()) { positions[g * 3] = suivant[g * 3]; positions[g * 3 + 1] = suivant[g * 3 + 1]; positions[g * 3 + 2] = suivant[g * 3 + 2]; }
  }
  for (let i = 0; i < n; i++) {
    const g = groupe[i];
    if (g !== i) { positions[i * 3] = positions[g * 3]; positions[i * 3 + 1] = positions[g * 3 + 1]; positions[i * 3 + 2] = positions[g * 3 + 2]; }
  }
}

/** Normales lisses d'une forme : chaque point prend la moyenne des triangles qui le touchent (pesés par leur surface),
    du même côté que la normale de référence. « groupe » dit quels points sont posés au même endroit. */
function lisser(positions, idx, groupe, reference) {
  const n = positions.length / 3, normales = new Array(n * 3).fill(0);
  for (let t = 0; t < idx.length; t += 3) {
    const a = idx[t] * 3, b = idx[t + 1] * 3, c = idx[t + 2] * 3;
    const ux = positions[b] - positions[a], uy = positions[b + 1] - positions[a + 1], uz = positions[b + 2] - positions[a + 2];
    const vx = positions[c] - positions[a], vy = positions[c + 1] - positions[a + 1], vz = positions[c + 2] - positions[a + 2];
    let fx = uy * vz - uz * vy, fy = uz * vx - ux * vz, fz = ux * vy - uy * vx;
    // Le sens des triangles du modèle n'est pas garanti : on se fie à la normale de référence.
    if (fx * (reference[a] + reference[b] + reference[c]) + fy * (reference[a + 1] + reference[b + 1] + reference[c + 1]) + fz * (reference[a + 2] + reference[b + 2] + reference[c + 2]) < 0) { fx = -fx; fy = -fy; fz = -fz; }
    for (const s of [idx[t], idx[t + 1], idx[t + 2]]) { const g = groupe[s] * 3; normales[g] += fx; normales[g + 1] += fy; normales[g + 2] += fz; }
  }
  for (let i = 0; i < n; i++) {
    const g = groupe[i] * 3;
    if (i !== groupe[i]) continue;
    const l = Math.hypot(normales[g], normales[g + 1], normales[g + 2]);
    if (l < 1e-9) { normales[g] = reference[g]; normales[g + 1] = reference[g + 1]; normales[g + 2] = reference[g + 2]; }
    else { normales[g] /= l; normales[g + 1] /= l; normales[g + 2] /= l; }
  }
  for (let i = 0; i < n; i++) {
    const g = groupe[i] * 3;
    if (i !== groupe[i]) { normales[i * 3] = normales[g]; normales[i * 3 + 1] = normales[g + 1]; normales[i * 3 + 2] = normales[g + 2]; }
  }
  return normales;
}

/** Transforme le modèle de départ { positions, normales, indices } en personnage.
    Rend les listes prêtes pour l'affichage :
    - positions, normales : la forme remodelée, plus les deux yeux ;
    - repos, normalesRepos : la forme de départ de chaque point (la robe est peinte d'après elle, elle ne se déforme donc pas) ;
    - partie : 0 pour la peau, 1 pour un oeil. */
export function sculpter(modele, F = FORME, Y = YEUX) {
  const src = modele.positions, nrm = modele.normales, n = src.length / 3;
  const positions = new Array(n * 3);
  for (let i = 0; i < n; i++) {
    const p = deplacer(src[i * 3], src[i * 3 + 1], src[i * 3 + 2], F);
    positions[i * 3] = p[0]; positions[i * 3 + 1] = p[1]; positions[i * 3 + 2] = p[2];
  }
  // Les points posés au même endroit (coutures du modèle) partagent leur normale : la surface est lisse partout.
  const groupe = new Int32Array(n), vus = new Map();
  for (let i = 0; i < n; i++) {
    const cle = Math.round(src[i * 3] * 1e4) + '_' + Math.round(src[i * 3 + 1] * 1e4) + '_' + Math.round(src[i * 3 + 2] * 1e4);
    if (!vus.has(cle)) vus.set(cle, i);
    groupe[i] = vus.get(cle);
  }
  polir(positions, src, modele.indices, groupe, F.poli);
  const normales = lisser(positions, modele.indices, groupe, nrm);
  // La robe est peinte d'après la forme de départ : on lisse aussi ses normales, sinon la peinture montre les facettes.
  const normalesRepos = lisser(src, modele.indices, groupe, nrm);

  const repos = Array.from(src), partie = new Array(n).fill(0), indices = Array.from(modele.indices);
  for (const cote of [1, -1]) {
    const o = boule(cote * Y.ecart, Y.hauteur, Y.avancee, Y.rayon, positions.length / 3);
    positions.push(...o.positions); normales.push(...o.normales); indices.push(...o.indices);
    repos.push(...o.positions); normalesRepos.push(...o.normales); // un oeil n'a pas de forme de départ : la sienne fait l'affaire
    for (let i = 0; i < o.positions.length / 3; i++) partie.push(1);
  }
  return { positions, normales, repos, normalesRepos, partie, indices };
}
