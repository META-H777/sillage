// SILLAGE - les commandes : deux pouces sur téléphone, clavier sur ordinateur.
// Pouce gauche : joystick flottant (diriger). Pouce droit : touche = battement, maintien = glisse,
// balayage horizontal = vrille, balayage vers le bas maintenu = frein.
import { clamp01, moveTowards, commandesVides } from './nage.js';

const RAYON = 70;          // rayon du joystick, en pixels d'écran
const ZONE_MORTE = 0.1;
const EXPO = 1.6;
const BALAYAGE = 45;       // distance d'un balayage
const TOLERANCE = 18;      // bougé accepté pour une simple touche
const CONFIRME = 0.08;     // délai avant d'appliquer un battement, le temps d'écarter un balayage
const TEMPS_BALAYAGE = 0.25;

const maintenant = () => performance.now() / 1000;

export class Commandes {
  constructor(zone) {
    this.zone = zone;
    this.joystick = { actif: false, ox: 0, oy: 0, px: 0, py: 0, rayon: RAYON };
    this.tactile = { x: 0, y: 0 };
    this.clavier = { x: 0, y: 0 };
    this.touches = new Set();
    this.gauche = null;
    this.droite = null;      // { id, x0, y0, t0, dx, dy, etat }
    this.battement = false; this.battementAge = 0; this.battementHeure = 0;
    this.vrille = 0;
    this.glisseTactile = false; this.freinTactile = false;
    this.glisseClavier = false; this.freinClavier = false;
    this.debutEspace = 0;
    this.surAction = null;   // prévenu à chaque geste, pour réveiller le son par exemple

    zone.addEventListener('pointerdown', (e) => this.appui(e));
    zone.addEventListener('pointermove', (e) => this.bouge(e));
    zone.addEventListener('pointerup', (e) => this.relache(e));
    zone.addEventListener('pointercancel', (e) => this.relache(e));
    zone.addEventListener('contextmenu', (e) => e.preventDefault());
    window.addEventListener('keydown', (e) => this.toucheBas(e));
    window.addEventListener('keyup', (e) => { this.touches.delete(e.code); });
    window.addEventListener('blur', () => { this.touches.clear(); this.gauche = null; this.droite = null; this.joystick.actif = false; this.tactile.x = this.tactile.y = 0; this.glisseTactile = this.freinTactile = false; });
  }

  // ------------------------------------------------------------------ doigts
  appui(e) {
    e.preventDefault();
    if (this.surAction) this.surAction();
    const r = this.zone.getBoundingClientRect();
    const x = e.clientX - r.left, y = e.clientY - r.top;
    try { this.zone.setPointerCapture(e.pointerId); } catch (_) { /* sans importance */ }
    if (x < r.width / 2) {
      if (this.gauche === null) {
        this.gauche = e.pointerId;
        const j = this.joystick;
        j.actif = true; j.ox = j.px = x; j.oy = j.py = y;
      }
    } else if (this.droite === null) {
      this.droite = { id: e.pointerId, x0: x, y0: y, t0: maintenant(), dx: 0, dy: 0, etat: 'attente' };
    }
  }

  bouge(e) {
    const r = this.zone.getBoundingClientRect();
    const x = e.clientX - r.left, y = e.clientY - r.top;
    if (e.pointerId === this.gauche) {
      const j = this.joystick;
      let dx = x - j.ox, dy = y - j.oy;
      const l = Math.hypot(dx, dy);
      if (l > j.rayon) {
        // Le joystick suit le pouce quand il sort du cercle.
        j.ox = x - dx / l * j.rayon; j.oy = y - dy / l * j.rayon;
        dx = x - j.ox; dy = y - j.oy;
      }
      j.px = x; j.py = y;
      const n = Math.hypot(dx, dy);
      const mag = Math.pow(clamp01((n / j.rayon - ZONE_MORTE) / (1 - ZONE_MORTE)), EXPO);
      this.tactile.x = n > 0.01 ? dx / n * mag : 0;
      this.tactile.y = n > 0.01 ? -dy / n * mag : 0;
    } else if (this.droite && e.pointerId === this.droite.id) {
      this.droite.dx = x - this.droite.x0; this.droite.dy = y - this.droite.y0;
      this.majDroite(false);
    }
  }

  relache(e) {
    if (e.pointerId === this.gauche) {
      this.gauche = null;
      this.joystick.actif = false;
      this.tactile.x = this.tactile.y = 0;
    } else if (this.droite && e.pointerId === this.droite.id) {
      this.majDroite(true);
      this.droite = null;
      this.glisseTactile = this.freinTactile = false;
    }
  }

  majDroite(fini) {
    const d = this.droite;
    if (!d) return;
    const ecoule = maintenant() - d.t0;
    if (d.etat === 'attente') {
      if (Math.abs(d.dx) > BALAYAGE && Math.abs(d.dx) > Math.abs(d.dy)) {
        this.vrille = d.dx > 0 ? 1 : -1;
        d.etat = 'vrille';
      } else if (d.dy > BALAYAGE && Math.abs(d.dy) > Math.abs(d.dx)) {
        d.etat = 'frein';
      } else if (fini || (ecoule >= CONFIRME && Math.hypot(d.dx, d.dy) < TOLERANCE) || ecoule >= TEMPS_BALAYAGE) {
        this.poserBattement(ecoule);
        d.etat = 'maintien';
      }
    }
    this.glisseTactile = d.etat === 'maintien' && !fini;
    this.freinTactile = d.etat === 'frein' && !fini;
  }

  poserBattement(age) {
    this.battement = true;
    this.battementAge = age;
    this.battementHeure = maintenant();
  }

  // ------------------------------------------------------------------ clavier
  toucheBas(e) {
    if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space'].includes(e.code)) e.preventDefault();
    if (e.repeat) return;
    if (this.surAction) this.surAction();
    this.touches.add(e.code);
    if (e.code === 'Space') { this.poserBattement(0); this.debutEspace = maintenant(); }
    if (e.code === 'KeyQ' || e.code === 'KeyA') this.vrille = -1;
    if (e.code === 'KeyE') this.vrille = 1;
  }

  /** À appeler à chaque image. */
  maj(dt) {
    const t = this.touches;
    const cx = (t.has('ArrowRight') ? 1 : 0) - (t.has('ArrowLeft') ? 1 : 0);
    const cy = (t.has('ArrowUp') ? 1 : 0) - (t.has('ArrowDown') ? 1 : 0);
    this.clavier.x = moveTowards(this.clavier.x, cx, 7 * dt);
    this.clavier.y = moveTowards(this.clavier.y, cy, 7 * dt);
    this.glisseClavier = t.has('Space') && maintenant() - this.debutEspace > 0.12;
    this.freinClavier = t.has('ShiftLeft') || t.has('ShiftRight');
    this.majDroite(false);
  }

  /** Commandes du pas de simulation ; les gestes ponctuels sont consommés. */
  lire() {
    const c = commandesVides();
    const tactile = Math.abs(this.tactile.x) + Math.abs(this.tactile.y) > 0.01;
    c.sx = tactile ? this.tactile.x : this.clavier.x;
    c.sy = tactile ? this.tactile.y : this.clavier.y;
    c.kick = this.battement;
    c.kickAge = this.battement ? this.battementAge + (maintenant() - this.battementHeure) : 0;
    c.glide = this.glisseTactile || this.glisseClavier;
    c.spin = this.vrille;
    c.brake = this.freinTactile || this.freinClavier;
    this.battement = false;
    this.vrille = 0;
    return c;
  }

  vider() { this.battement = false; this.vrille = 0; }
}
