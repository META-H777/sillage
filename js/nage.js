// SILLAGE - la nage de Nao. Parti du moteur du prototype (GDD V1), réglé depuis pour un pilotage nerveux :
// plus de vitesse, un cap vif, et une trajectoire qui dérape quand on tourne fort.
// Repère : x à gauche du cap nord, y vers le haut, z vers le nord. Lacet positif = virage à droite.
// Une seule équation de vitesse : dv/dt = poussée - traînée * v².

export const DEG = Math.PI / 180;

/** Tous les réglages de nage, au même endroit. On règle ici, jamais dans le code. */
export const REGLAGES = {
  // Nage
  thrust: 7.4, dragSwim: 0.074, dragGlide: 0.03,
  surfaceDragMul: 1.6, surfaceDepth: 0.6, brakeDragMul: 4, turnDragMul: 1.6,
  yawRateLow: 170, yawRateHigh: 105, yawSpeedLow: 7, yawSpeedHigh: 19,
  pitchRate: 125, pitchLimit: 60, glideYawMul: 0.7, maxSpeed: 26,
  // Adhérence : la trajectoire suit le nez avec un retard qui grandit avec la vitesse (1/grip secondes).
  // À fond et braqué, Nao dérape vers l'extérieur ; le dérapage freine (slipDrag × sin² de l'angle de dérive).
  gripLow: 8, gripHigh: 2.7, gripSpeedLow: 8, gripSpeedHigh: 18, slipDrag: 5.5,
  autoLevelDelay: 0.6, autoLevelRate: 60,
  // Battement
  beatPeriod: 0.6, perfectWindow: 0.07, goodWindow: 0.14,
  impulsePerfect: 3.4, impulseGood: 2.1, impulseMiss: 0.6,
  costPerfect: 3, costGood: 4, costMiss: 5, minKickInterval: 0.3, impulseSpread: 0.1,
  // Chaîne : chaque battement parfait d'affilée renforce les suivants (+4 % par cran, 8 crans au plus).
  // Un battement raté, un rythme abandonné ou un choc de face la remet à zéro ; un saut la met en attente.
  chainStep: 0.055, chainMax: 8,
  // Souffle
  breathCapacity: 100, breathDrain: 2.5, spinCost: 8, breathAlert: 25, emptySpeedCap: 4, breatheDepth: 0.3,
  // Saut
  minJumpSpeed: 6, minJumpPitch: 15, gravity: 9.81, strandHop: 7, strandLift: 4.5, airPitchRate: 90, airAutoAlignRate: 45,
  cleanEntryAngle: 15, okEntryAngle: 40, cleanEntryBonus: 2.5, spinEntryBonus: 4,
  okEntryKeep: 0.85, flatEntryKeep: 0.55, boostDragMul: 0.5, boostDuration: 1.5,
  // Vrille
  spinDuration: 0.45, spinCooldown: 1.0, spinPerfectWindow: 0.06, spinGoodWindow: 0.12,
  spinPerfectBonus: 3, spinGoodBonus: 1.5, spinYawMul: 0.5, spinRadiusMul: 0.7,
  // Collisions
  radius: 0.45, grazeAngle: 8, glanceAngle: 30, frontalAngle: 60,
  glanceLoss: 0.25, frontalLoss: 0.7, stunDuration: 0.5, stunRepos: 1.0, collisionCooldown: 0.3,
  // Courants
  currentBlend: 0.3,
};

export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
export const lerp = (a, b, t) => a + (b - a) * clamp01(t);
export const invLerp = (a, b, v) => (a === b ? 0 : clamp01((v - a) / (b - a)));
export const moveTowards = (v, target, step) => (Math.abs(target - v) <= step ? target : v + Math.sign(target - v) * step);
export const smoothstep = (a, b, x) => { const t = invLerp(a, b, x); return t * t * (3 - 2 * t); };
export const deltaAngle = (a, b) => { let d = (b - a) % 360; if (d > 180) d -= 360; if (d < -180) d += 360; return d; };

