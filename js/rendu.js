// SILLAGE - l'affichage : eau, lumière du couchant, récif, Nao, bulles.
// Portage des shaders du prototype : brume d'eau, caustiques, fenêtre de surface, ciel du soir.
import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.min.js';
import { construireDecor } from './decor.js';
import { COURANT, R, RACCOURCI_X, hauteur, distance, anneaux as listeAnneaux } from './recif.js';
import { DEG, clamp, clamp01 } from './nage.js';
import { sculpter, YEUX } from './nao.js';
import { Vie } from './vie.js';
import { Elans } from './elans.js';

const peinte = (r, g, b) => new THREE.Color().setRGB(r, g, b, THREE.SRGBColorSpace); // couleur « écran », convertie pour le calcul
const brute = (r, g, b) => new THREE.Color().setRGB(r, g, b, THREE.LinearSRGBColorSpace);

// Soleil du couchant : 16° au-dessus de l'horizon, dans l'axe de la ligne nord.
const SOLEIL = new THREE.Vector3(-Math.cos(16 * DEG) * Math.sin(100 * DEG), Math.sin(16 * DEG), Math.cos(16 * DEG) * Math.cos(100 * DEG)).normalize();

const AMB = {
  eauHaut: brute(0.20, 0.47, 0.58), eauBas: brute(0.05, 0.17, 0.34),
  airHaut: brute(0.78, 0.70, 0.86), airBas: brute(0.52, 0.38, 0.42),
};

/** Valeurs partagées par tous les shaders. */
const U = {
  uTemps: { value: 0 },
  uAmbHaut: { value: AMB.eauHaut.clone() },
  uAmbBas: { value: AMB.eauBas.clone() },
  uEauClaire: { value: peinte(0.05, 0.62, 0.72) },
  uEauProfonde: { value: peinte(0.01, 0.20, 0.44) },
  uBrumeAir: { value: peinte(0.98, 0.66, 0.50) },
  uBrume: { value: new THREE.Vector2(0.023, 0.0035) },
  uSoleilDir: { value: SOLEIL },
  uSoleilCouleur: { value: peinte(1, 0.88, 0.66).multiplyScalar(1.05) },
  uGrain: { value: null }, // petite image de bruit qui se répète : le grain des matières
};

const COMMUN = /* glsl */`
uniform float uTemps;
uniform vec3 uAmbHaut; uniform vec3 uAmbBas; uniform vec3 uEauClaire; uniform vec3 uEauProfonde; uniform vec3 uBrumeAir;
uniform vec2 uBrume; uniform vec3 uSoleilDir; uniform vec3 uSoleilCouleur;
float sat(float x) { return clamp(x, 0.0, 1.0); }

// Étalonnage final : couleurs plus saturées, hautes lumières qui s'arrondissent au lieu de brûler.
vec3 etalonner(vec3 c) {
  c = max(c, vec3(0.0));
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  c = max(mix(vec3(l), c, 1.24), vec3(0.0));
  return c * (1.0 + c * 0.2) / (1.0 + c * 0.5) * 1.06;
}

// Réseau de caustiques : lignes claires là où une somme de sinus déformés passe par zéro.
float caustiques(vec2 p, float t) {
  p *= 0.42;
  vec2 q = p + vec2(sin(p.y * 1.7 + t * 0.9), cos(p.x * 1.3 - t * 0.7)) * 0.6;
  float a = sin(q.x * 2.1 + t * 0.6) + sin(q.y * 2.3 - t * 0.8) + sin((q.x + q.y) * 1.4 + t * 0.5);
  float l1 = pow(sat(1.0 - abs(a) * 0.55), 6.0);
  vec2 r = p * 1.9 + vec2(cos(p.y * 1.1 - t * 0.5), sin(p.x * 1.6 + t * 0.6)) * 0.5;
  float b = sin(r.x * 1.7 - t * 0.7) + sin(r.y * 1.9 + t * 0.5);
  float l2 = pow(sat(1.0 - abs(b) * 0.7), 5.0);
  return l1 + l2 * 0.5;
}

// Couleur de la masse d'eau : turquoise vers la surface, bleu profond vers le fond, halo chaud côté soleil.
vec3 couleurEau(vec3 dir) {
  vec3 c = mix(uEauProfonde, uEauClaire, smoothstep(-0.6, 0.75, dir.y));
  vec3 sun = normalize(vec3(uSoleilDir.x, max(uSoleilDir.y, 0.05) * 2.2 + 0.45, uSoleilDir.z));
  float s = sat(dot(dir, sun));
  c += uSoleilCouleur * (pow(s, 5.0) * 0.20 + pow(s, 28.0) * 0.30);
  return c;
}

float visibilite(vec3 pos) {
  float d = distance(pos, cameraPosition);
  float x = d * (cameraPosition.y < 0.0 ? uBrume.x : uBrume.y);
  return exp(-x * x);
}

vec3 brume(vec3 color, vec3 pos) {
  vec3 to = pos - cameraPosition;
  float d = length(to);
  vec3 dir = to / max(d, 0.0001);
  if (cameraPosition.y < 0.0) {
    float x = d * uBrume.x;
    return mix(color, couleurEau(dir), 1.0 - exp(-x * x));
  }
  // Vu du dessus : l'eau absorbe la couleur avec la profondeur.
  if (pos.y < 0.0) color = mix(color, uEauClaire * 0.8, 1.0 - exp(pos.y * 0.22));
  float y = d * uBrume.y;
  return mix(color, uBrumeAir, 1.0 - exp(-y * y));
}

// Sous l'eau la lumière tombe presque à la verticale et faiblit avec la profondeur.
vec3 eclairer(vec3 albedo, vec3 n, vec3 pos, vec3 V, float caust, float rim) {
  float sous = step(pos.y, 0.0);
  vec3 Ls = normalize(uSoleilDir);
  vec3 Lw = normalize(vec3(Ls.x * 0.8, 0.8, Ls.z * 0.8));
  vec3 Ld = mix(Ls, Lw, sous);
  float ndl = sat(dot(n, Ld) * 0.5 + 0.5);
  ndl *= ndl;
  float att = mix(1.0, exp(pos.y * 0.05), sous);
  vec3 amb = mix(uAmbBas, uAmbHaut, n.y * 0.5 + 0.5);
  vec3 c = albedo * (amb + uSoleilCouleur * ndl * att);
  float k = caustiques(pos.xz + pos.y * 0.3, uTemps);
  c += albedo * k * caust * sous * exp(pos.y * 0.085) * sat(n.y * 1.3 + 0.15) * vec3(1.7, 1.3, 0.6);
  float f = 1.0 - sat(dot(n, V));
  c += rim * f * f * f * uAmbHaut;
  // Liseré chaud du côté du soleil couchant.
  float cote = sat(dot(n, Ls) * 0.6 + 0.4);
  c += rim * 1.6 * pow(f, 2.2) * cote * uSoleilCouleur * att * (albedo * 0.6 + 0.2);
  return c;
}
`;

// Le ciel du couchant, vu hors de l'eau : dégradé or-rose-mauve, gros soleil, nuages éclairés par dessous, îles à l'horizon,
// premières étoiles au zénith. La voûte l'affiche, la mer le reflète (fin = 0 : version allégée pour le reflet).
const CIEL = /* glsl */`
uniform vec3 uSoleilCiel;
vec3 ecran(vec3 c) { return pow(c, vec3(2.2)); }
float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float bruit2(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h21(i), h21(i + vec2(1.0, 0.0)), f.x), mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), f.x), f.y);
}
float fbm(vec2 p) {
  float a = 0.5, s = 0.0;
  for (int i = 0; i < 4; i++) { s += a * bruit2(p); p = p * 2.03 + 17.3; a *= 0.5; }
  return s;
}
// Hauteur des îles selon la direction du regard : de larges dos, découpés de petites crêtes.
float iles(float az, float graine, float haut) {
  float dos = bruit2(vec2(az * 2.3 + graine, graine * 0.7));
  float crete = bruit2(vec2(az * 15.0 + graine * 3.0, 1.7));
  return haut * smoothstep(0.48, 0.86, dos) * (0.62 + 0.38 * crete) * smoothstep(3.1, 2.5, abs(az));
}
vec3 cielDuSoir(vec3 dir, float fin) {
  float h = max(dir.y, 0.0);
  vec3 sun = normalize(uSoleilDir);
  float s = sat(dot(dir, sun));
  float cote = pow(sat(dot(normalize(dir.xz + 0.0001), normalize(sun.xz))), 3.0); // le côté du ciel où le soleil se couche
  vec3 c = mix(ecran(vec3(1.0, 0.66, 0.34)), ecran(vec3(1.0, 0.48, 0.42)), smoothstep(0.0, 0.10, h));
  c = mix(c, ecran(vec3(0.66, 0.42, 0.72)), smoothstep(0.06, 0.30, h));
  c = mix(c, ecran(vec3(0.24, 0.28, 0.62)), smoothstep(0.24, 0.62, h));
  c = mix(c, ecran(vec3(0.09, 0.12, 0.38)), smoothstep(0.55, 1.0, h));
  c += ecran(vec3(1.0, 0.62, 0.22)) * cote * (1.0 - smoothstep(0.0, 0.35, h)) * 0.55;
  c += uSoleilCiel * (pow(s, 5.0) * 0.22 + pow(s, 36.0) * 0.55);
  // Premières étoiles, tout en haut.
  vec2 e = dir.xz / (h + 0.25) * 46.0;
  if (fin > 0.5) c += vec3(0.9, 0.95, 1.0) * step(0.9965, h21(floor(e))) * smoothstep(0.45, 0.85, h) * (0.6 + 0.4 * sin(uTemps * 2.0 + e.x));
  // Nuages : une nappe vue en perspective, dorée du côté du soleil, mauve dans l'ombre.
  vec2 q = dir.xz / (h + 0.11) * 0.62 + vec2(uTemps * 0.006, 0.0);
  float n = fbm(q);
  float couv = smoothstep(0.47, 0.70, n) * smoothstep(0.012, 0.085, h);
  if (couv > 0.001) {
    float lum = 0.55;
    if (fin > 0.5) lum = sat(0.45 + (n - fbm(q + normalize(sun.xz) * 0.22)) * 4.5);
    vec3 nuage = mix(ecran(vec3(0.42, 0.25, 0.44)), ecran(vec3(1.0, 0.70, 0.42)), lum);
    nuage += uSoleilCiel * (pow(s, 3.0) * 0.45 + cote * 0.12) * lum;
    nuage = mix(nuage, c, 0.35 * (1.0 - smoothstep(0.02, 0.22, h))); // au loin, ils se fondent dans la brume
    c = mix(c, nuage, couv * mix(0.55, 0.92, fin));
  }
  // Le disque du soleil.
  c += uSoleilCiel * smoothstep(0.99905, 0.99935, s) * 3.2 * (1.0 - couv * 0.75) * fin;
  if (fin < 0.5) return c; // le reflet s'arrête là : ni disque net ni îles, que la houle brouillerait
  // Les îles : une chaîne lointaine dans la brume, des îlots sombres devant.
  float az = atan(dir.x, dir.z);
  float loin = iles(az, 3.0, 0.058), pres = iles(az, 11.0, 0.030);
  vec3 brumeIle = mix(ecran(vec3(0.62, 0.40, 0.56)), ecran(vec3(1.0, 0.62, 0.36)), cote * 0.7);
  c = mix(c, brumeIle, smoothstep(loin + 0.002, loin - 0.002, dir.y) * 0.80 * step(0.0005, loin));
  c = mix(c, ecran(vec3(0.20, 0.11, 0.24)) + uSoleilCiel * cote * 0.05, smoothstep(pres + 0.0015, pres - 0.0015, dir.y) * step(0.0005, pres));
  return c;
}
`;

