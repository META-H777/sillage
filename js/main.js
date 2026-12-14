// SILLAGE - la partie : boucle de jeu, course, caméra, affichage des infos, sons.
import { Moteur, commandesVides, clamp, clamp01, lerp, invLerp, deltaAngle, DEG } from './nage.js';
import { Piste, MONDE, hauteur, distance } from './recif.js';
import { Pilote } from './pilote.js';
import { Rendu, poser } from './rendu.js';
import { Commandes } from './commandes.js';

const DT = 1 / 60;
const TOURS = 3;
const DECOMPTE = 3;
const CLE_RECORD = 'sillage.meilleur.recif';
const CLE_FANTOME = 'sillage.fantome.recif';

const $ = (id) => document.getElementById(id);
const el = {
  jeu: $('jeu'), zone: $('zone'), hud: $('hud'), tour: $('tour'), record: $('record'), chrono: $('chrono'), passage: $('passage'),
  vitesse: $('vitesse'), souffle: $('souffle'), jauge: $('jauge'), souffleTitre: $('souffle-titre'), rythme: $('rythme'), pulsation: $('pulsation'),
  qualite: $('qualite'), message: $('message'), alerte: $('alerte'), joyBase: $('joy-base'), joyPouce: $('joy-pouce'), joyRepos: $('joy-repos'),
  accueil: $('accueil'), jouer: $('jouer'), arrivee: $('arrivee'), arriveeTitre: $('arrivee-titre'), arriveeTemps: $('arrivee-temps'),
  arriveeDetail: $('arrivee-detail'), rejouer: $('rejouer'), son: $('son'), recommencer: $('recommencer'), chargement: $('chargement'), aide: $('aide'),
};

function formatTemps(s) {
  if (!(s > 0)) return '-:--.--';
  const m = Math.floor(s / 60), r = s - m * 60;
  return m + ':' + (r < 10 ? '0' : '') + r.toFixed(2);
}

function memoire(cle, valeur) {
  try {
    if (valeur === undefined) return localStorage.getItem(cle);
    localStorage.setItem(cle, valeur);
  } catch (_) { /* stockage indisponible : le jeu marche sans */ }
  return null;
}

// ------------------------------------------------------------------ sons (coupés par défaut)
class Sons {
  constructor() { this.actif = false; this.ctx = null; }
  basculer() {
    this.actif = !this.actif;
    if (this.actif && !this.ctx) {
      try { this.ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch (_) { this.actif = false; }
    }
    if (this.ctx && this.actif) this.ctx.resume().catch(() => {});
    return this.actif;
  }
  note(freq, duree, volume = 0.12, type = 'sine', glisse = 0) {
    if (!this.actif || !this.ctx) return;
    const t = this.ctx.currentTime, o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t);
    if (glisse) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + glisse), t + duree);
    g.gain.setValueAtTime(volume, t); g.gain.exponentialRampToValueAtTime(0.0001, t + duree);
    o.connect(g).connect(this.ctx.destination); o.start(t); o.stop(t + duree + 0.02);
  }
  souffle(duree, volume, freq) {
    if (!this.actif || !this.ctx) return;
    const c = this.ctx, n = Math.floor(c.sampleRate * duree), buf = c.createBuffer(1, n, c.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 2);
    const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    s.buffer = buf; f.type = 'lowpass'; f.frequency.value = freq; g.gain.value = volume;
    s.connect(f).connect(g).connect(c.destination); s.start();
  }
  battement(q) { this.souffle(0.16, 0.25, q === 2 ? 1400 : 800); if (q === 2) this.note(880, 0.14, 0.07); else if (q === 0) this.note(160, 0.12, 0.06, 'triangle'); }
  anneau() { this.note(660, 0.12, 0.08); setTimeout(() => this.note(990, 0.18, 0.07), 70); }
  plouf() { this.souffle(0.5, 0.35, 1800); }
  bip(haut) { this.note(haut ? 880 : 440, haut ? 0.5 : 0.16, 0.12, 'triangle'); }
  choc() { this.note(110, 0.25, 0.16, 'sawtooth', -60); }
  tour() { [523, 659, 784].forEach((f, i) => setTimeout(() => this.note(f, 0.2, 0.09, 'triangle'), i * 90)); }
}

