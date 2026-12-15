// SILLAGE - pilote automatique : suit la ligne idéale, sprinte en rythme et remonte respirer.
// Sert aux essais et à la démonstration de l'écran d'accueil.
import { DEG, clamp, lerp, invLerp, deltaAngle, commandesVides } from './nage.js';
import { distance } from './recif.js';

export class Pilote {
  constructor(moteur, piste) {
    this.m = moteur;
    this.piste = piste;
    this.respirerSous = 40;
    this.sprintAuDessus = 48;
    this.sprint = true;
    this.monte = false; // en route vers la surface
  }

  /** La voie vers la surface est-elle dégagée ? On sonde la montée, le long de la piste, sur une quinzaine de mètres. */
  voieLibre(s) {
    const m = this.m;
    for (let d = 2; d <= 16; d += 2) {
      const p = this.piste.pointA(s + d), y = Math.min(0.6, m.pos.y + d * 0.55);
      if (distance(p.x, y, p.z) < 1.4) return false;
    }
    return true;
  }

  lire() {
    const c = commandesVides();
    const m = this.m;
    if (m.airborne) {
      // Aligner le corps sur la trajectoire pour une entrée propre.
      const v = m.airVel;
      const velPitch = Math.atan2(v.y, Math.hypot(v.x, v.z)) / DEG;
      c.sy = clamp(deltaAngle(m.pitch, velPitch) / 12, -1, 1);
      return c;
    }
    const s = this.piste.projeter(m.pos);
    const regard = lerp(7, 16, invLerp(5, 16, m.speed));
    const cible = this.piste.pointA(s + regard);
    // Remonter respirer, mais pas sous une arche : tant qu'il reste du souffle, on attend que la voie soit libre.
    if (m.breath >= this.respirerSous) this.monte = false;
    else if (!this.monte && (m.breath < 14 || this.voieLibre(s))) this.monte = true;
    const besoinAir = this.monte;
    if (besoinAir) cible.y = 3;

    const tx = cible.x - m.pos.x, ty = cible.y - m.pos.y, tz = cible.z - m.pos.z;
    const capVoulu = Math.atan2(-tx, tz) / DEG;
    const plat = Math.hypot(tx, tz);
    let penteVoulue = clamp(Math.atan2(ty, Math.max(0.01, plat)) / DEG, -45, 45);
    if (besoinAir && m.pos.y > -3) penteVoulue = Math.max(penteVoulue, 28);

    c.sx = clamp(deltaAngle(m.yaw, capVoulu) / 22, -1, 1);
    c.sy = clamp(deltaAngle(m.pitch, penteVoulue) / 15, -1, 1);
    if (Math.abs(c.sy) < 0.06) c.sy = 0;

    const veutSprinter = this.sprint && !besoinAir && m.breath > this.sprintAuDessus;
    if (veutSprinter && m.clock - m.lastKickTime >= m.T.beatPeriod - 0.5 / 60) c.kick = true;
    return c;
  }
}
