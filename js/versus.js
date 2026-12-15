// SILLAGE - le 1 contre 1 : deux joueurs, la même course, en direct.
// Ce fichier tient le duel lui-même (qui est là, qui est prêt, le départ commun, où nage l'autre, qui gagne) ;
// la liaison entre les deux navigateurs est dans liaison.js, l'affichage dans main.js.
// Chaque joueur fait sa propre course sur son appareil et envoie sa position dix fois par seconde. Le départ est donné
// sur l'horloge de l'hôte ; le chrono de chacun tourne chez lui : le réseau peut traîner, les temps restent justes.

/** L'autre est montré avec un quart de seconde de retard : ses positions ont le temps d'arriver, il nage sans saccade. */
export const RETARD = 0.25;
/** Entre « les deux sont prêts » et le début du décompte, en millisecondes : le temps que le message arrive. */
export const ELAN = 900;

const tour = (a) => { let d = a % 360; if (d > 180) d -= 360; if (d < -180) d += 360; return d; };

/** Un générateur de hasard à graine : les deux joueurs tirent les mêmes nombres, donc croisent le même requin. */
export function hasardCommun(graine) {
  let a = graine >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class Versus {
  /** liaison : un objet Liaison (ou son double d'essai) ; version : celle de la nage, les deux joueurs doivent avoir la même ;
      moi : { nom, robe } ; change() : quelque chose a bougé, l'écran doit se redessiner ;
      partir(dans, graine) : le départ est donné, dans tant de millisecondes ; dire(texte) : une annonce pendant la course. */
  constructor({ version, moi, change = () => {}, partir = () => {}, dire = () => {} }) {
    this.version = version; this.moi = { nom: moi.nom, robe: moi.robe, pret: false, fini: null };
    this.change = change; this.partir = partir; this.dire = dire;
    this.liaison = null; this.hote = false; this.code = '';
    this.phase = 'accueil';      // accueil, attente, connexion, salon, course, erreur
    this.erreur = '';
    this.lui = null;             // { nom, robe, pret, fini, parti }
    this.manches = [0, 0];       // victoires : moi, lui
    this.remettre();
  }

  remettre() {
    this.images = [];            // ses positions : [temps, x, y, z, cap, pente, roulis, mètres]
    this.miennes = [];           // mon avancée : [temps, mètres]
    this.curseur = 0;
    this.moi.fini = null;
    if (this.lui) this.lui.fini = null;
    this.juge = false;
  }

  get relie() { return !!(this.lui && !this.lui.parti && this.liaison && this.liaison.lie); }
  get nomLui() { return (this.lui && this.lui.nom) || 'Ton adversaire'; }

  // ------------------------------------------------------------------ se trouver
  /** liaison : le fil tout neuf, pas encore ouvert. */
  ouvrir(liaison, code) { this.liaison = liaison; this.hote = true; this.code = code; this.phase = 'attente'; this.ouvert = false; this.lui = null; this.manches = [0, 0]; this.change(); }
  rejoindre(liaison, code) { this.liaison = liaison; this.hote = false; this.code = code; this.phase = 'connexion'; this.lui = null; this.manches = [0, 0]; this.change(); }

  /** Ce que dit la liaison. */
  etat(nom, detail) {
    if (nom === 'attente') { this.ouvert = true; this.change(); return; }
    if (nom === 'lie') { this.liaison.envoyer({ t: 'salut', v: this.version, nom: this.moi.nom, robe: this.moi.robe }); return; }
    if (nom === 'perdu') {
      const dejaDit = !!(this.lui && this.lui.parti); // il avait prévenu en partant : on ne le redit pas
      if (this.lui) this.lui.parti = true;
      if (this.phase === 'course') { if (!dejaDit) this.dire(this.nomLui + ' a quitté le duel'); this.juger(); this.change(); return; }
      this.phase = 'erreur'; this.erreur = 'perdu'; this.change(); return;
    }
    if (nom === 'erreur') { this.phase = 'erreur'; this.erreur = detail || 'reseau'; this.change(); }
  }

  /** Ce que dit l'autre joueur. */
  recevoir(m) {
    if (m.t === 'salut') {
      if (m.v !== this.version) { this.phase = 'erreur'; this.erreur = 'version'; this.liaison.fermer(); this.change(); return; }
      this.lui = { nom: String(m.nom || '').slice(0, 10), robe: String(m.robe || ''), pret: false, fini: null, parti: false };
      this.moi.pret = false;
      this.phase = 'salon';
      this.change();
    } else if (!this.lui) return;
    else if (m.t === 'pret') { this.lui.pret = !!m.oui; this.change(); this.lancerSiPrets(); }
    else if (m.t === 'depart') { if (!this.hote) this.donnerDepart(this.liaison.dans(m.a), m.graine); }
    else if (m.t === 'i') {
      const i = m.i;
      if (this.phase !== 'course' || !Array.isArray(i) || i.length < 8 || !i.every(Number.isFinite)) return;
      const n = this.images.length;
      if (n && i[0] <= this.images[n - 1][0]) return;           // une image en double ou en retard : on la laisse
      if (n) i[7] = Math.max(i[7], this.images[n - 1][7]);      // l'avancée ne recule jamais
      this.images.push(i);
    } else if (m.t === 'fini') {
      if (this.phase !== 'course' || !(m.temps > 0)) return;
      this.lui.fini = m.temps;
      if (this.moi.fini === null) this.dire(this.nomLui + ' a fini. Termine ta course !');
      this.juger(); this.change();
    } else if (m.t === 'parti') {
      this.lui.parti = true;
      if (this.phase === 'course') { this.dire(this.nomLui + ' a quitté le duel'); this.juger(); this.change(); }
      else { this.phase = 'erreur'; this.erreur = 'perdu'; this.liaison.fermer(); this.change(); }
    }
  }

  // ------------------------------------------------------------------ le départ
  /** « Prêt » dans le salon, « Revanche » à l'arrivée. */
  pret(oui = true) {
    if (!this.relie) return;
    this.moi.pret = oui;
    this.liaison.envoyer({ t: 'pret', oui });
    this.change();
    this.lancerSiPrets();
  }

  /** C'est l'hôte qui donne le départ, à une heure de son horloge que l'invité traduit dans la sienne. */
  lancerSiPrets() {
    if (!this.hote || !this.relie || !this.moi.pret || !this.lui.pret) return;
    const graine = Math.floor(Math.random() * 4294967296) >>> 0;
    this.liaison.envoyer({ t: 'depart', a: this.liaison.heureHote() + ELAN, graine });
    this.donnerDepart(ELAN, graine);
  }

  donnerDepart(dans, graine) {
    this.moi.pret = false; if (this.lui) this.lui.pret = false;
    this.phase = 'course';
    this.remettre();
    this.change();
    this.partir(Math.max(0, Math.min(3000, dans)), graine >>> 0);
  }

  // ------------------------------------------------------------------ pendant la course
  /** Ma position, dix fois par seconde. temps : celui de ma course ; metres : mon avancée depuis le départ. */
  image(temps, x, y, z, cap, pente, roulis, metres) {
    if (this.phase !== 'course') return;
    this.miennes.push([temps, metres]);
    if (this.relie) this.liaison.envoyer({ t: 'i', i: [+temps.toFixed(3), +x.toFixed(2), +y.toFixed(2), +z.toFixed(2), Math.round(cap), Math.round(pente), Math.round(roulis), +metres.toFixed(2)] });
  }

  /** Où montrer l'autre à l'instant `temps` de ma course : sa position d'il y a un quart de seconde. Rien s'il n'a rien envoyé. */
  pose(temps) {
    const I = this.images, n = I.length;
    if (!n) return null;
    const t = temps - RETARD;
    if (n === 1 || t <= I[0][0]) return I[0];
    if (t >= I[n - 1][0]) return I[n - 1];
    let k = Math.min(this.curseur, n - 2);
    while (k > 0 && I[k][0] > t) k--;
    while (k < n - 2 && I[k + 1][0] <= t) k++;
    this.curseur = k;
    const A = I[k], B = I[k + 1], u = (t - A[0]) / Math.max(1e-4, B[0] - A[0]);
    return [t, A[1] + (B[1] - A[1]) * u, A[2] + (B[2] - A[2]) * u, A[3] + (B[3] - A[3]) * u,
      A[4] + tour(B[4] - A[4]) * u, A[5] + (B[5] - A[5]) * u, A[6] + tour(B[6] - A[6]) * u, A[7] + (B[7] - A[7]) * u];
  }

  /** Les mètres parcourus par l'autre, d'après sa dernière position reçue. */
  metresLui() { const n = this.images.length; return n ? this.images[n - 1][7] : 0; }

  /** L'écart en secondes : négatif quand je suis devant. Derrière lui : depuis combien de temps il est passé où je suis.
      Devant lui : depuis combien de temps je suis passé où il est. Rien tant qu'on ne peut pas le dire. */
  ecart(temps, metres) {
    const I = this.images, n = I.length;
    if (n < 2 || temps < 1 || !this.lui || this.lui.fini !== null || this.lui.parti) return null;
    const quand = (L, col, m) => {                    // l'instant où cette suite d'images atteint m mètres
      let a = 0, b = L.length - 1;
      if (m <= L[0][col]) return L[0][0];
      while (b - a > 1) { const c = (a + b) >> 1; if (L[c][col] <= m) a = c; else b = c; }
      return L[a][0] + (L[b][0] - L[a][0]) * Math.min(1, (m - L[a][col]) / Math.max(1e-4, L[b][col] - L[a][col]));
    };
    const dernier = I[n - 1];
    if (metres <= dernier[7]) return temps - quand(I, 7, metres);
    if (this.miennes.length < 2) return null;
    return quand(this.miennes, 1, dernier[7]) - dernier[0];
  }

  // ------------------------------------------------------------------ l'arrivée
  /** J'ai fini. temps : mon chrono officiel. */
  finir(temps) {
    if (this.phase !== 'course') return;
    this.moi.fini = temps;
    if (this.relie) this.liaison.envoyer({ t: 'fini', temps: +temps.toFixed(3) });
    this.juger();
  }

  /** Compte la manche, une seule fois, dès que le vainqueur est connu. */
  juger() {
    if (this.juge) return;
    const v = this.verdict();
    if (v.etat === 'gagne' || v.etat === 'forfait') { this.manches[0]++; this.juge = true; }
    else if (v.etat === 'perdu') { this.manches[1]++; this.juge = true; }
  }

  /** Où en est le duel, vu de moi : 'gagne', 'perdu', 'forfait' (il est parti), 'devant' (j'ai fini, il nage encore), 'encours'. */
  verdict() {
    const a = this.moi.fini, b = this.lui ? this.lui.fini : null;
    if (a !== null && b !== null) return { etat: a <= b ? 'gagne' : 'perdu', ecart: Math.abs(a - b), lui: b };
    if (a !== null && this.lui && this.lui.parti) return { etat: 'forfait' };
    if (a !== null) return { etat: 'devant' };
    return { etat: 'encours', lui: b };
  }

  /** Quitte le duel et prévient l'autre. */
  quitter() {
    if (this.liaison) { this.liaison.envoyer({ t: 'parti' }); const l = this.liaison; setTimeout(() => l.fermer(), 150); }
    this.liaison = null; this.lui = null; this.phase = 'accueil'; this.erreur = ''; this.moi.pret = false;
  }
}
