// SILLAGE - le son. Tout est joué en direct par le navigateur : aucun fichier audio.
// La musique est une partition adaptative en ré majeur à 100 battements par minute, soit exactement le rythme de nage
// (un battement toutes les 0,6 s) : le pied de la musique tombe là où le joueur doit battre. Elle se construit par couches
// qui entrent avec l'intensité de la course (chaîne de battements parfaits, vitesse, dernier tour) :
//   nappe (toujours) → basse et pied → arpège → contretemps → cloches → claquement du dernier tour.
// Hors de l'eau le filtre s'ouvre d'un coup ; quand le requin approche, un bourdon grave s'installe.

/** Le tempo : une noire dure le temps d'un battement de nage, un pas de séquenceur vaut une double croche. */
export const NOIRE = 0.6, PAS = NOIRE / 4;

const hz = (midi) => 440 * Math.pow(2, (midi - 69) / 12);
const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const lerp = (a, b, t) => a + (b - a) * clamp01(t);

// Huit accords de deux mesures (4,8 s chacun, 38 s la boucle). basse : note grave ; nappe : quatre voix ; tout en notes MIDI.
const ACCORDS = [
  { basse: 38, nappe: [57, 62, 64, 66] }, // Ré add9
  { basse: 35, nappe: [57, 59, 62, 66] }, // Si m7
  { basse: 43, nappe: [55, 59, 62, 66] }, // Sol maj7
  { basse: 45, nappe: [57, 62, 64, 69] }, // La sus4
  { basse: 42, nappe: [57, 62, 64, 66] }, // Ré / Fa#
  { basse: 40, nappe: [55, 59, 62, 64] }, // Mi m7
  { basse: 43, nappe: [55, 59, 62, 66] }, // Sol maj7
  { basse: 45, nappe: [55, 57, 62, 64] }, // La 7 sus
];
// Le chant des cloches : quatre phrases de deux mesures, en gamme pentatonique de ré. [pas (0 à 31), note, durée en pas].
const PHRASES = [
  [[0, 81, 6], [8, 78, 4], [14, 76, 2], [16, 74, 8], [28, 76, 4]],
  [[0, 83, 6], [8, 81, 4], [12, 78, 4], [16, 76, 10]],
  [[0, 86, 4], [6, 83, 2], [8, 81, 6], [16, 78, 4], [20, 81, 4], [24, 83, 8]],
  [[0, 81, 8], [12, 83, 4], [16, 86, 6], [24, 88, 8]],
];
const BASSE_VIVE = [0, 3, 6, 8, 11, 14];       // pas joués par la basse quand la course s'anime (3 + 3 + 2)
const ARPEGE = [0, 1, 2, 3, 2, 1, 3, 2];       // ordre des voix de l'accord
// Le battement de Nao joue une note de la gamme, plus haute à chaque cran de chaîne : il fait partie de la musique.
const GAMME = [293.66, 329.63, 369.99, 440.0, 493.88, 587.33, 659.26, 739.99, 880.0];
const PERLES = [880, 987.77, 1108.73, 1174.66, 1318.51, 1479.98, 1760, 1975.53, 2217.46, 2349.32];

export class Sons {
  /** muet : aucun son (essais automatiques) ; sourd : tout le son tourne mais rien ne sort (essais du son lui-même) ;
      lire / ecrire : le réglage gardé sur l'appareil ;
      ctx : un contexte audio déjà prêt (pour mesurer la musique hors du temps réel). */
  constructor({ muet = false, sourd = false, lire = () => null, ecrire = () => {}, ctx = null } = {}) {
    this.ecrire = ecrire; this.sourd = sourd;
    this.voulu = !muet && lire() !== '0';
    this.actif = false; this.ctx = null; this.tic = null;
    this.mode = 'menu'; this.I = 0; this.chaine = 0; this.dernierTour = false; this.sourdJusqua = 0;
    this.pas = 0; this.tPas = 0; this.vus = new Map();
    if (ctx) { this.ctx = ctx; this.monter(); this.actif = true; this.sortie.gain.value = 1; }
  }

