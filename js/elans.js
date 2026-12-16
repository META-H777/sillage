// SILLAGE - les élans du récif, à l'image : veines de courant, perles d'or, lucioles de la galerie secrète.
// Où ils sont et ce qu'ils font est décidé dans js/recif.js ; ici on les montre.
import { veines, perles, VEINE, GALERIE, GALERIE_FOND, hauteur } from './recif.js';
import { clamp01 } from './nage.js';

/** Hasard qui se répète : les lucioles sont aux mêmes endroits d'une partie à l'autre. */
function suite(graine) {
  let s = graine;
  return () => ((s = (s * 16807) % 2147483647) / 2147483647);
}

const RAYON_VU = 1.15; // le ruban dessiné est un peu plus fin que la veine qui emporte : on est pris avant de le toucher
const COTES = 10;

export class Elans {
  /** emettre(x, y, z, vx, vy, vz, taille, duree, sorte) : la réserve de particules du rendu. */
  constructor(THREE, scene, U, commun, piste, emettre) {
    this.THREE = THREE; this.scene = scene; this.U = U; this.commun = commun; this.emettre = emettre; this.piste = piste;
    this.genrePerles = 'course';
    this.veines = veines();
    this.perles = perles(piste).map((p) => ({ ...p, prise: false, anim: 0, vue: 1 }));
    this.construireVeines();
    this.construirePerles();
    this.construireLucioles();
    this.reserve = 0;
  }

  // ------------------------------------------------------------------ veines
  /** Chaque veine est un tube translucide où filent des filets de lumière ; son entrée s'évase comme un entonnoir. */
  construireVeines() {
    const THREE = this.THREE;
    this.matVeine = (couleur) => new THREE.ShaderMaterial({
      uniforms: { ...this.U, uCouleur: { value: new THREE.Color(...couleur) }, uVif: { value: 1 } },
      vertexShader: /* glsl */`
        attribute float bout;
        varying vec3 vPos; varying vec3 vNor; varying vec2 vUv; varying float vBout;
        uniform float uTemps;
        void main() {
          // Le ruban respire : une onde de gonflement le parcourt vers l'aval.
          vec3 p = position + normal * 0.10 * sin(uv.y * 1.4 - uTemps * 6.0);
          vec4 ws = modelMatrix * vec4(p, 1.0);
          vPos = ws.xyz; vNor = mat3(modelMatrix) * normal; vUv = uv; vBout = bout;
          gl_Position = projectionMatrix * viewMatrix * ws;
        }`,
      fragmentShader: /* glsl */`
        uniform vec3 uCouleur; uniform float uVif;
        varying vec3 vPos; varying vec3 vNor; varying vec2 vUv; varying float vBout;
        ${this.commun}
        void main() {
          vec3 V = normalize(cameraPosition - vPos);
          float f = 1.0 - abs(dot(normalize(vNor), V)); // 1 sur le bord de la silhouette
          float a = vUv.x * 6.2831;
          // Trois gros filets en hélice, sept fins en sens inverse : tous filent vers l'aval.
          float gros = pow(0.5 + 0.5 * sin(a * 3.0 + vUv.y * 1.7 - uTemps * 12.0), 14.0);
          float fins = pow(0.5 + 0.5 * sin(a * 7.0 - vUv.y * 2.9 - uTemps * 19.0 + 1.7), 26.0);
          // Les filets sont des traits qui passent, pas des lignes continues : une onde les hache le long du tube.
          float hache = smoothstep(0.25, 0.75, 0.5 + 0.5 * sin(vUv.y * 0.9 - uTemps * 7.0 + a * 2.0));
          vec3 blanc = mix(uCouleur, vec3(1.0), 0.55);
          vec3 c = uCouleur * (0.012 + 0.11 * pow(f, 3.0)) + blanc * (gros * 0.34 + fins * 0.16) * hache;
          // Tout contre la caméra (on nage dedans), le ruban s'efface : il ne doit jamais voiler l'image.
          float d = distance(vPos, cameraPosition);
          c *= vBout * uVif * visibilite(vPos) * mix(0.04, 1.0, smoothstep(3.0, 11.0, d));
          gl_FragColor = vec4(etalonner(c), 1.0);
          #include <colorspace_fragment>
        }`,
      transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
    });
    const mats = { eau: this.matVeine([0.20, 0.92, 1.0]), secrete: this.matVeine([1.0, 0.36, 0.86]) };
    const haut = new THREE.Vector3(0, 1, 0), t = new THREE.Vector3(), u = new THREE.Vector3(), w = new THREE.Vector3();
    this.veines.forEach((v) => {
      // Un anneau de sommets tous les deux points (1,6 m) : le ruban reste souple pour moitié moins de triangles.
      const tranches = v.pts.filter((_, i) => i % 2 === 0 || i === v.pts.length - 1);
      const n = tranches.length, pos = [], nor = [], uv = [], bout = [], idx = [];
      tranches.forEach((p, i) => {
        t.set(p.tx, p.ty, p.tz);
        u.crossVectors(t, haut).normalize(); w.crossVectors(u, t);
        const depuis = p.s, reste = v.longueur - p.s;
        const r = RAYON_VU * (1 + 0.55 * Math.exp(-depuis / 1.6)) * (0.35 + 0.65 * clamp01(reste / 2.5));
        const fondu = clamp01(depuis / 1.2) * clamp01(reste / 3);
        for (let k = 0; k <= COTES; k++) {
          const an = k / COTES * 6.2832, c = Math.cos(an), s = Math.sin(an);
          const nx = u.x * c + w.x * s, ny = u.y * c + w.y * s, nz = u.z * c + w.z * s;
          pos.push(p.x + nx * r, p.y + ny * r, p.z + nz * r); nor.push(nx, ny, nz); uv.push(k / COTES, p.s); bout.push(fondu);
        }
        if (i < n - 1) for (let k = 0; k < COTES; k++) {
          const a = i * (COTES + 1) + k, b = a + COTES + 1;
          idx.push(a, b, a + 1, a + 1, b, b + 1);
        }
      });
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      g.setAttribute('bout', new THREE.Float32BufferAttribute(bout, 1));
      g.setIndex(idx);
      const m = new THREE.Mesh(g, v.secrete ? mats.secrete : mats.eau);
      m.renderOrder = 9;
      this.scene.add(m);
      v.mesh = m;
      g.computeBoundingSphere();
      v.centre = g.boundingSphere.center; v.portee = g.boundingSphere.radius;
    });
  }