/** Commandes d'un pas de simulation. */
export function commandesVides() {
  return { sx: 0, sy: 0, kick: false, kickAge: 0, glide: false, spin: 0, brake: false };
}

const SKIN = 0.02;
/** En glissant le long d'une paroi, la route s'en écarte de cette fraction : assez pour ne jamais rester collé. */
const DECOLLE = 0.03;

export class Moteur {
  constructor(reglages = REGLAGES) {
    this.T = reglages;
    this.monde = null;       // { courant(p, out), lancer(p, rayon, dir, distance, hit), degager(p, rayon) }
    this.autoLevel = true;
    this.pos = { x: 0, y: 0, z: 0 };
    this.airVel = { x: 0, y: 0, z: 0 };
    this.courant = { x: 0, y: 0, z: 0 };
    this.evenements = {};    // battement, vrilleBonus, vrille, respire, saut, entree, choc
    this._dir = { x: 0, y: 0, z: 0 };
    this._q = { x: 0, y: 0, z: 0 };
    this.cale = false;       // calé contre un obstacle : rien n'a avancé à ce pas
    this.contact = false;    // a touché une paroi à ce pas
    this._hit = { nx: 0, ny: 1, nz: 0, distance: 0 };
    this._cible = { x: 0, y: 0, z: 0 };
    this._nez = { x: 0, y: 0, z: 0 };
    this.route = { x: 0, y: 0, z: 1 }; // direction réelle du déplacement dans l'eau : elle court après le nez
    this.derive = 0;                   // angle entre le nez et la route, en degrés ; positif quand le nez est à droite de la route
    this.reset(0, 0, 0, 0);
  }

  emettre(nom, a) { const f = this.evenements[nom]; if (f) f(a); }

  get vrilleEnCours() { return this.clock < this.spinEnd; }
  get boost() { return this.clock < this.boostUntil; }
  get sonne() { return this.clock < this.stunUntil; }
  get progresVrille() { return this.vrilleEnCours ? clamp01((this.clock - this.spinStart) / this.T.spinDuration) : 0; }
  get souffle01() { return clamp01(this.breath / this.T.breathCapacity); }

  /** Direction du nez. */
  avant(out) {
    const cy = Math.cos(this.yaw * DEG), sy = Math.sin(this.yaw * DEG);
    const cp = Math.cos(this.pitch * DEG), sp = Math.sin(this.pitch * DEG);
    out.x = -sy * cp; out.y = sp; out.z = cy * cp;
    return out;
  }

  /** Cap de la route réelle (degrés) : celui du nez quand rien ne dérape. */
  get capRoute() { return this.airborne ? this.yaw : Math.atan2(-this.route.x, this.route.z) / DEG; }

  /** Vitesse réelle dans le monde, courant compris. */
  get vitesseMonde() {
    if (this.airborne) return Math.hypot(this.airVel.x, this.airVel.y, this.airVel.z);
    const f = this.route;
    return Math.hypot(f.x * this.speed + this.courant.x, f.y * this.speed + this.courant.y, f.z * this.speed + this.courant.z);
  }

  reset(x, y, z, yaw) {
    this.pos.x = x; this.pos.y = y; this.pos.z = z;
    this.yaw = yaw; this.pitch = 0; this.speed = 0;
    this.airborne = false;
    this.airVel.x = this.airVel.y = this.airVel.z = 0;
    this.breath = this.T.breathCapacity;
    this.clock = 0;
    this.lastKickTime = -10;
    this.lastKickQuality = 1;
    this.chain = 0;
    this.chainHold = false;
    this.gliding = this.braking = false;
    this.spinStart = this.spinEnd = -10;
    this.spinDir = 0;
    this.boostUntil = this.stunUntil = -10;
    this.courant.x = this.courant.y = this.courant.z = 0;
    this.yawRate = 0;
    this.pendingImpulse = 0;
    this.noPitchInputTime = 0;
    this.lastCollisionTime = -10;
    this.spinBonusUsed = true;
    this.spinInAir = false;
    this.airSpinDone = false;
    this.avant(this.route);
    this.derive = 0;
  }

