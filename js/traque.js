// SILLAGE - la Traque : la créature de la mer suit Nao le long du circuit, de plus en plus vite, jusqu'à le rattraper.
// Aucun affichage ici : le jeu lit l'écart, la pose (même format que le requin, voir js/predateur.js) et l'événement « pris ».
// Son allure ne dépend que du temps (voir traqueA dans js/odyssee.js), mais elle ne se laisse jamais distancer de plus de
// « laisse » mètres : on la sent derrière soi dès le départ, et chaque erreur se paie en mètres qu'on ne reprend pas.
import { hauteur } from './recif.js';
import { clamp, clamp01, lerp, DEG } from './nage.js';
import { TRAQUE, traqueA } from './odyssee.js';
import { REQUIN } from './predateur.js';

export class Traqueur {
  constructor(piste, reglages = TRAQUE) {
    this.piste = piste; this.T = reglages;
    this._p = {}; this._t = {}; this._n = {}; this._u = {};
    this.ranger();
  }

  /** Hors de la Traque : elle n'existe pas. */
  ranger() {
    this.actif = false; this.pris = false; this.t = 0; this.metres = 0; this.vitesse = 0; this.ecart = Infinity;
    this.x = 0; this.y = -50; this.z = 0; this.cap = 0; this.pente = 0; this.roulis = 0; this.gueule = 0; this.lat = 0;
  }

  /** Au départ : elle attend « avance » mètres derrière la ligne, sur la trajectoire. */
  armer() {
    this.ranger();
    this.actif = true; this.metres = -this.T.avance; this.vitesse = this.T.allure; this.ecart = this.T.avance;
    this.placer(0, null, true);
  }

  /** Un pas. progres : les mètres que Nao a parcourus depuis la ligne, le long du circuit ; nao : sa position.
      Rend 'pris' à l'instant où elle le rattrape, sinon rien. */
  pas(dt, progres, nao) {
    if (!this.actif || this.pris) return null;
    this.t += dt;
    // Elle avance à son allure, qui monte avec le temps ; si Nao file plus vite, elle s'accroche à « laisse » mètres.
    const v = traqueA(this.t, this.T).vitesse, laisse = this.T.laisse > 0 ? this.T.laisse : Infinity;
    this.metres = Math.max(this.metres + 0.5 * (this.vitesse + v) * dt, progres - laisse);
    this.vitesse = v;
    this.ecart = progres - this.metres;
    this.placer(dt, nao, false);
    if (this.ecart <= this.T.prise) { this.pris = true; this.gueule = 1; return 'pris'; }
    return null;
  }

  /** Où elle est : sur la trajectoire, et de plus en plus calée sur Nao (de côté et en profondeur) à mesure qu'elle approche. */
  placer(dt, nao, pose) {
    const P = this.piste, L = P.longueur, s = ((this.metres % L) + L) % L;
    const p = P.pointA(s, this._p), t = P.tangenteA(s, this._t), l = Math.hypot(t.x, t.z) || 1;
    const pres = clamp01((24 - this.ecart) / 16);
    let latVoulu = 0, yVoulu = p.y;
    if (nao && pres > 0) {
      const sn = P.projeter(nao), pn = P.pointA(sn, this._n), tn = P.tangenteA(sn, this._u), ln = Math.hypot(tn.x, tn.z) || 1;
      latVoulu = clamp(((nao.x - pn.x) * tn.z - (nao.z - pn.z) * tn.x) / ln, -3, 3) * pres;
      yVoulu = lerp(p.y, nao.y, pres);
    }
    const k = pose ? 1 : 1 - Math.exp(-2.4 * dt);
    this.lat += (latVoulu - this.lat) * k;
    const x = p.x + t.z / l * this.lat, z = p.z - t.x / l * this.lat;
    // Elle reste sous l'eau, et au-dessus du fond.
    const y = clamp(yVoulu, hauteur(x, z) + 1.3, -1.6);
    const yAvant = pose ? y : this.y;
    this.x = x; this.z = z; this.y = pose ? y : this.y + (y - this.y) * (1 - Math.exp(-4 * dt));
    this.cap = Math.atan2(-t.x, t.z) / DEG;
    const pente = pose || dt <= 0 ? 0 : clamp(Math.atan2(this.y - yAvant, Math.max(0.05, this.vitesse * dt)) / DEG, -35, 35);
    this.pente += (pente - this.pente) * (pose ? 1 : 1 - Math.exp(-6 * dt));
    this.roulis = 7 * Math.sin(this.t * 5.2);
    this.gueule = clamp01((11 - this.ecart) / 8);
  }

  /** Ce que le rendu doit montrer : le modèle est posé de façon que sa gueule soit au point (x, y, z). */
  get pose() {
    const b = REQUIN.bouche, c = Math.cos(this.pente * DEG);
    return {
      actif: this.actif,
      x: this.x + Math.sin(this.cap * DEG) * c * b, y: this.y - Math.sin(this.pente * DEG) * b, z: this.z - Math.cos(this.cap * DEG) * c * b,
      cap: this.cap, pente: this.pente, roulis: this.roulis, gueule: this.gueule, allure: this.vitesse, taille: REQUIN.taille,
    };
  }
}
