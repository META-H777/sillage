// SILLAGE - la vie des mers : bancs, bêtes du fond, ce qui flotte, la grande bête du large, la créature des rencontres.
// Les modèles viennent de Blender (Tools/blender/faune.py et faune_mers.py → modeles/faune*.json) : nez vers +Z, dos vers +Y,
// peints sommet par sommet. Qui vit dans quelle mer est écrit dans js/faune.js ; ici on pose, on anime et on éclaire avec les
// mêmes réglages d'eau que le reste du décor (voir js/rendu.js). « changer » passe d'une mer à l'autre.
//
// Le canal « anim » des modèles :
//   récif (faune.json)   1 : mâchoire du requin ou lanterne du bateau ; 1 à 8,9 : pattes du crabe ; 9 et plus : ses pinces
//   mers nouvelles       1 : mâchoire du bas ; négatif : le sommet éclaire de sa propre couleur (-1 un point de lumière,
//                        plus bas une tache plus large) ; de -5 à -6 : la tige du leurre, qui éclaire et se balance ;
//                        0,3 : la pièce n'est pas de la matière du reste (voir « or », js/faune.js)
import * as recif from './recif.js';
import { hauteur, distance, distPiste } from './recif.js';
import { clamp, clamp01, DEG } from './nage.js';
import { FAUNE } from './faune.js';

// Ce que recif.js sait en plus du relief : le circuit en cours, l'intérieur de sa boucle, ses arches et ses piliers.
// Lus à travers le module entier, pour que la faune tienne debout même si l'un de ces noms venait à manquer.
const circuit = () => (recif.circuit ? recif.circuit() : null);
const dansBoucle = (x, z) => (recif.dansOvale ? recif.dansOvale(x, z) : null);
const arches = () => recif.ARCHES || [];
const colonnes = () => recif.COLONNES || [];
const blocs = () => recif.BLOCS || [];

const VS = (commun) => /* glsl */`
attribute vec3 couleur; attribute float anim;
#ifdef BANC
attribute vec4 iBanc;  // centre du banc et rayon de sa ronde
attribute vec4 iNage;  // phase, vitesse (signée), hauteur dans le banc, taille
uniform vec3 uNao;
#endif
#ifdef CRABE
attribute vec3 iCrabe; // phase de la marche, ampleur du pas, pinces levées
#endif
#ifdef MEDUSE
attribute vec4 iMeduse; // sa place, et sa taille
attribute vec4 iDerive; // phase, ampleur de la dérive (m), cadence des pulsations (rad/s), teinte (0 ou 1)
uniform vec3 uNao;
uniform vec4 uMeduse;   // ampleur de la pulsation, hauteur de la cloche, balancement des filaments, montée à chaque pulsation (m)
#endif
#ifdef PUBLIC
attribute vec4 iMeduse; // sa place sur le gradin, et sa taille
attribute vec4 iDerive; // phase, cap au repos (rad), cadence (rad/s), teinte (0 ou 1)
uniform vec3 uNao;
#endif
#ifdef AILES
uniform vec4 uAiles;    // battement (m par mètre d'aile), demi-largeur du corps, retard le long de l'aile (rad/m), cadence (rad/s)
// Les ailes battent de haut en bas : rien au corps, tout au bout, et le bout est en retard sur l'épaule.
void battre(inout vec3 p, inout vec3 n, float phase) {
  float aile = max(0.0, abs(p.x) - uAiles.y);
  float angle = phase - aile * uAiles.z;
  p.y += uAiles.x * aile * sin(angle);
  float pente = sign(p.x) * step(uAiles.y, abs(p.x)) * uAiles.x * (sin(angle) - aile * uAiles.z * cos(angle));
  n = normalize(vec3(n.x - pente * n.y, n.y, n.z));
}
#endif
#ifdef POSE
uniform vec3 uPose;     // levée de la tête (m), respiration (part de la hauteur), battement des nageoires de derrière (m)
#endif
#ifdef LEURRE
uniform vec2 uLeurre;   // balancement du leurre (m), cadence (rad/s)
#endif
#ifdef FEUX
varying float vFeu;     // phase du scintillement
#endif
uniform vec4 uOndule;   // ampleur, phase, ondes par mètre, 0 : de côté (poisson, requin) / 1 : de haut en bas (baleine)
uniform vec3 uMachoire; // angle d'ouverture, puis y et z de la charnière
uniform float uLongueur;
varying vec3 vPos; varying vec3 vNor; varying vec3 vCol; varying float vAnim;
${commun}
void main() {
  vec3 p = position, n = normal;
  vAnim = anim; vCol = couleur;
  #ifdef FEUX
    vFeu = (position.x + position.y + position.z) * 4.0;
  #endif
  #ifdef MACHOIRE
    if (anim > 0.5) {
      float c = cos(uMachoire.x), s = sin(uMachoire.x);
      vec2 q = p.yz - uMachoire.yz;
      p.yz = uMachoire.yz + vec2(q.x * c - q.y * s, q.x * s + q.y * c);
      n.yz = vec2(n.y * c - n.z * s, n.y * s + n.z * c);
    }
  #endif
  #ifdef LEURRE
    // La tige du leurre se balance : rien à son pied (anim = -5), tout à la lanterne (anim = -6).
    if (anim < -4.5) {
      float tige = clamp(-anim - 5.0, 0.0, 1.0);
      p.x += uLeurre.x * tige * tige * sin(uTemps * uLeurre.y);
      p.y += uLeurre.x * 0.6 * tige * tige * sin(uTemps * uLeurre.y * 1.37 + 1.0);
    }
  #endif
  #ifdef ONDULE
    // Le corps ondule : rien au nez, tout à la queue.
    float w = clamp((uLongueur * 0.30 - p.z) / uLongueur, 0.0, 1.0);
    float o = uOndule.x * w * w * sin(uOndule.y + p.z * uOndule.z);
    if (uOndule.w < 0.5) p.x += o; else p.y += o;
  #endif
  #ifdef CRABE
    float patte = floor(anim + 0.001), bout = fract(anim) / 0.9;
    if (patte >= 1.0 && patte <= 8.0) {
      // Chaque patte se lève et se repose à son tour ; ses voisines sont à contretemps.
      float ph = iCrabe.x + patte * 2.4;
      p.y += max(0.0, sin(ph)) * 0.07 * bout * iCrabe.y;
      p.x += cos(ph) * 0.06 * bout * iCrabe.y;
    } else if (patte >= 9.0) {
      // Les pinces se dressent quand Nao approche, et claquent un peu.
      float leve = iCrabe.z * bout;
      p.y += leve * (0.24 + 0.03 * sin(uTemps * 9.0 + patte));
      p.z -= leve * 0.10;
      p.x *= 1.0 + leve * 0.35;
    }
  #endif
  #ifdef POSE
    // Une bête couchée sur la glace : elle respire, lève la tête de temps en temps, remue les nageoires de derrière.
    float moi = 0.0;
    #ifdef USE_INSTANCING
      moi = instanceMatrix[3].x * 1.7 + instanceMatrix[3].z * 2.3;
    #endif
    float rang = p.z / uLongueur; // de la queue (-0,5) au nez (0,5)
    float eveil = pow(0.5 + 0.5 * sin(uTemps * 0.37 + moi * 1.3), 6.0);
    p.y *= 1.0 + uPose.y * sin(uTemps * 1.6 + moi) * (1.0 - smoothstep(0.0, 0.5, abs(rang)));
    p.y += uPose.x * smoothstep(0.16, 0.46, rang) * eveil;
    p.y += uPose.z * smoothstep(0.36, 0.52, -rang) * max(0.0, sin(uTemps * 2.1 + moi * 2.0)) * (0.3 + 0.7 * eveil);
  #endif
  #ifdef AILES
  #ifndef BANC
    battre(p, n, uTemps * uAiles.w);
  #endif
  #endif
  vec3 ws, nw;
  #ifdef BANC
    float a = iNage.x + uTemps * iNage.y;
    vec3 c = iBanc.xyz + vec3(cos(a) * iBanc.w, iNage.z + sin(a * 2.0 + iNage.x) * 0.35, sin(a) * iBanc.w);
    // Le banc s'écarte quand Nao le traverse.
    vec3 d = c - uNao;
    float dist = length(d);
    c += d / max(dist, 0.001) * 2.4 * smoothstep(4.5, 0.6, dist);
    vec3 av = vec3(-sin(a), cos(a * 2.0 + iNage.x) * 0.25, cos(a)) * sign(iNage.y);
    av = normalize(av);
    vec3 cote = normalize(vec3(av.z, 0.0, -av.x));
    vec3 haut = cross(av, cote);
    #ifdef AILES
      // Ce banc-là ne bat pas de la queue : il vole sous l'eau, à grands coups d'ailes.
      battre(p, n, uTemps * uAiles.w + iNage.x * 7.0);
    #else
    // La queue bat de côté, plus vite quand le poisson fuit.
    float q = clamp((0.06 - p.z) / 0.28, 0.0, 1.0);
    p.x += 0.045 * q * q * sin(uTemps * (9.0 + 7.0 * smoothstep(5.0, 1.0, dist)) + iNage.x * 7.0 + p.z * 10.0);
    #endif
    ws = c + (cote * p.x + haut * p.y + av * p.z) * iNage.w;
    nw = cote * n.x + haut * n.y + av * n.z;
    #ifdef FEUX
      vFeu += iNage.x * 13.0;
    #endif
  #else
  #ifdef MEDUSE
    // Une méduse : la cloche se resserre puis se relâche, les filaments suivent avec un temps de retard,
    // et elle monte d'un rien à chaque pulsation.
    float battue = iDerive.x + uTemps * iDerive.z;
    float pousse = sin(battue);
    if (p.y > -0.04) {
      float bord = 1.0 - clamp(p.y / uMeduse.y, 0.0, 1.0); // 1 au bord de la cloche, 0 à son sommet
      p.xz *= 1.0 - uMeduse.x * pousse * bord;
      p.y += uMeduse.x * 0.6 * uMeduse.y * pousse * (1.0 - bord);
    } else {
      float pend = -p.y; // la longueur de filament au-dessus de ce point
      p.xz *= 1.0 - uMeduse.x * 0.7 * sin(battue - pend * 3.5);
      p.x += uMeduse.z * pend * sin(battue * 0.53 + pend * 3.0);
      p.z += uMeduse.z * pend * cos(battue * 0.41 + pend * 2.3 + iDerive.x);
    }
    #ifdef TOURNE
      // Des bêtes qui ont un nez (les hippocampes) : chacune regarde de son côté, et pivote lentement sur elle-même.
      float cap = iDerive.x * 7.0 + 0.6 * sin(uTemps * 0.31 + iDerive.x * 4.0), cCap = cos(cap), sCap = sin(cap);
      p.xz = vec2(p.x * cCap + p.z * sCap, p.z * cCap - p.x * sCap);
      n.xz = vec2(n.x * cCap + n.z * sCap, n.z * cCap - n.x * sCap);
    #endif
    vec3 lieu = iMeduse.xyz + vec3(sin(uTemps * 0.11 + iDerive.x * 3.0), 0.0, cos(uTemps * 0.09 + iDerive.x * 5.0)) * iDerive.y;
    lieu.y += uMeduse.w * sin(battue - 1.1);
    // Elle s'écarte quand Nao passe.
    vec3 fuite = lieu - uNao;
    float pres = length(fuite);
    lieu += fuite / max(pres, 0.001) * 1.3 * (1.0 - smoothstep(0.6, 3.4, pres));
    ws = lieu + p * iMeduse.w;
    nw = n;
    vCol = mix(couleur, couleur.brg, iDerive.w); // une sur deux est rose : mêmes formes, autre robe
    #ifdef FEUX
      vFeu += iDerive.x * 13.0;
    #endif
  #else
  #ifdef PUBLIC
    // Le public des gradins : chacun se balance à sa place ; quand Nao arrive, il le suit des yeux, agite les bras et saute.
    vec3 versNao = uNao - iMeduse.xyz;
    float ferveur = 1.0 - smoothstep(10.0, 26.0, length(versNao)), temps = iDerive.x + uTemps * iDerive.z, tour = length(p.xz);
    float bras = smoothstep(0.12, 0.40, tour) * (1.0 - smoothstep(0.16, 0.30, p.y));
    p.y *= 1.0 + 0.05 * sin(temps);
    p.y += bras * (0.04 + 0.04 * sin(temps * 0.8 + atan(p.x, p.z) * 2.0) + ferveur * 0.26 * (0.5 + 0.5 * sin(temps * 2.7 + atan(p.x, p.z) * 2.0)));
    vec2 regard = normalize(mix(vec2(sin(iDerive.y), cos(iDerive.y)), normalize(versNao.xz + 0.001), ferveur * 0.92));
    p.xz = vec2(p.x * regard.y + p.z * regard.x, p.z * regard.y - p.x * regard.x);
    n.xz = vec2(n.x * regard.y + n.z * regard.x, n.z * regard.y - n.x * regard.x);
    ws = iMeduse.xyz + p * iMeduse.w + vec3(0.0, ferveur * 0.34 * abs(sin(temps * 1.9)), 0.0);
    nw = n;
    vCol = mix(couleur, couleur.brg, iDerive.w);
  #else
    mat4 M = modelMatrix;
    #ifdef USE_INSTANCING
      M = modelMatrix * instanceMatrix;
    #endif
    ws = (M * vec4(p, 1.0)).xyz;
    nw = mat3(M) * n;
  #endif
  #endif
  #endif
  vPos = ws; vNor = nw;
  gl_Position = projectionMatrix * viewMatrix * vec4(ws, 1.0);
}`;