  /** Au signal du départ : un battement posé pile sur le « GO » est jugé parfait. */
  armerDepart() { this.lastKickTime = this.clock - this.T.beatPeriod; }

  pas(c, dt) {
    this.clock += dt;
    if (this.sonne) c = commandesVides();
    if (this.airborne) this.pasAir(c, dt); else this.pasEau(c, dt);
  }

  // ------------------------------------------------------------------ eau
  pasEau(c, dt) {
    const T = this.T;
    const sonne = this.sonne;
    const vide = this.breath <= 0;

    if (c.spin !== 0) this.tenterVrille(c.spin, false);
    if (c.kick) this.tenterBattement(c.kickAge);

    this.braking = c.brake;
    this.gliding = c.glide && !c.brake;

    // Cap
    let yawMax = lerp(T.yawRateLow, T.yawRateHigh, invLerp(T.yawSpeedLow, T.yawSpeedHigh, this.speed));
    if (this.gliding) yawMax *= T.glideYawMul;
    if (this.vrilleEnCours) yawMax *= T.spinYawMul;
    const sx = clamp(c.sx, -1, 1);
    this.yawRate = sx * yawMax;
    this.yaw = ((this.yaw + this.yawRate * dt + 180) % 360 + 360) % 360 - 180;

    const pitchInput = clamp(c.sy, -1, 1);
    if (vide) {
      // Jauge vide : le dauphin remonte tout seul.
      this.pitch = moveTowards(this.pitch, 40, 120 * dt);
    } else if (Math.abs(pitchInput) > 0.05) {
      this.noPitchInputTime = 0;
      this.pitch += pitchInput * T.pitchRate * dt;
    } else {
      this.noPitchInputTime += dt;
      if (this.autoLevel && this.noPitchInputTime > T.autoLevelDelay) this.pitch = moveTowards(this.pitch, 0, T.autoLevelRate * dt);
    }
    this.pitch = clamp(this.pitch, -T.pitchLimit, T.pitchLimit);

    // Route : elle rejoint le nez d'autant plus lentement qu'on va vite. Entre les deux, Nao dérape.
    const nez = this.avant(this._nez), r = this.route;
    const tenue = 1 - Math.exp(-lerp(T.gripLow, T.gripHigh, invLerp(T.gripSpeedLow, T.gripSpeedHigh, this.speed)) * dt);
    r.x += (nez.x - r.x) * tenue; r.y += (nez.y - r.y) * tenue; r.z += (nez.z - r.z) * tenue;
    const rl = Math.hypot(r.x, r.y, r.z) || 1;
    r.x /= rl; r.y /= rl; r.z /= rl;
    const aligne = clamp(nez.x * r.x + nez.y * r.y + nez.z * r.z, -1, 1);
    this.derive = Math.acos(aligne) / DEG * (r.x * nez.z - r.z * nez.x >= 0 ? 1 : -1);

    // Vitesse : dv/dt = T - c v²
    let drag = this.gliding ? T.dragGlide : T.dragSwim;
    const thrust = (this.gliding || this.braking || sonne) ? 0 : T.thrust;
    if (this.braking) drag = T.dragSwim * T.brakeDragMul;
    const lock = Math.abs(sx);
    drag *= 1 + (T.turnDragMul - 1) * lock * lock + T.slipDrag * (1 - aligne * aligne);
    if (this.pos.y > -T.surfaceDepth) drag *= T.surfaceDragMul;
    if (this.boost) drag *= T.boostDragMul;

    this.speed += (thrust - drag * this.speed * this.speed) * dt;

    if (this.pendingImpulse > 0) {
      const release = Math.min(this.pendingImpulse, this.pendingImpulse * dt / Math.max(dt, T.impulseSpread) + 0.02);
      this.speed += release;
      this.pendingImpulse -= release;
    }

    if (vide && this.speed > T.emptySpeedCap) this.speed = moveTowards(this.speed, T.emptySpeedCap, 18 * dt);
    this.speed = clamp(this.speed, 0, T.maxSpeed);

    // Souffle
    this.breath = Math.max(0, this.breath - T.breathDrain * dt);

    // Courants
    const cible = this._cible;
    cible.x = cible.y = cible.z = 0;
    if (this.monde) this.monde.courant(this.pos, cible);
    const k = 1 - Math.exp(-3 * dt / Math.max(0.01, T.currentBlend));
    this.courant.x += (cible.x - this.courant.x) * k;
    this.courant.y += (cible.y - this.courant.y) * k;
    this.courant.z += (cible.z - this.courant.z) * k;

    const f = this.route;
    this.deplacer((f.x * this.speed + this.courant.x) * dt, (f.y * this.speed + this.courant.y) * dt, (f.z * this.speed + this.courant.z) * dt);
    if (this.cale) this.speed *= Math.exp(-5 * dt); // contre un obstacle, la vitesse tombe : on ne nage pas sur place

    // Surface
    if (this.pos.y >= -T.breatheDepth) this.respirer();
    if (this.pos.y > 0) {
      if (this.speed >= T.minJumpSpeed && this.pitch >= T.minJumpPitch && !sonne) {
        this.airborne = true;
        const g = this.route;
        this.airVel.x = g.x * this.speed + this.courant.x;
        this.airVel.y = g.y * this.speed + this.courant.y;
        this.airVel.z = g.z * this.speed + this.courant.z;
        this.airSpinDone = false;
        this.spinInAir = this.vrilleEnCours;
        this.gliding = this.braking = false;
        this.chainHold = true;
        this.emettre('saut');
      } else {
        this.pos.y = -0.05;
        if (this.pitch > 0) this.pitch = 0;
      }
    }
  }