  // ------------------------------------------------------------------ perles
  /** Dix petits anneaux d'or, chacun tendu d'un voile irisé, dessinés en deux appels. */
  construirePerles() {
    const THREE = this.THREE, n = this.perles.length;
    const mat = (voile) => new THREE.ShaderMaterial({
      defines: voile ? { VOILE: '' } : {},
      uniforms: { ...this.U },
      vertexShader: /* glsl */`
        varying vec3 vPos; varying vec3 vNor; varying vec2 vUv;
        void main() {
          vec4 ws = modelMatrix * instanceMatrix * vec4(position, 1.0);
          vPos = ws.xyz; vNor = mat3(modelMatrix * instanceMatrix) * normal; vUv = uv;
          gl_Position = projectionMatrix * viewMatrix * ws;
        }`,
      fragmentShader: /* glsl */`
        varying vec3 vPos; varying vec3 vNor; varying vec2 vUv;
        ${this.commun}
        void main() {
          vec3 V = normalize(cameraPosition - vPos);
          #ifdef VOILE
            // Le voile : une bulle de savon tendue dans l'anneau, presque invisible de face, irisée de biais.
            vec2 q = vUv - 0.5;
            float r = length(q) * 2.0;
            vec3 iris = 0.5 + 0.5 * cos(6.2831 * (r * 1.3 - uTemps * 0.35 + atan(q.y, q.x) * 0.16 + vec3(0.0, 0.33, 0.67)));
            float eclat = pow(0.5 + 0.5 * sin(atan(q.y, q.x) * 6.0 + uTemps * 2.4), 12.0) * smoothstep(0.2, 0.9, r);
            vec3 c = mix(vec3(1.0, 0.80, 0.35), iris, 0.6) * (0.03 + 0.20 * r * r * r) + vec3(1.0, 0.95, 0.75) * eclat * 0.22;
            c *= visibilite(vPos);
          #else
            float f = 1.0 - abs(dot(normalize(vNor), V));
            vec3 or = pow(vec3(1.0, 0.80, 0.30), vec3(2.2));
            float scint = pow(0.5 + 0.5 * sin(vUv.x * 6.2831 * 5.0 - uTemps * 5.0), 10.0);
            vec3 c = or * (0.75 + 0.9 * f * f) + vec3(1.0, 0.97, 0.85) * (pow(f, 4.0) * 0.6 + scint * 0.7);
            c = brume(c * (1.05 + 0.25 * sin(uTemps * 4.0)), vPos);
          #endif
          gl_FragColor = vec4(etalonner(c), 1.0);
          #include <colorspace_fragment>
        }`,
      ...(voile ? { transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide } : {}),
    });
    const r = this.perles[0].rayon;
    this.perlesAnneaux = new THREE.InstancedMesh(new THREE.TorusGeometry(r, 0.11, 6, 28), mat(false), n);
    this.perlesVoiles = new THREE.InstancedMesh(new THREE.CircleGeometry(r - 0.08, 20), mat(true), n);
    this.perlesVoiles.renderOrder = 10;
    for (const m of [this.perlesAnneaux, this.perlesVoiles]) { m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.frustumCulled = false; this.scene.add(m); }
    const o = new THREE.Object3D();
    this.perles.forEach((p) => {
      o.position.set(p.p.x, p.p.y, p.p.z);
      o.lookAt(p.p.x + p.t.x, p.p.y + p.t.y, p.p.z + p.t.z);
      p.q = o.quaternion.clone(); p.pos = o.position.clone();
    });
    this._m = new THREE.Matrix4(); this._s = new THREE.Vector3();
  }