const FS = (commun) => /* glsl */`
uniform float uCaust; uniform float uRim; uniform float uBrillance; uniform float uOpacite;
#ifdef FEUX
uniform vec2 uFeu;     // éclat de ce qui luit, part de scintillement
varying float vFeu;
#endif
#ifdef MACHOIRE
uniform vec2 uEfface;  // m : entre ces deux distances de la caméra, la créature se défait en trame ; elle ne bouche jamais la vue
#endif
#ifdef OR
uniform vec2 uOr;      // part de métal : partout, puis là où « anim » vaut 0,3
#endif
#ifdef APPOINT
uniform vec3 uAppoint; // la lumière d'appoint de la nuit (js/rendu.js) : la créature reste lisible dans le noir
#endif
varying vec3 vPos; varying vec3 vNor; varying vec3 vCol; varying float vAnim;
${commun}
void main() {
  #ifdef MACHOIRE
    float reste = smoothstep(uEfface.x, uEfface.y, distance(vPos, cameraPosition));
    if (reste < 0.999 && reste < fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))))) discard;
  #endif
  vec3 n = normalize(vNor);
  if (!gl_FrontFacing) n = -n; // les nageoires fines se voient des deux côtés
  vec3 V = normalize(cameraPosition - vPos);
  vec3 albedo = pow(max(vCol, vec3(0.0001)), vec3(2.2));
  vec3 c = eclairer(albedo, n, vPos, V, uCaust, uRim);
  // Peau mouillée, coque vernie : un reflet du côté de la lumière.
  vec3 L = vPos.y < 0.0 ? normalize(vec3(uSoleilDir.x * 0.8, 0.8, uSoleilDir.z * 0.8)) : normalize(uSoleilDir);
  c += uSoleilCouleur * pow(sat(dot(n, normalize(L + V))), 42.0) * uBrillance;
  #ifdef OR
    // L'or et le bronze : ils renvoient l'eau, le ciel et le soleil, teintés de leur couleur (le même métal que celui du décor, js/rendu.js).
    float metal = mix(uOr.x, uOr.y, step(0.15, vAnim) * step(vAnim, 0.45));
    if (metal > 0.01) {
      vec3 rf = reflect(-V, n), Lm = normalize(vec3(uSoleilDir.x * 0.8, 0.8, uSoleilDir.z * 0.8));
      float haut = smoothstep(-0.35, 0.75, rf.y), air = step(0.0, vPos.y);
      vec3 miroir = mix(mix(uEauProfonde, mix(uEauClaire, vec3(1.0), 0.35), haut) * 1.5, mix(vec3(0.10, 0.05, 0.02), vec3(0.50, 0.40, 0.28), haut), air);
      c = mix(c, c * mix(0.50, 0.30, air) + albedo * (miroir + uSoleilCouleur * (pow(sat(dot(n, normalize(Lm + V))), 24.0) * mix(2.6, 1.6, air) + pow(sat(dot(rf, Lm)), 3.0) * mix(0.8, 0.35, air))), metal);
    }
  #endif
  #ifdef APPOINT
    c += albedo * uAppoint;
  #endif
  #ifdef LAMPE
    if (vAnim > 0.5) c = albedo * 2.4 + vec3(0.30, 0.20, 0.06); // lanternes et leurre : ils éclairent
  #endif
  #ifdef FEUX
    // Ce qui est peint « anim négatif » éclaire de sa propre couleur, quelle que soit la lumière du jour, et scintille un peu.
    float feu = clamp(-vAnim, 0.0, 1.0);
    c = mix(c, albedo * uFeu.x * (1.0 - uFeu.y * (0.5 + 0.5 * sin(uTemps * 2.3 + vFeu))), feu);
  #endif
  c = brume(c, vPos);
  gl_FragColor = vec4(etalonner(c), uOpacite);
  #include <colorspace_fragment>
}`;

