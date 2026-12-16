// Essai de la faune : chaque mer pose bien ses bêtes, là où elles ont la place, et jamais au-dessus du chenal de course ;
// les modèles sont complets et tournés du bon côté ; et la faune du récif est restée exactement celle d'avant les autres mers.
// Sans navigateur : three.js est remplacé par une doublure qui retient ce qu'on lui confie (l'image, elle, se regarde dans le jeu).
// node essais/essai_faune.mjs
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { choisirCircuit, Piste, hauteur, distance, distPiste } from '../js/recif.js';
import { CIRCUITS } from '../js/circuits.js';
import { FAUNE, fauneDe } from '../js/faune.js';
import { MERS } from '../js/mers.js';
import { REQUIN } from '../js/predateur.js';
import { Vie } from '../js/vie.js';

let rates = 0;
const verifier = (nom, ok, detail = '') => { console.log((ok ? 'ok    ' : 'RATÉ  ') + nom + (detail !== '' ? ' : ' + detail : '')); if (!ok) rates++; };

// ------------------------------------------------------------------ la doublure de three.js
class Vecteur { constructor(x = 0, y = 0, z = 0, w = 0) { this.set(x, y, z, w); } set(x, y, z, w) { this.x = x; this.y = y; this.z = z; this.w = w; return this; } copy(v) { return this.set(v.x, v.y, v.z, v.w); }
  distanceTo(v) { return Math.hypot(this.x - v.x, this.y - v.y, this.z - v.z); } setFromEuler(e) { this.euler = { ...e }; return this; } }
class Matrice { constructor() { this.elements = new Array(16).fill(0); } compose(p) { this.elements[12] = p.x; this.elements[13] = p.y; this.elements[14] = p.z; return this; } }
class Attribut { constructor(array, itemSize) { this.array = array; this.itemSize = itemSize; } setUsage() { return this; } }
class Geometrie { constructor() { this.attributes = {}; } setAttribute(nom, a) { this.attributes[nom] = a; } setIndex(i) { this.index = i; } dispose() { this.jetee = true; } }
class Maille { constructor(g, m) { this.geometry = g; this.material = m; this.matrix = new Matrice(); this.visible = true; } }
class MailleInstances extends Maille { constructor(g, m, n) { super(g, m); this.instanceMatrix = new Attribut(new Float32Array(16 * n), 16); this.count = n; } setMatrixAt(i, m) { this.instanceMatrix.array.set(m.elements, i * 16); } dispose() {} }
const THREE = {
  Vector2: Vecteur, Vector3: Vecteur, Vector4: Vecteur, Quaternion: Vecteur, Euler: Vecteur, Matrix4: Matrice, Sphere: class { constructor(c, r) { this.center = c; this.radius = r; } },
  BufferGeometry: Geometrie, InstancedBufferGeometry: Geometrie, Float32BufferAttribute: Attribut, InstancedBufferAttribute: Attribut, Mesh: Maille, InstancedMesh: MailleInstances,
  ShaderMaterial: class { constructor(o) { Object.assign(this, o); } dispose() { this.jetee = true; } }, DoubleSide: 2, DynamicDrawUsage: 1,
};
const scene = { objets: new Set(), add(o) { this.objets.add(o); }, remove(o) { this.objets.delete(o); } };
const lu = new Map();
const fichier = (u) => { if (!lu.has(u)) lu.set(u, JSON.parse(readFileSync(new URL('.' + u, import.meta.url), 'utf8'))); return lu.get(u); };
globalThis.fetch = async (u) => { try { const f = fichier(u); return { ok: true, json: async () => f }; } catch (_) { return { ok: false }; } };
const plaintes = [];
console.warn = (m) => plaintes.push(String(m));