  // ------------------------------------------------------------------ air
  pasAir(c, dt) {
    const T = this.T;
    if (c.spin !== 0) this.tenterVrille(c.spin, true);
    if (this.spinInAir && !this.vrilleEnCours && this.spinEnd > 0 && !this.airSpinDone && this.clock - this.spinEnd < 2) this.airSpinDone = true;

    this.airVel.y -= T.gravity * dt;
    this.deplacer(this.airVel.x * dt, this.airVel.y * dt, this.airVel.z * dt);
    // Retombé sur la berge ou sur un rocher qui dépasse de l'eau : Nao ne reste pas échoué, il rebondit vers le chenal.
    if (this.contact && this.pos.y > 0.02) {
      const v = this._cible;
      v.x = v.z = 0;
      if (this.monde && this.monde.versEau) this.monde.versEau(this.pos, v);
      if (Math.hypot(v.x, v.z) < 0.5) { v.x = -Math.sin(this.yaw * DEG); v.z = Math.cos(this.yaw * DEG); }
      this.airVel.x = v.x * T.strandHop; this.airVel.z = v.z * T.strandHop; this.airVel.y = T.strandLift;
    }

    const horizontal = Math.hypot(this.airVel.x, this.airVel.z);
    const velPitch = Math.atan2(this.airVel.y, Math.max(0.001, horizontal)) / DEG;
    this.pitch = moveTowards(this.pitch, velPitch, T.airAutoAlignRate * dt);
    this.pitch += clamp(c.sy, -1, 1) * T.airPitchRate * dt;
    this.pitch = clamp(this.pitch, -89, 89);
    if (horizontal > 0.1) this.yaw = Math.atan2(-this.airVel.x, this.airVel.z) / DEG;
    this.yawRate = 0;
    this.breath = T.breathCapacity;

    if (this.pos.y <= 0 && this.airVel.y < 0) {
      const misalign = Math.abs(deltaAngle(this.pitch, velPitch));
      let speed = Math.hypot(this.airVel.x, this.airVel.y, this.airVel.z);
      let qualite;
      if (misalign < T.cleanEntryAngle && !this.vrilleEnCours) {
        const avecVrille = this.airSpinDone;
        qualite = avecVrille ? 'propreVrille' : 'propre';
        speed += avecVrille ? T.spinEntryBonus : T.cleanEntryBonus;
        this.boostUntil = this.clock + T.boostDuration;
      } else if (misalign < T.okEntryAngle) {
        qualite = 'correcte';
        speed *= T.okEntryKeep;
      } else {
        qualite = 'plat';
        speed *= T.flatEntryKeep;
      }
      this.airborne = false;
      this.speed = Math.min(speed, T.maxSpeed);
      this.pitch = clamp(velPitch, -T.pitchLimit, T.pitchLimit);
      this.pos.y = Math.min(this.pos.y, -0.01);
      this.courant.x = this.courant.y = this.courant.z = 0;
      this.noPitchInputTime = 0;
      this.spinInAir = false;
      this.avant(this.route); this.derive = 0;
      this.emettre('entree', qualite);
    }
  }