/** Hasard qui se répète : le décor vivant est le même d'une partie à l'autre. */
function suite(graine) {
  let s = graine;
  return () => ((s = (s * 16807) % 2147483647) / 2147483647);
}

const BRANCHES = ['BANC', 'CRABE', 'ONDULE', 'MACHOIRE', 'LAMPE', 'MEDUSE', 'TOURNE', 'PUBLIC', 'AILES', 'POSE', 'LEURRE', 'FEUX', 'OR', 'APPOINT'];
const TOUR = Math.PI * 2;
const HOULE = [0.09, 1.6, 3.2, -0.02]; // la houle des bateaux du récif : montée (m), tangage (°), roulis (°), assiette (m)
const BALLANT = 0.15;                  // m : ce que la houle ajoute à l'emprise d'un objet qui flotte

export class Vie {
  constructor(THREE, scene, U, commun, piste) {
    this.THREE = THREE; this.scene = scene; this.U = U; this.commun = commun; this.piste = piste;
    this.pret = false;
    this.nao = new THREE.Vector3(0, -999, 0);
    this.triangles = 0;
    this.mer = null;            // la mer dont la faune est posée, ou en train de l'être
    this._tour = 0;             // numéro du dernier changement de mer demandé : un chargement dépassé s'efface devant lui
    this._fichiers = new Map(); // les fichiers de modèles déjà lus (les modèles, pas le relief : lui est relu à chaque mer)
    this._objets = []; this._geometries = []; this._matieres = [];
    this._m = new THREE.Matrix4(); this._q = new THREE.Quaternion(); this._e = new THREE.Euler(0, 0, 0, 'YXZ'); this._s = new THREE.Vector3(); this._p = new THREE.Vector3();
    this.oublier();
  }

  /** Remet à zéro ce que Vie sait de la mer en cours, sans toucher à la scène. */
  oublier() {
    this.bancs = [];      // tout ce qui a deux versions, complète de près et allégée au loin : bancs, essaims de méduses, public, vols de mouettes
    this.crabes = []; this.crabesMesh = null; this.crabesAnim = null; this.trianglesCrabe = 0; this.crabesVus = 0;
    this.poses = []; this.posesMesh = null; this.trianglesPose = 0; this.posesVues = 0;
    this.bateaux = [];    // tout ce qui flotte : bateaux, barques, plaques de banquise, icebergs
    this.large = null; this.baleine = null; this.matBaleine = null;
    this.statue = null;
    this.creature = null; this.requin = null; this.matRequin = null; this.nageRequin = 0;
    this.pret = false;
    this.triangles = 0;
  }

  /** Retire de la scène et libère tout ce que Vie a créé. */
  vider() {
    for (const o of this._objets) { this.scene.remove(o); if (o.dispose) o.dispose(); }
    for (const g of this._geometries) g.dispose();
    for (const m of this._matieres) m.dispose();
    this._objets.length = 0; this._geometries.length = 0; this._matieres.length = 0;
    this.oublier();
  }

  ajouter(objet) {
    this.scene.add(objet);
    this._objets.push(objet);
    return objet;
  }

  matiere(o = {}) {
    const THREE = this.THREE, defines = {};
    for (const d of BRANCHES) if (o[d.toLowerCase()]) defines[d] = '';
    const uniforms = {
      ...this.U,
      uNao: { value: this.nao },
      uOndule: { value: new THREE.Vector4(0, 0, 1, 0) }, uMachoire: { value: new THREE.Vector3(0, 0, 0) }, uLongueur: { value: o.longueur || 1 },
      uCaust: { value: o.caust ?? 0.3 }, uRim: { value: o.rim ?? 0.45 }, uBrillance: { value: o.brillance ?? 0.25 }, uOpacite: { value: 1 },
    };
    // Les réglages des bêtes des mers nouvelles ne s'ajoutent que là où ils servent : les matières du récif restent telles quelles.
    if (o.feux) uniforms.uFeu = { value: new THREE.Vector2(o.feux[0], o.feux[1] || 0) };
    if (o.or) uniforms.uOr = { value: new THREE.Vector2(o.or[0], o.or[1]) };
    if (o.ailes) uniforms.uAiles = { value: new THREE.Vector4(o.ailes[0], o.ailes[1], o.ailes[2], o.ailes[3]) };
    if (o.meduse) uniforms.uMeduse = { value: new THREE.Vector4(o.meduse[0], o.meduse[1], o.meduse[2], o.meduse[3]) };
    if (o.pose) uniforms.uPose = { value: new THREE.Vector3(o.pose[0], o.pose[1], o.pose[2]) };
    if (o.leurre) uniforms.uLeurre = { value: new THREE.Vector2(o.leurre[0], o.leurre[1]) };
    if (o.machoire) uniforms.uEfface = { value: new THREE.Vector2(1.6, 4.2) };
    if (o.appoint && !uniforms.uAppoint) uniforms.uAppoint = { value: new THREE.Vector3(0, 0, 0) };
    const m = new THREE.ShaderMaterial({ defines, uniforms, vertexShader: VS(this.commun), fragmentShader: FS(this.commun), side: THREE.DoubleSide });
    this._matieres.push(m);
    return m;
  }

  geometrie(m, instances = false) {
    const THREE = this.THREE, g = instances ? new THREE.InstancedBufferGeometry() : new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(m.positions, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(m.normales, 3));
    g.setAttribute('couleur', new THREE.Float32BufferAttribute(m.couleurs, 3));
    g.setAttribute('anim', new THREE.Float32BufferAttribute(m.anim, 1));
    g.setIndex(m.indices);
    this._geometries.push(g);
    return g;
  }

  /** La vie du Récif du Couchant. */
  charger() {
    return this.changer(this.piste, 'recif');
  }

  /** Lit un fichier de modèles (une seule fois : il est gardé pour les retours dans la même mer). */
  async modeles(fichier) {
    if (this._fichiers.has(fichier)) return this._fichiers.get(fichier);
    const rep = await fetch(fichier);
    if (!rep.ok) throw new Error('modèle introuvable : ' + fichier);
    const f = await rep.json();
    this._fichiers.set(fichier, f);
    return f;
  }