  /** La perle i vient d'être prise : elle éclate en étoiles d'or et se referme. */
  prendre(i) {
    const p = this.perles[i];
    if (!p || p.prise) return;
    p.prise = true; p.anim = 1;
    for (let k = 0; k < 26; k++) {
      const a = Math.random() * 6.283, r = p.rayon * (0.5 + Math.random() * 0.6), c = Math.cos(a), s = Math.sin(a);
      // Dans le plan de l'anneau : à peu près vertical, en travers de la route.
      const cx = -p.t.z * c, cz = p.t.x * c;
      this.emettre(p.p.x + cx * r, p.p.y + s * r, p.p.z + cz * r, cx * 2.4 + p.t.x * 3, s * 2.4, cz * 2.4 + p.t.z * 3, 0.07 + Math.random() * 0.08, 0.7 + Math.random() * 0.6, 3);
    }
  }

  /** Nouveau tour, nouvelle course : toutes les perles reviennent. */
  rendre() { this.perles.forEach((p) => { p.prise = false; }); }

  /** Change le jeu de perles (la Chasse aux perles a son propre collier) ; sans rien, remet celles de la course. */
  changerPerles(liste = null) {
    const genre = liste ? 'chasse' : 'course';
    if (this.genrePerles === genre) { this.rendre(); return; }
    this.genrePerles = genre;
    for (const m of [this.perlesAnneaux, this.perlesVoiles]) { this.scene.remove(m); m.geometry.dispose(); m.material.dispose(); }
    this.perles = (liste || perles(this.piste)).map((p) => ({ ...p, prise: false, anim: 0, vue: 1 }));
    this.construirePerles();
  }