  // ------------------------------------------------------------------ actions
  tenterBattement(age) {
    const T = this.T;
    const kickTime = this.clock - Math.max(0, age);
    const since = kickTime - this.lastKickTime;
    if (since < T.minKickInterval || this.breath <= 0) return;

    const froid = since > T.beatPeriod * 2;
    let q; // 0 raté, 1 bon, 2 parfait
    if (froid) q = 1; // rythme repris à froid
    else {
      const err = Math.abs(since - T.beatPeriod);
      q = err <= T.perfectWindow ? 2 : err <= T.goodWindow ? 1 : 0;
    }
    if (q === 2) this.chain = Math.min(T.chainMax, this.chain + 1);
    else if (q === 0 || (froid && !this.chainHold)) this.chain = 0;
    this.chainHold = false;
    let impulse = q === 2 ? T.impulsePerfect : q === 1 ? T.impulseGood : T.impulseMiss;
    if (q > 0) impulse *= 1 + T.chainStep * this.chain;
    const cost = q === 2 ? T.costPerfect : q === 1 ? T.costGood : T.costMiss;
    this.breath = Math.max(0, this.breath - cost);
    this.pendingImpulse += impulse;
    this.lastKickTime = kickTime;
    this.lastKickQuality = q;

    if (!this.spinBonusUsed && !this.spinInAir) {
      const err = Math.abs(kickTime - this.spinEnd);
      if (err <= T.spinGoodWindow) {
        const parfait = err <= T.spinPerfectWindow;
        this.pendingImpulse += parfait ? T.spinPerfectBonus : T.spinGoodBonus;
        this.spinBonusUsed = true;
        this.emettre('vrilleBonus', parfait);
      }
    }
    this.emettre('battement', q);
  }

  tenterVrille(dir, enAir) {
    const T = this.T;
    if (this.vrilleEnCours || this.clock < this.spinEnd + T.spinCooldown) return;
    if (!enAir) {
      if (this.breath < T.spinCost) return;
      this.breath -= T.spinCost;
    }
    this.spinDir = dir > 0 ? 1 : -1;
    this.spinStart = this.clock;
    this.spinEnd = this.clock + T.spinDuration;
    this.spinBonusUsed = enAir;
    this.spinInAir = enAir;
    this.emettre('vrille');
  }

  respirer() {
    const bas = this.breath < this.T.breathCapacity - 5;
    this.breath = this.T.breathCapacity;
    if (bas) this.emettre('respire');
  }