const SURFACE_VS = /* glsl */`
#ifdef COULEUR
attribute vec4 couleur;
#endif
uniform float uBendAmp; uniform float uBendPhase; uniform float uSway;
#ifdef NAO
attribute vec3 repos; attribute vec3 normaleRepos; attribute float partie;
uniform float uYeux;
varying float vPartie; varying vec3 vForme;
#endif
varying vec3 vPos; varying vec4 vCol; varying vec2 vUv; varying vec3 vNor; varying vec3 vTeinte;
varying vec3 vObj; varying vec3 vNob;
${COMMUN}
void main() {
  vec3 p = position;
  vObj = position; vNob = normal;
  #ifdef NAO
    // La robe est peinte d'après la forme de départ du modèle ; la forme affichée, elle, est celle du personnage (voir js/nao.js).
    vObj = repos; vNob = normaleRepos; vPartie = partie; vForme = position;
    if (partie > 0.5 && uYeux < 0.5) p = vec3(0.0); // le fantôme n'a pas d'yeux
  #endif
  #ifdef ONDULE
    // Ondulation du corps : nulle au nez, maximale à la queue.
    float w = clamp((0.45 - p.z) / 1.5, 0.0, 1.0);
    p.y += uBendAmp * w * w * sin(uBendPhase + p.z * 2.4);
  #endif
  mat4 M = modelMatrix;
  #ifdef USE_INSTANCING
    M = modelMatrix * instanceMatrix;
  #endif
  vec4 ws = M * vec4(p, 1.0);
  vCol = vec4(1.0);
  #ifdef COULEUR
    vCol = couleur;
  #endif
  #ifdef SOUPLE
    float sway = uSway * vCol.a;
    float t = uTemps * 1.1;
    vec3 o = ws.xyz;
    ws.x += sin(t + o.x * 0.35 + o.z * 0.27 + o.y * 0.45) * sway;
    ws.z += cos(t * 0.8 + o.z * 0.31 - o.y * 0.35) * sway * 0.7;
  #endif
  vTeinte = vec3(1.0);
  #ifdef USE_INSTANCING_COLOR
    vTeinte = instanceColor;
  #endif
  vPos = ws.xyz;
  vUv = uv;
  vNor = mat3(M) * normal;
  gl_Position = projectionMatrix * viewMatrix * ws;
}`;