  // ------------------------------------------------------------------ lucioles
  /** La galerie secrète : des lucioles qui flottent dans le canyon et des polypes qui luisent sur ses parois. */
  construireLucioles() {
    const THREE = this.THREE, rnd = suite(311), pos = [], info = [], teinte = [];
    const TEINTES = [[0.35, 1.0, 0.95], [1.0, 0.42, 0.85], [1.0, 0.86, 0.40], [0.55, 0.70, 1.0]];
    const segs = [];
    let total = 0;
    for (let i = 0; i < GALERIE.length - 1; i++) { const [ax, az] = GALERIE[i], [bx, bz] = GALERIE[i + 1], l = Math.hypot(bx - ax, bz - az); segs.push({ ax, az, bx, bz, l }); total += l; }
    const pointA = (d) => { for (const s of segs) { if (d <= s.l) return { x: s.ax + (s.bx - s.ax) * d / s.l, z: s.az + (s.bz - s.az) * d / s.l, nx: -(s.bz - s.az) / s.l, nz: (s.bx - s.ax) / s.l }; d -= s.l; } return null; };
    for (let k = 0; k < 640; k++) {
      // Plus rares près des bouches (quelques-unes s'échappent : c'est l'indice), denses au coeur.
      const d = 4 + rnd() * (total - 8), q = pointA(d);
      if (!q) continue;
      const coeur = clamp01((d - 6) / 12) * clamp01((total - 6 - d) / 12);
      if (rnd() > 0.25 + 0.75 * coeur) continue;
      const polype = rnd() < 0.42, cote = rnd() < 0.5 ? -1 : 1;
      const large = polype ? cote * (2.5 + rnd() * 1.6) : (rnd() - 0.5) * 3.6;
      const x = q.x + q.nx * large, z = q.z + q.nz * large, sol = hauteur(x, z);
      if (sol > -1.5) continue;
      const y = polype ? sol + 0.12 : Math.max(sol + 0.5, GALERIE_FOND + 0.6 + rnd() * 6.2);
      if (y > -0.8) continue;
      const c = TEINTES[Math.floor(rnd() * TEINTES.length)];
      pos.push(x, y, z); teinte.push(...c);
      info.push(rnd() * 6.283, polype ? 0 : 1, polype ? 0.13 + rnd() * 0.12 : 0.06 + rnd() * 0.06); // phase, mobile, taille
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('teinte', new THREE.Float32BufferAttribute(teinte, 3));
    g.setAttribute('info', new THREE.Float32BufferAttribute(info, 3));
    this.lucioles = new THREE.Points(g, new THREE.ShaderMaterial({
      uniforms: { ...this.U, uHaut: { value: 800 } },
      vertexShader: /* glsl */`
        attribute vec3 teinte; attribute vec3 info;
        uniform float uTemps; uniform float uHaut;
        varying vec3 vTeinte; varying float vVif; varying vec3 vPos;
        void main() {
          vec3 p = position;
          // Les lucioles flânent ; les polypes restent sur leur roche et battent lentement.
          float t = uTemps * 0.6 + info.x;
          p += info.y * vec3(sin(t * 1.3) * 0.5, sin(t * 0.9 + 1.7) * 0.35, cos(t * 1.1) * 0.5);
          vVif = mix(0.55 + 0.45 * sin(uTemps * 1.6 + info.x), 0.35 + 0.65 * pow(0.5 + 0.5 * sin(uTemps * 3.1 + info.x * 3.0), 2.0), info.y);
          vTeinte = teinte; vPos = p;
          vec4 mv = viewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * mv;
          gl_PointSize = clamp(info.z * uHaut / max(0.5, -mv.z), 1.5, 26.0);
        }`,
      fragmentShader: /* glsl */`
        varying vec3 vTeinte; varying float vVif; varying vec3 vPos;
        ${this.commun}
        void main() {
          float d = length(gl_PointCoord - 0.5) * 2.0;
          float halo = pow(max(0.0, 1.0 - d), 2.2), coeur = smoothstep(0.35, 0.0, d);
          vec3 c = pow(vTeinte, vec3(2.2)) * halo * 0.75 + vec3(1.0) * coeur * 0.5;
          c *= vVif * visibilite(vPos);
          gl_FragColor = vec4(etalonner(c), 1.0);
          #include <colorspace_fragment>
        }`,
      transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
    }));
    this.lucioles.renderOrder = 9;
    this.lucioles.frustumCulled = false;
    this.scene.add(this.lucioles);
    this.nbLucioles = pos.length / 3;
  }

  // ------------------------------------------------------------------ à chaque image
  /** dt : durée de l'image ; cam : position de la caméra ; hauteurPx : hauteur de l'image en pixels. */
  maj(dt, cam, hauteurPx) {
    const sous = cam.y < 0;
    this.lucioles.visible = sous && Math.abs(cam.x) < 75 && cam.z < 10;
    this.lucioles.material.uniforms.uHaut.value = hauteurPx;

    // Veines : cachées hors de l'eau et au loin ; de près, des étoiles filent dedans.
    this.reserve = Math.min(3, this.reserve + dt * 46);
    for (const v of this.veines) {
      const d = v.centre.distanceTo(cam) - v.portee;
      v.mesh.visible = sous && d < 52;
      if (!v.mesh.visible || d > 26) continue;
      while (this.reserve >= 1 && Math.random() < 0.5) {
        this.reserve -= 1;
        const p = v.pts[Math.floor(Math.random() * (v.pts.length - 6))], a = Math.random() * 6.283, r = Math.random() * RAYON_VU * 0.8, f = VEINE.force * (0.7 + Math.random() * 0.6);
        this.emettre(p.x + Math.cos(a) * r * p.tz, p.y + Math.sin(a) * r, p.z - Math.cos(a) * r * p.tx, p.tx * f, p.ty * f, p.tz * f, 0.035 + Math.random() * 0.05, 0.5 + Math.random() * 0.5, 3);
      }
    }

    // Perles : elles respirent ; une perle prise se referme en un quart de seconde et attend le tour suivant.
    const t = this.U.uTemps.value;
    this.perles.forEach((p, i) => {
      p.anim = Math.max(0, p.anim - dt * 4);
      const cible = p.prise ? 0 : 1;
      p.vue += (cible - p.vue) * (1 - Math.exp(-(p.prise ? 14 : 5) * dt));
      const e = p.vue * (1 + 0.05 * Math.sin(t * 3 + i * 1.7)) * (1 + p.anim * 0.7);
      this._m.compose(p.pos, p.q, this._s.set(e, e, e));
      this.perlesAnneaux.setMatrixAt(i, this._m);
      this.perlesVoiles.setMatrixAt(i, this._m);
      // Une étoile s'en détache de temps en temps : de loin, c'est ce scintillement qu'on repère.
      if (!p.prise && Math.random() < dt * 2.2 && p.pos.distanceTo(cam) < 38) {
        const a = Math.random() * 6.283;
        this.emettre(p.p.x - p.t.z * Math.cos(a) * p.rayon, p.p.y + Math.sin(a) * p.rayon, p.p.z + p.t.x * Math.cos(a) * p.rayon, 0, 0.1, 0, 0.05 + Math.random() * 0.05, 0.8 + Math.random() * 0.7, 3);
      }
    });
    this.perlesAnneaux.instanceMatrix.needsUpdate = true;
    this.perlesVoiles.instanceMatrix.needsUpdate = true;
  }
}