  /** À appeler depuis un geste du joueur : les navigateurs refusent le son avant. */
  demarrer() {
    if (!this.voulu) return false;
    if (!this.ctx) {
      try { this.ctx = new (window.AudioContext || window.webkitAudioContext)(); this.monter(); }
      catch (_) { this.ctx = null; this.voulu = false; return false; }
    }
    this.ctx.resume().catch(() => {});
    this.actif = true;
    this.sortie.gain.setTargetAtTime(1, this.ctx.currentTime, 0.08);
    return true;
  }
  basculer() {
    this.voulu = !this.voulu;
    this.ecrire(this.voulu ? '1' : '0');
    if (this.voulu) this.demarrer();
    else if (this.ctx) { this.actif = false; this.sortie.gain.setTargetAtTime(0, this.ctx.currentTime, 0.05); }
    return this.voulu;
  }
  veille(cachee) {
    if (!this.ctx) return;
    if (cachee) this.ctx.suspend().catch(() => {}); else if (this.actif) this.ctx.resume().catch(() => {});
  }

  // ------------------------------------------------------------------ la table de mixage
  gain(v) { const g = this.ctx.createGain(); g.gain.value = v; return g; }
  filtre(type, f, q = 0.7) { const b = this.ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; return b; }
  cote(p) { if (!this.ctx.createStereoPanner) return this.gain(1); const n = this.ctx.createStereoPanner(); n.pan.value = p; return n; }
  /** Fait glisser un réglage vers une valeur, sans encombrer l'horloge audio quand rien ne change. */
  vers(param, valeur, tc) {
    const avant = this.vus.get(param);
    if (avant !== undefined && Math.abs(avant - valeur) <= Math.abs(valeur) * 0.01 + 1e-4) return;
    this.vus.set(param, valeur);
    param.setTargetAtTime(valeur, this.ctx.currentTime, tc);
  }