// ------------------------------------------------------------------ outils de lissage
function amortir(actuel, cible, vit, temps, dt) {
  const omega = 2 / Math.max(0.0001, temps), x = omega * dt, e = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x);
  const ecart = actuel - cible, tmp = (vit.v + omega * ecart) * dt;
  vit.v = (vit.v - omega * tmp) * e;
  let sortie = cible + (ecart + tmp) * e;
  if ((cible - actuel > 0) === (sortie > cible)) { sortie = cible; vit.v = 0; }
  return sortie;
}
const amortirAngle = (a, cible, vit, temps, dt) => amortir(a, a + deltaAngle(a, cible), vit, temps, dt);

// ------------------------------------------------------------------ partie
class Partie {
  constructor() {
    this.piste = new Piste();
    this.moteur = new Moteur();
    this.moteur.monde = MONDE;
    this.rendu = new Rendu(el.jeu, this.piste);
    this.commandes = new Commandes(el.zone);
    this.pilote = new Pilote(this.moteur, this.piste);
    this.sons = new Sons();
    this.demo = true;            // écran d'accueil : le pilote automatique nage derrière le titre
    this.etat = 'decompte';      // decompte, course, arrivee
    this.record = parseFloat(memoire(CLE_RECORD)) || 0;
    this.fantomeRecord = null;
    try { this.fantomeRecord = JSON.parse(memoire(CLE_FANTOME) || 'null'); } catch (_) { this.fantomeRecord = null; }
    this.avant = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0 };
    this.cam = { yaw: 0, pitch: 0, roll: 0, dist: 3, fov: 62, vy: { v: 0 }, vp: { v: 0 }, px: { v: 0 }, py: { v: 0 }, pz: { v: 0 }, pret: false };
    this.visuel = { roulis: 0, phase: 0, amplitude: 0, inclinaison: 0 };
    this.message = { jusqua: 0 }; this.qualite = { jusqua: 0 }; this.passage = { jusqua: 0 };
    this.acc = 0; this.dernier = 0; this.horloge = 0;
    this.mesure = { somme: 0, n: 0, attente: 3 };
    this.bulles = 0;
    this.cache = {};
    this.brancher();
    this.recommencer();
  }

  brancher() {
    const m = this.moteur, r = this.rendu;
    const queue = (dist) => { const f = m.avant({}); return [m.pos.x - f.x * dist, m.pos.y - f.y * dist, m.pos.z - f.z * dist]; };
    m.evenements.battement = (q) => {
      if (!this.demo) {
        this.afficherQualite(q === 2 ? 'Parfait' : q === 1 ? 'Bon' : 'Raté', q === 2 ? 'or' : q === 1 ? 'blanc' : 'rate');
        this.sons.battement(q);
      }
      const [x, y, z] = queue(1.1);
      r.gerbe(x, y, z, q === 2 ? 9 : 5, 1.2, 0);
    };
    m.evenements.vrilleBonus = (parfait) => { if (!this.demo) this.dire(parfait ? 'Vrille parfaite  +3 m/s' : 'Vrille  +1,5 m/s', parfait ? 'or' : 'lagon', 1.1, 'moyen'); };
    m.evenements.choc = (angle) => {
      if (angle >= m.T.frontalAngle && !this.demo) { this.dire('Choc !', 'rouge', 0.8, 'moyen'); this.sons.choc(); }
      r.gerbe(m.pos.x, m.pos.y, m.pos.z, 8, 2.2, 0);
    };
    m.evenements.saut = () => {
      if (!this.demo) { this.afficherQualite('Saut', 'lagon'); this.sons.plouf(); }
      r.gerbe(m.pos.x, 0, m.pos.z, 26, 2.6, 1);
    };
    m.evenements.entree = (q) => {
      r.gerbe(m.pos.x, 0, m.pos.z, 30, 3.0, 1);
      r.gerbe(m.pos.x, -0.5, m.pos.z, 22, 2.4, 0);
      if (this.demo) return;
      this.sons.plouf();
      if (q === 'propreVrille') this.dire('Vrille + entrée propre  +4 m/s', 'or', 1.3, 'moyen');
      else if (q === 'propre') this.dire('Entrée propre  +2,5 m/s', 'lagon', 1.1, 'moyen');
      else if (q === 'plat') this.dire('À plat !', 'rouge', 0.9, 'moyen');
    };

    el.jouer.addEventListener('click', () => this.lancer());
    el.rejouer.addEventListener('click', () => this.recommencer());
    el.recommencer.addEventListener('click', () => { if (!this.demo) this.recommencer(); });
    el.son.addEventListener('click', () => this.basculerSon());
    window.addEventListener('keydown', (e) => {
      if (e.repeat) return;
      if (e.code === 'KeyR' && !this.demo) this.recommencer();
      if (e.code === 'KeyM') this.basculerSon();
      if ((e.code === 'Enter' || e.code === 'Space') && this.demo && this.pret) this.lancer();
      else if (e.code === 'Enter' && this.etat === 'arrivee') this.recommencer();
    });
    window.addEventListener('resize', () => this.rendu.redimensionner());
    document.addEventListener('visibilitychange', () => { this.dernier = 0; });
  }

  basculerSon() {
    const actif = this.sons.basculer();
    el.son.setAttribute('aria-pressed', actif ? 'true' : 'false');
    el.son.textContent = actif ? 'Son : oui' : 'Son : non';
  }

  /** Quitte l'écran d'accueil et donne les commandes au joueur. */
  lancer() {
    this.demo = false;
    el.accueil.hidden = true;
    el.hud.hidden = false;
    if (navigator.maxTouchPoints > 0) {
      // Sur téléphone : plein écran en paysage quand le navigateur l'accepte.
      try {
        const p = document.documentElement.requestFullscreen && document.documentElement.requestFullscreen();
        if (p && p.then) p.then(() => screen.orientation && screen.orientation.lock && screen.orientation.lock('landscape').catch(() => {})).catch(() => {});
      } catch (_) { /* refusé : on joue dans la fenêtre */ }
    }
    this.recommencer();
  }

  recommencer() {
    if (!this.demo) this.courses = (this.courses || 0) + 1;
    const d = this.piste.pointA(0), t = this.piste.tangenteA(0);
    this.moteur.reset(d.x, d.y, d.z, Math.atan2(-t.x, t.z) / DEG);
    this.memoriser();
    this.etat = 'decompte';
    this.decompte = this.demo ? 0.6 : DECOMPTE;
    this.dernierCompte = 0;
    this.tics = 0; this.temps = 0; this.tour = 1; this.toursFaits = 0; this.debutTour = 0;
    this.tempsTours = [];
    this.nouveauRecord = false;
    this.dernierS = this.piste.projeter(this.moteur.pos);
    this.progres = 0;
    this.enregistrement = [];
    this.cotes = this.rendu.anneaux.map(() => null);
    this.commandes.vider();
    this.cam.pret = false;
    el.arrivee.hidden = true;
    this.message.jusqua = 0;
    this.rendu.fantome && (this.rendu.fantome.visible = false);
  }

  memoriser() {
    const m = this.moteur, a = this.avant;
    a.x = m.pos.x; a.y = m.pos.y; a.z = m.pos.z; a.yaw = m.yaw; a.pitch = m.pitch;
  }

  // ------------------------------------------------------------------ simulation
  pas() {
    const m = this.moteur;
    this.memoriser();
    if (this.etat === 'decompte') {
      this.commandes.vider();
      this.decompte -= DT;
      if (this.decompte <= 0) {
        this.etat = 'course';
        m.armerDepart();
        if (!this.demo) { this.dire('GO !', 'or', 0.9, 'grand'); this.sons.bip(true); }
      }
      return;
    }
    if (this.etat === 'course') {
      m.pas(this.demo || this.auto ? this.pilote.lire() : this.commandes.lire(), DT);
      this.securiteFond();
      this.tics++;
      this.temps = this.tics * DT;
      this.suivreProgres();
      this.suivreAnneaux();
      if (this.tics % 6 === 0 && !this.demo) this.enregistrement.push([+m.pos.x.toFixed(2), +m.pos.y.toFixed(2), +m.pos.z.toFixed(2), Math.round(m.yaw), Math.round(m.pitch), Math.round(this.visuel.roulis)]);
      return;
    }
    // Après l'arrivée : le dauphin glisse sur son élan, sans commandes.
    const c = commandesVides(); c.glide = true;
    m.pas(c, DT);
    this.securiteFond();
  }

  securiteFond() {
    const p = this.moteur.pos;
    const sol = hauteur(p.x, p.z) + this.moteur.T.radius * 0.6;
    if (p.y < sol && sol < 0.5) {
      p.y = sol;
      if (!this.moteur.airborne && this.moteur.pitch < 0) this.moteur.pitch = 0;
    }
  }

  suivreProgres() {
    const L = this.piste.longueur;
    const s = this.piste.projeter(this.moteur.pos);
    let d = s - this.dernierS;
    if (d > L / 2) d -= L;
    if (d < -L / 2) d += L;
    this.progres += d;
    this.dernierS = s;
    const faits = Math.floor(this.progres / L);
    if (faits > this.toursFaits) {
      this.toursFaits = faits;
      const t = this.temps - this.debutTour;
      this.debutTour = this.temps;
      this.tempsTours.push(t);
      if (this.demo) { if (faits >= TOURS) this.recommencer(); return; }
      el.passage.textContent = 'Tour ' + faits + '   ' + formatTemps(t);
      this.passage.jusqua = this.horloge + 3;
      this.sons.tour();
      if (faits >= TOURS) { this.finir(); return; }
    }
    this.tour = clamp(this.toursFaits + 1, 1, TOURS);
  }

  suivreAnneaux() {
    const p = this.moteur.pos;
    this.rendu.anneaux.forEach((a, i) => {
      const lx = p.x - a.p.x, ly = p.y - a.p.y, lz = p.z - a.p.z;
      const axe = lx * a.t.x + ly * a.t.y + lz * a.t.z;
      const cote = Math.sqrt(Math.max(0, lx * lx + ly * ly + lz * lz - axe * axe));
      if (this.cotes[i] !== null && Math.sign(axe) !== Math.sign(this.cotes[i]) && Math.abs(axe) < 3 && cote < a.rayon) {
        a.pulse = 1;
        if (!this.demo) this.sons.anneau();
      }
      this.cotes[i] = axe;
    });
  }

  finir() {
    this.etat = 'arrivee';
    this.nouveauRecord = !(this.record > 0) || this.temps < this.record;
    if (this.nouveauRecord) {
      this.record = this.temps;
      this.fantomeRecord = { temps: this.temps, images: this.enregistrement };
      memoire(CLE_RECORD, String(this.temps));
      memoire(CLE_FANTOME, JSON.stringify(this.fantomeRecord));
    }
    el.arriveeTitre.textContent = this.nouveauRecord ? 'Nouveau record !' : 'Arrivée';
    el.arriveeTemps.textContent = formatTemps(this.temps);
    el.arriveeDetail.textContent = this.tempsTours.map((t, i) => 'T' + (i + 1) + ' ' + formatTemps(t)).join('   ') + '\nRecord  ' + formatTemps(this.record);
    this.message.jusqua = 0;
    this.qualite.jusqua = 0;
    el.arrivee.hidden = false;
    el.rejouer.focus({ preventScroll: true });
  }

  // ------------------------------------------------------------------ messages
  dire(texte, couleur, duree, taille) {
    el.message.textContent = texte;
    el.message.className = 'message ' + couleur + ' ' + taille;
    this.message.jusqua = this.horloge + duree;
  }

  afficherQualite(texte, couleur) {
    el.qualite.textContent = texte;
    el.qualite.className = 'qualite ' + couleur;
    this.qualite.jusqua = this.horloge + 0.7;
  }

  ecrire(element, texte) {
    if (this.cache[element.id] !== texte) { this.cache[element.id] = texte; element.textContent = texte; }
  }

  // ------------------------------------------------------------------ image
  image(dt, alpha) {
    const m = this.moteur, a = this.avant, r = this.rendu, T = m.T;
    const x = a.x + (m.pos.x - a.x) * alpha, y = a.y + (m.pos.y - a.y) * alpha, z = a.z + (m.pos.z - a.z) * alpha;
    const yaw = a.yaw + deltaAngle(a.yaw, m.yaw) * alpha, pitch = a.pitch + (m.pitch - a.pitch) * alpha;

    // Nao : roulis dans les virages, vrille, ondulation calée sur les battements.
    const v = this.visuel;
    const cibleInclin = m.airborne ? 0 : clamp(-m.yawRate / 130 * 40, -40, 40);
    v.inclinaison += (cibleInclin - v.inclinaison) * (1 - Math.exp(-8 * dt));
    v.roulis = v.inclinaison + (m.vrilleEnCours ? -m.spinDir * m.progresVrille * 360 : 0);
    const depuis = m.clock - m.lastKickTime;
    if (depuis < T.beatPeriod * 2) v.phase = depuis / T.beatPeriod * Math.PI * 2;
    else v.phase += dt * Math.PI * 2 * 1.3;
    let amp = m.airborne ? 0.02 : (m.gliding || m.braking) ? 0.012 : 0.06;
    amp += 0.09 * Math.exp(-Math.max(0, depuis) * 5);
    v.amplitude += (amp - v.amplitude) * (1 - Math.exp(-12 * dt));
    if (r.nao) {
      poser(r.nao, x, y, z, yaw, pitch, v.roulis);
      r.matNao.uniforms.uBendAmp.value = v.amplitude;
      r.matNao.uniforms.uBendPhase.value = v.phase;
    }
    r.placerOmbre(x, y, z);

    // Bulles dans le sillage
    if (!m.airborne && this.etat !== 'decompte') {
      this.bulles += Math.max(0, m.speed - 2) * (m.boost || m.speed > 9.8 ? 14 : 5) * dt;
      const f = m.avant({});
      while (this.bulles >= 1) {
        this.bulles -= 1;
        r.emettre(x - f.x * 1.25 + (Math.random() - 0.5) * 0.3, y - f.y * 1.25 + (Math.random() - 0.5) * 0.3, z - f.z * 1.25 + (Math.random() - 0.5) * 0.3, 0, 0.2, 0, 0.025 + Math.random() * 0.045, 0.9 + Math.random() * 0.7, 0);
      }
    }

    this.fantome();
    this.camera(dt, x, y, z);
    this.infos(dt);
    const sJoueur = this.piste.projeter(m.pos);
    let prochain = r.anneaux.findIndex((an) => an.s > sJoueur + 0.5);
    if (prochain < 0) prochain = 0;
    r.dessiner(dt, this.etat === 'arrivee' ? -1 : prochain);
  }

  fantome() {
    const f = this.rendu.fantome;
    if (!f) return;
    const g = this.fantomeRecord;
    const visible = !this.demo && this.etat === 'course' && g && g.images && g.images.length > 2 && this.temps < g.temps;
    f.visible = !!visible;
    if (!visible) return;
    const k = this.temps / (DT * 6) - 1;
    const i = clamp(Math.floor(k), 0, g.images.length - 2), t = clamp01(k - i);
    const A = g.images[i], B = g.images[i + 1];
    poser(f, A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t, A[2] + (B[2] - A[2]) * t, A[3] + deltaAngle(A[3], B[3]) * t, A[4] + (B[4] - A[4]) * t, A[5] + deltaAngle(A[5], B[5]) * t);
    this.rendu.matFantome.uniforms.uBendAmp.value = 0.06;
    this.rendu.matFantome.uniforms.uBendPhase.value = this.horloge * 8;
  }

  /** Caméra de poursuite : derrière et un peu au-dessus, elle s'éloigne et s'ouvre avec la vitesse. */
  camera(dt, fx, fy, fz) {
    const m = this.moteur, c = this.cam, cam = this.rendu.camera;
    const HAUTEUR = 1.0, DISTANCE = 3.0, DISTANCE_AIR = 4.6;
    const voulue = (out) => {
      const cy = Math.cos(c.yaw * DEG), sy = Math.sin(c.yaw * DEG), cp = Math.cos(c.pitch * DEG), sp = Math.sin(c.pitch * DEG);
      out.fx = -sy * cp; out.fy = sp; out.fz = cy * cp;
      out.x = fx - out.fx * c.dist; out.y = fy - out.fy * c.dist + HAUTEUR; out.z = fz - out.fz * c.dist;
      return out;
    };
    const d = this._d || (this._d = {});
    if (!c.pret) {
      c.yaw = m.yaw; c.pitch = 0; c.roll = 0; c.dist = DISTANCE; c.fov = 62;
      c.vy.v = c.vp.v = c.px.v = c.py.v = c.pz.v = 0;
      voulue(d);
      cam.position.set(d.x, d.y, d.z);
      c.pret = true;
    }
    c.yaw = amortirAngle(c.yaw, m.yaw, c.vy, 0.18, dt);
    c.pitch = amortirAngle(c.pitch, m.airborne ? -6 : m.pitch * 0.55, c.vp, 0.25, dt);
    c.dist += ((m.airborne ? DISTANCE_AIR : DISTANCE) - c.dist) * (1 - Math.exp(-4 * dt));
    const roulis = m.airborne ? 0 : clamp(-m.yawRate / 130 * 10, -10, 10);
    c.roll += (roulis - c.roll) * (1 - Math.exp(-5 * dt));
    c.fov += (lerp(62, 74, invLerp(7, 13, m.vitesseMonde)) - c.fov) * (1 - Math.exp(-3 * dt));

    voulue(d);
    // La caméra reste du même côté de la surface que le dauphin.
    if (m.airborne) d.y = Math.max(d.y, 0.45);
    else if (fy < -0.35) d.y = Math.min(d.y, -0.3);

    // Ne pas traverser le décor : on avance du dauphin vers la caméra et on s'arrête au premier obstacle.
    const tx = d.x - fx, ty = d.y - fy, tz = d.z - fz, len = Math.hypot(tx, ty, tz);
    if (len > 0.01) {
      let libre = len;
      for (let i = 1; i <= 10; i++) {
        const t = len * i / 10;
        if (distance(fx + tx / len * t, fy + ty / len * t, fz + tz / len * t) < 0.3) { libre = Math.max(1.2, len * (i - 1) / 10); break; }
      }
      if (libre < len) { d.x = fx + tx / len * libre; d.y = fy + ty / len * libre; d.z = fz + tz / len * libre; }
    }

    let px = amortir(cam.position.x, d.x, c.px, 0.15, dt), py = amortir(cam.position.y, d.y, c.py, 0.15, dt), pz = amortir(cam.position.z, d.z, c.pz, 0.15, dt);
    if (m.airborne) py = Math.max(py, 0.3);
    else if (fy < -0.35) py = Math.min(py, -0.2);
    cam.position.set(px, py, pz);
    cam.up.set(0, 1, 0);
    cam.lookAt(fx + d.fx * 2.5, fy + d.fy * 2.5 + 0.35, fz + d.fz * 2.5);
    cam.rotateZ(c.roll * DEG);
    this.rendu.regleChamp(c.fov);
  }

  infos(dt) {
    const m = this.moteur, T = m.T, t = this.horloge;
    if (this.demo) return;
    this.ecrire(el.chrono, formatTemps(Math.max(0.001, this.temps)));
    this.ecrire(el.tour, 'TOUR ' + this.tour + '/' + TOURS);
    this.ecrire(el.record, 'Record  ' + formatTemps(this.record));
    this.ecrire(el.vitesse, m.vitesseMonde.toFixed(1).replace('.', ',') + ' m/s');
    el.passage.style.opacity = t < this.passage.jusqua ? 1 : 0;

    if (this.etat === 'decompte') {
      const n = Math.ceil(this.decompte);
      if (n !== this.dernierCompte && n > 0) { this.dire(String(n), 'blanc', 1.05, 'grand'); this.sons.bip(false); }
      this.dernierCompte = n;
    }
    const reste = this.message.jusqua - t;
    el.message.style.opacity = clamp01(reste * 4);
    el.qualite.style.opacity = this.qualite.jusqua > t ? 1 : 0;

    // Souffle
    const ratio = m.souffle01;
    el.jauge.style.transform = 'scaleX(' + Math.max(0.001, ratio).toFixed(3) + ')';
    const alerte = m.breath < T.breathAlert && !m.airborne;
    const etatSouffle = alerte ? 'alerte' : ratio < 0.45 ? 'bas' : 'plein';
    if (this.cache.souffle !== etatSouffle) {
      this.cache.souffle = etatSouffle;
      el.souffle.dataset.etat = etatSouffle;
      el.souffleTitre.textContent = alerte ? 'REMONTE RESPIRER' : 'SOUFFLE';
    }
    el.alerte.style.opacity = alerte ? ((1 - m.breath / T.breathAlert) * 0.55 * (0.6 + 0.4 * Math.sin(t * 12))).toFixed(3) : 0;

    // Rythme : l'anneau se referme sur le cercle à l'instant idéal du prochain battement.
    const depuis = m.clock - m.lastKickTime;
    const montre = this.etat === 'course' && !m.airborne && depuis < T.beatPeriod * 2;
    el.rythme.dataset.actif = montre ? '1' : '0';
    if (montre) {
      const k = depuis / T.beatPeriod;
      const s = Math.max(0.75, 2.3 + (1 - 2.3) * k);
      el.pulsation.style.transform = 'scale(' + s.toFixed(3) + ')';
      const err = Math.abs(depuis - T.beatPeriod);
      el.pulsation.dataset.juste = err <= T.perfectWindow ? 'parfait' : err <= T.goodWindow ? 'bon' : 'loin';
    }

    // Joystick : un repère au repos, puis le joystick apparaît sous le pouce.
    const j = this.commandes.joystick;
    el.joyBase.hidden = el.joyPouce.hidden = !j.actif;
    el.joyRepos.hidden = j.actif || this.etat === 'arrivee';
    // Conseils des deux pouces : pendant le décompte et les premières secondes de la toute première course.
    const conseils = this.courses <= 1 && (this.etat === 'decompte' || (this.etat === 'course' && this.temps < 7)) ? '1' : '0';
    if (this.cache.conseils !== conseils) { this.cache.conseils = conseils; el.hud.dataset.conseils = conseils; }
    if (j.actif) {
      el.joyBase.style.transform = 'translate(' + (j.ox - j.rayon) + 'px,' + (j.oy - j.rayon) + 'px)';
      el.joyPouce.style.transform = 'translate(' + (j.px - 26) + 'px,' + (j.py - 26) + 'px)';
    }
  }

  // ------------------------------------------------------------------ boucle
  boucle(maintenant) {
    requestAnimationFrame((t) => this.boucle(t));
    const s = maintenant / 1000;
    if (!this.dernier || document.hidden) { this.dernier = s; return; }
    const dt = Math.min(0.1, s - this.dernier);
    this.dernier = s;
    this.horloge += dt;
    this.commandes.maj(dt);
    this.acc += dt;
    let n = 0;
    while (this.acc >= DT && n < 6) { this.pas(); this.acc -= DT; n++; }
    if (n === 6) this.acc = 0;
    this.image(dt, this.acc / DT);

    // Si l'appareil peine (moins de 35 images par seconde sur deux mesures de suite), on réduit la finesse de l'image.
    // Les images très espacées (onglet en arrière-plan) ne comptent pas.
    const me = this.mesure;
    if (me.attente > 0) me.attente -= dt;
    else if (dt < 0.07) {
      me.somme += dt; me.n++;
      if (me.n >= 120) {
        me.lent = me.somme / me.n > 0.0285 ? (me.lent || 0) + 1 : 0;
        if (me.lent >= 2 && this.rendu.allegerImage()) { me.attente = 2; me.lent = 0; }
        me.somme = 0; me.n = 0;
      }
    }
  }

  async demarrer() {
    this.image(DT, 1); // une première image tout de suite, sans attendre le navigateur
    requestAnimationFrame((t) => this.boucle(t));
    try {
      await this.rendu.charger();
      this.image(DT, 1);
    } catch (e) {
      el.chargement.textContent = 'Le dauphin n\'a pas pu être chargé. Recharge la page.';
      console.error(e);
      return;
    }
    this.pret = true;
    el.chargement.hidden = true;
    el.jouer.disabled = false;
    el.jouer.focus({ preventScroll: true });
  }
}

// Le jeu est pensé pour le téléphone : l'interface tactile est celle par défaut.
// L'aide du clavier n'apparaît que si quelqu'un se sert vraiment d'un clavier, et disparaît au premier toucher.
const TOUCHES_JEU = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space', 'KeyQ', 'KeyA', 'KeyE', 'ShiftLeft', 'ShiftRight'];
window.addEventListener('keydown', (e) => { if (TOUCHES_JEU.includes(e.code)) document.documentElement.dataset.commande = 'clavier'; });
window.addEventListener('pointerdown', (e) => { if (e.pointerType !== 'mouse') document.documentElement.dataset.commande = 'tactile'; }, true);

let partie = null;
try {
  partie = new Partie();
  partie.demarrer();
  window.__sillage = partie; // pour les essais
} catch (e) {
  console.error(e);
  el.chargement.textContent = 'Ce navigateur ne peut pas afficher le jeu en 3D.';
}