/** L'empreinte de tout ce qui a été posé : les bêtes d'une mer sont les mêmes d'une partie à l'autre. */
function empreinte(v) {
  const h = createHash('sha256'), n = (x) => (Math.round(x * 1000) / 1000).toFixed(3) + ' ';
  for (const b of v.bancs) for (const k of Object.keys(b.pres.geometry.attributes).sort()) if (k[0] === 'i') { h.update(k); for (const x of b.pres.geometry.attributes[k].array) h.update(n(x)); }
  for (const c of v.crabes) h.update(n(c.x) + n(c.z) + n(c.cap) + n(c.taille) + n(c.course) + n(c.phase));
  for (const b of v.bateaux) h.update(n(b.x) + n(b.z) + n(b.cap) + n(b.taille));
  for (const p of v.poses) h.update(n(p.x) + n(p.y) + n(p.z) + n(p.cap));
  return h.digest('hex').slice(0, 16);
}
// Le récif tel qu'il était en ligne avant les autres mers : bancs, crabes, bateaux, au millimètre (la même empreinte, calculée sur la version en ligne le 16/12/2026).
const RECIF = '2ded3a57befae530';

const piste = (id) => { choisirCircuit(CIRCUITS[id] || null); return new Piste(); };
const vie = new Vie(THREE, scene, {}, '', piste('recif'));
const mers = MERS.filter((m) => m.pret).map((m) => m.id);

