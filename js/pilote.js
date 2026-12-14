// SILLAGE - pilote automatique : suit la ligne idéale, sprinte en rythme et remonte respirer.
// Sert aux essais et à la démonstration de l'écran d'accueil.
import { DEG, clamp, lerp, invLerp, deltaAngle, commandesVides } from './nage.js';

export class Pilote {
  constructor(moteur, piste) {
    this.m = moteur;
    this.piste = piste;
    this.respirerSous = 40;
    this.sprintAuDessus = 48;
    this.sprint = true;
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
    const regard = lerp(7, 14, invLerp(5, 12, m.speed));
    const cible = this.piste.pointA(s + regard);
    const besoinAir = m.breath < this.respirerSous;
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