  /** Passe à la faune d'une autre mer. Le circuit doit déjà être choisi (choisirCircuit, js/recif.js) et « piste » être sa
      ligne idéale : tout se place d'après elle et d'après le relief, relu ici. Ce que Vie avait posé est retiré de la scène
      et libéré tout de suite ; la nouvelle faune arrive dès que ses modèles sont lus. Si un autre changement est demandé
      entre-temps, c'est le dernier qui gagne. Mer sans faune, fichier manquant : rien ne s'affiche, et rien ne casse.
      Rend vrai si la faune de cette mer est en place. */
  async changer(piste, idMer) {
    const tour = ++this._tour;
    this.vider();
    if (piste) this.piste = piste;
    this.mer = idMer;
    const plan = FAUNE[idMer];
    if (!plan) { console.warn('faune : rien de prévu pour la mer « ' + idMer + ' »'); return false; }
    const relief = circuit();
    let f;
    try {
      f = await this.modeles(plan.fichier);
    } catch (e) {
      if (tour === this._tour) console.warn('faune de la mer « ' + idMer + ' » absente : ' + (e && e.message));
      return false;
    }
    if (tour !== this._tour) return false; // un autre changement de mer est passé devant
    if (circuit() !== relief) { console.warn('faune de la mer « ' + idMer + ' » : le circuit a changé pendant la lecture, rien n\'est posé'); return false; }
    try {
      this.construire(plan, f);
    } catch (e) {
      this.vider();
      console.warn('faune de la mer « ' + idMer + ' » abandonnée : ' + (e && e.message));
      return false;
    }
    this.pret = true;
    return true;
  }

  /** Bâtit toute la faune d'une mer d'après son plan (js/faune.js) et ses modèles. */
  construire(plan, f) {
    if (plan.bancs) this.construireBancs(f, plan.bancs);
    const fond = plan.fond;
    if (fond && fond.genre === 'crabes') this.construireCrabes(f, fond);
    else if (fond && fond.genre === 'essaims') this.construireEssaims(f, fond);
    else if (fond && fond.genre === 'poses') this.construirePoses(f, fond);
    if (plan.public) this.construirePublic(f, plan.public);
    if (plan.vols) this.construireVols(f, plan.vols);
    if (plan.statue) this.construireStatue(f, plan.statue);
    // Le tour de la grande bête se trace avant de semer ce qui flotte : rien ne doit dériver sur sa route.
    const route = plan.large && f[plan.large.modele] ? (plan.large.tour.ax !== undefined ? plan.large.tour : this.tourDuLarge(plan.large.tour)) : null;
    if (plan.surface) this.construireSurface(f, plan.surface, route);
    if (plan.large) this.construireLarge(f, plan.large, route);
    if (plan.creature) this.construireCreature(f, plan.creature);
  }

  // ------------------------------------------------------------------ bancs
  /** Des bancs qui tournent en rond près du circuit, une espèce par banc. */
  construireBancs(f, B) {
    const THREE = this.THREE, rnd = suite(B.graine), L = this.piste.longueur, matieres = new Map();
    for (let b = 0; b < B.nombre; b++) {
      // Une espèce peut changer pour elle les réglages du banc (voir js/faune.js).
      const espece = B.especes[b % B.especes.length], commune = typeof espece === 'string';
      const E = commune ? B : { ...B, ...espece }, nom = commune ? espece : espece.modele;
      const modele = f[nom], leger = f[nom + '_loin'] || modele;
      if (!modele) { console.warn('faune : modèle « ' + nom + ' » introuvable, un banc en moins'); continue; }
      const p = this.piste.pointA((b + 0.5) * L / B.nombre);
      let cx, cy, cz, sens, serre = 1;
      if (E.garde === undefined) {
        cx = p.x + (rnd() - 0.5) * E.ecart; cz = p.z + (rnd() - 0.5) * E.ecart;
        cy = clamp(p.y + E.monte[0] + rnd() * E.monte[1], E.profondeur[0], E.profondeur[1]);
        sens = rnd() < 0.5 ? 1 : -1;
      } else {
        // Mers nouvelles : la ronde doit tenir en eau libre, loin du fond, des parois, des arches et des piliers.
        const place = this.placeLibre(p, E, rnd);
        sens = rnd() < 0.5 ? 1 : -1;
        if (!place) continue;
        cx = place.x; cy = place.y; cz = place.z;
        serre = Math.min(1, place.rayon / (E.rayon[0] + E.rayon[1]));
      }
      const n = E.parBanc, banc = new Float32Array(n * 4), nage = new Float32Array(n * 4);
      let rayonMax = 0;
      for (let i = 0; i < n; i++) {
        let rayon = E.rayon[0] + rnd() * E.rayon[1];
        if (serre < 1) rayon *= serre;
        rayonMax = Math.max(rayonMax, rayon);
        banc.set([cx, cy, cz, rayon], i * 4);
        nage.set([rnd() * 6.283, sens * (E.vitesse[0] + rnd() * E.vitesse[1]), (rnd() - 0.5) * E.etage, E.taille[0] + rnd() * E.taille[1]], i * 4);
      }
      const cle = commune ? B : espece;
      let mat = matieres.get(cle);
      if (!mat) {
        mat = this.matiere({ banc: true, ailes: E.ailes, feux: E.lueur, ...E.matiere });
        matieres.set(cle, mat);
      }
      // Deux versions du même banc : le modèle complet de près, sa version allégée (quatre fois moins de triangles) au loin.
      const aBanc = new THREE.InstancedBufferAttribute(banc, 4), aNage = new THREE.InstancedBufferAttribute(nage, 4);
      const sphere = new THREE.Sphere(new THREE.Vector3(cx, cy, cz), rayonMax + 4.5); // la ronde, plus la fuite devant Nao
      const maille = (mod) => {
        const g = this.geometrie(mod, true);
        g.setAttribute('iBanc', aBanc); g.setAttribute('iNage', aNage);
        g.instanceCount = n;
        g.boundingSphere = sphere;
        return this.ajouter(new THREE.Mesh(g, mat));
      };
      const V = E.voir || {};
      this.bancs.push({ pres: maille(modele), loin: maille(leger), centre: sphere.center, voirPres: V.pres ?? 10, voirLoin: V.loin ?? 44, voirDehors: V.dehors ?? 30,
        genre: 'banc', modele: nom, nombre: n, triangles: modele.indices.length / 3, trianglesLoin: leger.indices.length / 3 });
      this.triangles += modele.indices.length / 3 * n;
    }
  }

  /** Cherche, près du point p de la ligne idéale, une place où une ronde tient en eau libre. Rend { x, y, z, rayon } :
      le plus grand rayon dégagé qu'on ait trouvé, ou rien s'il n'y a pas la place. */
  placeLibre(p, E, rnd) {
    const demi = E.etage / 2 + 0.35, rMax = E.rayon[0] + E.rayon[1];
    let mieux = null;
    for (let essai = 0; essai < 10 && !(mieux && mieux.rayon >= rMax); essai++) {
      const k = essai < 9 ? 1 : 0; // dernier essai : sur la ligne idéale elle-même, toujours dégagée
      const x = p.x + (rnd() - 0.5) * E.ecart * k, z = p.z + (rnd() - 0.5) * E.ecart * k;
      let y = clamp(p.y + E.monte[0] + rnd() * E.monte[1], E.profondeur[0], E.profondeur[1]);
      y = Math.min(Math.max(y, hauteur(x, z) + demi + E.garde), E.profondeur[1]);
      const rayon = this.rayonLibre(x, y, z, demi, E.garde, rMax);
      if (!mieux || rayon > mieux.rayon) mieux = { x, y, z, rayon };
    }
    return mieux && mieux.rayon >= Math.min(1.2, E.rayon[0]) ? mieux : null;
  }