for (const id of mers) {
  console.log('\n--- ' + MERS.find((m) => m.id === id).nom);
  const plan = fauneDe(id);
  verifier('la mer a sa faune', !!plan);
  if (!plan) continue;
  // ---------------------------------------------------------------- les modèles
  const f = fichier(plan.fichier), noms = new Set();
  const especes = plan.bancs.especes.map((e) => (typeof e === 'string' ? e : e.modele));
  especes.forEach((e) => { noms.add(e); noms.add(e + '_loin'); });
  if (plan.fond) { noms.add(plan.fond.modele); if (plan.fond.genre === 'essaims') noms.add(plan.fond.modele + '_loin'); }
  plan.surface.forEach((g) => noms.add(g.modele)); [plan.public, plan.vols, plan.statue].forEach((g) => g && noms.add(g.modele)); [plan.public, plan.vols].forEach((g) => g && noms.add(g.modele + '_loin')); noms.add(plan.large.modele); noms.add(plan.creature.modele);
  verifier('tous les modèles nommés sont dans ' + plan.fichier.split('/').pop(), [...noms].every((n) => f[n]), [...noms].filter((n) => !f[n]).join(', ') || noms.size + ' modèles');
  const sains = [...noms].filter((n) => f[n]).filter((n) => {
    const m = f[n], k = m.positions.length / 3;
    return !(Number.isInteger(k) && m.normales.length === k * 3 && m.couleurs.length === k * 3 && m.anim.length === k && m.indices.length % 3 === 0
      && m.indices.every((i) => i >= 0 && i < k) && [m.positions, m.normales, m.couleurs, m.anim].every((t) => t.every(Number.isFinite)));
  });
  verifier('aucun modèle abîmé (tailles, indices, nombres)', !sains.length, sains.join(', '));
  const boite = (m) => { const b = { x0: 1e9, x1: -1e9, y0: 1e9, y1: -1e9, z0: 1e9, z1: -1e9 }; for (let i = 0; i < m.positions.length; i += 3) { const [x, y, z] = [m.positions[i], m.positions[i + 1], m.positions[i + 2]]; b.x0 = Math.min(b.x0, x); b.x1 = Math.max(b.x1, x); b.y0 = Math.min(b.y0, y); b.y1 = Math.max(b.y1, y); b.z0 = Math.min(b.z0, z); b.z1 = Math.max(b.z1, z); } return b; };
  const creature = f[plan.creature.modele], bc = boite(creature);
  verifier('la créature a le nez vers +Z', f.charniere[1] > 0.3 && f.charniere[1] < bc.z1, 'charnière de la gueule à z = ' + f.charniere[1].toFixed(2) + ', nez à ' + bc.z1.toFixed(2));
  const nez = (n) => (f.nez && f.nez[n] ? f.nez[n][2] : boite(f[n]).z1);
  verifier('sa gueule arrive là où la morsure est comptée (js/predateur.js)', Math.abs(nez(plan.creature.modele) * REQUIN.taille - REQUIN.bouche) < 0.3, (nez(plan.creature.modele) * REQUIN.taille).toFixed(2) + ' m pour ' + REQUIN.bouche);
  if (f.nez) verifier('toutes les bêtes nagent nez devant', Object.keys(f.nez).every((n) => f.nez[n][2] > 0.35 * boite(f[n]).z1 && f.nez[n][2] > 0));
  verifier('sa longueur est celle que le shader attend', Math.abs((bc.z1 - bc.z0) / (plan.creature.matiere.longueur || 1) - 1) < 0.35, (bc.z1 - bc.z0).toFixed(2) + ' m');

  // ---------------------------------------------------------------- la pose
  plaintes.length = 0;
  const p = piste(id), pose = await vie.changer(p, id);
  verifier('la faune se pose sans une plainte', pose === true && vie.pret && !plaintes.length, plaintes.join(' | '));
  const bancs = vie.bancs.filter((b) => b.genre === 'banc'), essaims = vie.bancs.filter((b) => b.genre === 'essaim');
  verifier('bancs', bancs.length >= plan.bancs.nombre - 1, bancs.length + ' sur ' + plan.bancs.nombre);
  verifier('chaque espèce est là', especes.every((e) => bancs.some((b) => b.modele === e)), especes.join(', '));
  if (plan.fond.genre === 'crabes') verifier('crabes', vie.crabes.length >= plan.fond.nombre - 2, vie.crabes.length + ' sur ' + plan.fond.nombre);
  if (plan.fond.genre === 'essaims') {
    const n = essaims.reduce((s, b) => s + b.nombre, 0);
    verifier('essaims', essaims.length >= plan.fond.nombre - 1 && n >= plan.fond.nombre * plan.fond.parEssaim * 0.7, essaims.length + ' essaims, ' + n + ' bêtes');
    let hors = 0, colle = 0;
    for (const e of essaims) { const t = e.pres.geometry.attributes.iMeduse.array; for (let i = 0; i < t.length; i += 4) { if (t[i + 1] > plan.fond.plafond) hors++; if (distance(t[i], t[i + 1], t[i + 2]) < plan.fond.garde) colle++; } }
    verifier('toutes en pleine eau', !hors && !colle, hors + ' trop haut, ' + colle + ' dans la roche');
  }
  if (plan.fond.genre === 'poses') {
    verifier('bêtes couchées sur la glace', vie.poses.length >= plan.fond.nombre - 1, vie.poses.length + ' sur ' + plan.fond.nombre);
    verifier('posées sur le relief, au sec', vie.poses.every((q) => Math.abs(q.y - hauteur(q.x, q.z)) < 0.35 && q.y > 0.1), 'à ' + Math.min(...vie.poses.map((q) => distPiste(q.x, q.z))).toFixed(1) + ' m au moins de la ligne');
  }
  const centres = bancs.map((b) => ({ y: b.centre.y, d: distance(b.centre.x, b.centre.y, b.centre.z) }));
  if (id !== 'recif') verifier('les bancs tournent en eau libre', centres.every((c) => c.y < -1 && c.d > 1), 'au plus près d\'une paroi : ' + Math.min(...centres.map((c) => c.d)).toFixed(1) + ' m');

  // ---------------------------------------------------------------- ce qui flotte : jamais au-dessus du chenal où l'on saute
  const voulu = plan.surface.reduce((s, g) => s + (g.places ? g.places.length : g.nombre), 0);
  verifier('ce qui flotte', vie.bateaux.length >= voulu - 2, vie.bateaux.length + ' sur ' + voulu);
  const marge = Math.min(...vie.bateaux.map((b) => distPiste(b.x, b.z) - b.rayon));
  verifier('rien au-dessus de la ligne de course', marge > 1.2, 'le bord le plus proche est à ' + marge.toFixed(1) + ' m de la ligne');
  verifier('rien n\'est échoué', vie.bateaux.every((b) => hauteur(b.x, b.z) < -0.7));
  const T = vie.large && vie.large.tour;
  verifier('la grande bête a son tour au large', !!T, T ? plan.large.modele + ', ' + Math.round(T.ax * 2) + ' × ' + Math.round(T.az * 2) + ' m' : '');
  verifier('la créature attend, cachée', !!vie.requin && !vie.requin.visible);
  // Le vrai poids : la caméra fait le tour, et chaque groupe se montre de près, de loin ou pas du tout (sans même compter ce qui est derrière elle).
  let pire = 0, ou = 0;
  for (let s = 0; s < p.longueur; s += 4) {
    const q = p.pointA(s), cam = { position: new Vecteur(q.x, -5, q.z), getWorldDirection: (v) => v.set(1, 0, 0) };
    vie.maj(0.016, 1, q, cam);
    const n = vie.bancs.reduce((t, b) => t + (b.pres.visible ? b.triangles : b.loin.visible ? b.trianglesLoin : 0) * b.nombre, 0);
    if (n > pire) { pire = n; ou = s / p.longueur; }
  }
  verifier('elle reste légère tout le long du tour', pire <= 45000 && vie.triangles <= 130000, 'au pire ' + Math.round(pire) + ' triangles à portée de vue, à ' + Math.round(ou * 100) + ' % du tour (' + Math.round(vie.triangles) + ' si tout était vu de près à la fois)');
  if (plan.public) {
    const g = vie.bancs.filter((b) => b.genre === 'public'), n = g.reduce((s, b) => s + b.nombre, 0), q = g.flatMap((b) => b.places);
    verifier('le public est assis sur ses gradins', n === plan.public.nombre && q.every((o) => distance(o.x, o.y + 0.02, o.z) < 0.06 && distPiste(o.x, o.z) > 6), n + ' places, à ' + Math.min(...q.map((o) => distPiste(o.x, o.z))).toFixed(1) + ' m au moins de la ligne');
  }
  if (plan.vols) { const g = vie.bancs.filter((b) => b.genre === 'vol'); verifier('des oiseaux dans le ciel', g.length === plan.vols.autour.length && g.every((b) => b.centre.y > 5), g.length + ' vols'); }
  if (plan.statue) verifier('la statue est sur son socle', !!vie.statue && Math.abs(vie.statue.matrix.elements[13] - hauteur(vie.statue.matrix.elements[12], vie.statue.matrix.elements[14])) < 6);

  // ---------------------------------------------------------------- elle vit : une minute sans un nombre fou
  const camera = { position: new Vecteur(p.pointA(0).x, -3, p.pointA(0).z), getWorldDirection: (v) => v.set(1, 0, 0) };
  let folie = false;
  for (let i = 0; i < 600; i++) {
    vie.maj(0.1, i * 0.1, p.pointA((i * 1.3) % p.longueur), camera);
    if (vie.baleine && !vie.baleine.matrix.elements.every(Number.isFinite)) folie = true;
  }
  vie.montrerRequin({ actif: true, x: 1, y: -4, z: 2, cap: 30, pente: 5, roulis: 0, gueule: 0.5, allure: 10, taille: REQUIN.taille }, 0.016);
  verifier('elle vit une minute sans erreur, et la créature se montre', !folie && vie.requin.visible && Number.isFinite(vie.matRequin.uniforms.uMachoire.value.x));
  vie.montrerRequin(null, 0.016);
  if (id === 'recif') verifier('le récif a gardé exactement sa faune', empreinte(vie) === RECIF, empreinte(vie));
}