  monter() {
    const c = this.ctx;
    // Sortie : une compression douce qui soude l'ensemble, puis un limiteur qui interdit toute saturation.
    this.sortie = this.gain(0);
    const colle = c.createDynamicsCompressor();
    colle.threshold.value = -18; colle.knee.value = 14; colle.ratio.value = 2.5; colle.attack.value = 0.015; colle.release.value = 0.25;
    const limiteur = c.createDynamicsCompressor();
    limiteur.threshold.value = -3; limiteur.knee.value = 0; limiteur.ratio.value = 20; limiteur.attack.value = 0.002; limiteur.release.value = 0.1;
    // Le grave inaudible (sous 32 Hz) est coupé : il mangerait de la marge pour rien. La marge finale reste à 1 dB.
    const coupeBas = this.filtre('highpass', 32, 0.7), marge = this.gain(this.sourd ? 0 : 0.84);
    limiteur.threshold.value = -4;
    this.sortie.connect(coupeBas); coupeBas.connect(colle); colle.connect(limiteur); limiteur.connect(marge); marge.connect(c.destination);

    // La musique passe par « clarté » : un filtre qui la voile sous l'eau et l'ouvre en grand dans les airs.
    this.musique = this.gain(0.9);
    this.clarte = this.filtre('lowpass', 3000, 0.5);
    // « Présence » : un peu d'aigu rendu à la musique, pour qu'elle reste lisible sur le haut-parleur d'un téléphone.
    const presence = this.filtre('highshelf', 2600); presence.gain.value = 7;
    this.musique.connect(this.clarte); this.clarte.connect(presence); presence.connect(this.sortie);
    this.effets = this.gain(1);
    this.effets.connect(this.sortie);

    // La salle : une longue réverbération sombre, comme une grotte sous-marine. C'est elle qui rend le son envoûtant.
    this.salle = c.createConvolver();
    this.salle.buffer = this.reponse(3.2);
    const retour = this.gain(0.85);
    this.salle.connect(retour); retour.connect(this.clarte);
    const versSalle = this.gain(0.16);
    this.effets.connect(versSalle); versSalle.connect(this.salle);

    // L'écho : un ping-pong en croche pointée (0,45 s) à gauche, croche (0,3 s) à droite.
    this.echo = this.gain(1);
    const eg = c.createDelay(1), ed = c.createDelay(1), ef = this.filtre('lowpass', 2400, 0.5), boucle = this.gain(0.34);
    eg.delayTime.value = NOIRE * 0.75; ed.delayTime.value = NOIRE * 0.5;
    this.echo.connect(eg); eg.connect(ef); ef.connect(ed); ed.connect(boucle); boucle.connect(eg);
    const pg = this.cote(-0.65), pd = this.cote(0.65), niveauEcho = this.gain(0.55);
    eg.connect(pg); ed.connect(pd); pg.connect(niveauEcho); pd.connect(niveauEcho); niveauEcho.connect(this.musique);

    // Nappe : quatre voix, deux dents de scie désaccordées par voix, étalées de gauche à droite. Le pied la fait respirer.
    this.nappeFiltre = this.filtre('lowpass', 600, 0.8);
    this.nappe = this.gain(1);
    const entreeNappe = this.gain(0.0001);
    entreeNappe.gain.setTargetAtTime(1, c.currentTime, 2.2);
    this.nappeFiltre.connect(entreeNappe); entreeNappe.connect(this.nappe); this.nappe.connect(this.musique);
    const nappeSalle = this.gain(0.45);
    this.nappe.connect(nappeSalle); nappeSalle.connect(this.salle);
    this.voix = [];
    ACCORDS[0].nappe.forEach((n, i) => {
      for (const d of [-8, 8]) {
        const o = c.createOscillator(), g = this.gain(i === 0 ? 0.026 : 0.022), p = this.cote((d < 0 ? -1 : 1) * (0.4 + 0.15 * i)); // chaque note a une voix à gauche, une à droite
        o.type = 'sawtooth'; o.frequency.value = hz(n); o.detune.value = d;
        o.connect(g); g.connect(p); p.connect(this.nappeFiltre); o.start();
        this.voix.push({ o, i });
      }
    });
    // Le filtre de la nappe ondule lentement : elle n'est jamais immobile.
    const houle = c.createOscillator(), ampleur = this.gain(260);
    houle.frequency.value = 0.09; houle.connect(ampleur); ampleur.connect(this.nappeFiltre.detune); houle.start();
    // Un scintillement à l'octave, presque tout en réverbération : il monte avec l'intensité et dans la galerie.
    this.scintille = this.gain(0);
    this.voixHaute = c.createOscillator(); this.voixHaute.type = 'sine'; this.voixHaute.frequency.value = hz(78);
    this.voixHaute.connect(this.scintille); this.scintille.connect(this.salle); this.voixHaute.start();

    // Fond d'eau : un grondement sourd en boucle, qui s'efface dans les airs.
    const n = c.sampleRate * 2, buf = c.createBuffer(1, n, c.sampleRate), d = buf.getChannelData(0);
    let b = 0;
    for (let i = 0; i < n; i++) { b = b * 0.985 + (Math.random() * 2 - 1) * 0.015; d[i] = b * 5 * Math.min(1, i / 2000, (n - i) / 2000); }
    const eau = c.createBufferSource();
    this.eau = this.gain(0.12);
    eau.buffer = buf; eau.loop = true; eau.connect(this.eau); this.eau.connect(this.sortie); eau.start();

    // Bruit blanc partagé : contretemps, claquements, montées.
    const nb = c.sampleRate, bruit = c.createBuffer(1, nb, c.sampleRate), db = bruit.getChannelData(0);
    for (let i = 0; i < nb; i++) db[i] = Math.random() * 2 - 1;
    this.bruit = bruit;
    // Le vent : dès que Nao sort de l'eau, l'air s'entend. C'est le contraire exact du fond d'eau.
    const air = c.createBufferSource(), fv = this.filtre('bandpass', 2100, 0.5);
    this.vent = this.gain(0);
    air.buffer = bruit; air.loop = true; air.connect(fv); fv.connect(this.vent); this.vent.connect(this.sortie); air.start();

    // La menace : deux notes graves à un demi-ton d'écart, qui tremblent de plus en plus vite quand le requin approche.
    this.tension = this.gain(0);
    const fm = this.filtre('lowpass', 240, 1.2), tremble = this.gain(0.6), vib = this.gain(0.4);
    this.pouls = c.createOscillator(); this.pouls.frequency.value = 4;
    this.pouls.connect(vib); vib.connect(tremble.gain); this.pouls.start();
    for (const f of [73.42, 77.78, 146.83]) { const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; o.connect(fm); o.start(); }
    fm.connect(tremble); tremble.connect(this.tension); this.tension.connect(this.sortie);

    this.tPas = c.currentTime + 0.1; this.pas = 0;
  }