const SURFACE_FS = /* glsl */`
uniform sampler2D map; uniform vec3 uTeinte; uniform vec3 uEmission;
uniform float uCaust; uniform float uRim; uniform float uLisse; uniform float uOpacite; uniform float uTranslu;
uniform sampler2D uGrain; uniform float uGrainF;
uniform vec4 uYeuxPos;   // demi-écart, hauteur, avancée, rayon des yeux
uniform float uYeuxAxe;  // au repos, l'oeil regarde un peu vers l'extérieur
uniform vec3 uRegard;    // où regarde Nao : à sa gauche, vers le haut, et à quel point ses deux yeux fixent le même point
uniform vec3 uPaupiere;  // clignement (0 ouvert, 1 fermé), joie (la paupière du bas remonte), froncement
#ifdef NAO
varying float vPartie; varying vec3 vForme;
#endif
uniform vec3 uDos; uniform vec3 uDosFonce; uniform vec3 uVentre; uniform vec3 uFlamme; uniform vec3 uIris; uniform vec3 uIrisFonce;
uniform vec3 uRobeFx; // lueur de la flamme, motif (0 uni, 1 points lumineux, 2 rayures), brillance de la peau
varying vec3 vPos; varying vec4 vCol; varying vec2 vUv; varying vec3 vNor; varying vec3 vTeinte;
varying vec3 vObj; varying vec3 vNob;
${COMMUN}
#ifdef NAO
vec3 lin(vec3 c) { return pow(c, vec3(2.2)); }

// La robe de Nao, peinte dans le repère du modèle (nez en +Z, dos en +Y) d'après la planche 4 vues :
// un dos, un ventre clair, une flamme sur le flanc, un grand oeil. Les couleurs viennent du Garage (js/garage.js) ;
// la robe d'origine est pervenche, ventre lavande, flamme bleu ciel, oeil bleu.
// Renvoie la couleur ; « oeil » ressort à 1 sur l'oeil, pour le reflet ; « lueur » là où la robe éclaire d'elle-même.
float hasard(vec2 c) { return fract(sin(dot(c, vec2(12.9898, 78.233))) * 43758.5453); }
vec3 robeNao(vec3 p, vec3 n, out float oeil, out float lueur) {
  float d = (p.z - 0.25) / (p.z > 0.25 ? 0.72 : 1.35);
  float r = 0.28 * sqrt(sat(1.0 - d * d)) + 0.02;         // demi-épaisseur du corps à cet endroit
  float t = (p.y - 0.085) / r;                             // -1 sous le ventre, +1 sur le dos
  // Hors du volume du corps, on est sur une nageoire : pectorale (sur le côté), dorsale (au-dessus), caudale (derrière).
  float cote = abs(p.x) - r * sqrt(sat(1.2 - t * t));
  float corps = smoothstep(-1.10, -0.94, p.z) * (1.0 - smoothstep(0.015, 0.07, cote)) * (1.0 - smoothstep(1.15, 1.5, t));

  vec3 dos = lin(uDos), fonce = lin(uDosFonce);
  vec3 c = mix(dos, fonce, smoothstep(0.35, 1.0, n.y) * 0.55 * corps);
  // Les nageoires foncent vers la pointe.
  c = mix(c, fonce * 0.88, (1.0 - corps) * 0.55);
  // Rayures : des bandes sombres qui descendent du dos et s'effacent sur le flanc.
  if (uRobeFx.y > 1.5) {
    float bande = smoothstep(0.25, 0.75, sin(p.z * 15.0 + t * 1.6 + sin(p.z * 4.0) * 0.8)) * smoothstep(-0.05, 0.75, t) * corps;
    c = mix(c, fonce * 0.7, bande * 0.8);
  }

  // Ventre : la frontière ondule doucement et remonte sous la gorge.
  float ligne = -0.30 + 0.07 * sin(p.z * 3.4 + 0.5) + 0.22 * smoothstep(0.35, 0.85, p.z);
  float ventre = smoothstep(ligne + 0.13, ligne - 0.10, t + n.y * 0.22) * corps * smoothstep(0.55, 0.15, n.y);
  c = mix(c, lin(uVentre), ventre);

  // Flamme claire sur le flanc, effilée aux deux bouts.
  float u = (p.z + 0.78) / 1.0;
  float env = sat(u) * sat(1.0 - u);
  float larg = 0.34 * pow(env * 4.0, 0.8) * (0.55 + 0.45 * u);
  float milieu = 0.20 - 0.30 * u + 0.10 * sin(u * 5.2 + 0.4);
  float flamme = smoothstep(larg, larg * 0.45, abs(t - milieu)) * step(0.0, env) * corps * smoothstep(0.25, 0.55, abs(n.x));
  // Un creux sombre dans la flamme, comme sur la planche.
  float creux = smoothstep(0.10, 0.03, abs(t - milieu - 0.02 - 0.08 * sin(u * 7.0))) * smoothstep(0.30, 0.5, u) * smoothstep(0.85, 0.6, u);
  c = mix(c, lin(uFlamme), flamme * (1.0 - ventre) * 0.92);
  c = mix(c, dos, creux * flamme * (1.0 - ventre) * 0.75);
  lueur = flamme * (1.0 - ventre) * (1.0 - creux * 0.75);
  // Points lumineux : des grains de lumière semés sur le dos, comme chez les bêtes des grands fonds.
  if (uRobeFx.y > 0.5 && uRobeFx.y < 1.5) {
    vec2 g = vec2(p.z * 11.0, t * 3.2 + sign(p.x) * 7.0);
    vec2 cellule = floor(g), dans = fract(g) - 0.5;
    float h = hasard(cellule);
    float point = smoothstep(0.26, 0.10, length(dans + (vec2(hasard(cellule + 3.1), hasard(cellule + 7.7)) - 0.5) * 0.4)) * step(0.45, h);
    point *= corps * (1.0 - ventre) * (1.0 - flamme) * smoothstep(-0.2, 0.3, t);
    c = mix(c, lin(uFlamme), point * 0.8);
    lueur = max(lueur, point * (0.6 + 0.4 * sin(uTemps * 2.2 + h * 40.0)));
  }

  oeil = 0.0;
  return c;
}

// Le tour des yeux et les joues, posés sur la peau d'après la forme du personnage.
vec3 visageNao(vec3 c, vec3 f) {
  float s = f.x < 0.0 ? -1.0 : 1.0;
  float dO = length(f - vec3(s * uYeuxPos.x, uYeuxPos.y, uYeuxPos.z)) / uYeuxPos.w;
  c = mix(c, lin(uDosFonce) * 0.42, smoothstep(1.20, 1.03, dO) * 0.8);          // trait sombre au ras de l'oeil
  float joue = length((f - vec3(s * 0.300, 0.020, 0.560)) * vec3(0.8, 1.35, 1.0));
  c = mix(c, lin(vec3(1.0, 0.52, 0.60)), smoothstep(0.125, 0.02, joue) * 0.42);  // joue rosée
  return c;
}

// Un oeil : une boule blanche, un grand iris, une pupille, deux reflets, et deux paupières qui peuvent se fermer.
vec3 oeilNao(vec3 p, out float oeil) {
  float s = p.x < 0.0 ? -1.0 : 1.0;
  vec3 d = normalize(p - vec3(s * uYeuxPos.x, uYeuxPos.y, uYeuxPos.z));
  vec3 axe = normalize(vec3(s * uYeuxAxe, 0.05, 1.0));
  vec3 droite = normalize(cross(vec3(0.0, 1.0, 0.0), axe));
  vec3 haut = cross(axe, droite);
  vec3 l = vec3(dot(d, droite), dot(d, haut), dot(d, axe));   // le point, vu depuis l'oeil
  // La direction du regard. Quand il fixe quelque chose, chaque oeil rattrape son écart naturel vers l'extérieur.
  vec3 g = normalize(vec3(uRegard.x - s * uYeuxAxe * uRegard.z * 0.8, uRegard.y - 0.05 * uRegard.z, 1.0));
  float a = acos(clamp(dot(l, g), -1.0, 1.0));
  vec2 ir = l.xy - g.xy;

  vec3 c = lin(vec3(0.97, 0.98, 1.0)) * (0.84 + 0.16 * smoothstep(-0.6, 0.5, l.y));
  c *= 1.0 - 0.30 * smoothstep(0.80, 1.35, acos(clamp(l.z, -1.0, 1.0)));     // le blanc s'ombre vers l'orbite
  vec3 iris = mix(lin(uIris) * 1.35, lin(uIrisFonce), smoothstep(-0.30, 0.34, ir.y));  // clair en bas, sombre en haut
  iris = mix(iris, lin(uIrisFonce) * 0.45, smoothstep(0.50, 0.66, a));       // anneau sombre au bord de l'iris
  c = mix(c, iris, smoothstep(0.68, 0.64, a));
  c = mix(c, lin(vec3(0.015, 0.03, 0.10)), smoothstep(0.37, 0.32, a));       // pupille
  c += vec3(1.0) * 1.6 * smoothstep(0.17, 0.12, length(ir - vec2(-0.22, 0.24)));
  c += vec3(1.0) * 1.0 * smoothstep(0.08, 0.05, length(ir - vec2(0.24, -0.22)));

  // Paupières : celle du haut descend (clignement, froncement), celle du bas remonte en arc (joie).
  float phi = atan(l.y, l.z);
  float cote = l.x * s;                                       // négatif vers le nez
  float rire = 0.26 - 0.9 * l.x * l.x;                         // la ligne en arc des yeux fermés de joie
  float ph = 1.05 - 0.30 * l.x * l.x + uPaupiere.z * (1.4 * clamp(cote, -0.6, 0.3) - 0.30);
  ph = mix(ph, rire, smoothstep(0.45, 1.0, uPaupiere.y));
  ph = mix(ph, -0.42, uPaupiere.x);
  float pb = max(mix(-1.30, -0.40, uPaupiere.x), mix(-1.30, 0.26, uPaupiere.y) - 0.9 * l.x * l.x);
  float dessus = smoothstep(ph - 0.015, ph + 0.015, phi), dessous = smoothstep(pb + 0.015, pb - 0.015, phi);
  float couvert = max(dessus, dessous);
  c *= 1.0 - 0.32 * smoothstep(ph - 0.40, ph, phi);            // l'ombre de la paupière sur l'oeil
  vec3 peau = mix(lin(uDos), lin(uDosFonce), 0.30);
  float trait = max(smoothstep(ph + 0.11, ph, phi) * dessus, smoothstep(pb - 0.07, pb, phi) * dessous * 0.6);
  c = mix(c, mix(peau, lin(uDosFonce) * 0.38, trait), couvert);
  oeil = 1.0 - couvert;
  return c;
}
#endif
void main() {
  vec3 V = normalize(cameraPosition - vPos);
  vec3 nPlat = normalize(cross(dFdx(vPos), dFdy(vPos)));
  if (dot(nPlat, V) < 0.0) nPlat = -nPlat;
  vec3 n = nPlat;
  #ifdef LISSE
    vec3 ns = normalize(vNor);
    if (dot(ns, nPlat) < 0.0) ns = -ns;
    n = normalize(mix(nPlat, ns, uLisse));
  #endif
  vec3 albedo = uTeinte * vTeinte;
  #ifdef COULEUR
    albedo *= pow(max(vCol.rgb, vec3(0.0001)), vec3(2.2));
  #endif
  #ifdef TEXTURE
    albedo *= texture2D(map, vUv).rgb;
  #endif
  float oeil = 0.0, lueur = 0.0;
  #ifdef NAO
    if (vPartie > 0.5) albedo *= oeilNao(vObj, oeil);
    else albedo *= visageNao(robeNao(vObj, normalize(vNob), oeil, lueur), vForme);
  #endif
  #ifdef GRAIN
    // Grain des matières : de larges touches de pinceau, un grain fin, quelques pores sombres.
    vec2 gq = vPos.xz + vPos.y * vec2(0.37, 0.29);
    vec3 g1 = texture2D(uGrain, gq * 0.13).rgb;
    vec3 g2 = texture2D(uGrain, gq * 0.95).rgb;
    float touche = smoothstep(0.36, 0.64, g1.r) - 0.5;
    albedo *= 1.0 + uGrainF * (touche * 0.34 + (g2.g - 0.5) * 0.34);
    albedo = mix(albedo, albedo * vec3(1.14, 1.0, 0.80), touche * uGrainF * 0.5);
    albedo *= 1.0 - uGrainF * 0.45 * smoothstep(0.50, 0.80, g2.b);
  #endif
  #ifdef FOND
    // Rides du sable : de fines vagues sombres, seulement là où le fond est sableux.
    float rides = sin(vPos.x * 5.2 + sin(vPos.z * 1.3) * 1.9 + vPos.z * 1.2) * 0.5 + 0.5;
    albedo *= 1.0 - vCol.a * 0.13 * smoothstep(0.25, 0.95, rides);
  #endif
  vec3 c = eclairer(albedo, n, vPos, V, uCaust, uRim) + uEmission;
  #ifdef NAO
    // Peau mouillée : un reflet net du côté de la lumière, plus vif sur l'oeil.
    vec3 Lb = normalize(vec3(uSoleilDir.x * 0.8, 0.8, uSoleilDir.z * 0.8));
    float ref = pow(sat(dot(n, normalize(Lb + V))), mix(46.0, 120.0, oeil));
    c += uSoleilCouleur * ref * mix(0.30 + uRobeFx.z, 0.9, oeil) * uOpacite;
    c += lin(uFlamme) * lueur * uRobeFx.x * uOpacite; // la robe qui éclaire d'elle-même
  #endif
  #ifdef SOUPLE
    // Les lames laissent passer la lumière : elles s'allument à contre-jour.
    vec3 Lt = normalize(vec3(uSoleilDir.x * 0.8, 0.8, uSoleilDir.z * 0.8));
    c += albedo * uTranslu * (0.3 + 0.7 * sat(-dot(V, Lt))) * uSoleilCouleur * exp(vPos.y * 0.04);
  #endif
  c = brume(c, vPos);
  gl_FragColor = vec4(etalonner(c), uOpacite);
  #include <colorspace_fragment>
}`;

function surface(o = {}) {
  const defines = {};
  if (o.texture) defines.TEXTURE = 1;
  if (o.couleur) defines.COULEUR = 1;
  if (o.lisse) defines.LISSE = 1;
  if (o.ondule) defines.ONDULE = 1;
  if (o.souple) defines.SOUPLE = 1;
  if (o.fond) defines.FOND = 1;
  if (o.nao) defines.NAO = 1;
  if (o.grain) defines.GRAIN = 1;
  return new THREE.ShaderMaterial({
    defines,
    uniforms: {
      ...U,
      map: { value: o.texture || null },
      uTeinte: { value: o.teinte || brute(1, 1, 1) },
      uEmission: { value: o.emission || brute(0, 0, 0) },
      uCaust: { value: o.caust ?? 0.35 },
      uRim: { value: o.rim ?? 0.3 },
      uLisse: { value: o.lisse ?? 0 },
      uOpacite: { value: o.opacite ?? 1 },
      uTranslu: { value: o.translu ?? 0 },
      uGrainF: { value: o.grain ?? 0 },
      uYeuxPos: { value: new THREE.Vector4(YEUX.ecart, YEUX.hauteur, YEUX.avancee, YEUX.rayon) },
      uYeuxAxe: { value: YEUX.dehors },
      uYeux: { value: o.sansYeux ? 0 : 1 },
      uRegard: { value: new THREE.Vector3(0, 0, 0) },
      uPaupiere: { value: new THREE.Vector3(0, 0, 0) },
      // Robe d'origine ; le Garage peut la changer (voir habiller).
      uDos: { value: new THREE.Vector3(0.36, 0.42, 0.78) }, uDosFonce: { value: new THREE.Vector3(0.25, 0.30, 0.66) }, uVentre: { value: new THREE.Vector3(0.84, 0.86, 0.97) },
      uFlamme: { value: new THREE.Vector3(0.66, 0.86, 1.0) }, uIris: { value: new THREE.Vector3(0.10, 0.62, 0.92) }, uIrisFonce: { value: new THREE.Vector3(0.03, 0.22, 0.55) },
      uRobeFx: { value: new THREE.Vector3(0, 0, 0) },
      uBendAmp: { value: 0 }, uBendPhase: { value: 0 },
      uSway: { value: o.souple || 0 },
    },
    vertexShader: SURFACE_VS, fragmentShader: SURFACE_FS,
    side: o.double ? THREE.DoubleSide : THREE.FrontSide,
    transparent: (o.opacite ?? 1) < 1, depthWrite: (o.opacite ?? 1) >= 1,
  });
}

