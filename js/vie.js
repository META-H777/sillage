// SILLAGE - la vie du récif : bancs de poissons, crabes sur le sable, bateaux de pêche, baleine au large, requin.
// Les modèles viennent de Blender (Tools/blender/faune.py → modeles/faune.json) : nez vers +Z, dos vers +Y, peints sommet par sommet.
// Ici on les pose, on les anime et on les éclaire avec les mêmes réglages d'eau que le reste du décor (voir js/rendu.js).
import { hauteur, distance } from './recif.js';
import { clamp, clamp01, DEG } from './nage.js';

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
uniform vec4 uOndule;   // ampleur, phase, ondes par mètre, 0 : de côté (poisson, requin) / 1 : de haut en bas (baleine)
uniform vec3 uMachoire; // angle d'ouverture, puis y et z de la charnière
uniform float uLongueur;
varying vec3 vPos; varying vec3 vNor; varying vec3 vCol; varying float vAnim;
${commun}
void main() {
  vec3 p = position, n = normal;
  vAnim = anim; vCol = couleur;
  #ifdef MACHOIRE
    if (anim > 0.5) {
      float c = cos(uMachoire.x), s = sin(uMachoire.x);
      vec2 q = p.yz - uMachoire.yz;
      p.yz = uMachoire.yz + vec2(q.x * c - q.y * s, q.x * s + q.y * c);
      n.yz = vec2(n.y * c - n.z * s, n.y * s + n.z * c);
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
    // La queue bat de côté, plus vite quand le poisson fuit.
    float q = clamp((0.06 - p.z) / 0.28, 0.0, 1.0);
    p.x += 0.045 * q * q * sin(uTemps * (9.0 + 7.0 * smoothstep(5.0, 1.0, dist)) + iNage.x * 7.0 + p.z * 10.0);
    ws = c + (cote * p.x + haut * p.y + av * p.z) * iNage.w;
    nw = cote * n.x + haut * n.y + av * n.z;
  #else
    mat4 M = modelMatrix;
    #ifdef USE_INSTANCING
      M = modelMatrix * instanceMatrix;
    #endif
    ws = (M * vec4(p, 1.0)).xyz;
    nw = mat3(M) * n;
  #endif
  vPos = ws; vNor = nw;
  gl_Position = projectionMatrix * viewMatrix * vec4(ws, 1.0);
}`;

const FS = (commun) => /* glsl */`
uniform float uCaust; uniform float uRim; uniform float uBrillance; uniform float uOpacite;
varying vec3 vPos; varying vec3 vNor; varying vec3 vCol; varying float vAnim;
${commun}
void main() {
  vec3 n = normalize(vNor);
  if (!gl_FrontFacing) n = -n; // les nageoires fines se voient des deux côtés
  vec3 V = normalize(cameraPosition - vPos);
  vec3 albedo = pow(max(vCol, vec3(0.0001)), vec3(2.2));
  vec3 c = eclairer(albedo, n, vPos, V, uCaust, uRim);
  // Peau mouillée, coque vernie : un reflet du côté de la lumière.
  vec3 L = vPos.y < 0.0 ? normalize(vec3(uSoleilDir.x * 0.8, 0.8, uSoleilDir.z * 0.8)) : normalize(uSoleilDir);
  c += uSoleilCouleur * pow(sat(dot(n, normalize(L + V))), 42.0) * uBrillance;
  #ifdef LAMPE
    if (vAnim > 0.5) c = albedo * 2.4 + vec3(0.30, 0.20, 0.06); // lanternes et leurre : ils éclairent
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

export class Vie {
  constructor(THREE, scene, U, commun, piste) {
    this.THREE = THREE; this.scene = scene; this.U = U; this.commun = commun; this.piste = piste;
    this.pret = false;
    this.nao = new THREE.Vector3(0, -999, 0);
    this.triangles = 0;
  }

  matiere(o = {}) {
    const THREE = this.THREE, defines = {};
    for (const d of ['BANC', 'CRABE', 'ONDULE', 'MACHOIRE', 'LAMPE']) if (o[d.toLowerCase()]) defines[d] = '';
    return new THREE.ShaderMaterial({
      defines,
      uniforms: {
        ...this.U,
        uNao: { value: this.nao },
        uOndule: { value: new THREE.Vector4(0, 0, 1, 0) }, uMachoire: { value: new THREE.Vector3(0, 0, 0) }, uLongueur: { value: o.longueur || 1 },
        uCaust: { value: o.caust ?? 0.3 }, uRim: { value: o.rim ?? 0.45 }, uBrillance: { value: o.brillance ?? 0.25 }, uOpacite: { value: 1 },
      },
      vertexShader: VS(this.commun), fragmentShader: FS(this.commun), side: THREE.DoubleSide,
    });
  }

  geometrie(m, instances = false) {
    const THREE = this.THREE, g = instances ? new THREE.InstancedBufferGeometry() : new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(m.positions, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(m.normales, 3));
    g.setAttribute('couleur', new THREE.Float32BufferAttribute(m.couleurs, 3));
    g.setAttribute('anim', new THREE.Float32BufferAttribute(m.anim, 1));
    g.setIndex(m.indices);
    return g;
  }

  async charger() {
    const rep = await fetch('./modeles/faune.json');
    if (!rep.ok) throw new Error('modèle introuvable : faune');
    const f = await rep.json();
    this.construireBancs(f);
    this.construireCrabes(f.crabe);
    this.construireBateaux(f.bateau);
    this.construireBaleine(f.baleine);
    this.construireRequin(f.requin, f.charniere);
    this.pret = true;
  }

  /** Douze bancs de poissons de récif, une espèce par banc, qui tournent près du circuit. */
  construireBancs(f) {
    const THREE = this.THREE, rnd = suite(23), especes = ['clown', 'chirurgien', 'papillon'];
    const mat = this.matiere({ banc: true, caust: 0.35, rim: 0.5, brillance: 0.35 });
    const bancs = 12, parBanc = 12;
    this.bancs = [];
    for (let b = 0; b < bancs; b++) {
      const p = this.piste.pointA((b + 0.5) * this.piste.longueur / bancs);
      const cx = p.x + (rnd() - 0.5) * 9, cz = p.z + (rnd() - 0.5) * 9;
      const cy = clamp(p.y + 0.6 + rnd() * 2.6, -9.5, -1.8);
      const sens = rnd() < 0.5 ? 1 : -1, modele = f[especes[b % 3]], leger = f[especes[b % 3] + '_loin'] || modele;
      const banc = new Float32Array(parBanc * 4), nage = new Float32Array(parBanc * 4);
      let rayonMax = 0;
      for (let i = 0; i < parBanc; i++) {
        const rayon = 1.8 + rnd() * 2.6;
        rayonMax = Math.max(rayonMax, rayon);
        banc.set([cx, cy, cz, rayon], i * 4);
        nage.set([rnd() * 6.283, sens * (0.32 + rnd() * 0.2), (rnd() - 0.5) * 1.7, 0.95 + rnd() * 0.65], i * 4);
      }
      // Deux versions du même banc : le modèle complet de près, sa version allégée (quatre fois moins de triangles) au loin.
      const aBanc = new THREE.InstancedBufferAttribute(banc, 4), aNage = new THREE.InstancedBufferAttribute(nage, 4);
      const sphere = new THREE.Sphere(new THREE.Vector3(cx, cy, cz), rayonMax + 4.5); // la ronde, plus la fuite devant Nao
      const maille = (mod) => {
        const g = this.geometrie(mod, true);
        g.setAttribute('iBanc', aBanc); g.setAttribute('iNage', aNage);
        g.instanceCount = parBanc;
        g.boundingSphere = sphere;
        const m = new THREE.Mesh(g, mat);
        this.scene.add(m);
        return m;
      };
      this.bancs.push({ pres: maille(modele), loin: maille(leger), centre: sphere.center });
      this.triangles += modele.indices.length / 3 * parBanc;
    }
  }

  /** Des crabes qui vont et viennent de côté sur le sable, et dressent leurs pinces quand Nao passe. */
  construireCrabes(modele) {
    const THREE = this.THREE, rnd = suite(77), L = this.piste.longueur;
    this.crabes = [];
    for (let essai = 0; essai < 400 && this.crabes.length < 26; essai++) {
      const s = rnd() * L, p = this.piste.pointA(s), t = this.piste.tangenteA(s);
      const lat = (rnd() < 0.5 ? -1 : 1) * (0.5 + rnd() * 5.5);
      const x = p.x + t.z * lat, z = p.z - t.x * lat, y = hauteur(x, z);
      // Seulement sur du sable dégagé et à peu près plat : pas dans une roche, pas sur une pente.
      if (y > -9 || distance(x, y + 0.45, z) < 0.38) continue;
      if (Math.abs(hauteur(x + 0.8, z) - y) > 0.3 || Math.abs(hauteur(x, z + 0.8) - y) > 0.3) continue;
      if (this.crabes.some((c) => Math.hypot(c.x - x, c.z - z) < 5)) continue;
      const cap = rnd() * 360;
      this.crabes.push({ x, z, cap, course: 1.0 + rnd() * 1.6, phase: rnd() * 6.283, taille: 0.95 + rnd() * 0.45, pas: 0, pinces: 0, cx: Math.cos(cap * DEG), cz: Math.sin(cap * DEG) });
    }
    const n = this.crabes.length;
    this.crabesMesh = new THREE.InstancedMesh(this.geometrie(modele), this.matiere({ crabe: true, caust: 0.9, rim: 0.3, brillance: 0.2 }), n);
    this.crabesMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.crabesAnim = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3);
    this.crabesAnim.setUsage(THREE.DynamicDrawUsage);
    this.crabesMesh.geometry.setAttribute('iCrabe', this.crabesAnim);
    this.crabesMesh.frustumCulled = false;
    this.crabesMesh.count = 0;
    this.scene.add(this.crabesMesh);
    this._m = new THREE.Matrix4(); this._q = new THREE.Quaternion(); this._e = new THREE.Euler(0, 0, 0, 'YXZ'); this._s = new THREE.Vector3(); this._p = new THREE.Vector3();
    this.trianglesCrabe = modele.indices.length / 3;
  }

  /** Trois bateaux de pêche au mouillage, lanterne allumée, une ligne à l'eau. */
  construireBateaux(modele) {
    const THREE = this.THREE;
    this.bateaux = [];
    const mat = this.matiere({ lampe: true, caust: 0.5, rim: 0.25, brillance: 0.5 });
    const g = this.geometrie(modele);
    // Mouillés dans le chenal, le long de la trajectoire et à 6,5 m sur le côté : deux encadrent la zone des sauts.
    for (const [ou, lat, biais] of [[180, -6.5, 8], [210, 6.5, 172], [102, 6.5, -10], [12, -6.5, 186]]) {
      const p = this.piste.pointA(ou), t = this.piste.tangenteA(ou);
      const place = { x: p.x + t.z * lat, z: p.z - t.x * lat };
      if (hauteur(place.x, place.z) > -5) continue; // pas assez d'eau : on ne pose pas de bateau sur un rocher
      const cap = Math.atan2(-t.x, t.z) / DEG + biais;
      const m = new THREE.Mesh(g, mat);
      m.matrixAutoUpdate = false;
      this.scene.add(m);
      this.bateaux.push({ mesh: m, x: place.x, z: place.z, cap, phase: this.bateaux.length * 2.1 });
      this.triangles += modele.indices.length / 3;
    }
  }

  /** Une baleine à bosse qui fait le tour du récif au large : son dos et sa queue sortent de l'eau quand elle sonde. */
  construireBaleine(modele) {
    const THREE = this.THREE;
    this.matBaleine = this.matiere({ ondule: true, longueur: 13, caust: 0.2, rim: 0.4, brillance: 0.6 });
    this.matBaleine.uniforms.uOndule.value.set(0.5, 0, 0.35, 1);
    this.baleine = new THREE.Mesh(this.geometrie(modele), this.matBaleine);
    this.baleine.matrixAutoUpdate = false;
    this.scene.add(this.baleine);
    this.triangles += modele.indices.length / 3;
  }

  /** Le requin des rencontres : caché tant que la course ne l'appelle pas (voir js/predateur.js). */
  construireRequin(modele, charniere) {
    const THREE = this.THREE;
    this.matRequin = this.matiere({ ondule: true, machoire: true, longueur: 3.4, caust: 0.45, rim: 1.1, brillance: 0.5 });
    this.matRequin.uniforms.uMachoire.value.set(0, charniere[0], charniere[1]);
    this.matRequin.uniforms.uOndule.value.set(0.22, 0, 1.9, 0);
    this.requin = new THREE.Mesh(this.geometrie(modele), this.matRequin);
    this.requin.matrixAutoUpdate = false;
    this.requin.frustumCulled = false;
    this.requin.visible = false;
    this.scene.add(this.requin);
    this.nageRequin = 0;
  }

  poser(obj, x, y, z, cap, pente, roulis, taille = 1) {
    this._e.set(-pente * DEG, -cap * DEG, roulis * DEG);
    this._q.setFromEuler(this._e);
    obj.matrix.compose(this._p.set(x, y, z), this._q, this._s.set(taille, taille, taille));
    obj.matrixWorldNeedsUpdate = true;
  }

  /** Montre le requin là où la rencontre le place. e : { actif, x, y, z, cap, pente, roulis, gueule (0 à 1), allure (m/s), taille }. */
  montrerRequin(e, dt) {
    if (!this.pret) return;
    this.requin.visible = !!(e && e.actif);
    if (!this.requin.visible) return;
    this.poser(this.requin, e.x, e.y, e.z, e.cap, e.pente, e.roulis, e.taille || 1);
    this.nageRequin += dt * (3.2 + e.allure * 0.75); // la queue bat plus vite quand il charge
    this.matRequin.uniforms.uOndule.value.y = -this.nageRequin;
    this.matRequin.uniforms.uMachoire.value.x = e.gueule * 0.72;
  }

  /** À chaque image : les crabes marchent, les bateaux tanguent, la baleine sonde. nao : position de Nao ; camera : la caméra du jeu. */
  maj(dt, t, nao, camera) {
    if (!this.pret) return;
    this.nao.copy(nao);
    const cam = camera.position, vers = camera.getWorldDirection(this._s);
    const vx = vers.x, vz = vers.z, sous = cam.y < 0;
    // De près, le modèle complet ; plus loin, sa version allégée ; au-delà de 44 m la brume de l'eau les a déjà avalés.
    for (const b of this.bancs) {
      const d = b.centre.distanceTo(cam);
      b.pres.visible = d < 10;
      b.loin.visible = d >= 10 && d < (sous ? 44 : 30);
    }

    // Crabes : seuls ceux qui sont à portée de vue sont posés et dessinés.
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

    // Bateaux : ils tanguent et roulent doucement sur la houle.
    for (const b of this.bateaux) {
      const h = t * 0.9 + b.phase;
      this.poser(b.mesh, b.x, Math.sin(h) * 0.09 - 0.02, b.z, b.cap, Math.sin(h * 0.8 + 1) * 1.6, Math.sin(h * 0.63) * 3.2);
    }

    // Baleine : un grand tour au large, en sondant toutes les quinze secondes.
    const a = t * 0.028 + 0.6, ax = 96, az = 64;
    const x = Math.cos(a) * ax, z = Math.sin(a) * az;
    const cap = Math.atan2(Math.sin(a) * ax, Math.cos(a) * az) / DEG; // elle suit la tangente de son tour
    const k = (t % 15) / 15, sonde = Math.sin(clamp01(k / 0.42) * Math.PI);
    const y = -2.6 + 2.1 * sonde, pente = Math.cos(clamp01(k / 0.42) * Math.PI) * 24 * (k < 0.42 ? 1 : 0);
    this.poser(this.baleine, x, y, z, cap, pente, 0);
    this.matBaleine.uniforms.uOndule.value.y = t * 1.5;
  }
}