  /** Le plus grand disque à plat, centré en (x, y, z) et épais de 2 × demi, où rien de solide n'approche à moins de « garde ». */
  rayonLibre(x, y, z, demi, garde, rMax) {
    const libre = (px, pz) => distance(px, y - demi, pz) >= garde && distance(px, y + demi, pz) >= garde * 0.5;
    if (!libre(x, z)) return 0;
    const anneaux = Math.ceil(rMax / 0.6);
    let rayon = 0;
    for (let i = 1; i <= anneaux; i++) {
      const r = rMax * i / anneaux, n = Math.max(8, Math.ceil(r * 5)); // un point tous les 1,2 m au plus
      for (let k = 0; k < n; k++) {
        const a = k / n * TOUR;
        if (!libre(x + Math.cos(a) * r, z + Math.sin(a) * r)) return rayon;
      }
      rayon = r;
    }
    return rayon;
  }

  // ------------------------------------------------------------------ bêtes du fond
  /** Des crabes qui vont et viennent de côté sur le sable, et dressent leurs pinces quand Nao passe. */
  construireCrabes(f, C) {
    const THREE = this.THREE, rnd = suite(C.graine), L = this.piste.longueur, modele = f[C.modele];
    if (!modele) { console.warn('faune : modèle « ' + C.modele + ' » introuvable'); return; }
    for (let essai = 0; essai < C.essais && this.crabes.length < C.nombre; essai++) {
      const s = rnd() * L, p = this.piste.pointA(s), t = this.piste.tangenteA(s);
      const lat = (rnd() < 0.5 ? -1 : 1) * (C.cote[0] + rnd() * C.cote[1]);
      const x = p.x + t.z * lat, z = p.z - t.x * lat, y = hauteur(x, z);
      // Seulement sur du sable dégagé et à peu près plat : pas dans une roche, pas sur une pente.
      if (y > C.sable || distance(x, y + 0.45, z) < 0.38) continue;
      if (Math.abs(hauteur(x + 0.8, z) - y) > 0.3 || Math.abs(hauteur(x, z + 0.8) - y) > 0.3) continue;
      if (this.crabes.some((c) => Math.hypot(c.x - x, c.z - z) < C.entreEux)) continue;
      const cap = rnd() * 360;
      this.crabes.push({ x, z, cap, course: 1.0 + rnd() * 1.6, phase: rnd() * 6.283, taille: 0.95 + rnd() * 0.45, pas: 0, pinces: 0, cx: Math.cos(cap * DEG), cz: Math.sin(cap * DEG) });
    }
    const n = this.crabes.length;
    this.crabesMesh = new THREE.InstancedMesh(this.geometrie(modele), this.matiere({ crabe: true, ...C.matiere }), n);
    this.crabesMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.crabesAnim = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3);
    this.crabesAnim.setUsage(THREE.DynamicDrawUsage);
    this.crabesMesh.geometry.setAttribute('iCrabe', this.crabesAnim);
    this.crabesMesh.frustumCulled = false;
    this.crabesMesh.count = 0;
    this.ajouter(this.crabesMesh);
    this.trianglesCrabe = modele.indices.length / 3;
  }

  /** Des essaims en suspension près de la ligne : méduses qui pulsent, hippocampes qui se balancent. Ils dérivent sur place et s'écartent devant Nao. */
  construireEssaims(f, M) {
    const THREE = this.THREE, rnd = suite(M.graine), L = this.piste.longueur, modele = f[M.modele], leger = f[M.modele + '_loin'] || modele;
    if (!modele) { console.warn('faune : modèle « ' + M.modele + ' » introuvable'); return; }
    const mat = this.matiere({ meduse: M.meduse, tourne: M.tourne, feux: M.lueur, ...M.matiere }), V = M.voir || {};
    const haut = M.meduse[1] + 0.1, bas = 0.95; // au-dessus et au-dessous de son origine, à la taille 1
    for (let b = 0; b < M.nombre; b++) {
      const s = (b + 0.5 + (rnd() - 0.5) * 0.6) * L / M.nombre, p = this.piste.pointA(s), t = this.piste.tangenteA(s), l = Math.hypot(t.x, t.z) || 1;
      const lat = (rnd() < 0.5 ? -1 : 1) * (M.cote[0] + rnd() * M.cote[1]);
      const cx = p.x + t.z / l * lat, cz = p.z - t.x / l * lat;
      const cy = clamp(p.y + M.monte[0] + rnd() * M.monte[1], hauteur(cx, cz) + M.garde + M.etage / 2 + bas, M.plafond - M.etage / 2 - haut);
      const lieux = [], vies = [];
      for (let essai = 0; essai < M.parEssaim * 6 && lieux.length < M.parEssaim * 4; essai++) {
        const a = rnd() * TOUR, r = Math.sqrt(rnd()) * M.etale, y = cy + (rnd() - 0.5) * M.etage;
        const taille = M.taille[0] + rnd() * M.taille[1], phase = rnd() * TOUR, derive = M.derive[0] + rnd() * M.derive[1], cadence = M.cadence[0] + rnd() * M.cadence[1], teinte = rnd() < 0.5 || M.uneRobe ? 0 : 1;
        const x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r;
        // En pleine eau : ni la cloche hors de l'eau, ni les filaments dans le sable, ni rien de solide à portée de sa dérive.
        if (y + haut * taille > M.plafond || distance(x, y - bas * taille, z) < M.garde || distance(x, y + haut * taille, z) < M.garde * 0.5) continue;
        if (distance(x, y, z) < M.garde + derive) continue;
        lieux.push(x, y, z, taille);
        vies.push(phase, derive, cadence, teinte);
      }
      const n = lieux.length / 4;
      if (!n) continue;
      const aLieu = new THREE.InstancedBufferAttribute(new Float32Array(lieux), 4), aVie = new THREE.InstancedBufferAttribute(new Float32Array(vies), 4);
      const sphere = new THREE.Sphere(new THREE.Vector3(cx, cy, cz), M.etale + M.etage / 2 + M.derive[0] + M.derive[1] + 3.5);
      const maille = (mod) => {
        const g = this.geometrie(mod, true);
        g.setAttribute('iMeduse', aLieu); g.setAttribute('iDerive', aVie);
        g.instanceCount = n;
        g.boundingSphere = sphere;
        return this.ajouter(new THREE.Mesh(g, mat));
      };
      this.bancs.push({ pres: maille(modele), loin: maille(leger), centre: sphere.center, voirPres: V.pres ?? 10, voirLoin: V.loin ?? 44, voirDehors: V.dehors ?? 30,
        genre: 'essaim', modele: M.modele, nombre: n, triangles: modele.indices.length / 3, trianglesLoin: leger.indices.length / 3 });
      this.triangles += modele.indices.length / 3 * n;
    }
  }

  /** Des bêtes couchées sur le relief, hors de l'eau (les phoques, au bord de la banquise). */
  construirePoses(f, P) {
    const THREE = this.THREE, rnd = suite(P.graine), L = this.piste.longueur, modele = f[P.modele];
    if (!modele) { console.warn('faune : modèle « ' + P.modele + ' » introuvable'); return; }
    const demi = (P.matiere && P.matiere.longueur || 1) / 2;
    for (let essai = 0; essai < (P.essais || 400) && this.poses.length < P.nombre; essai++) {
      const s = rnd() * L, p = this.piste.pointA(s), t = this.piste.tangenteA(s), l = Math.hypot(t.x, t.z) || 1;
      const lat = (rnd() < 0.5 ? -1 : 1) * (P.cote[0] + rnd() * P.cote[1]);
      const cap = rnd() * 360, taille = P.taille[0] + rnd() * P.taille[1];
      const x = p.x + t.z / l * lat, z = p.z - t.x / l * lat, y = hauteur(x, z);
      if (y < P.haut[0] || y > P.haut[0] + P.haut[1]) continue; // sur la glace, au-dessus de l'eau
      // À peu près à plat sous tout son corps, du nez à la queue et d'un flanc à l'autre.
      const ax = -Math.sin(cap * DEG), az = Math.cos(cap * DEG), d = demi * taille, e = 0.3 * taille;
      const devant = hauteur(x + ax * d, z + az * d), derriere = hauteur(x - ax * d, z - az * d);
      const droite = hauteur(x + az * e, z - ax * e), gauche = hauteur(x - az * e, z + ax * e);
      if (Math.abs(devant - derriere) > P.pente * 2 * d || Math.abs(droite - gauche) > P.pente * 2 * e) continue;
      if (Math.min(devant, derriere, droite, gauche) < P.haut[0]) continue;
      if (this.poses.some((o) => Math.hypot(o.x - x, o.z - z) < P.entreEux)) continue;
      this.poses.push({ x, y: (y + devant + derriere) / 3 - 0.03 * taille, z, cap, pente: Math.atan2(devant - derriere, 2 * d) / DEG, roulis: Math.atan2(droite - gauche, 2 * e) / DEG, taille });
    }
    const n = this.poses.length;
    if (!n) return;
    this.posesMesh = new THREE.InstancedMesh(this.geometrie(modele), this.matiere({ pose: P.pose, ...P.matiere }), n);
    this.posesMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.posesMesh.frustumCulled = false;
    this.posesMesh.count = 0;
    this.ajouter(this.posesMesh);
    this.posesVoir = P.voir ?? 70;
    this.trianglesPose = modele.indices.length / 3;
  }

  /** Le public des gradins d'une cité : des bêtes assises sur les marches, tournées vers la piste. On relit les gradins du circuit
      (blocs « gradin », js/circuits.js) : chaque marche offre sa largeur libre, du côté du chenal. */
  construirePublic(f, P) {
    const THREE = this.THREE, rnd = suite(P.graine), modele = f[P.modele], leger = f[P.modele + '_loin'] || modele;
    if (!modele) { console.warn('faune : modèle « ' + P.modele + ' » introuvable'); return; }
    const places = [];
    for (const b of blocs()) {
      if (b.genre !== 'gradin' || b.sommet > P.plafond) continue;
      const vers = distPiste(b.x + b.wx, b.z + b.wz) < distPiste(b.x - b.wx, b.z - b.wz) ? 1 : -1; // de quel côté est la piste
      for (let s = -b.long + P.pas; s < b.long - P.pas * 0.5; s += P.pas) {
        const u = s + (rnd() - 0.5) * P.pas * 0.5, w = vers * (b.prof - P.marche * (0.42 + 0.16 * rnd()));
        const x = b.x + b.ux * u + b.wx * w, z = b.z + b.uz * u + b.wz * w, sort = rnd();
        if (distance(x, b.sommet + 0.45, z) < 0.40) continue; // un pilier, une colonne : pas de place
        places.push({ x, y: b.sommet, z, cap: Math.atan2(b.wx * vers, b.wz * vers), tribune: vers * (b.wx + b.wz) > 0 ? 1 : 0, part: (s + b.long) / (2 * b.long), sort });
      }
    }
    places.sort((a, b) => a.sort - b.sort);
    const mat = this.matiere({ public: true, ...P.matiere }), V = P.voir || {}, groupes = new Map();
    for (const q of places.slice(0, P.nombre)) {
      const cle = q.tribune + ' ' + Math.min(P.morceaux - 1, Math.floor(q.part * P.morceaux));
      if (!groupes.has(cle)) groupes.set(cle, []);
      groupes.get(cle).push(q);
    }
    for (const g of groupes.values()) {
      const lieux = [], vies = [], c = new THREE.Vector3(0, 0, 0);
      for (const q of g) {
        lieux.push(q.x, q.y, q.z, P.taille[0] + rnd() * P.taille[1]);
        vies.push(rnd() * TOUR, q.cap + (rnd() - 0.5) * 0.9, P.cadence[0] + rnd() * P.cadence[1], rnd() < 0.5 ? 0 : 1);
        c.x += q.x / g.length; c.y += q.y / g.length; c.z += q.z / g.length;
      }
      const aLieu = new THREE.InstancedBufferAttribute(new Float32Array(lieux), 4), aVie = new THREE.InstancedBufferAttribute(new Float32Array(vies), 4);
      const sphere = new THREE.Sphere(c, Math.max(...g.map((q) => Math.hypot(q.x - c.x, q.y - c.y, q.z - c.z))) + 1.4);
      const maille = (mod) => {
        const m = this.geometrie(mod, true);
        m.setAttribute('iMeduse', aLieu); m.setAttribute('iDerive', aVie);
        m.instanceCount = g.length;
        m.boundingSphere = sphere;
        return this.ajouter(new THREE.Mesh(m, mat));
      };
      this.bancs.push({ pres: maille(modele), loin: maille(leger), centre: sphere.center, voirPres: V.pres ?? 12, voirLoin: V.loin ?? 44, voirDehors: V.dehors ?? 26,
        genre: 'public', modele: P.modele, nombre: g.length, places: g, triangles: modele.indices.length / 3, trianglesLoin: leger.indices.length / 3 });
      this.triangles += modele.indices.length / 3 * g.length;
    }
  }

  /** Des oiseaux qui tournent au-dessus de l'eau, par petits vols, autour d'une tour du circuit. */
  construireVols(f, V) {
    const THREE = this.THREE, rnd = suite(V.graine), modele = f[V.modele], leger = f[V.modele + '_loin'] || modele;
    if (!modele) { console.warn('faune : modèle « ' + V.modele + ' » introuvable'); return; }
    const mat = this.matiere({ banc: true, ailes: V.ailes, ...V.matiere });
    for (const [genre, rayon, haut, tours] of V.autour) {
      const tour = genre < 0 ? { x: 0, z: 0 } : colonnes().find((c) => c.genre === genre);
      if (!tour) continue;
      const sens = rnd() < 0.5 ? 1 : -1, depart = rnd() * TOUR, n = V.parVol, banc = new Float32Array(n * 4), nage = new Float32Array(n * 4);
      for (let i = 0; i < n; i++) {
        banc.set([tour.x, haut, tour.z, rayon + (rnd() - 0.5) * V.serre], i * 4);
        nage.set([depart + (i - n / 2) * 2.6 / rayon + (rnd() - 0.5) * 1.6 / rayon, sens * tours, (rnd() - 0.5) * V.etage, V.taille[0] + rnd() * V.taille[1]], i * 4); // ils volent ensemble : la même allure pour tous
      }
      const aBanc = new THREE.InstancedBufferAttribute(banc, 4), aNage = new THREE.InstancedBufferAttribute(nage, 4);
      const sphere = new THREE.Sphere(new THREE.Vector3(tour.x, haut, tour.z), rayon + V.serre + 4);
      const maille = (mod) => {
        const g = this.geometrie(mod, true);
        g.setAttribute('iBanc', aBanc); g.setAttribute('iNage', aNage);
        g.instanceCount = n;
        g.boundingSphere = sphere;
        return this.ajouter(new THREE.Mesh(g, mat));
      };
      this.bancs.push({ pres: maille(modele), loin: maille(leger), centre: sphere.center, voirPres: rayon + 14, voirLoin: 0, voirDehors: V.dehors ?? 170,
        genre: 'vol', modele: V.modele, nombre: n, triangles: modele.indices.length / 3, trianglesLoin: leger.indices.length / 3 });
      this.triangles += modele.indices.length / 3 * n;
    }
  }

  /** Une statue, debout sur la colonne qui lui sert de socle (son « genre » dans js/circuits.js). Elle ne bouge pas. */
  construireStatue(f, S) {
    const THREE = this.THREE, modele = f[S.modele], socle = colonnes().find((c) => c.genre === S.socle);
    if (!modele || !socle) { console.warn('faune : pas de statue « ' + S.modele + ' »'); return; }
    const m = new THREE.Mesh(this.geometrie(modele), this.matiere(S.matiere));
    m.matrixAutoUpdate = false;
    this.poser(m, socle.x, socle.sommet, socle.z, S.cap, 0, 0, S.taille || 1);
    this.statue = this.ajouter(m);
    this.triangles += modele.indices.length / 3;
  }

  // ------------------------------------------------------------------ ce qui flotte
  /** Bateaux au mouillage, barques à lampions, plaques de banquise, icebergs : ils tanguent sur la houle, on ne s'y cogne pas. */
  construireSurface(f, groupes, route) {
    const THREE = this.THREE;
    for (const G of groupes) {
      const modele = f[G.modele];
      if (!modele) { console.warn('faune : modèle « ' + G.modele + ' » introuvable'); continue; }
      const mat = this.matiere({ feux: G.lueur, ...G.matiere });
      const g = this.geometrie(modele);
      const emprise = this.emprise(modele);
      for (const place of (G.places ? this.mouillages(G) : this.semer(G, emprise, route))) {
        const m = new THREE.Mesh(g, mat);
        m.matrixAutoUpdate = false;
        this.ajouter(m);
        this.bateaux.push({ mesh: m, x: place.x, z: place.z, cap: place.cap, phase: this.bateaux.length * 2.1, taille: place.taille, houle: G.houle || HOULE,
          modele: G.modele, rayon: emprise * place.taille, ligne: G.ligne });
        this.triangles += modele.indices.length / 3;
      }
    }
  }

  /** Le rayon de l'emprise à plat d'un modèle : le sommet le plus éloigné de son axe vertical. */
  emprise(modele) {
    const P = modele.positions;
    let r = 0;
    for (let i = 0; i < P.length; i += 3) r = Math.max(r, Math.hypot(P[i], P[i + 2]));
    return r;
  }

  /** Les mouillages écrits un par un (le récif) : [abscisse le long du tour, écart de côté, biais du cap]. */
  mouillages(G) {
    const places = [];
    for (const [ou, lat, biais] of G.places) {
      const p = this.piste.pointA(ou), t = this.piste.tangenteA(ou);
      const place = { x: p.x + t.z * lat, z: p.z - t.x * lat };
      if (hauteur(place.x, place.z) > G.eau) continue; // pas assez d'eau : on ne pose pas de bateau sur un rocher
      places.push({ x: place.x, z: place.z, cap: Math.atan2(-t.x, t.z) / DEG + biais, taille: 1 });
    }
    return places;
  }

  /** Sème des objets flottants d'après une règle (js/faune.js) : au hasard le long du tour, de côté, là où il y a de l'eau.
      Avec « ligne », tout le bord de l'objet reste à cette distance au moins de la ligne idéale : rien au-dessus du chenal. */
  semer(G, emprise, route) {
    const rnd = suite(G.graine), L = this.piste.longueur, places = [];
    for (let essai = 0; essai < (G.essais || 500) && places.length < G.nombre; essai++) {
      const s = rnd() * L, p = this.piste.pointA(s), t = this.piste.tangenteA(s), l = Math.hypot(t.x, t.z) || 1;
      const lat = (rnd() < 0.5 ? -1 : 1) * (G.cote[0] + rnd() * G.cote[1]);
      const taille = G.taille ? G.taille[0] + rnd() * G.taille[1] : 1;
      const tourne = (rnd() - 0.5) * 2 * (G.biais ?? 180) + (rnd() < 0.5 ? 180 : 0);
      const x = p.x + t.z / l * lat, z = p.z - t.x / l * lat, r = emprise * taille;
      if (G.ou && dansBoucle(x, z) !== (G.ou === 'dedans')) continue; // de quel côté de la boucle : dans le lagon, ou au large
      // La distance d'un disque à la ligne, c'est celle de son centre moins son rayon.
      if (distPiste(x, z) < (G.ligne !== undefined ? G.ligne + r + BALLANT : G.cote[0] - 0.5)) continue;
      if (!this.flotte(x, z, r, G.eau, G.franc) || this.heurte(x, z, r)) continue;
      if (route && Math.abs(this.ecartRoute(route, x, z)) < r + 5) continue; // pas sur le passage de la grande bête
      const gene = (o) => Math.hypot(o.x - x, o.z - z) < o.rayon + r + (G.entreEux || 0);
      if (this.bateaux.some(gene) || places.some(gene)) continue;
      places.push({ x, z, cap: Math.atan2(-t.x, t.z) / DEG + tourne, taille, rayon: r });
    }
    return places;
  }

  /** Y a-t-il de l'eau sous l'objet ? « franc » : sous toute son emprise, pas seulement sous son milieu. */
  flotte(x, z, r, eau, franc) {
    if (hauteur(x, z) > eau) return false;
    if (!franc) return true;
    for (const part of [0.5, 1]) {
      for (let k = 0; k < 12; k++) {
        const a = k / 12 * TOUR;
        if (hauteur(x + Math.cos(a) * r * part, z + Math.sin(a) * r * part) > eau) return false;
      }
    }
    return true;
  }

  /** L'objet toucherait-il un pied d'arche ou un pilier qui crève la surface ? */
  heurte(x, z, r) {
    for (const a of arches()) {
      if (a.y + a.portee + a.tube < -0.5) continue; // toute l'arche est sous l'eau
      const demi = Math.sqrt(Math.max(0, a.portee * a.portee - a.y * a.y)); // là où elle traverse la surface, le long de sa portée
      for (const cote of [-1, 1]) {
        if (Math.hypot(x - (a.x + a.ux * demi * cote), z - (a.z + a.uz * demi * cote)) < r + a.tube * 1.12 + 0.6) return true;
      }
    }
    for (const c of colonnes()) if (c.sommet > -0.5 && Math.hypot(x - c.x, z - c.z) < r + c.rayon + 0.6) return true;
    for (const b of blocs()) {
      if (b.sommet < -0.6 || b.bas > 2.5) continue; // noyé, ou bien au-dessus
      const dx = x - b.x, dz = z - b.z;
      if (Math.hypot(Math.max(0, Math.abs(dx * b.ux + dz * b.uz) - b.long), Math.max(0, Math.abs(dx * b.wx + dz * b.wz) - b.prof)) < r + 0.5) return true;
    }
    return false;
  }

  // ------------------------------------------------------------------ la grande bête du large
  /** Son tour, pour une mer nouvelle : une ellipse autour du circuit, à « marge » mètres au moins de la ligne idéale
      et en eau profonde. On l'agrandit jusqu'à ce que tout son pourtour convienne ; rien si la mer est trop petite. */
  tourDuLarge(R) {
    const L = this.piste.longueur, p = {};
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (let s = 0; s < L; s += 3) {
      this.piste.pointA(s, p);
      x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); z0 = Math.min(z0, p.z); z1 = Math.max(z1, p.z);
    }
    const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
    for (let plus = 0; plus <= 30; plus += 1) {
      const ax = (x1 - x0) / 2 + R.marge + plus, az = (z1 - z0) / 2 + R.marge + plus;
      let bon = true;
      for (let k = 0; k < 120 && bon; k++) {
        const a = k / 120 * TOUR, x = cx + Math.cos(a) * ax, z = cz + Math.sin(a) * az;
        bon = distPiste(x, z) >= R.marge && hauteur(x, z) <= R.eau;
      }
      if (bon) return { cx, cz, ax, az };
    }
    return null;
  }

  /** Écart à plat entre un point et le tour de la grande bête (négatif à l'intérieur). */
  ecartRoute(T, x, z) {
    const a = Math.atan2((z - T.cz) / T.az, (x - T.cx) / T.ax);
    const d = Math.hypot(x - T.cx, z - T.cz), bord = Math.hypot(Math.cos(a) * T.ax, Math.sin(a) * T.az);
    return d - bord;
  }

  /** Une grande bête qui fait le tour de la mer au large et vient crever la surface : baleine, raie manta, narval. */
  construireLarge(f, G, route) {
    const THREE = this.THREE, modele = f[G.modele];
    if (!modele) { console.warn('faune : modèle « ' + G.modele + ' » introuvable'); return; }
    if (!route) { console.warn('faune : pas de place au large pour « ' + G.modele + ' »'); return; }
    this.matBaleine = this.matiere({ ondule: !!G.ondule, ailes: G.ailes, feux: G.lueur, ...G.matiere });
    if (G.ondule) this.matBaleine.uniforms.uOndule.value.set(G.ondule[0], 0, G.ondule[1], G.ondule[2]);
    this.baleine = new THREE.Mesh(this.geometrie(modele), this.matBaleine);
    this.baleine.matrixAutoUpdate = false;
    this.ajouter(this.baleine);
    this.large = { ...G, tour: route };
    this.triangles += modele.indices.length / 3;
  }

  // ------------------------------------------------------------------ la créature des rencontres
  /** Requin, baudroie, léopard de mer : cachée tant que la course ne l'appelle pas (voir js/predateur.js). */
  construireCreature(f, C) {
    const THREE = this.THREE, modele = f[C.modele], charniere = f.charniere || [0, 0];
    if (!modele) { console.warn('faune : modèle « ' + C.modele + ' » introuvable'); return; }
    this.matRequin = this.matiere({ ondule: true, machoire: true, leurre: C.leurre, feux: C.lueur, appoint: C.appoint, ...C.matiere });
    this.matRequin.uniforms.uMachoire.value.set(0, charniere[0], charniere[1]);
    this.matRequin.uniforms.uOndule.value.set(C.ondule[0], 0, C.ondule[1], C.ondule[2]);
    this.requin = new THREE.Mesh(this.geometrie(modele), this.matRequin);
    this.requin.matrixAutoUpdate = false;
    this.requin.frustumCulled = false;
    this.requin.visible = false;
    this.ajouter(this.requin);
    this.nageRequin = 0;
    this.creature = C;
  }

  poser(obj, x, y, z, cap, pente, roulis, taille = 1) {
    this._e.set(-pente * DEG, -cap * DEG, roulis * DEG);
    this._q.setFromEuler(this._e);
    obj.matrix.compose(this._p.set(x, y, z), this._q, this._s.set(taille, taille, taille));
    obj.matrixWorldNeedsUpdate = true;
  }

  /** Montre la créature de la mer en cours (requin, baudroie, léopard de mer) là où la rencontre la place.
      e : { actif, x, y, z, cap, pente, roulis, gueule (0 à 1), allure (m/s), taille }. */
  montrerRequin(e, dt) {
    if (!this.pret || !this.requin) return;
    this.requin.visible = !!(e && e.actif);
    if (!this.requin.visible) return;
    const C = this.creature;
    this.poser(this.requin, e.x, e.y, e.z, e.cap, e.pente, e.roulis, e.taille || 1);
    this.nageRequin += dt * (C.battement[0] + e.allure * C.battement[1]); // la queue bat plus vite quand elle charge
    this.matRequin.uniforms.uOndule.value.y = -this.nageRequin;
    this.matRequin.uniforms.uMachoire.value.x = e.gueule * C.ouverture;
  }

  /** À chaque image : les bancs se montrent de près ou de loin, les bêtes du fond s'animent, ce qui flotte tangue,
      la grande bête fait son tour. nao : position de Nao ; camera : la caméra du jeu. */
  maj(dt, t, nao, camera) {
    if (!this.pret) return;
    this.nao.copy(nao);
    const cam = camera.position, vers = camera.getWorldDirection(this._s);
    const vx = vers.x, vz = vers.z, sous = cam.y < 0;
    // De près, le modèle complet ; plus loin, sa version allégée ; au-delà de 44 m la brume de l'eau les a déjà avalés.
    for (const b of this.bancs) {
      const d = b.centre.distanceTo(cam);
      b.pres.visible = d < b.voirPres;
      b.loin.visible = d >= b.voirPres && d < (sous ? b.voirLoin : b.voirDehors);
    }

    // Crabes : seuls ceux qui sont à portée de vue sont posés et dessinés.
    if (this.crabesMesh) {
      let n = 0;
      const tab = this.crabesAnim.array;
      for (const c of this.crabes) {
        const pres = Math.hypot(c.x - nao.x, c.z - nao.z) < 6.5 && nao.y < -5.5;
        c.pinces += ((pres ? 1 : 0) - c.pinces) * (1 - Math.exp(-5 * dt));
        const marche = 1 - c.pinces; // il s'arrête pour menacer
        c.pas += dt * marche;
        // Seulement ceux qui sont devant la caméra, à moins de 26 m ; entre 26 et 21 m ils sortent du sable en grandissant.
        const ex = c.x - cam.x, ez = c.z - cam.z, loin = Math.hypot(ex, ez);
        if (!sous || loin > 26 || (loin > 6 && ex * vx + ez * vz < loin * 0.3)) continue;
        const taille = c.taille * clamp01((26 - loin) / 5);
        // Il va et vient de côté, le long de l'axe de sa carapace.
        const u = Math.sin(c.pas * 0.42 / c.course + c.phase), vit = Math.cos(c.pas * 0.42 / c.course + c.phase);
        const x = c.x + c.cx * u * c.course, z = c.z + c.cz * u * c.course, y = hauteur(x, z);
        const penteX = (hauteur(x + c.cx * 0.4, z + c.cz * 0.4) - hauteur(x - c.cx * 0.4, z - c.cz * 0.4)) / 0.8;
        this._e.set(0, -c.cap * DEG, Math.atan(penteX) * 1);
        this._q.setFromEuler(this._e);
        this._m.compose(this._p.set(x, y + 0.02 * taille, z), this._q, this._s.set(taille, taille, taille));
        this.crabesMesh.setMatrixAt(n, this._m);
        tab[n * 3] = c.pas * 7.5 * Math.sign(vit || 1); tab[n * 3 + 1] = marche * Math.min(1, Math.abs(vit) * 2.5); tab[n * 3 + 2] = c.pinces;
        n++;
      }
      this.crabesMesh.count = n;
      this.crabesMesh.visible = n > 0;
      if (n) { this.crabesMesh.instanceMatrix.needsUpdate = true; this.crabesAnim.needsUpdate = true; }
      this.crabesVus = n;
    }

    // Bêtes couchées sur la glace : seules celles qui sont à portée de vue, et devant la caméra, sont dessinées.
    if (this.posesMesh) {
      let n = 0;
      for (const o of this.poses) {
        const ex = o.x - cam.x, ez = o.z - cam.z, loin = Math.hypot(ex, ez);
        if (loin > this.posesVoir || (loin > 8 && ex * vx + ez * vz < loin * 0.2)) continue;
        this._e.set(-o.pente * DEG, -o.cap * DEG, o.roulis * DEG);
        this._q.setFromEuler(this._e);
        this._m.compose(this._p.set(o.x, o.y, o.z), this._q, this._s.set(o.taille, o.taille, o.taille));
        this.posesMesh.setMatrixAt(n++, this._m);
      }
      this.posesMesh.count = n;
      this.posesMesh.visible = n > 0;
      if (n) this.posesMesh.instanceMatrix.needsUpdate = true;
      this.posesVues = n;
    }

    // Ce qui flotte tangue et roule doucement sur la houle.
    for (const b of this.bateaux) {
      const h = t * 0.9 + b.phase, H = b.houle;
      this.poser(b.mesh, b.x, Math.sin(h) * H[0] + H[3], b.z, b.cap, Math.sin(h * 0.8 + 1) * H[1], Math.sin(h * 0.63) * H[2], b.taille);
    }

    // La grande bête : un grand tour au large, en venant crever la surface à intervalles réguliers (la baleine sonde
    // toutes les quinze secondes).
    if (this.baleine) {
      const G = this.large, T = G.tour;
      const a = t * G.vitesse + G.depart, ax = T.ax, az = T.az;
      const x = T.cx + Math.cos(a) * ax, z = T.cz + Math.sin(a) * az;
      const cap = Math.atan2(Math.sin(a) * ax, Math.cos(a) * az) / DEG; // elle suit la tangente de son tour
      const k = (t % G.periode) / G.periode, sonde = Math.sin(clamp01(k / G.part) * Math.PI);
      const y = G.repos + G.monte * sonde, pente = Math.cos(clamp01(k / G.part) * Math.PI) * G.pente * (k < G.part ? 1 : 0);
      this.poser(this.baleine, x, y, z, cap, pente, 0);
      if (G.nage) this.matBaleine.uniforms.uOndule.value.y = t * G.nage;
    }
  }
}