  // ------------------------------------------------------------------ déplacement
  deplacer(dx, dy, dz) {
    let distance = Math.hypot(dx, dy, dz);
    if (distance < 1e-6) return;
    const p = this.pos;
    this.cale = this.contact = false;
    if (!this.monde) { p.x += dx; p.y += dy; p.z += dz; return; }

    const T = this.T;
    const rayon = T.radius * (this.vrilleEnCours ? T.spinRadiusMul : 1);
    const d = this._dir;
    d.x = dx / distance; d.y = dy / distance; d.z = dz / distance;
    const hit = this._hit;
    let fait = 0, parois = 0, glisse = false, ax = 0, ay = 0, az = 0;
    for (let i = 0; i < 3 && distance > 1e-5; i++) {
      if (!this.monde.lancer(p, rayon, d, distance + SKIN, hit)) {
        p.x += d.x * distance; p.y += d.y * distance; p.z += d.z * distance;
        fait += distance; distance = 0;
        break;
      }
      const parcours = Math.max(0, hit.distance - SKIN);
      p.x += d.x * parcours; p.y += d.y * parcours; p.z += d.z * parcours;
      fait += parcours; distance -= parcours;

      const dot = d.x * hit.nx + d.y * hit.ny + d.z * hit.nz;
      const angle = Math.asin(clamp01(-dot)) / DEG;
      if (i === 0) this.choc(angle, hit);

      // Glissement le long de la paroi. À la deuxième paroi (le creux entre un rocher et le fond), glisser sur l'une
      // renvoie dans l'autre : on suit alors le pli entre les deux.
      let sx = d.x - hit.nx * dot, sy = d.y - hit.ny * dot, sz = d.z - hit.nz * dot;
      if (parois > 0) {
        const cx = ay * hit.nz - az * hit.ny, cy = az * hit.nx - ax * hit.nz, cz = ax * hit.ny - ay * hit.nx, cl = Math.hypot(cx, cy, cz);
        if (cl > 0.05) { const k = (d.x * cx + d.y * cy + d.z * cz) / (cl * cl); sx = cx * k; sy = cy * k; sz = cz * k; }
      }
      let sl = Math.hypot(sx, sy, sz);
      glisse = sl >= 0.05;
      if (!glisse) {
        // De face : pas de glissement possible. Nao se range le long de la paroi au lieu de rester le nez dedans.
        if (!this.airborne) this.ranger(hit);
        break;
      }
      // Un rien de décollement : la suite du chemin s'écarte de la paroi au lieu de la longer au millimètre près.
      sx = sx / sl + hit.nx * DECOLLE; sy = sy / sl + hit.ny * DECOLLE; sz = sz / sl + hit.nz * DECOLLE;
      const nl = Math.hypot(sx, sy, sz);
      d.x = sx / nl; d.y = sy / nl; d.z = sz / nl;
      distance *= sl;
      ax = hit.nx; ay = hit.ny; az = hit.nz; parois++;
    }
    // Il reste du chemin : la paroi est presque parallèle à la route (un fond qui monte doucement, un creux). Plutôt que
    // de rester sur place, Nao avance le long de la paroi tant que cela ne l'y enfonce pas, et « degager » le repose dessus.
    if (distance > 1e-5 && glisse && this.monde.libre) {
      const q = this._q;
      q.x = p.x + d.x * distance; q.y = p.y + d.y * distance; q.z = p.z + d.z * distance;
      if (this.monde.libre(q) > rayon * 0.55) { p.x = q.x; p.y = q.y; p.z = q.z; fait += distance; distance = 0; }
    }
    this.monde.degager(p, rayon);
    // Le nez ne suit la paroi que si Nao a vraiment avancé le long d'elle. Calé contre un obstacle, il garde le cap que
    // donne le joueur (qui peut ainsi s'en écarter) et perd sa vitesse au lieu de nager sur place.
    this.cale = parois > 0 && (!glisse || distance > 1e-5); // le chemin, même dévié, n'a pas pu être fait
    this.contact = parois > 0;
    if (parois > 0 && glisse && !this.cale && !this.airborne) this.orienter(d);
  }