console.log('\n--- changer de mer');
const avant = scene.objets.size;
await vie.changer(piste('recif'), 'recif');
verifier('retour au récif : la même faune, et rien n\'est resté de l\'autre mer', empreinte(vie) === RECIF && scene.objets.size === vie._objets.length, scene.objets.size + ' objets (' + avant + ' avant)');
plaintes.length = 0;
const inconnue = await vie.changer(piste('recif'), 'nulle-part');
verifier('mer inconnue : rien ne s\'affiche, rien ne casse', inconnue === false && scene.objets.size === 0 && plaintes.length === 1);
vie.maj(0.016, 1, { x: 0, y: -3, z: 0 }, { position: new Vecteur(), getWorldDirection: (v) => v.set(1, 0, 0) });
FAUNE.perdue = { ...FAUNE.recif, fichier: './modeles/absent.json' };
plaintes.length = 0;
verifier('fichier manquant : le jeu continue sans la faune', await vie.changer(piste('recif'), 'perdue') === false && plaintes.length === 1);
const [a, b] = await Promise.all([vie.changer(piste('recif'), 'lanternes'), vie.changer(piste('recif'), 'recif')]);
verifier('deux changements à la suite : c\'est le dernier qui gagne', a === false && b === true && vie.mer === 'recif' && empreinte(vie) === RECIF);

console.log(rates ? '\n' + rates + ' essai(s) raté(s)' : '\ntout est bon');
process.exit(rates ? 1 : 0);
