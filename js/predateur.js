// SILLAGE - le requin : une rencontre qui tombe au hasard pendant la course.
// Il remonte le circuit à contresens en visant Nao. Tant qu'il est loin il corrige sa visée ; à treize mètres il charge
// tout droit, gueule ouverte. Un écart franc à ce moment-là et il mord dans le vide : Nao profite de son sillage et gagne
// de la vitesse. Nager droit sur lui, c'est la morsure : il ne reste que 40 % de la vitesse, et la série tombe.
// Aucun affichage ici : le jeu lit l'état (x, y, z, cap, pente, roulis, gueule) et les événements que renvoie pas().
import { hauteur } from './recif.js';
import { clamp, clamp01, lerp, DEG } from './nage.js';

export const REQUIN = {
  premier: [12, 20],  // s : délai avant la première rencontre de la course
  repos: [15, 24],    // s : délai entre deux rencontres
  avance: 46,         // m : distance à laquelle il apparaît, devant Nao, le long du circuit
  allure: 6.5,        // m/s : sa nage d'approche, à contresens
  charge: 9.5,        // m/s : sa vitesse une fois lancé
  lance: 13,          // m : en deçà il ne corrige plus sa visée
  vise: 2.0,          // m/s : vitesse à laquelle il se recale sur Nao, de côté comme en profondeur
  morsure: 1.15,      // m : passer plus près, c'est être mordu
  parfaite: 2.2,      // m : passer plus près sans être mordu, c'est l'esquive parfaite
  esquive: 4.6,       // m : au-delà, on ne l'a même pas frôlé (pas de bonus)
  gainParfait: 4,     // m/s
  gain: 2,            // m/s
  garde: 0.4,         // part de la vitesse qui reste après une morsure
  sonne: 0.45,        // s : temps pendant lequel Nao, mordu, ne répond plus
  plafond: -2.2,      // m : il ne monte jamais plus haut (respirer en surface, c'est aussi l'éviter)
  large: 5.2,         // m : écart maximal à la trajectoire, pour rester dans le chenal
  gueuleA: 12,        // m : distance à laquelle il commence à ouvrir la gueule
  taille: 1.4,        // le modèle fait 3,4 m ; en jeu c'est un grand requin de près de 5 m
  bouche: 2.1,        // m : de l'origine du modèle (à cette taille) à sa gueule
  zigzag: 1.5,        // m : il ondule de part et d'autre de sa visée tant qu'il approche, pour qu'on le voie venir
};

const entre = (h, [a, b]) => a + (b - a) * h();

export class Predateur {
  /** piste : le circuit (js/recif.js) ; hasard : une fonction qui rend un nombre entre 0 et 1. */
  constructor(piste, hasard = Math.random, reglages = REQUIN) {
    this.piste = piste; this.hasard = hasard; this.T = reglages;
    this._p = {}; this._t = {};
    this.armer();
  }

  /** Au départ d'une course : pas de requin, et la première rencontre dans quelques secondes. */
  armer() {
    this.etat = 'absent'; // absent → approche → charge → fuite → absent
    this.dans = entre(this.hasard, this.T.premier);
    this.actif = false;
    this.ecartNage = 0; this.lat = 0; this.fond = -50;
    this.x = 0; this.y = -50; this.z = 0; this.cap = 0; this.pente = 0; this.roulis = 0; this.gueule = 0; this.allure = 0;
    this.rencontres = 0; this.esquives = 0; this.morsures = 0;
    this.distance = Infinity; // mètres qui le séparent de Nao le long du circuit (pour l'alerte à l'écran)
  }

  /** Fin de course, retour au menu : il disparaît. */
  ranger() { this.etat = 'absent'; this.actif = false; this.dans = Infinity; this.distance = Infinity; }

  /** L'écart de Nao à la trajectoire, là où il est, de côté. */
  ecartsDe(nao, s) {
    const p = this.piste.pointA(s, this._p), t = this.piste.tangenteA(s, this._t);
    const l = Math.hypot(t.x, t.z) || 1;
    return { lat: ((nao.x - p.x) * t.z - (nao.z - p.z) * t.x) / l };
  }

  /** La gueule du requin, pour une abscisse et des écarts donnés ; range aussi le sens de la piste. */
  placer() {
    const T = this.T;
    const p = this.piste.pointA(this.s, this._p), t = this.piste.tangenteA(this.s, this._t);
    const l = Math.hypot(t.x, t.z) || 1;
    const lat = clamp(this.lat + this.ecartNage, -T.large, T.large);
    const x = p.x + t.z / l * lat, z = p.z - t.x / l * lat;
    const y = clamp(this.fond, Math.min(T.plafond, hauteur(x, z) + 1.0), T.plafond);
    return { x, y, z, tx: t.x / l, tz: t.z / l };
  }