  /** La réponse de la salle : un bruit stéréo qui s'éteint en s'assombrissant. */
  reponse(duree) {
    const c = this.ctx, n = Math.floor(c.sampleRate * duree), buf = c.createBuffer(2, n, c.sampleRate);
    for (let v = 0; v < 2; v++) {
      const d = buf.getChannelData(v);
      let doux = 0;
      for (let i = 0; i < n; i++) {
        const t = i / n, k = 0.8 - 0.7 * t; // de plus en plus sourd
        doux += (Math.random() * 2 - 1 - doux) * k;
        d[i] = doux * Math.pow(1 - t, 2.6) * Math.min(1, i / (c.sampleRate * 0.012));
      }
    }
    return buf;
  }

  // ------------------------------------------------------------------ ce que la course dit à la musique
  /** À chaque image. e : { mode: 'menu' | 'decompte' | 'course' | 'arrivee' | 'pause', chaine (0 à 8), vitesse (m/s),
      air (hors de l'eau), dernierTour, requin (0 à 1), galerie }. */
  etat(e, dt) {
    if (!this.actif) return;
    this.mode = e.mode; this.dernierTour = !!e.dernierTour; this.galerie = !!e.galerie;
    const cible = e.mode === 'course' ? clamp01(0.22 + 0.5 * (e.chaine || 0) / 8 + 0.28 * clamp01(((e.vitesse || 0) - 10) / 10) + (e.dernierTour ? 0.12 : 0))
      : e.mode === 'arrivee' ? 0.35 : e.mode === 'menu' ? 0.25 : 0;
    // L'intensité monte vite (une seconde) et retombe lentement : la musique ne s'effondre pas au premier faux pas.
    this.I += (cible - this.I) * (1 - Math.exp(-dt / (cible > this.I ? 0.9 : 2.4)));
    const I = this.I, sourd = this.ctx.currentTime < this.sourdJusqua, menace = clamp01(e.requin || 0);
    this.vers(this.nappeFiltre.frequency, lerp(520, 3200, I) * (e.galerie ? 0.75 : 1), 0.3);
    this.vers(this.clarte.frequency, e.mode === 'pause' ? 480 : sourd ? 360 : e.air ? 17000 : e.mode === 'menu' ? 3400 : lerp(2400, 11000, I), e.air || sourd ? 0.04 : 0.2);
    this.vers(this.eau.gain, e.air ? 0.012 : 0.1, 0.1);
    this.vers(this.vent.gain, e.air ? 0.05 : 0, e.air ? 0.05 : 0.12);
    this.vers(this.scintille.gain, e.galerie ? 0.03 : 0.014 * clamp01((I - 0.55) / 0.45), 0.6);
    this.vers(this.tension.gain, 0.2 * menace, 0.25);
    this.vers(this.pouls.frequency, 4 + 6 * menace, 0.3);
    this.vers(this.musique.gain, e.mode === 'pause' ? 0.45 : 0.9 - 0.22 * menace, 0.3);
  }

  /** Ancien nom, gardé pour le jeu : la chaîne de battements parfaits. */
  intensite(chaine) { this.chaine = chaine; }