  /** Après un choc de face : Nao se retrouve le long de la paroi, du côté où son nez penchait déjà. */
  ranger(hit) {
    const nez = this.avant(this._nez);
    // La part du nez qui longe la paroi ; s'il n'y en a pas (plein fer), une tangente horizontale, ou le cap à plat pour un sol.
    const k = nez.x * hit.nx + nez.y * hit.ny + nez.z * hit.nz;
    let tx = nez.x - hit.nx * k, ty = nez.y - hit.ny * k, tz = nez.z - hit.nz * k, tl = Math.hypot(tx, ty, tz);
    if (tl < 0.02) {
      tx = hit.nz; ty = 0; tz = -hit.nx; tl = Math.hypot(tx, tz);
      if (tl < 0.05) { tx = -Math.sin(this.yaw * DEG); ty = 0; tz = Math.cos(this.yaw * DEG); tl = 1; }
    }
    const d = this._dir;
    d.x = tx / tl + hit.nx * DECOLLE; d.y = ty / tl + hit.ny * DECOLLE; d.z = tz / tl + hit.nz * DECOLLE;
    const l = Math.hypot(d.x, d.y, d.z);
    d.x /= l; d.y /= l; d.z /= l;
    this.orienter(d);
  }

  /** Un coup qui ne vient pas d'un mur (la morsure du requin) : il ne reste que la part « garde » de la vitesse, la série tombe, et Nao reste sonné un instant. */
  mordre(garde, sonne = 0) {
    if (this.airborne) { this.airVel.x *= garde; this.airVel.z *= garde; }
    else { this.speed *= garde; this.pendingImpulse = 0; }
    this.chain = 0;
    if (sonne > 0) this.stunUntil = Math.max(this.stunUntil, this.clock + sonne);
  }

  /** Un élan offert (esquive, anneau, perle) : il se libère comme celui d'un battement. « glisse » : secondes pendant
      lesquelles l'eau freine deux fois moins, comme après une entrée propre. */
  elan(gain, glisse = 0) {
    this.pendingImpulse += gain;
    if (glisse > 0) this.boostUntil = Math.max(this.boostUntil, this.clock + glisse);
  }

  choc(angle, hit) {
    const T = this.T;
    if (angle < T.grazeAngle) return;
    if (this.clock - this.lastCollisionTime < T.collisionCooldown) return;
    this.lastCollisionTime = this.clock;

    const perte = angle <= T.glanceAngle ? T.glanceLoss
      : angle >= T.frontalAngle ? T.frontalLoss
      : lerp(T.glanceLoss, T.frontalLoss, invLerp(T.glanceAngle, T.frontalAngle, angle));

    if (this.airborne) {
      const v = this.airVel;
      const dot = v.x * hit.nx + v.y * hit.ny + v.z * hit.nz;
      v.x = (v.x - hit.nx * dot) * (1 - perte);
      v.y = (v.y - hit.ny * dot) * (1 - perte);
      v.z = (v.z - hit.nz * dot) * (1 - perte);
    } else {
      this.speed *= 1 - perte;
      this.pendingImpulse = 0;
    }
    // Sonné une fois, pas en boucle : après un choc de face, une seconde de répit avant de pouvoir l'être de nouveau.
    if (angle >= T.frontalAngle) { if (this.clock > this.stunUntil + T.stunRepos) this.stunUntil = this.clock + T.stunDuration; this.chain = 0; }
    this.emettre('choc', angle);
  }

  orienter(d) {
    this.yaw = Math.atan2(-d.x, d.z) / DEG;
    this.pitch = clamp(Math.asin(clamp(d.y, -1, 1)) / DEG, -this.T.pitchLimit, this.T.pitchLimit);
    this.avant(this.route); this.derive = 0; // la paroi recale la route sur le nez
  }
}