  /**
   * Un pas de simulation. nao : { x, y, z } ; sNao : son abscisse sur le circuit ; vitesse : sa vitesse ; enLAir : il saute.
   * Renvoie null, ou un événement : { type: 'alerte' }, { type: 'morsure', garde }, { type: 'esquive', gain, parfaite, ecart }, { type: 'passe' }.
   */
  pas(dt, nao, sNao, vitesse, enLAir = false) {
    const T = this.T, L = this.piste.longueur;
    if (this.etat === 'absent') {
      this.dans -= dt;
      if (this.dans > 0) return null;
      // Pas de rencontre pendant un saut, à l'arrêt, ni là où la trajectoire monte vers la surface.
      const croisement = sNao + T.avance * vitesse / (vitesse + T.allure);
      const haute = (s) => this.piste.pointA(s, this._p).y > -4.5;
      if (enLAir || vitesse < 5 || nao.y > -3.5 || haute(sNao) || haute(croisement) || haute(sNao + T.avance)) { this.dans = 1.5; return null; }
      this.etat = 'approche'; this.actif = true; this.rencontres++;
      this.s = sNao + T.avance;
      const e = this.ecartsDe(nao, sNao);
      this.lat = clamp(e.lat, -T.large, T.large); this.fond = nao.y; // sa profondeur : celle de Nao
      this.ecart = Infinity; this.depuis = 0; this.gueule = 0; this.roulis = 0; this.ecartNage = 0;
      this.allure = T.allure;
      const g = this.placer();
      this.x = g.x; this.y = g.y; this.z = g.z;
      this.cap = Math.atan2(g.tx, -g.tz) / DEG; this.pente = 0;
      this.distance = T.avance;
      return { type: 'alerte' };
    }

    this.depuis += dt;
    let ev = null;
    // Mètres qui restent avant le croisement, le long du circuit (négatif : il est passé).
    let reste = ((this.s - sNao) % L + L * 1.5) % L - L / 2;

    if (this.etat === 'approche') {
      // Il se recale sur Nao, pas plus vite que sa visée ne le permet.
      const e = this.ecartsDe(nao, sNao), pas = T.vise * dt;
      this.lat = clamp(this.lat + clamp(e.lat - this.lat, -pas, pas), -T.large, T.large);
      this.fond += clamp(nao.y - this.fond, -pas, pas);
      if (reste <= T.lance) this.etat = 'charge';
    }
    // Sa nage : un zigzag ample tant qu'il approche, qui s'éteint avant la charge. Lancé, il vient tout droit.
    const ample = this.etat === 'approche' ? T.zigzag * clamp01((reste - T.lance) / 9) : 0;
    this.ecartNage = Math.sin(this.depuis * 2.6) * ample;
    const vise = this.etat === 'fuite' ? T.charge * 0.8 : this.etat === 'charge' ? T.charge : T.allure;
    this.allure += (vise - this.allure) * (1 - Math.exp(-6 * dt));
    this.s -= this.allure * dt;
    reste -= this.allure * dt;

    const avant = { x: this.x, y: this.y, z: this.z };
    const g = this.placer();
    this.x = g.x; this.y = g.y; this.z = g.z;

    if (this.etat !== 'fuite') {
      this.gueule = clamp01((T.gueuleA - reste) / (T.gueuleA - 3));
      if (reste < 6) this.ecart = Math.min(this.ecart, Math.hypot(nao.x - this.x, nao.y - this.y, nao.z - this.z));
      // La morsure tombe dès que la gueule touche ; l'esquive se juge une fois qu'il est passé.
      if (this.ecart < T.morsure) {
        this.morsures++; this.etat = 'fuite'; this.mordu = true; this.depuis = 0;
        ev = { type: 'morsure', garde: T.garde, sonne: T.sonne, ecart: this.ecart };
      } else if (reste <= -0.5) {
        this.etat = 'fuite'; this.mordu = false; this.depuis = 0;
        if (this.ecart < T.esquive) {
          const parfaite = this.ecart < T.parfaite;
          this.esquives++;
          ev = { type: 'esquive', gain: parfaite ? T.gainParfait : T.gain, parfaite, ecart: this.ecart };
        } else ev = { type: 'passe', ecart: this.ecart };
      }
    } else {
      // Après le croisement : la gueule claque, il secoue la tête s'il a mordu, puis il file dans le bleu.
      this.gueule = Math.max(0, this.gueule - dt * (this.mordu ? 2.2 : 9));
      this.roulis = this.mordu ? Math.sin(this.depuis * 26) * 22 * Math.max(0, 1 - this.depuis / 0.7) : 0;
      if (reste < -34 || this.depuis > 5) {
        this.etat = 'absent'; this.actif = false; this.distance = Infinity;
        this.dans = entre(this.hasard, T.repos);
        return ev;
      }
    }

    // Il regarde là où il nage.
    const dx = this.x - avant.x, dy = this.y - avant.y, dz = this.z - avant.z, plat = Math.hypot(dx, dz);
    if (plat > 1e-5) {
      const cap = Math.atan2(-dx, dz) / DEG, pente = Math.atan2(dy, plat) / DEG, k = 1 - Math.exp(-10 * dt);
      this.cap += ((cap - this.cap + 540) % 360 - 180) * k;
      this.pente = lerp(this.pente, clamp(pente, -35, 35), k);
    }
    this.distance = reste;
    return ev;
  }

  /** Ce que le rendu doit montrer : le modèle est posé de façon que sa gueule soit au point (x, y, z). */
  get pose() {
    const b = this.T.bouche, c = Math.cos(this.pente * DEG);
    return {
      actif: this.actif,
      x: this.x + Math.sin(this.cap * DEG) * c * b, y: this.y - Math.sin(this.pente * DEG) * b, z: this.z - Math.cos(this.cap * DEG) * c * b,
      cap: this.cap, pente: this.pente, roulis: this.roulis, gueule: this.gueule, allure: this.allure, taille: this.T.taille,
    };
  }
}