const ADDITIF_VS = /* glsl */`
attribute float aPhase;
varying vec2 vUv; varying float vPhase; varying vec3 vPos;
void main() {
  vUv = uv; vPhase = aPhase;
  vec4 ws = modelMatrix * vec4(position, 1.0);
  vPos = ws.xyz;
  gl_Position = projectionMatrix * viewMatrix * ws;
}`;
const ADDITIF_FS = /* glsl */`
uniform sampler2D map; uniform vec3 uCouleur; uniform vec2 uDefile; uniform float uScint;
varying vec2 vUv; varying float vPhase; varying vec3 vPos;
${COMMUN}
void main() {
  vec4 t = texture2D(map, vUv + uDefile * uTemps);
  float fl = 1.0 - uScint * (0.5 + 0.5 * sin(uTemps * 1.3 + vPhase * 6.283));
  gl_FragColor = vec4(uCouleur * t.rgb * t.a * visibilite(vPos) * fl, 1.0);
  #include <colorspace_fragment>
}`;

function additif(texture, couleur, o = {}) {
  return new THREE.ShaderMaterial({
    uniforms: { ...U, map: { value: texture }, uCouleur: { value: couleur }, uDefile: { value: new THREE.Vector2(o.defile || 0, 0) }, uScint: { value: o.scint || 0 } },
    vertexShader: ADDITIF_VS, fragmentShader: ADDITIF_FS,
    blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, side: THREE.DoubleSide,
  });
}

function toile(w, h, dessin) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  dessin(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.NoColorSpace;
  return t;
}

/** Image de bruit 128 × 128 qui se répète sans couture. Rouge : grandes taches ; vert : grain fin ; bleu : pores épars. */
function imageGrain() {
  const N = 128;
  let s = 91;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const grille = (p) => { const g = new Float32Array(p * p); for (let i = 0; i < g.length; i++) g[i] = rnd(); return { g, p }; };
  const lire = ({ g, p }, x, y) => {
    const fx = x * p / N, fy = y * p / N, ix = Math.floor(fx), iy = Math.floor(fy);
    let tx = fx - ix, ty = fy - iy;
    tx = tx * tx * (3 - 2 * tx); ty = ty * ty * (3 - 2 * ty);
    const a = g[(iy % p) * p + ix % p], b = g[(iy % p) * p + (ix + 1) % p], c = g[((iy + 1) % p) * p + ix % p], d = g[((iy + 1) % p) * p + (ix + 1) % p];
    return a + (b - a) * tx + (c - a) * ty + (a - b - c + d) * tx * ty;
  };
  const g4 = grille(4), g8 = grille(8), g16 = grille(16), g32 = grille(32), g64 = grille(64), pores = grille(64);
  const tex = toile(N, N, (ctx) => {
    const img = ctx.createImageData(N, N);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const large = lire(g4, x, y) * 0.5 + lire(g8, x, y) * 0.3 + lire(g16, x, y) * 0.2;
      const fin = lire(g16, x, y) * 0.3 + lire(g32, x, y) * 0.4 + lire(g64, x, y) * 0.3;
      const i = (y * N + x) * 4;
      img.data[i] = clamp01((large - 0.5) * 2.2 + 0.5) * 255;
      img.data[i + 1] = clamp01((fin - 0.5) * 2.4 + 0.5) * 255;
      img.data[i + 2] = Math.pow(lire(pores, x, y), 5) * 255;
      img.data[i + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
  });
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function geometrie(tab) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(tab.positions, 3));
  g.setAttribute('couleur', new THREE.BufferAttribute(tab.couleurs, 4, true));
  if (tab.normales) g.setAttribute('normal', new THREE.BufferAttribute(tab.normales, 3));
  if (tab.indices) g.setIndex(new THREE.BufferAttribute(tab.indices, 1));
  g.computeBoundingSphere();
  return g;
}

const _x = new THREE.Vector3(), _y = new THREE.Vector3(), _z = new THREE.Vector3(), _haut = new THREE.Vector3(0, 1, 0);

/** Place un objet dont le nez est en +Z : cap, pente et roulis en degrés. */
const _nao = new THREE.Vector3();

export function poser(obj, x, y, z, yaw, pitch, roll) {
  const cy = Math.cos(yaw * DEG), sy = Math.sin(yaw * DEG), cp = Math.cos(pitch * DEG), sp = Math.sin(pitch * DEG);
  _z.set(-sy * cp, sp, cy * cp);
  _x.crossVectors(_haut, _z).normalize();
  _y.crossVectors(_z, _x);
  const cr = Math.cos(roll * DEG), sr = Math.sin(roll * DEG);
  const xx = _x.x * cr - _y.x * sr, xy = _x.y * cr - _y.y * sr, xz = _x.z * cr - _y.z * sr;
  const yx = _y.x * cr + _x.x * sr, yy = _y.y * cr + _x.y * sr, yz = _y.z * cr + _x.z * sr;
  obj.matrix.set(xx, yx, _z.x, x, xy, yy, _z.y, y, xz, yz, _z.z, z, 0, 0, 0, 1);
  obj.matrixWorldNeedsUpdate = true;
}