  /** Le décompte : la rythmique se tait, un souffle monte jusqu'au départ. */
  montee(duree) {
    if (!this.actif || duree < 0.3) return;
    const c = this.ctx, t = c.currentTime, s = c.createBufferSource(), f = this.filtre('bandpass', 260, 1.4), g = this.gain(0.0001);
    s.buffer = this.bruit; s.loop = true;
    f.frequency.setValueAtTime(260, t); f.frequency.exponentialRampToValueAtTime(5200, t + duree);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.14, t + duree); g.gain.setTargetAtTime(0.0001, t + duree, 0.03);
    s.connect(f); f.connect(g); g.connect(this.effets); s.start(t); s.stop(t + duree + 0.3);
  }

  /** Le départ : la mesure repart de zéro sur le « GO », avec un grand coup grave et une cymbale d'écume. */
  depart() {
    if (!this.actif) return;
    const t = this.ctx.currentTime + 0.03;
    this.tPas = t; this.pas = 0;
    this.pied(t, 0.7, 0.5);
    this.ecume(0.13, 1.4);
  }

  /** Un battement réussi recale la mesure sur le joueur : le pied suivant tombe pile un battement plus tard.
      La musique ne dérive donc jamais du rythme de nage, même après cent battements un peu en avance ou en retard. */
  caler() {
    if (this.mode !== 'course') return;
    const t = this.ctx.currentTime, pos = this.pas + (t - this.tPas) / PAS; // où en est la mesure à cet instant, en pas
    const ecart = (pos - Math.round(pos / 4) * 4) * PAS;                    // retard du joueur sur le temps le plus proche
    this.tPas = Math.max(t + 0.005, this.tPas + ecart);
  }

  /** Un choc ou une morsure : la musique s'étouffe une demi-seconde, comme si Nao était sonné. */
  chute() { if (this.actif) { this.sourdJusqua = this.ctx.currentTime + 0.5; this.I *= 0.55; } }

  // ------------------------------------------------------------------ le séquenceur
  maj() {
    if (!this.actif) return;
    const t = this.ctx.currentTime;
    if (this.tPas < t - 0.5) { // l'onglet dormait : on reprend sur la grille, sans rattraper les pas perdus
      const manques = Math.ceil((t - this.tPas) / PAS);
      this.tPas += manques * PAS; this.pas += manques;
    }
    this.planifier(t + 0.2);
  }

  /** Programme tous les pas jusqu'à « horizon » (en secondes de l'horloge audio). */
  planifier(horizon) {
    while (this.tPas < horizon) {
      if (this.tPas >= this.ctx.currentTime - 0.01) this.jouerPas(this.pas, this.tPas);
      this.tPas += PAS; this.pas++;
    }
  }

  jouerPas(n, t) {
    const k = n % 16, dansAccord = n % 32, rang = Math.floor(n / 32), A = ACCORDS[rang % ACCORDS.length];
    const I = this.I, mode = this.mode;
    if (dansAccord === 0) {
      this.voix.forEach((v) => v.o.frequency.setTargetAtTime(hz(A.nappe[v.i]), t, 0.14));
      this.voixHaute.frequency.setTargetAtTime(hz(A.nappe[3] + 12), t, 0.3);
    }
    if (mode === 'pause' || mode === 'decompte') return;

    if (mode === 'menu') {
      // Au calme : une basse tenue, et les cloches qui chantent une note sur deux.
      if (dansAccord === 0) this.basse(t, A.basse + 12, 30, 0.06, 0.2);
      for (const [p, note, long] of PHRASES[rang % PHRASES.length]) if (p === dansAccord && p % 8 === 0) this.cloche(t, note - 12, long + 6, 0.075);
      return;
    }

    const course = mode === 'course';
    // Pied : un coup sourd sur chaque temps. C'est le métronome du joueur.
    if (course && k % 4 === 0) {
      this.pied(t, 0.26 + 0.14 * I, 0.22);
      // La nappe plonge sous chaque coup puis revient : le mixage respire avec le rythme.
      this.nappe.gain.setValueAtTime(0.58, t); this.nappe.gain.linearRampToValueAtTime(1, t + 0.34);
    }
    // Basse : tenue quand c'est calme, syncopée quand la course s'anime.
    if (I < 0.42) { if (k === 0 || k === 8) this.basse(t, A.basse + 12, 7, 0.11, I); }
    else if (BASSE_VIVE.includes(k)) this.basse(t, A.basse + (k === 14 ? 24 : 12), k === 14 ? 2 : 2.6, 0.12, I);
    // Arpège : croches d'abord, doubles croches quand la chaîne monte, une octave plus haut à pleine intensité.
    if (I >= 0.28 && (I >= 0.55 || k % 2 === 0)) {
      const rangArp = I >= 0.55 ? n : n / 2, voix = ARPEGE[rangArp % ARPEGE.length];
      this.pince(t, A.nappe[voix] + (I > 0.82 && rangArp % 4 === 3 ? 24 : 12), 0.08 + 0.05 * I, rangArp % 2 ? 0.55 : -0.55, I);
    }
    // Contretemps : un souffle sec entre les temps, puis sur toutes les doubles croches.
    if (course && I >= 0.4 && (k % 4 === 2 || (I >= 0.75 && k % 2 === 1))) this.souffleSec(t, (k % 4 === 2 ? 0.1 : 0.05) * (0.7 + 0.5 * I), k % 4 === 2 ? 0.3 : -0.35);
    // Dernier tour, ou tout en haut de l'intensité : un claquement sur les temps 2 et 4. La course s'emballe.
    if (course && (this.dernierTour || I >= 0.9) && (k === 4 || k === 12)) this.claque(t, 0.17);
    // Cloches : le chant entre quand la chaîne est belle, et reste pour l'arrivée.
    if (I >= 0.6 || this.dernierTour || mode === 'arrivee') {
      for (const [p, note, long] of PHRASES[rang % PHRASES.length]) if (p === dansAccord) this.cloche(t, note, long, mode === 'arrivee' ? 0.085 : 0.1);
    }
  }

  // ------------------------------------------------------------------ les instruments
  pied(t, v, duree) {
    const c = this.ctx, o = c.createOscillator(), g = this.gain(0.0001);
    o.frequency.setValueAtTime(135, t); o.frequency.exponentialRampToValueAtTime(46, t + 0.1);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + duree);
    o.connect(g); g.connect(this.musique); o.start(t); o.stop(t + duree + 0.02);
    // Un « toc » plus haut : le haut-parleur d'un téléphone ne rend pas le grave, le rythme doit s'y entendre quand même.
    const o2 = c.createOscillator(), g2 = this.gain(0.0001);
    o2.type = 'triangle'; o2.frequency.setValueAtTime(420, t); o2.frequency.exponentialRampToValueAtTime(170, t + 0.05);
    g2.gain.setValueAtTime(0.0001, t); g2.gain.linearRampToValueAtTime(v * 0.3, t + 0.003); g2.gain.exponentialRampToValueAtTime(0.0001, t + 0.075);
    o2.connect(g2); g2.connect(this.musique); o2.start(t); o2.stop(t + 0.1);
  }

  /** long : durée en pas. La seconde voix, une octave plus haut, la rend audible sur un petit haut-parleur. */
  basse(t, midi, long, v, I) {
    const c = this.ctx, f = hz(midi), duree = long * PAS, o1 = c.createOscillator(), o2 = c.createOscillator(), fl = this.filtre('lowpass', 380 + 700 * I, 1.1), g = this.gain(0.0001), g2 = this.gain(0.5);
    o1.type = 'triangle'; o1.frequency.value = f; o2.type = 'sawtooth'; o2.frequency.value = f * 2;
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + 0.01); g.gain.setTargetAtTime(v * 0.6, t + 0.02, duree * 0.3); g.gain.setTargetAtTime(0.0001, t + duree * 0.85, 0.04);
    o1.connect(g); o2.connect(g2); g2.connect(fl); fl.connect(g); g.connect(this.musique);
    o1.start(t); o2.start(t); o1.stop(t + duree + 0.3); o2.stop(t + duree + 0.3);
  }

  /** Corde pincée : une dent de scie dont le filtre se referme aussitôt, envoyée dans l'écho. */
  pince(t, midi, v, pan, I) {
    const c = this.ctx, o = c.createOscillator(), fl = this.filtre('lowpass', 900, 2.2), g = this.gain(0.0001), p = this.cote(pan), e = this.gain(0.42), s = this.gain(0.3);
    o.type = 'sawtooth'; o.frequency.value = hz(midi);
    fl.frequency.setValueAtTime(1400 + 4600 * I, t); fl.frequency.exponentialRampToValueAtTime(700, t + 0.2);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.26);
    o.connect(fl); fl.connect(g); g.connect(p); p.connect(this.musique); g.connect(e); e.connect(this.echo); g.connect(s); s.connect(this.salle);
    o.start(t); o.stop(t + 0.3);
  }

  /** Cloche : une sinusoïde modulée par son octave, brillante à l'attaque puis pure. long : durée en pas. */
  cloche(t, midi, long, v) {
    const c = this.ctx, f = hz(midi), duree = Math.max(1.1, long * PAS * 2.2), o = c.createOscillator(), m = c.createOscillator(), im = this.gain(0), g = this.gain(0.0001), e = this.gain(0.32), s = this.gain(0.7);
    o.frequency.value = f; m.frequency.value = f * 2;
    im.gain.setValueAtTime(f * 1.5, t); im.gain.exponentialRampToValueAtTime(f * 0.04, t + 0.5);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t + duree);
    m.connect(im); im.connect(o.frequency); o.connect(g); g.connect(this.musique); g.connect(e); e.connect(this.echo); g.connect(s); s.connect(this.salle);
    o.start(t); m.start(t); o.stop(t + duree + 0.05); m.stop(t + duree + 0.05);
  }

  souffleSec(t, v, pan) {
    const c = this.ctx, s = c.createBufferSource(), f = this.filtre('highpass', 7200), g = this.gain(0.0001), p = this.cote(pan);
    s.buffer = this.bruit;
    g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.045);
    s.connect(f); f.connect(g); g.connect(p); p.connect(this.musique); s.start(t, Math.random() * 0.8, 0.07);
  }

  claque(t, v) {
    const c = this.ctx, s = c.createBufferSource(), f = this.filtre('bandpass', 1750, 0.9), g = this.gain(0.0001), r = this.gain(0.5);
    s.buffer = this.bruit;
    g.gain.setValueAtTime(0.0001, t);
    for (const d of [0, 0.011, 0.023]) { g.gain.setValueAtTime(v, t + d); g.gain.exponentialRampToValueAtTime(v * 0.25, t + d + 0.009); }
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.19);
    s.connect(f); f.connect(g); g.connect(this.musique); g.connect(r); r.connect(this.salle); s.start(t, Math.random() * 0.7, 0.22);
  }

  // ------------------------------------------------------------------ les bruitages
  note(freq, duree, volume = 0.12, type = 'sine', glisse = 0, dans = 0) {
    if (!this.actif) return null;
    const t = this.ctx.currentTime + dans, o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t);
    if (glisse) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + glisse), t + duree);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(volume, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + duree);
    o.connect(g); g.connect(this.effets); o.start(t); o.stop(t + duree + 0.02);
    return o;
  }
  souffle(duree, volume, freq) {
    if (!this.actif) return;
    const c = this.ctx, n = Math.floor(c.sampleRate * duree), buf = c.createBuffer(1, n, c.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 2);
    const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    s.buffer = buf; f.type = 'lowpass'; f.frequency.value = freq; g.gain.value = volume;
    s.connect(f); f.connect(g); g.connect(this.effets); s.start();
  }
  battement(q, chaine) {
    this.souffle(0.16, 0.2, q === 2 ? 1500 : 850);
    if (q === 0) { this.note(150, 0.16, 0.08, 'triangle', -40); return; }
    this.caler();
    const f = GAMME[Math.min(chaine, GAMME.length - 1)];
    this.note(f, q === 2 ? 0.42 : 0.25, q === 2 ? 0.1 : 0.065, 'triangle');
    if (q === 2) this.note(f * 2, 0.3, 0.032);
  }
  /** Petit « tic » à l'instant idéal du prochain battement : le rythme s'entend autant qu'il se voit. */
  guide(dans) {
    if (this.tic) { try { this.tic.stop(); } catch (_) { /* déjà joué */ } }
    this.tic = dans > 0.05 ? this.note(1320, 0.04, 0.03, 'sine', 0, dans) : null;
  }
  touche() { this.note(520, 0.07, 0.05, 'sine', 420); } // petite bulle sous le doigt, pour chaque bouton
  anneau() { this.note(659.26, 0.12, 0.08); this.note(987.77, 0.18, 0.07, 'sine', 0, 0.07); }
  plouf() { this.souffle(0.5, 0.32, 1800); }
  /** Le décompte tient la dominante (la) ; le « GO » tombe sur la tonique (ré) : la tension se résout au départ. */
  bip(haut) { if (haut) { this.note(587.33, 0.6, 0.11, 'triangle'); this.note(1174.66, 0.5, 0.07); } else this.note(440, 0.16, 0.12, 'triangle'); }
  choc() { this.note(110, 0.25, 0.16, 'sawtooth', -60); this.chute(); }
  // Une perle : un tintement clair qui monte la gamme à chaque perle du tour. Une veine : un souffle qui s'ouvre.
  perle(rang) { const f = PERLES[Math.min(PERLES.length - 1, rang)]; this.note(f, 0.16, 0.09, 'triangle'); this.note(f * 1.5, 0.28, 0.07, 'sine', 0, 0.06); this.note(f * 2, 0.34, 0.045, 'sine', 0, 0.12); }
  veine() { this.souffle(0.9, 0.2, 3200); this.note(329.63, 0.5, 0.05, 'sine', 330); }
  derape() { this.souffle(0.4, 0.11, 2300); }
  secret() { [587.33, 739.99, 880, 1174.66, 1479.98].forEach((f, i) => this.note(f, 0.36, 0.08, 'triangle', 0, i * 0.075)); }
  // Le requin : deux notes graves qui montent quand il arrive, un claquement sourd s'il mord, un souffle qui file si on l'esquive.
  requin() { [82, 87, 82, 87].forEach((f, i) => this.note(f, 0.34, 0.18, 'sawtooth', 0, i * 0.3)); }
  morsure() { this.note(140, 0.32, 0.2, 'sawtooth', -100); this.note(70, 0.4, 0.18, 'square', -30, 0.04); this.souffle(0.35, 0.36, 900); this.chute(); }
  esquive(parfaite) { this.souffle(0.45, 0.28, 2600); (parfaite ? [659.26, 880, 1318.51] : [659.26, 880]).forEach((f, i) => this.note(f, 0.22, 0.09, 'triangle', 0, i * 0.07)); }
  coeur() { this.note(62, 0.16, 0.2); this.note(55, 0.2, 0.16, 'sine', 0, 0.2); }
  /** Un tour bouclé : trois notes. À l'entrée du dernier tour, la phrase monte d'une octave et une cymbale s'ouvre. */
  tour(dernier) {
    [587.33, 739.99, 880].forEach((f, i) => this.note(f, 0.22, 0.09, 'triangle', 0, i * 0.09));
    if (dernier) { [1174.66, 1479.98, 1760].forEach((f, i) => this.note(f, 0.3, 0.06, 'sine', 0, 0.27 + i * 0.09)); this.ecume(0.09, 1.2); }
  }
  /** La ligne d'arrivée : l'accord de ré s'ouvre en éventail, sur une grande cymbale d'écume. */
  arrivee() {
    if (!this.actif) return;
    const t = this.ctx.currentTime + 0.02;
    [62, 66, 69, 74, 76, 81].forEach((n, i) => this.cloche(t + i * 0.07, n, 10, 0.07));
    this.pied(t, 0.65, 0.6); this.ecume(0.14, 2.2);
  }
  ecume(v, duree) {
    if (!this.actif) return;
    const t = this.ctx.currentTime + 0.02, s = this.ctx.createBufferSource(), f = this.filtre('highpass', 4500), g = this.gain(0.0001);
    s.buffer = this.bruit; s.loop = true;
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + duree);
    s.connect(f); f.connect(g); g.connect(this.effets); s.start(t); s.stop(t + duree + 0.05);
  }
  reussi() { [587.33, 739.99, 880, 1174.66].forEach((f, i) => this.note(f, 0.32, 0.09, 'triangle', 0, i * 0.11)); }
}
