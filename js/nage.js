// SILLAGE - la nage de Nao. Portage fidèle du moteur du prototype (réglages du GDD V1).
// Repère : x à gauche du cap nord, y vers le haut, z vers le nord. Lacet positif = virage à droite.
// Une seule équation de vitesse : dv/dt = poussée - traînée * v².

export const DEG = Math.PI / 180;

/** Tous les réglages de nage, au même endroit. On règle ici, jamais dans le code. */
export const REGLAGES = {
  // Nage
  thrust: 6, dragSwim: 0.122, dragGlide: 0.04,
  surfaceDragMul: 1.6, surfaceDepth: 0.6, brakeDragMul: 4, turnDragMul: 1.8,
  yawRateLow: 130, yawRateHigh: 75, yawSpeedLow: 6, yawSpeedHigh: 13,
  pitchRate: 100, pitchLimit: 60, glideYawMul: 0.7, maxSpeed: 15,
  autoLevelDelay: 0.6, autoLevelRate: 60,
  // Battement
  beatPeriod: 0.6, perfectWindow: 0.07, goodWindow: 0.14,
  impulsePerfect: 2.6, impulseGood: 2.0, impulseMiss: 1.4,
  costPerfect: 3, costGood: 4, costMiss: 5, minKickInterval: 0.3, impulseSpread: 0.1,
  // Chaîne : chaque battement parfait d'affilée renforce les suivants (+4 % par cran, 8 crans au plus).
  // Un battement raté, un rythme abandonné ou un choc de face la remet à zéro ; un saut la met en attente.
  chainStep: 0.04, chainMax: 8,
  // Souffle
  breathCapacity: 100, breathDrain: 2.5, spinCost: 8, breathAlert: 25, emptySpeedCap: 4, breatheDepth: 0.3,
  // Saut
  minJumpSpeed: 6, minJumpPitch: 15, gravity: 9.81, airPitchRate: 90, airAutoAlignRate: 45,
  cleanEntryAngle: 15, okEntryAngle: 40, cleanEntryBonus: 2.5, spinEntryBonus: 4,
  okEntryKeep: 0.9, flatEntryKeep: 0.65, boostDragMul: 0.5, boostDuration: 1.5,
  // Vrille
  spinDuration: 0.45, spinCooldown: 1.2, spinPerfectWindow: 0.06, spinGoodWindow: 0.12,
  spinPerfectBonus: 3, spinGoodBonus: 1.5, spinYawMul: 0.5, spinRadiusMul: 0.7,
  // Collisions
  radius: 0.45, grazeAngle: 8, glanceAngle: 30, frontalAngle: 60,
  glanceLoss: 0.15, frontalLoss: 0.6, stunDuration: 0.4, collisionCooldown: 0.3,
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
    this._hit = { nx: 0, ny: 1, nz: 0, distance: 0 };
    this._cible = { x: 0, y: 0, z: 0 };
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

  /** Vitesse réelle dans le monde, courant compris. */
  get vitesseMonde() {
    if (this.airborne) return Math.hypot(this.airVel.x, this.airVel.y, this.airVel.z);
    const f = this.avant(this._dir);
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

    // Vitesse : dv/dt = T - c v²
    let drag = this.gliding ? T.dragGlide : T.dragSwim;
    const thrust = (this.gliding || this.braking || sonne) ? 0 : T.thrust;
    if (this.braking) drag = T.dragSwim * T.brakeDragMul;
    const lock = Math.abs(sx);
    drag *= 1 + (T.turnDragMul - 1) * lock * lock;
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

    const f = this.avant(this._dir);
    this.deplacer((f.x * this.speed + this.courant.x) * dt, (f.y * this.speed + this.courant.y) * dt, (f.z * this.speed + this.courant.z) * dt);

    // Surface
    if (this.pos.y >= -T.breatheDepth) this.respirer();
    if (this.pos.y > 0) {
      if (this.speed >= T.minJumpSpeed && this.pitch >= T.minJumpPitch && !sonne) {
        this.airborne = true;
        const g = this.avant(this._dir);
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
    if (!this.monde) { p.x += dx; p.y += dy; p.z += dz; return; }

    const T = this.T;
    const rayon = T.radius * (this.vrilleEnCours ? T.spinRadiusMul : 1);
    const d = this._dir;
    d.x = dx / distance; d.y = dy / distance; d.z = dz / distance;
    const hit = this._hit;
    for (let i = 0; i < 2 && distance > 1e-5; i++) {
      if (!this.monde.lancer(p, rayon, d, distance + SKIN, hit)) {
        p.x += d.x * distance; p.y += d.y * distance; p.z += d.z * distance;
        distance = 0;
        break;
      }
      const parcours = Math.max(0, hit.distance - SKIN);
      p.x += d.x * parcours; p.y += d.y * parcours; p.z += d.z * parcours;
      distance -= parcours;

      const dot = d.x * hit.nx + d.y * hit.ny + d.z * hit.nz;
      const angle = Math.asin(clamp01(-dot)) / DEG;
      if (i === 0) this.choc(angle, hit);

      // Glissement le long de la paroi
      let sx = d.x - hit.nx * dot, sy = d.y - hit.ny * dot, sz = d.z - hit.nz * dot;
      const sl = Math.hypot(sx, sy, sz);
      if (sl < 0.05) break;
      d.x = sx / sl; d.y = sy / sl; d.z = sz / sl;
      distance *= sl;
      if (!this.airborne) this.orienter(d);
    }
    this.monde.degager(p, rayon);
  }

  /** Un coup qui ne vient pas d'un mur (la morsure du requin) : il ne reste que la part « garde » de la vitesse, la série tombe, et Nao reste sonné un instant. */
  mordre(garde, sonne = 0) {
    if (this.airborne) { this.airVel.x *= garde; this.airVel.z *= garde; }
    else { this.speed *= garde; this.pendingImpulse = 0; }
    this.chain = 0;
    if (sonne > 0) this.stunUntil = Math.max(this.stunUntil, this.clock + sonne);
  }

  /** Un élan offert (l'esquive réussie) : il se libère comme celui d'un battement. */
  elan(gain) { this.pendingImpulse += gain; }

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
    if (angle >= T.frontalAngle) { this.stunUntil = this.clock + T.stunDuration; this.chain = 0; }
    this.emettre('choc', angle);
  }

  orienter(d) {
    this.yaw = Math.atan2(-d.x, d.z) / DEG;
    this.pitch = clamp(Math.asin(clamp(d.y, -1, 1)) / DEG, -this.T.pitchLimit, this.T.pitchLimit);
  }
}