export class Rendu {
  constructor(canvas, piste) {
    this.piste = piste;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: dpr < 2, powerPreference: 'high-performance', alpha: false });
    this.pixelRatio = dpr;
    this.renderer.setPixelRatio(dpr);
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(62, 1, 0.2, 800);
    this.temps = 0;
    this.particules = null;
    this._sousEau = true;
    this.renderer.info.autoReset = false; // le halo ajoute des passes : on compte l'image entière
    U.uGrain.value = imageGrain();
    this.construireMonde();
    this.construireHalo();
    this.redimensionner();
  }

  // ------------------------------------------------------------------ monde
  construireMonde() {
    const scene = this.scene;

    // Ciel du soir, ou masse d'eau quand la caméra est sous la surface.
    const ciel = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 12), new THREE.ShaderMaterial({
      uniforms: { ...U, uHaut: { value: peinte(0.28, 0.36, 0.78) }, uHorizon: { value: peinte(1.0, 0.60, 0.36) }, uBas: { value: peinte(0.10, 0.45, 0.55) }, uSoleilCiel: { value: peinte(1.0, 0.88, 0.60) } },
      vertexShader: /* glsl */`
        varying vec3 vDir;
        void main() { vDir = position; gl_Position = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0); }`,
      fragmentShader: /* glsl */`
        uniform vec3 uBas;
        varying vec3 vDir;
        ${COMMUN}
        ${CIEL}
        void main() {
          vec3 dir = normalize(vDir);
          vec3 c;
          if (cameraPosition.y < 0.0) c = couleurEau(dir);
          else {
            c = cielDuSoir(dir, 1.0);
            c = mix(c, uBas, sat(-dir.y * 8.0));
          }
          gl_FragColor = vec4(etalonner(c), 1.0);
          #include <colorspace_fragment>
        }`,
      side: THREE.BackSide, depthTest: false, depthWrite: false,
    }));
    ciel.frustumCulled = false;
    ciel.renderOrder = -100;
    scene.add(ciel);

    // Décor fabriqué par le code
    const decor = construireDecor(this.piste);
    this.triangles = decor.triangles;
    const matFond = surface({ couleur: true, caust: 1.05, rim: 0, lisse: 1, fond: true, grain: 0.55 });
    const matSolide = surface({ couleur: true, caust: 0.4, rim: 0.4 });
    const matSouple = surface({ couleur: true, caust: 0.3, rim: 0.4, souple: 0.22, double: true });
    const matLisse = surface({ couleur: true, caust: 0.55, rim: 0.4, lisse: 1, grain: 1 });
    const matLames = surface({ couleur: true, caust: 0.35, rim: 0.3, lisse: 1, souple: 0.6, translu: 0.3, double: true, grain: 0.45 });
    const matArche = surface({ couleur: true, caust: 0.5, rim: 0.3, lisse: 1, double: true, grain: 1 });
    decor.dalles.forEach((d) => scene.add(new THREE.Mesh(geometrie(d), matFond)));
    scene.add(new THREE.Mesh(geometrie(decor.arches), matArche));
    // Le décor est rangé par portions de circuit : on n'affiche que celles qui sont à portée de vue.
    this.secteurs = decor.secteurs.map((s) => {
      const groupe = new THREE.Group();
      const ajouter = (tab, mat) => { if (tab.positions.length) groupe.add(new THREE.Mesh(geometrie(tab), mat)); };
      ajouter(s.solide, matSolide); ajouter(s.souple, matSouple); ajouter(s.lisse, matLisse); ajouter(s.lames, matLames);
      scene.add(groupe);
      const boule = new THREE.Box3().setFromObject(groupe).getBoundingSphere(new THREE.Sphere());
      return { groupe, centre: boule.center, rayon: boule.radius };
    });

    // Surface de l'eau
    const eau = new THREE.Mesh(new THREE.PlaneGeometry(1600, 1600).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
      uniforms: { ...U, uPeuProfond: { value: peinte(0.10, 0.62, 0.72) }, uCielHorizon: { value: peinte(1.0, 0.62, 0.40) }, uCielHaut: { value: peinte(0.30, 0.38, 0.78) }, uSoleilCiel: { value: peinte(1.0, 0.85, 0.60) } },
      vertexShader: /* glsl */`
        varying vec3 vPos;
        void main() { vec4 ws = modelMatrix * vec4(position, 1.0); vPos = ws.xyz; gl_Position = projectionMatrix * viewMatrix * ws; }`,
      fragmentShader: /* glsl */`
        uniform vec3 uPeuProfond; uniform vec3 uCielHorizon; uniform vec3 uCielHaut;
        varying vec3 vPos;
        ${COMMUN}
        ${CIEL}
        void main() {
          vec3 toCam = cameraPosition - vPos;
          vec3 V = toCam / max(length(toCam), 0.0001);
          float ride = caustiques(vPos.xz * 1.6, uTemps * 1.3);
          vec3 sun = normalize(uSoleilDir);
          vec3 c; float a;
          if (cameraPosition.y < 0.0) {
            // Vue du dessous : une fenêtre ronde sur le ciel, le reste reflète l'eau.
            float up = sat(-V.y);
            float fenetre = smoothstep(0.52, 0.80, up + (ride - 0.3) * 0.06);
            vec3 refr = normalize(vec3(-V.x, -V.y * 1.6, -V.z));
            float s = sat(dot(refr, sun));
            vec3 sky = mix(uCielHorizon, uCielHaut, sat(up * 1.2 - 0.3));
            sky += uSoleilCiel * (pow(s, 24.0) * 3.0 + pow(s, 4.0) * 0.5);
            vec3 miroir = mix(uEauProfonde, uEauClaire, 0.45) * 0.9;
            c = mix(miroir, sky, fenetre);
            c += ride * (0.06 + 0.38 * fenetre) * vec3(0.75, 1.0, 1.0);
            a = 1.0;
          } else {
            // Vue du dessus : la houle penche la surface, qui reflète le ciel du soir ; le soleil y trace un chemin de paillettes.
            vec2 q = vPos.xz;
            float t = uTemps, d = length(toCam);
            vec2 g = vec2(1.0, 0.35) * cos(dot(q, vec2(0.55, 0.19)) + t * 1.1) * 0.10
                   + vec2(-0.4, 1.0) * cos(dot(q, vec2(-0.31, 0.78)) + t * 1.4) * 0.08
                   + vec2(0.8, -0.9) * cos(dot(q, vec2(1.7, -1.9)) + t * 2.3) * 0.05
                   + vec2(ride - 0.3) * 0.10 * exp(-d * 0.06);
            g *= 0.15 + 0.85 * exp(-d * 0.022); // au loin la mer se lisse : pas de fourmillement à l'horizon
            vec3 n = normalize(vec3(-g.x, 1.0, -g.y));
            vec3 refl = reflect(-V, n);
            refl.y = abs(refl.y);
            float fresnel = 0.05 + 0.95 * pow(1.0 - sat(dot(V, n)), 4.0);
            vec3 masse = mix(uPeuProfond, uEauProfonde, 0.25);
            c = mix(masse, cielDuSoir(refl, 0.0), fresnel);
            float s = sat(dot(refl, sun));
            c += uSoleilCiel * (pow(s, 220.0) * 5.0 + pow(s, 26.0) * 0.30) * (0.55 + ride * 1.4 * exp(-d * 0.03));
            c += ride * 0.10 * vec3(0.7, 1.0, 1.0) * (1.0 - fresnel);
            a = mix(0.78, 0.98, fresnel);
          }
          c = brume(c, vPos);
          gl_FragColor = vec4(etalonner(c), a);
          #include <colorspace_fragment>
        }`,
      side: THREE.DoubleSide,
    }));
    eau.renderOrder = 5;
    this.eau = eau;
    scene.add(eau);

    this.construireLumieres();
    this.construireAnneaux();
    this.construireFleches();
    this.construireCourant();
    this.construirePlancton();
    this.construireFilets();
    this.construireParticules();
    // Veines de courant, perles et lucioles (js/elans.js) : elles puisent dans la réserve de particules.
    this.elans = new Elans(THREE, scene, U, COMMUN, this.piste, (...a) => this.emettre(...a));

    // Ombre de Nao sur le fond : aide à juger la hauteur de nage.
    const ombreTex = toile(64, 64, (g) => {
      const d = g.createRadialGradient(32, 32, 2, 32, 32, 31);
      d.addColorStop(0, 'rgba(0,10,30,0.55)'); d.addColorStop(1, 'rgba(0,10,30,0)');
      g.fillStyle = d; g.fillRect(0, 0, 64, 64);
    });
    this.ombre = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: ombreTex, transparent: true, depthWrite: false }));
    this.ombre.renderOrder = 1;
    scene.add(this.ombre);
  }

  /** Rayons de lumière qui descendent de la surface. */
  construireLumieres() {
    const tex = toile(64, 128, (g, w, h) => {
      const img = g.createImageData(w, h);
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const u = x / (w - 1) * 2 - 1, v = y / (h - 1);
        const a = Math.pow(Math.max(0, 1 - u * u), 2) * Math.pow(1 - v, 1.4) * Math.min(1, v * 12);
        const i = (y * w + x) * 4;
        img.data[i] = img.data[i + 1] = img.data[i + 2] = 255; img.data[i + 3] = a * 255;
      }
      g.putImageData(img, 0, 0);
    });
    const pos = [], uv = [], ph = [];
    let s = 5;
    const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    const n = 44;
    for (let i = 0; i < n; i++) {
      const p = this.piste.pointA((i + rnd()) * this.piste.longueur / n);
      const tx = p.x + (rnd() - 0.5) * 16, tz = p.z + (rnd() - 0.5) * 16;
      const prof = 13, penche = 0.42;
      const bx = tx - SOLEIL.x * prof * penche, bz = tz - SOLEIL.z * prof * penche;
      const a = rnd() * Math.PI, l = 1.2 + rnd() * 2.4;
      const wx = Math.cos(a) * l, wz = Math.sin(a) * l;
      const phase = rnd();
      const A = [tx - wx, 0, tz - wz], B = [tx + wx, 0, tz + wz], C = [bx + wx * 1.6, -prof, bz + wz * 1.6], D = [bx - wx * 1.6, -prof, bz - wz * 1.6];
      pos.push(...A, ...B, ...C, ...A, ...C, ...D);
      uv.push(0, 1, 1, 1, 1, 0, 0, 1, 1, 0, 0, 0);
      ph.push(phase, phase, phase, phase, phase, phase);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setAttribute('aPhase', new THREE.Float32BufferAttribute(ph, 1));
    const m = new THREE.Mesh(g, additif(tex, peinte(1, 0.97, 0.78).multiplyScalar(0.11), { scint: 0.5 }));
    m.renderOrder = 10;
    this.rayons = m;
    this.scene.add(m);
  }

  /** Anneaux de course : un boudin de verre irisé, comme une grande bulle, cerclé de petites bulles qui montent. */
  construireAnneaux() {
    const haut = new THREE.Vector3(0, 1, 0);
    this.anneaux = listeAnneaux(this.piste).map((a) => {
      const or = a.depart;
      const mat = new THREE.ShaderMaterial({
        uniforms: { ...U, uVif: { value: 1 }, uBase: { value: or ? peinte(1, 0.84, 0.42) : peinte(0.55, 0.95, 1) } },
        vertexShader: /* glsl */`
          varying vec3 vPos; varying vec3 vNor; varying vec2 vUv;
          void main() {
            vec4 ws = modelMatrix * vec4(position, 1.0);
            vPos = ws.xyz; vNor = mat3(modelMatrix) * normal; vUv = uv;
            gl_Position = projectionMatrix * viewMatrix * ws;
          }`,
        fragmentShader: /* glsl */`
          uniform float uVif; uniform vec3 uBase;
          varying vec3 vPos; varying vec3 vNor; varying vec2 vUv;
          ${COMMUN}
          void main() {
            vec3 V = normalize(cameraPosition - vPos);
            float f = 1.0 - abs(dot(normalize(vNor), V));
            vec3 arc = 0.5 + 0.5 * cos(6.2831 * (vUv.x * 2.0 + f * 0.9 + uTemps * 0.12 + vec3(0.0, 0.33, 0.67)));
            vec3 c = mix(uBase, arc, 0.42) * (0.3 + 0.9 * f * f) + vec3(1.0) * pow(f, 5.0) * 0.45;
            gl_FragColor = vec4(etalonner(brume(c * uVif, vPos)), 1.0);
            #include <colorspace_fragment>
          }`,
      });
      const anneau = new THREE.Mesh(new THREE.TorusGeometry(a.rayon, or ? 0.3 : 0.23, 12, or ? 56 : 44), mat);
      const halo = new THREE.Mesh(new THREE.TorusGeometry(a.rayon, or ? 0.56 : 0.46, 6, 32), new THREE.MeshBasicMaterial({
        color: or ? peinte(1, 0.8, 0.3) : peinte(0.3, 0.9, 1), transparent: true, opacity: 0.1, blending: THREE.AdditiveBlending, depthWrite: false,
      }));
      halo.renderOrder = 11;
      const groupe = new THREE.Group();
      groupe.add(anneau, halo);
      groupe.position.set(a.p.x, a.p.y, a.p.z);
      groupe.lookAt(a.p.x + a.t.x, a.p.y + a.t.y, a.p.z + a.t.z);
      this.scene.add(groupe);
      // Deux directions dans le plan de l'anneau, pour y semer des bulles.
      const t = new THREE.Vector3(a.t.x, a.t.y, a.t.z).normalize();
      const u = new THREE.Vector3().crossVectors(t, haut).normalize(), v = new THREE.Vector3().crossVectors(u, t);
      return { ...a, groupe, mat, halo, pulse: 0, u, v, bulles: 0 };
    });
  }

  /** Flèches lumineuses : courant porteur (bleu) et raccourci (rouge). */
  construireFleches() {
    const tex = toile(128, 64, (g, w, h) => {
      g.clearRect(0, 0, w, h);
      g.strokeStyle = '#fff'; g.lineWidth = 11; g.lineCap = 'round'; g.lineJoin = 'round';
      for (let i = 0; i < 2; i++) {
        const x = 18 + i * 64;
        g.beginPath(); g.moveTo(x, 10); g.lineTo(x + 26, h / 2); g.lineTo(x, h - 10); g.stroke();
      }
    });
    tex.wrapS = THREE.RepeatWrapping;
    const lot = (couleur) => ({ pos: [], uv: [], ph: [], mat: additif(tex, couleur, { defile: -0.9 }) });
    const bleu = lot(peinte(0.3, 1, 1).multiplyScalar(1.3)), rouge = lot(peinte(1, 0.3, 0.2).multiplyScalar(1.5));
    // Un panneau : centre, vecteur « sens de la flèche » (longueur comprise), vecteur « hauteur ».
    const panneau = (l, c, d, h, rep) => {
      const A = [c[0] - d[0] / 2 - h[0] / 2, c[1] - d[1] / 2 - h[1] / 2, c[2] - d[2] / 2 - h[2] / 2];
      const B = [A[0] + d[0], A[1] + d[1], A[2] + d[2]];
      const C = [B[0] + h[0], B[1] + h[1], B[2] + h[2]];
      const D = [A[0] + h[0], A[1] + h[1], A[2] + h[2]];
      l.pos.push(...A, ...B, ...C, ...A, ...C, ...D);
      l.uv.push(0, 0, rep, 0, rep, 1, 0, 0, rep, 1, 0, 1);
      l.ph.push(0, 0, 0, 0, 0, 0);
    };
    // Courant : il coule vers l'est (x négatif) le long de la ligne nord.
    panneau(bleu, [28, -6.8, R + 6.2], [-3.2, 0, 0], [0, 1.1, 0], 1.5);
    panneau(bleu, [28, -6.8, R - 6.2], [-3.2, 0, 0], [0, 1.1, 0], 1.5);
    for (const x of [14, 2, -10]) panneau(bleu, [x, hauteur(x, R) + 0.25, R], [-9, 0, 0], [0, 0, 1.7], 4);
    // Raccourci : il se prend vers le sud.
    panneau(rouge, [RACCOURCI_X + 3.4, -5.4, 12.5], [0, 0, -2.6], [0, 0.9, 0], 1.5);
    panneau(rouge, [RACCOURCI_X - 3.4, -5.4, 12.5], [0, 0, -2.6], [0, 0.9, 0], 1.5);
    panneau(rouge, [RACCOURCI_X, hauteur(RACCOURCI_X, 2) + 0.25, 2], [0, 0, -7], [1.3, 0, 0], 3.5);
    for (const l of [bleu, rouge]) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(l.pos, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(l.uv, 2));
      g.setAttribute('aPhase', new THREE.Float32BufferAttribute(l.ph, 1));
      const m = new THREE.Mesh(g, l.mat);
      m.renderOrder = 12;
      this.scene.add(m);
    }
  }

  /** Filets d'eau qui montrent le courant porteur. */
  construireCourant() {
    const c = COURANT, n = 90;
    const ancre = [], pos = [];
    let s = 11;
    const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < n; i++) {
      const a = [c.x0 + rnd() * (c.x1 - c.x0), c.y0 + 0.4 + rnd() * (c.y1 - c.y0 - 0.8), c.z0 + 0.4 + rnd() * (c.z1 - c.z0 - 0.8)];
      const l = 1.6 + rnd() * 1.6, w = 0.035 + rnd() * 0.03;
      for (const [dy, dz] of [[w, 0], [0, w]]) {
        const q = [[0, -dy, -dz], [l, -dy, -dz], [l, dy, dz], [0, -dy, -dz], [l, dy, dz], [0, dy, dz]];
        for (const v of q) { pos.push(...v); ancre.push(...a); }
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('aAncre', new THREE.Float32BufferAttribute(ancre, 3));
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: { ...U, uX: { value: new THREE.Vector2(c.x0, c.x1) } },
      vertexShader: /* glsl */`
        attribute vec3 aAncre; uniform vec2 uX; varying float vA; varying vec3 vPos;
        ${COMMUN}
        void main() {
          float larg = uX.y - uX.x;
          float x = uX.y - mod(uX.y - aAncre.x + uTemps * (9.0 + fract(aAncre.z * 7.3) * 4.0), larg);
          vec3 p = vec3(x, aAncre.y, aAncre.z) + position;
          vA = smoothstep(uX.x, uX.x + 5.0, x) * smoothstep(uX.y, uX.y - 5.0, x) * (0.4 + position.x * 0.3);
          vPos = p;
          gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
        }`,
      fragmentShader: /* glsl */`
        varying float vA; varying vec3 vPos;
        ${COMMUN}
        void main() {
          gl_FragColor = vec4(vec3(0.16, 1.0, 1.3) * vA * 0.6 * visibilite(vPos), 1.0);
          #include <colorspace_fragment>
        }`,
      blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    }));
    m.frustumCulled = false;
    m.renderOrder = 12;
    this.scene.add(m);
  }

  /** Traits de vitesse : de fins rubans d'eau autour de la caméra, qui s'étirent le long de la route quand Nao file. */
  construireFilets() {
    const n = 260, pos = new Float32Array(n * 12), bout = new Float32Array(n * 4), cote = new Float32Array(n * 4), idx = [];
    let s = 11;
    const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < n; i++) {
      const x = rnd() * 20, y = rnd() * 10, z = rnd() * 20;
      for (let k = 0; k < 4; k++) { pos.set([x, y, z], i * 12 + k * 3); bout[i * 4 + k] = k >> 1; cote[i * 4 + k] = k % 2 ? 1 : -1; }
      idx.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 1, i * 4 + 3, i * 4 + 2);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('bout', new THREE.BufferAttribute(bout, 1));
    g.setAttribute('cote', new THREE.BufferAttribute(cote, 1));
    g.setIndex(idx);
    this.filets = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: { uElan: { value: new THREE.Vector3() }, uForce: { value: 0 } },
      vertexShader: /* glsl */`
        attribute float bout; attribute float cote; uniform vec3 uElan; uniform float uForce; varying float vA;
        void main() {
          vec3 boite = vec3(20.0, 10.0, 20.0);
          vec3 p = mod(position - cameraPosition + boite * 0.5, boite) - boite * 0.5 + cameraPosition;
          float sousLEau = step(p.y, -0.1) * step(cameraPosition.y, 0.0);
          // Le ruban va de la tête (p) à la queue, restée en arrière ; il fait toujours face à la caméra.
          vec4 a = viewMatrix * vec4(p, 1.0), b = viewMatrix * vec4(p - uElan, 1.0);
          vec2 sens = b.xy / max(0.2, -b.z) - a.xy / max(0.2, -a.z);
          sens = normalize(sens + vec2(0.00001, 0.0));
          vec4 mv = mix(a, b, bout);
          mv.xy += vec2(-sens.y, sens.x) * cote * 0.02 * (1.0 - 0.8 * bout);
          gl_Position = projectionMatrix * mv;
          float d = -a.z;
          vA = (1.0 - bout) * smoothstep(0.8, 2.5, d) * smoothstep(11.0, 6.0, d) * sousLEau * uForce;
        }`,
      fragmentShader: /* glsl */`
        varying float vA;
        void main() {
          gl_FragColor = vec4(vec3(0.82, 1.0, 1.0) * vA, 1.0);
          #include <colorspace_fragment>
        }`,
      blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    }));
    this.filets.frustumCulled = false;
    this.filets.renderOrder = 13;
    this.filets.visible = false;
    this.scene.add(this.filets);
  }

  /** route : direction du déplacement ; force : 0 (rien) à 1 (traits longs et nets). */
  filer(route, force) {
    const f = this.filets;
    f.visible = force > 0.01;
    if (!f.visible) return;
    const long = 0.5 + 2.6 * force;
    f.material.uniforms.uElan.value.set(route.x * long, route.y * long, route.z * long);
    f.material.uniforms.uForce.value = force;
  }

  /** Particules en suspension autour de la caméra : elles donnent la sensation de vitesse. */
  construirePlancton() {
    const n = 420, pos = new Float32Array(n * 3), taille = new Float32Array(n);
    let s = 3;
    const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < n; i++) {
      pos[i * 3] = rnd() * 44; pos[i * 3 + 1] = rnd() * 16; pos[i * 3 + 2] = rnd() * 44;
      taille[i] = 0.035 + rnd() * 0.06;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('aTaille', new THREE.BufferAttribute(taille, 1));
    this.plancton = new THREE.Points(g, new THREE.ShaderMaterial({
      uniforms: { ...U, uEchelle: { value: 600 } },
      vertexShader: /* glsl */`
        attribute float aTaille; uniform float uEchelle; uniform float uTemps; varying float vA;
        void main() {
          vec3 boite = vec3(44.0, 16.0, 44.0);
          vec3 p = position + vec3(sin(uTemps * 0.3 + position.y) * 0.4, uTemps * 0.06, cos(uTemps * 0.27 + position.x) * 0.4);
          p = mod(p - cameraPosition + boite * 0.5, boite) - boite * 0.5 + cameraPosition;
          vec4 mv = viewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * mv;
          float d = -mv.z;
          gl_PointSize = aTaille * uEchelle / max(d, 0.3);
          vA = smoothstep(22.0, 10.0, d) * smoothstep(0.5, 1.6, d) * step(p.y, -0.05) * step(cameraPosition.y, 0.0);
        }`,
      fragmentShader: /* glsl */`
        varying float vA;
        void main() {
          float r = length(gl_PointCoord - 0.5) * 2.0;
          gl_FragColor = vec4(vec3(0.8, 1.0, 1.0) * smoothstep(1.0, 0.1, r) * vA * 0.55, 1.0);
          #include <colorspace_fragment>
        }`,
      blending: THREE.AdditiveBlending, transparent: true, depthWrite: false,
    }));
    this.plancton.frustumCulled = false;
    this.plancton.renderOrder = 13;
    this.scene.add(this.plancton);
  }

  /** Bulles et gouttes : une réserve de points animés un par un. */
  construireParticules() {
    const n = 720;
    const g = new THREE.BufferGeometry();
    const pos = new Float32Array(n * 3).fill(-999), info = new Float32Array(n * 3);
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('aInfo', new THREE.BufferAttribute(info, 3)); // taille, opacité, sorte
    const pts = new THREE.Points(g, new THREE.ShaderMaterial({
      uniforms: { ...U, uEchelle: { value: 600 } },
      vertexShader: /* glsl */`
        attribute vec3 aInfo; uniform float uEchelle; varying float vA; varying float vSorte; varying float vHasard;
        void main() {
          vec4 mv = viewMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * mv;
          float d = -mv.z;
          gl_PointSize = aInfo.x * uEchelle / max(d, 0.3);
          vA = aInfo.y * smoothstep(0.7, 1.8, d); // pas de grosse bulle collée à l'objectif
          vSorte = aInfo.z;
          vHasard = fract(float(gl_VertexID) * 0.6180339);
        }`,
      fragmentShader: /* glsl */`
        varying float vA; varying float vSorte; varying float vHasard;
        void main() {
          vec2 q = gl_PointCoord - 0.5;
          float r = length(q) * 2.0;
          vec3 teinte; float a;
          if (vSorte < 1.5) {
            // Bulle ou goutte : un cercle fin et un reflet.
            float bord = smoothstep(0.6, 0.88, r) * smoothstep(1.0, 0.9, r);
            float reflet = smoothstep(0.35, 0.0, length(q - vec2(-0.16, -0.18)) * 2.0);
            a = bord * 0.9 + smoothstep(1.0, 0.0, r) * 0.12 + reflet * 0.7;
            teinte = vec3(0.8, 1.0, 1.0);
          } else if (vSorte < 2.5) {
            // Luciole : un coeur vif dans un halo doux.
            a = smoothstep(1.0, 0.0, r) * 0.55 + smoothstep(0.4, 0.0, r) * 1.0;
            teinte = mix(vec3(0.55, 1.0, 0.10), vec3(1.0, 0.78, 0.12), vHasard);
          } else {
            // Étoile à quatre branches.
            vec2 b = abs(q) * 2.0;
            float branches = smoothstep(0.0, 0.45, 1.0 - (sqrt(b.x) + sqrt(b.y)));
            a = branches * 0.95 + smoothstep(0.30, 0.0, r) * 0.35;
            teinte = vHasard < 0.4 ? vec3(1.0, 0.36, 0.78) : vHasard < 0.8 ? vec3(0.30, 0.85, 1.0) : vec3(1.0, 0.95, 0.75);
          }
          gl_FragColor = vec4(teinte * a * vA, 1.0);
          #include <colorspace_fragment>
        }`,
      blending: THREE.AdditiveBlending, transparent: true, depthWrite: false,
    }));
    pts.frustumCulled = false;
    pts.renderOrder = 14;
    this.scene.add(pts);
    this.particules = { n, pos, info, g, pts, vx: new Float32Array(n), vy: new Float32Array(n), vz: new Float32Array(n), vie: new Float32Array(n), duree: new Float32Array(n), taille: new Float32Array(n), type: new Uint8Array(n), suivant: 0 };
  }

  /** Halo lumineux : les zones les plus claires de l'image débordent doucement sur leurs voisines.
      L'image finie est recopiée, réduite, floutée, puis ajoutée par-dessus. Désactivable (réglage, ou téléphone qui peine). */
  construireHalo() {
    const tri = new THREE.BufferGeometry();
    tri.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    const VS = /* glsl */`varying vec2 vUv; void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }`;
    const passe = (fragmentShader, uniforms, plus = {}) => new THREE.ShaderMaterial({ uniforms, vertexShader: VS, fragmentShader, depthTest: false, depthWrite: false, ...plus });
    const mesh = new THREE.Mesh(tri, null);
    mesh.frustumCulled = false;
    const scene = new THREE.Scene();
    scene.add(mesh);
    this.halo = {
      voulu: true, coupe: false, panne: false, verifie: false, force: 0.34,
      scene, mesh, cam: new THREE.Camera(), copie: null, a: null, b: null, c: null,
      // Ne garde que les zones claires, en réduisant l'image au quart.
      extraire: passe(/* glsl */`
        uniform sampler2D tSrc; uniform vec2 uPas; uniform float uSeuil; varying vec2 vUv;
        void main() {
          vec3 c = (texture2D(tSrc, vUv + uPas * vec2(-1.0, -1.0)).rgb + texture2D(tSrc, vUv + uPas * vec2(1.0, -1.0)).rgb
                  + texture2D(tSrc, vUv + uPas * vec2(-1.0, 1.0)).rgb + texture2D(tSrc, vUv + uPas * vec2(1.0, 1.0)).rgb) * 0.25;
          float l = max(c.r, max(c.g, c.b));
          gl_FragColor = vec4(c * smoothstep(uSeuil, 1.0, l), 1.0);
        }`, { tSrc: { value: null }, uPas: { value: new THREE.Vector2() }, uSeuil: { value: 0.8 } }),
      // Flou dans une direction : neuf points lus en cinq fois.
      flou: passe(/* glsl */`
        uniform sampler2D tSrc; uniform vec2 uPas; varying vec2 vUv;
        void main() {
          vec3 c = texture2D(tSrc, vUv).rgb * 0.2270;
          c += (texture2D(tSrc, vUv + uPas * 1.3846).rgb + texture2D(tSrc, vUv - uPas * 1.3846).rgb) * 0.3162;
          c += (texture2D(tSrc, vUv + uPas * 3.2308).rgb + texture2D(tSrc, vUv - uPas * 3.2308).rgb) * 0.0703;
          gl_FragColor = vec4(c, 1.0);
        }`, { tSrc: { value: null }, uPas: { value: new THREE.Vector2() } }),
      poser: passe(/* glsl */`
        uniform sampler2D tSrc; uniform float uForce; varying vec2 vUv;
        void main() { gl_FragColor = vec4(texture2D(tSrc, vUv).rgb * uForce, 1.0); }`,
        { tSrc: { value: null }, uForce: { value: 0.42 } }, { blending: THREE.AdditiveBlending, transparent: true }),
    };
  }

  get haloActif() { const h = this.halo; return h.voulu && !h.coupe && !h.panne; }

  taillerHalo() {
    const h = this.halo;
    if (!h) return;
    for (const t of [h.copie, h.a, h.b, h.c]) if (t) t.dispose();
    const d = this.renderer.getDrawingBufferSize(new THREE.Vector2());
    const cible = (w, ht) => new THREE.WebGLRenderTarget(Math.max(2, Math.round(w)), Math.max(2, Math.round(ht)), { depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false });
    h.copie = new THREE.FramebufferTexture(d.x, d.y);
    h.copie.minFilter = h.copie.magFilter = THREE.LinearFilter;
    h.a = cible(d.x / 4, d.y / 4);
    h.b = cible(d.x / 8, d.y / 8);
    h.c = cible(d.x / 8, d.y / 8);
    h.taille = d;
  }

  poserHalo() {
    const h = this.halo, r = this.renderer;
    if (!h.copie) this.taillerHalo();
    const auto = r.autoClear;
    r.autoClear = false;
    r.copyFramebufferToTexture(h.copie);
    const faire = (mat, src, cible, px, py) => {
      mat.uniforms.tSrc.value = src;
      if (mat.uniforms.uPas) mat.uniforms.uPas.value.set(px, py);
      h.mesh.material = mat;
      r.setRenderTarget(cible);
      r.render(h.scene, h.cam);
    };
    // Hors de l'eau le ciel du couchant est déjà très clair : le halo se fait presque oublier.
    const sous = this.camera.position.y < 0;
    h.extraire.uniforms.uSeuil.value = sous ? 0.8 : 0.93;
    h.poser.uniforms.uForce.value = h.force * (sous ? 1 : 0.55);
    const w = h.b.width, ht = h.b.height;
    faire(h.extraire, h.copie, h.a, 1 / h.taille.x, 1 / h.taille.y);
    faire(h.flou, h.a.texture, h.b, 1 / w, 0);
    faire(h.flou, h.b.texture, h.c, 0, 1 / ht);
    faire(h.flou, h.c.texture, h.b, 2 / w, 0);
    faire(h.flou, h.b.texture, h.c, 0, 2 / ht);
    faire(h.poser, h.c.texture, null, 0, 0);
    r.autoClear = auto;
    // Une seule vérification : si ce téléphone refuse la recopie de l'image, on se passe du halo.
    if (!h.verifie) {
      h.verifie = true;
      if (r.getContext().getError() !== 0) h.panne = true;
    }
  }

  /** type 0 : bulle qui monte ; 1 : goutte qui retombe ; 2 : luciole qui flotte ; 3 : étoile qui reste suspendue. */
  emettre(x, y, z, vx, vy, vz, taille, duree, type = 0) {
    const P = this.particules, i = P.suivant;
    P.suivant = (i + 1) % P.n;
    P.pos[i * 3] = x; P.pos[i * 3 + 1] = y; P.pos[i * 3 + 2] = z;
    P.vx[i] = vx; P.vy[i] = vy; P.vz[i] = vz;
    P.taille[i] = taille; P.duree[i] = duree; P.vie[i] = duree; P.type[i] = type;
  }

  gerbe(x, y, z, nombre, force, type) {
    for (let i = 0; i < nombre; i++) {
      const a = Math.random() * 6.283, r = Math.random();
      if (type === 1) this.emettre(x, 0.05, z, Math.cos(a) * r * force, (0.6 + Math.random()) * force * 1.3, Math.sin(a) * r * force, 0.035 + Math.random() * 0.05, 0.9 + Math.random() * 0.5, 1);
      else this.emettre(x + (Math.random() - 0.5) * 0.4, y + (Math.random() - 0.5) * 0.4, z + (Math.random() - 0.5) * 0.4, Math.cos(a) * r * force, (Math.random() - 0.2) * force, Math.sin(a) * r * force, 0.03 + Math.random() * 0.07, 0.7 + Math.random() * 0.8, 0);
    }
  }

  majParticules(dt) {
    const P = this.particules;
    for (let i = 0; i < P.n; i++) {
      if (P.vie[i] <= 0) continue;
      P.vie[i] -= dt;
      const k = i * 3;
      const sorte = P.type[i];
      if (sorte === 1) P.vy[i] -= 9.81 * dt;
      else {
        // Bulle : elle monte. Luciole : elle flotte en zigzaguant. Étoile : elle reste là et s'éteint.
        const monte = sorte === 0 ? 0.9 : sorte === 2 ? 0.16 : -0.06, frein = sorte === 0 ? 2.5 : 1.5;
        P.vy[i] += (monte - P.vy[i]) * Math.min(1, dt * 3); P.vx[i] *= 1 - Math.min(1, dt * frein); P.vz[i] *= 1 - Math.min(1, dt * frein);
        if (sorte === 2) { P.pos[k] += Math.sin(P.vie[i] * 4.3 + i) * 0.22 * dt; P.pos[k + 2] += Math.cos(P.vie[i] * 3.7 + i * 1.7) * 0.22 * dt; }
      }
      P.pos[k] += P.vx[i] * dt; P.pos[k + 1] += P.vy[i] * dt; P.pos[k + 2] += P.vz[i] * dt;
      const fini = P.vie[i] <= 0 || (sorte !== 1 && P.pos[k + 1] > -0.03) || (sorte === 1 && P.pos[k + 1] < 0 && P.vy[i] < 0);
      if (fini) { P.vie[i] = 0; P.pos[k + 1] = -999; P.info[i * 3 + 1] = 0; continue; }
      const t = P.vie[i] / P.duree[i];
      P.info[i * 3] = P.taille[i] * (sorte === 0 ? 1.4 - t * 0.4 : sorte === 3 ? 0.5 + t * 0.5 : 1);
      P.info[i * 3 + 1] = sorte === 1 ? Math.min(1, t * 3) * 0.9 : sorte === 0 ? Math.min(1, t * 3) * 0.75
        : Math.min(1, t * 2.2) * Math.min(1, (1 - t) * 30) * (0.7 + 0.3 * Math.sin(P.vie[i] * (sorte === 2 ? 7 : 13) + i * 2.4));
      P.info[i * 3 + 2] = sorte;
    }
    P.g.attributes.position.needsUpdate = true;
    P.g.attributes.aInfo.needsUpdate = true;
  }

  /** Passe sa robe au rival (même format que celles du Garage, voir js/rivaux.js). */
  habillerRival(robe) {
    this.robeRival = robe;
    if (!this.matRival || !robe) return;
    const u = this.matRival.uniforms;
    u.uDos.value.fromArray(robe.dos); u.uDosFonce.value.fromArray(robe.dosFonce); u.uVentre.value.fromArray(robe.ventre);
    u.uFlamme.value.fromArray(robe.flamme); u.uIris.value.fromArray(robe.iris); u.uIrisFonce.value.fromArray(robe.irisFonce);
    u.uRobeFx.value.set(robe.lueur, robe.motif, robe.brillance);
  }

  /** Le rival s'efface quand il passe tout près de la caméra ou à travers Nao : il ne bouche jamais la vue. */
  opaciteRival(o) {
    const m = this.matRival;
    if (!m) return;
    m.uniforms.uOpacite.value = o;
    m.transparent = o < 0.995;
  }

  /** Passe une robe du Garage à Nao (couleurs en valeurs d'écran, voir js/garage.js). Sans effet tant que Nao n'est pas chargé. */
  habiller(robe) {
    this.robe = robe;
    if (!this.matNao || !robe) return;
    const u = this.matNao.uniforms;
    u.uDos.value.fromArray(robe.dos); u.uDosFonce.value.fromArray(robe.dosFonce); u.uVentre.value.fromArray(robe.ventre);
    u.uFlamme.value.fromArray(robe.flamme); u.uIris.value.fromArray(robe.iris); u.uIrisFonce.value.fromArray(robe.irisFonce);
    u.uRobeFx.value.set(robe.lueur, robe.motif, robe.brillance);
  }

  /** Le visage de Nao : où il regarde (à sa gauche, vers le haut), s'il fixe ce point des deux yeux (attention, 0 à 1),
      et ses paupières (clin : 0 ouvert, 1 fermé ; joie : les yeux qui rient ; fronce : le regard décidé). */
  visage(regardX, regardY, attention, clin, joie, fronce) {
    if (!this.matNao) return;
    this.matNao.uniforms.uRegard.value.set(regardX, regardY, attention);
    this.matNao.uniforms.uPaupiere.value.set(clin, joie, fronce);
  }

  // ------------------------------------------------------------------ modèles
  async charger() {
    // La vie du récif (poissons, crabes, bateaux, baleine, requin) : si son fichier manque, le jeu se joue sans elle.
    this.vie = new Vie(THREE, this.scene, U, COMMUN, this.piste);
    this.vie.charger().catch((e) => console.warn('vie du récif absente :', e.message));
    // Nao : sa forme vient d'un fichier JSON (nez vers +Z, dos vers +Y) ; sa robe est peinte par le shader.
    const rep = await fetch('./modeles/nao.json');
    if (!rep.ok) throw new Error('modèle introuvable : nao');
    const m = await rep.json();
    const g = new THREE.BufferGeometry();
    // Le modèle de départ est un dauphin réaliste : on le remodèle en personnage et on lui pose ses yeux (voir js/nao.js).
    const f = sculpter(m);
    g.setAttribute('position', new THREE.Float32BufferAttribute(f.positions, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(f.normales, 3));
    g.setAttribute('repos', new THREE.Float32BufferAttribute(f.repos, 3));
    g.setAttribute('normaleRepos', new THREE.Float32BufferAttribute(f.normalesRepos, 3));
    g.setAttribute('partie', new THREE.Float32BufferAttribute(f.partie, 1));
    g.setIndex(f.indices);
    g.computeBoundingSphere();
    const nao = { geometrie: g };

    this.matNao = surface({ nao: true, lisse: 1, ondule: true, caust: 0.3, rim: 0.5, double: true });
    this.habiller(this.robe); // la robe choisie avant la fin du chargement
    this.nao = new THREE.Mesh(nao.geometrie, this.matNao);
    this.nao.matrixAutoUpdate = false;
    this.nao.frustumCulled = false;
    this.scene.add(this.nao);

    this.matFantome = surface({ nao: true, lisse: 1, ondule: true, caust: 0, rim: 1.2, double: true, sansYeux: true, opacite: 0.32, teinte: peinte(0.5, 0.95, 1), emission: brute(0.02, 0.16, 0.2) });
    this.fantome = new THREE.Mesh(nao.geometrie, this.matFantome);
    this.fantome.matrixAutoUpdate = false;
    this.fantome.frustumCulled = false;
    this.fantome.visible = false;
    this.fantome.renderOrder = 9;
    this.scene.add(this.fantome);
    // Le rival des duels : un vrai dauphin, avec ses yeux et sa robe à lui (voir habillerRival).
    this.matRival = surface({ nao: true, lisse: 1, ondule: true, caust: 0.3, rim: 0.5, double: true });
    this.rival = new THREE.Mesh(nao.geometrie, this.matRival);
    this.rival.matrixAutoUpdate = false;
    this.rival.frustumCulled = false;
    this.rival.visible = false;
    this.rival.renderOrder = 8;
    this.scene.add(this.rival);
    this.habillerRival(this.robeRival);

  }

  // ------------------------------------------------------------------ image
  redimensionner() {
    const c = this.renderer.domElement;
    const w = c.clientWidth || window.innerWidth, h = c.clientHeight || window.innerHeight;
    this.renderer.setPixelRatio(this.pixelRatio);
    this.renderer.setSize(w, h, false);
    this.aspect = w / Math.max(1, h);
    this.camera.aspect = this.aspect;
    this.hauteurPx = h * this.pixelRatio;
    if (this.halo && this.halo.copie) this.taillerHalo();
  }

  /** Angle de champ : en portrait on élargit pour garder la même largeur de vue. */
  regleChamp(fov) {
    let f = fov;
    if (this.aspect < 1.2) {
      const horiz = 2 * Math.atan(Math.tan(fov * DEG / 2) * 1.2);
      f = clamp(2 * Math.atan(Math.tan(horiz / 2) / this.aspect) / DEG, fov, 104);
    }
    this.camera.fov = f;
    this.camera.updateProjectionMatrix();
    const echelle = this.hauteurPx / (2 * Math.tan(f * DEG / 2));
    this.plancton.material.uniforms.uEchelle.value = echelle;
    this.particules.pts.material.uniforms.uEchelle.value = echelle;
  }

  /** Si le téléphone peine : on retire d'abord le halo, puis on baisse la finesse de l'image. */
  allegerImage() {
    if (this.haloActif) { this.halo.coupe = true; return true; }
    if (this.pixelRatio <= 1) return false;
    this.pixelRatio = Math.max(1, this.pixelRatio - 0.25);
    this.redimensionner();
    return true;
  }

  dessiner(dt, prochainAnneau) {
    this.temps += dt;
    U.uTemps.value = this.temps;
    const cam = this.camera.position;
    const sous = cam.y < 0;
    if (sous !== this._sousEau) {
      this._sousEau = sous;
      U.uAmbHaut.value.copy(sous ? AMB.eauHaut : AMB.airHaut);
      U.uAmbBas.value.copy(sous ? AMB.eauBas : AMB.airBas);
      this.eau.material.transparent = !sous;
      this.eau.material.depthWrite = sous;
      this.rayons.visible = sous;
    }
    for (const s of this.secteurs) s.groupe.visible = !sous || s.centre.distanceTo(cam) < 80 + s.rayon;
    for (let i = 0; i < this.anneaux.length; i++) {
      const a = this.anneaux[i];
      a.pulse = Math.max(0, a.pulse - dt * 2.5);
      const sc = 1 + a.pulse * 0.3;
      a.groupe.scale.set(sc, sc, sc);
      const vif = i === prochainAnneau ? 1.15 + 0.35 * Math.sin(this.temps * 6) : 0.55;
      a.mat.uniforms.uVif.value = vif + a.pulse * 2;
      a.halo.material.opacity = (i === prochainAnneau ? 0.16 : 0.06) + a.pulse * 0.4;
      // De petites bulles se détachent du prochain anneau (et, plus rarement, du suivant).
      const suivant = i === (prochainAnneau + 1) % this.anneaux.length;
      if (sous && (i === prochainAnneau || suivant)) {
        a.bulles += dt * (suivant ? 9 : 26);
        while (a.bulles >= 1) {
          a.bulles -= 1;
          const an = Math.random() * 6.283, cx = Math.cos(an) * a.rayon, sx = Math.sin(an) * a.rayon;
          this.emettre(a.p.x + a.u.x * cx + a.v.x * sx, a.p.y + a.u.y * cx + a.v.y * sx, a.p.z + a.u.z * cx + a.v.z * sx,
            (Math.random() - 0.5) * 0.3, 0.15, (Math.random() - 0.5) * 0.3, 0.03 + Math.random() * 0.07, 1.1 + Math.random() * 0.9, 0);
        }
      }
    }
    if (this.elans) this.elans.maj(dt, cam, this.particules.pts.material.uniforms.uEchelle.value);
    if (this.vie && this.nao) { const e = this.nao.matrix.elements; this.vie.maj(dt, this.temps, _nao.set(e[12], e[13], e[14]), this.camera); }
    this.majParticules(dt);
    this.renderer.info.reset();
    this.renderer.render(this.scene, this.camera);
    if (this.haloActif) this.poserHalo();
  }

  placerOmbre(x, y, z) {
    const h = hauteur(x, z);
    const ecart = y - h;
    const visible = y < 0 && ecart < 9 && h < -1;
    this.ombre.visible = visible;
    if (!visible) return;
    const t = clamp01(ecart / 9);
    const s = 1.6 + t * 2.2;
    this.ombre.position.set(x, h + 0.12, z);
    this.ombre.scale.set(s, 1, s);
    this.ombre.material.opacity = 0.9 * (1 - t);
  }
}

export { THREE, distance as distanceDecor };
