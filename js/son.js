// SILLAGE - le son. La course et les bruitages sont joués en direct par le navigateur, sans aucun fichier audio.
// Seul le thème du menu est un morceau enregistré (musique/menu.mp3) : s'il manque ou ne peut pas être lu, le menu
// retrouve sa musique jouée en direct, et rien d'autre ne change.
// La musique est une partition adaptative en ré majeur à 100 battements par minute, soit exactement le rythme de nage
// (un battement toutes les 0,6 s) : le pied de la musique tombe là où le joueur doit battre. Elle se construit par couches
// qui entrent avec l'intensité de la course (chaîne de battements parfaits, vitesse, dernier tour) :
//   nappe (toujours) → basse et pied → arpège → contretemps → cloches → claquement du dernier tour.
// Hors de l'eau le filtre s'ouvre d'un coup ; quand le requin approche, un bourdon grave s'installe.
// La profondeur vient de trois plans : devant, le rythme et l'arpège, secs ; au milieu, la nappe et les cloches ; au loin,
// une grotte longue et sombre où passe de temps en temps un chant lointain. Tout en bas, une note très grave tient l'accord.
// Le mixage suit les règles d'un studio : rien de grave dans la réverbération, le bas-médium dégagé, le grave qui s'efface
// sous chaque coup de pied, et les bruits (eau, souffles, contretemps) tenus loin derrière la musique.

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
// La seconde voix des cloches chante deux crans plus bas dans la gamme pentatonique de ré : une quarte, parfois une tierce.
const PENTA = [2, 4, 6, 9, 11];
function deuxCransSous(midi) { let n = midi, crans = 0; while (crans < 2) { n--; if (PENTA.includes(n % 12)) crans++; } return n; }

// Les bruits de fond, tenus bas : ils donnent le lieu, ils ne doivent jamais passer devant la musique.
const EAU = 0.045;        // le grondement de l'eau (il était à 0,10 : −7 dB)
const SOUFFLE_NAGE = 0.12; // le souffle de chaque battement (il était à 0,20 : −4,5 dB)
// Le thème du menu est enregistré fort (−13,6 LUFS) : on le ramène 3 dB sous la musique de course, qui doit rester le sommet.
const THEME = 0.55;

export class Sons {
  /** muet : aucun son (essais automatiques) ; sourd : tout le son tourne mais rien ne sort (essais du son lui-même) ;
      lire / ecrire : le réglage gardé sur l'appareil ;
      ctx : un contexte audio déjà prêt (pour mesurer la musique hors du temps réel) ;
      theme : l'adresse du morceau du menu, s'il y en a un. */
  constructor({ muet = false, sourd = false, lire = () => null, ecrire = () => {}, ctx = null, theme = '' } = {}) {
    this.ecrire = ecrire; this.sourd = sourd;
    this.adresseTheme = ctx ? '' : theme; this.theme = null; this.themeJoue = false; this.themeEnAttente = false; this.themeRefuse = false; this.themeRepos = 0;
    this.voulu = !muet && lire() !== '0';
    this.actif = false; this.ctx = null; this.tic = null;
    this.mode = 'menu'; this.I = 0; this.chaine = 0; this.dernierTour = false; this.sourdJusqua = 0;
    this.pas = 0; this.tPas = 0; this.vus = new Map(); this.reprise = -1;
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
    this.geste();
    return true;
  }
  /** À chaque doigt posé : un navigateur ne laisse démarrer un morceau enregistré que pendant un geste du joueur. */
  geste() {
    if (!this.actif || !this.theme) return;
    this.themeRefuse = false;
    if (this.mode === 'menu' && this.theme.paused && !this.themeEnAttente) this.lancerTheme();
  }
  basculer() {
    this.voulu = !this.voulu;
    this.ecrire(this.voulu ? '1' : '0');
    if (this.voulu) this.demarrer();
    else if (this.ctx) { this.actif = false; this.sortie.gain.setTargetAtTime(0, this.ctx.currentTime, 0.05); if (this.theme) this.theme.pause(); }
    return this.voulu;
  }
  veille(cachee) {
    if (!this.ctx) return;
    if (cachee) { this.ctx.suspend().catch(() => {}); if (this.theme) this.theme.pause(); } else if (this.actif) this.ctx.resume().catch(() => {});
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
    // « Dégagé » : autour de 300 Hz, nappe, basse et réverbération s'empilent et brouillent tout. On y creuse un peu.
    const degage = this.filtre('peaking', 300, 0.9); degage.gain.value = -3.5;
    this.musique.connect(this.clarte); this.clarte.connect(degage); degage.connect(presence); presence.connect(this.sortie);
    this.effets = this.gain(1);
    this.effets.connect(this.sortie);

    // La salle : une longue réverbération sombre, comme une grotte sous-marine. C'est elle qui rend le son envoûtant.
    // Rien de grave n'y entre (coupe-bas à 240 Hz) : une réverbération grave ne donne pas de la profondeur, elle noie.
    // Le son y arrive 24 ms après le son direct : l'attaque reste nette devant, la salle s'ouvre derrière.
    this.salle = this.filtre('highpass', 240, 0.6);
    const avance = c.createDelay(0.1), grotte = c.createConvolver(), voile = this.filtre('lowpass', 6800, 0.5);
    avance.delayTime.value = 0.024;
    grotte.buffer = this.reponse(4.2);
    this.retour = this.gain(0.94); // elle revient dans la musique : quand le thème du menu joue, tout se tait ensemble
    this.salle.connect(avance); avance.connect(grotte); grotte.connect(voile); voile.connect(this.retour); this.retour.connect(this.musique);
    const versSalle = this.gain(0.16);
    this.effets.connect(versSalle); versSalle.connect(this.salle);

    // L'écho : un ping-pong en croche pointée (0,45 s) à gauche, croche (0,3 s) à droite.
    this.echo = this.gain(1);
    const eg = c.createDelay(1), ed = c.createDelay(1), ef = this.filtre('lowpass', 2400, 0.5), eh = this.filtre('highpass', 320, 0.5), boucle = this.gain(0.34);
    eg.delayTime.value = NOIRE * 0.75; ed.delayTime.value = NOIRE * 0.5;
    this.echo.connect(eh); eh.connect(eg); eg.connect(ef); ef.connect(ed); ed.connect(boucle); boucle.connect(eg);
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
    // Deux ondulations très lentes, une par côté, font flotter la justesse de quelques centièmes : la nappe devient un choeur
    // large, et la gauche ne dit jamais tout à fait la même chose que la droite.
    const flotte = [0.13, 0.19].map((f) => { const l = c.createOscillator(), a = this.gain(5); l.frequency.value = f; l.connect(a); l.start(); return a; });
    ACCORDS[0].nappe.forEach((n, i) => {
      for (const d of [-8, 8]) {
        const o = c.createOscillator(), g = this.gain(i === 0 ? 0.026 : 0.022), p = this.cote((d < 0 ? -1 : 1) * (0.4 + 0.15 * i)); // chaque note a une voix à gauche, une à droite
        o.type = 'sawtooth'; o.frequency.value = hz(n); o.detune.value = d;
        flotte[d < 0 ? 0 : 1].connect(o.detune);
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

    // Le fond : une seule note très grave qui tient la fondamentale de l'accord, et s'efface sous chaque coup de pied.
    // Un téléphone ne la rend pas ; au casque ou sur des enceintes, c'est elle qui donne le sol sous la musique.
    this.sub = c.createOscillator(); this.sub.frequency.value = hz(ACCORDS[0].basse);
    this.subNiveau = this.gain(0); this.subPompe = this.gain(1);
    this.sub.connect(this.subNiveau); this.subNiveau.connect(this.subPompe); this.subPompe.connect(this.musique); this.sub.start();

    // Fond d'eau : un grondement sourd, large, qui s'efface dans les airs. Six secondes dont la fin se fond dans le début
    // (la boucle ne s'entend pas), différentes à gauche et à droite, et tenues loin derrière la musique.
    const F = c.sampleRate, n = F * 6, fondu = Math.floor(F * 0.5), buf = c.createBuffer(2, n, F);
    for (let v = 0; v < 2; v++) {
      const brut = new Float32Array(n + fondu), d = buf.getChannelData(v);
      let b = 0;
      for (let i = 0; i < n + fondu; i++) { b = b * 0.985 + (Math.random() * 2 - 1) * 0.015; brut[i] = b * 5; }
      d.set(brut.subarray(0, n));
      for (let i = 0; i < fondu; i++) { const k = i / fondu; d[i] = brut[i] * Math.sqrt(k) + brut[n + i] * Math.sqrt(1 - k); }
    }
    const eau = c.createBufferSource(), eauBas = this.filtre('highpass', 60, 0.5);
    this.eau = this.gain(EAU);
    eau.buffer = buf; eau.loop = true; eau.connect(eauBas); eauBas.connect(this.eau); this.eau.connect(this.sortie); eau.start();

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
    if (this.adresseTheme) this.monterTheme();
  }

  // ------------------------------------------------------------------ le thème du menu
  /** Le morceau est lu au fil de l'eau par le navigateur (il ne pèse rien en mémoire) et passe par la même sortie que
      le reste : le bouton du son, la compression et le limiteur s'y appliquent. Il tourne en boucle : sa fin s'éteint,
      son début entre doucement. */
  monterTheme() {
    try {
      const el = new Audio();
      el.crossOrigin = 'anonymous'; el.loop = true; el.preload = 'auto';
      el.addEventListener('error', () => { this.theme = null; this.themeJoue = false; if (this.themeNiveau) this.themeNiveau.gain.value = 0; }); // absent ou illisible : le menu garde sa musique en direct
      el.src = this.adresseTheme;
      this.themeNiveau = this.gain(0);
      this.ctx.createMediaElementSource(el).connect(this.themeNiveau); this.themeNiveau.connect(this.sortie);
      this.theme = el;
    } catch (_) { this.theme = null; }
  }
  lancerTheme() {
    const el = this.theme;
    if (!el || !this.actif) return;
    this.themeEnAttente = true;
    let p = null;
    try { p = el.play(); } catch (_) { /* refusé */ }
    if (p && p.then) p.then(() => { this.themeEnAttente = false; }, () => { this.themeEnAttente = false; this.themeRefuse = true; }); // refusé hors d'un geste : on réessaiera au prochain doigt posé
    else this.themeEnAttente = false;
  }
  /** Au menu le thème joue ; dès le décompte il s'efface en une seconde et s'arrête, puis reprend où il en était au retour. */
  suivreTheme(mode, dt) {
    const el = this.theme;
    if (!el) { this.themeJoue = false; return; }
    if (mode === 'menu') {
      this.themeRepos = 0;
      if (el.paused && !this.themeEnAttente && !this.themeRefuse) this.lancerTheme();
    } else if (!el.paused) {
      this.themeRepos += dt;
      if (this.themeRepos > 1.6) el.pause();
    }
    this.themeJoue = mode === 'menu' && !el.paused && el.readyState >= 3;
    this.vers(this.themeNiveau.gain, this.themeJoue ? THEME : 0, this.themeJoue ? 0.5 : 0.3);
  }

  /** La réponse de la salle, une grotte sous-marine : quelques échos nets tout de suite (les parois proches), puis une
      queue dont l'aigu s'éteint en une seconde et dont le médium sombre tient quatre secondes. Gauche et droite diffèrent. */
  reponse(duree) {
    const c = this.ctx, F = c.sampleRate, n = Math.floor(F * duree), buf = c.createBuffer(2, n, F);
    for (let v = 0; v < 2; v++) {
      const d = buf.getChannelData(v);
      let sombre = 0, clair = 0;
      for (let i = 0; i < n; i++) {
        const s = i / F, blanc = Math.random() * 2 - 1;
        sombre += (blanc - sombre) * 0.13; clair += (blanc - clair) * 0.6;
        d[i] = (clair * 0.55 * Math.exp(-s / 0.3) + sombre * 2.1 * Math.exp(-s / 0.58)) * Math.min(1, i / (F * 0.006)) * Math.min(1, (n - i) / (F * 0.4));
      }
      for (let k = 0; k < 7; k++) d[Math.floor(F * (0.009 + 0.012 * k + Math.random() * 0.007))] += (k % 2 ? -1 : 1) * 0.8 * Math.pow(0.76, k);
    }
    return buf;
  }

  // ------------------------------------------------------------------ ce que la course dit à la musique
  /** À chaque image. e : { mode: 'menu' | 'decompte' | 'course' | 'arrivee' | 'pause', chaine (0 à 8), vitesse (m/s),
      air (hors de l'eau), dernierTour, requin (0 à 1), galerie }. */
  etat(e, dt) {
    if (!this.actif) return;
    this.mode = e.mode; this.dernierTour = !!e.dernierTour; this.galerie = !!e.galerie;
    this.suivreTheme(e.mode, dt);
    const cible = e.mode === 'course' ? clamp01(0.22 + 0.5 * (e.chaine || 0) / 8 + 0.28 * clamp01(((e.vitesse || 0) - 10) / 10) + (e.dernierTour ? 0.12 : 0))
      : e.mode === 'arrivee' ? 0.35 : e.mode === 'menu' ? 0.25 : 0;
    // L'intensité monte vite (une seconde) et retombe lentement : la musique ne s'effondre pas au premier faux pas.
    this.I += (cible - this.I) * (1 - Math.exp(-dt / (cible > this.I ? 0.9 : 2.4)));
    const I = this.I, sourd = this.ctx.currentTime < this.sourdJusqua, menace = clamp01(e.requin || 0);
    this.vers(this.nappeFiltre.frequency, lerp(520, 2600, I) * (e.galerie ? 0.75 : 1), 0.3);
    this.vers(this.clarte.frequency, e.mode === 'pause' ? 480 : sourd ? 360 : e.air ? 17000 : e.mode === 'menu' ? 3400 : lerp(2800, 11000, I), e.air || sourd ? 0.04 : 0.2);
    this.vers(this.eau.gain, e.air ? EAU * 0.15 : this.themeJoue ? EAU * 0.5 : EAU, 0.1);
    this.vers(this.subNiveau.gain, e.mode === 'course' ? 0.026 + 0.03 * I : e.mode === 'menu' ? 0.02 : e.mode === 'arrivee' ? 0.03 : 0, 0.5);
    this.vers(this.vent.gain, e.air ? 0.05 : 0, e.air ? 0.05 : 0.12);
    this.vers(this.scintille.gain, e.galerie ? 0.03 : 0.014 * clamp01((I - 0.55) / 0.45), 0.6);
    this.vers(this.tension.gain, 0.15 * menace, 0.25);
    this.vers(this.pouls.frequency, 4 + 6 * menace, 0.3);
    // Quand le thème du menu joue, la musique en direct se tait tout entière (nappe, écho et salle compris).
    this.vers(this.musique.gain, this.themeJoue ? 0 : e.mode === 'pause' ? 0.45 : 0.9 - 0.22 * menace, 0.3);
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
      this.sub.frequency.setTargetAtTime(hz(A.basse), t, 0.06);
    }
    if (mode === 'pause' || mode === 'decompte' || (mode === 'menu' && this.themeJoue)) return;
    // Le chant lointain : au calme toutes les dix secondes, en course une fois par tour à peu près, et plus discret.
    if (dansAccord === 8 && (mode === 'course' ? rang % 4 === 1 : rang % 2 === 1)) {
      const monte = rang % 4 === 1;
      this.chant(t, A.nappe[monte ? 2 : 3], A.nappe[monte ? 3 : 2], mode === 'course' ? 0.03 * (1 - 0.4 * I) : 0.034);
    }

    if (mode === 'menu') {
      // Au calme : une basse tenue, et les cloches qui chantent une note sur deux.
      if (dansAccord === 0) this.basse(t, A.basse + 12, 30, 0.06, 0.2);
      for (const [p, note, long] of PHRASES[rang % PHRASES.length]) if (p === dansAccord && p % 8 === 0) this.cloche(t, note - 12, long + 6, 0.075);
      return;
    }

    const course = mode === 'course';
    // Les doubles croches impaires traînent d'un rien (21 ms) : l'arpège et les contretemps balancent au lieu de mitrailler.
    const tb = k % 2 === 1 ? t + PAS * 0.14 : t;
    // Pied : un coup sourd sur chaque temps. C'est le métronome du joueur.
    if (course && k % 4 === 0) {
      this.pied(t, 0.26 + 0.14 * I, 0.22);
      this.pomper(t);
    }
    // Toutes les huit mesures (un tour de piste, à peu près), la reprise s'annonce : l'eau se retire, trois toms descendent,
    // puis une vague s'abat sur le premier temps.
    if (course && rang % 4 === 3) {
      if (dansAccord === 20 && I >= 0.5) { this.aspire(t, 12 * PAS); this.reprise = rang + 1; }
      if (this.reprise === rang + 1) { if (dansAccord === 28) this.tom(t, 57, 0.13); if (dansAccord === 30) this.tom(t, 54, 0.12); if (dansAccord === 31) this.tom(t, 50, 0.14); }
    }
    if (course && dansAccord === 0 && this.reprise === rang) { this.vague(t); this.reprise = -1; }
    // Basse : tenue quand c'est calme, syncopée quand la course s'anime.
    if (I < 0.42) { if (k === 0 || k === 8) this.basse(t, A.basse + 12, 7, 0.11, I); }
    else if (BASSE_VIVE.includes(k)) this.basse(t, A.basse + (k === 14 ? 24 : 12), k === 14 ? 2 : 2.6, 0.12, I);
    // Arpège : croches d'abord, doubles croches quand la chaîne monte, une octave plus haut à pleine intensité.
    if (I >= 0.28 && (I >= 0.55 || k % 2 === 0)) {
      const rangArp = I >= 0.55 ? n : n / 2, voix = ARPEGE[rangArp % ARPEGE.length];
      // Accents : le temps devant, la croche juste derrière, les doubles croches en retrait. Un arpège joué, pas tapé.
      const accent = k % 4 === 0 ? 1.12 : k % 2 === 0 ? 0.95 : 0.78;
      this.pince(tb, A.nappe[voix] + (I > 0.82 && rangArp % 4 === 3 ? 24 : 12), (0.095 + 0.06 * I) * accent, rangArp % 2 ? 0.7 : -0.7, I);
    }
    // Contretemps : un souffle sec entre les temps, puis, très en retrait, sur toutes les doubles croches.
    if (course && I >= 0.4 && (k % 4 === 2 || (I >= 0.75 && k % 2 === 1))) this.souffleSec(tb, (k % 4 === 2 ? 0.066 : 0.026) * (0.7 + 0.5 * I), k % 4 === 2 ? 0.3 : -0.35);
    // Dernier tour, ou tout en haut de l'intensité : un claquement sur les temps 2 et 4. La course s'emballe.
    if (course && (this.dernierTour || I >= 0.9) && (k === 4 || k === 12)) this.claque(t, 0.17);
    // Cloches : le chant entre quand la chaîne est belle, et reste pour l'arrivée.
    if (I >= 0.6 || this.dernierTour || mode === 'arrivee') {
      // Au dernier tour, tout en haut de l'intensité et à l'arrivée, une seconde voix double le chant, plus bas et plus loin.
      const deux = this.dernierTour || I >= 0.85 || mode === 'arrivee';
      for (const [p, note, long] of PHRASES[rang % PHRASES.length]) {
        if (p !== dansAccord) continue;
        this.cloche(t, note, long, mode === 'arrivee' ? 0.095 : 0.115);
        if (deux) this.cloche(t + 0.012, deuxCransSous(note), long, 0.045);
      }
    }
  }

  /** Sous chaque coup de pied, la nappe, la note du fond et la salle s'effacent un instant puis reviennent : le coup passe
      net, et tout le mixage respire avec le rythme. */
  pomper(t) {
    for (const [g, creux, plein] of [[this.nappe.gain, 0.58, 1], [this.subPompe.gain, 0.2, 1], [this.retour.gain, 0.66, 0.94]]) {
      g.setTargetAtTime(creux, t, 0.005); g.setTargetAtTime(plein, t + 0.04, 0.1);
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
    const c = this.ctx, o = c.createOscillator(), fl = this.filtre('lowpass', 900, 2.2), g = this.gain(0.0001), p = this.cote(pan), e = this.gain(0.42), s = this.gain(0.2);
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

  /** Contretemps : un grain d'aigu très court, taillé autour de 9 kHz (un bruit brut à cet endroit grésille). */
  souffleSec(t, v, pan) {
    const c = this.ctx, s = c.createBufferSource(), f = this.filtre('bandpass', 9200, 1.1), g = this.gain(0.0001), p = this.cote(pan);
    s.buffer = this.bruit;
    g.gain.setValueAtTime(v * 1.6, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.034);
    s.connect(f); f.connect(g); g.connect(p); p.connect(this.musique); s.start(t, Math.random() * 0.8, 0.06);
  }

  /** Le chant lointain : une voix pure qui glisse d'une note de l'accord à une autre, presque toute dans la grotte et
      dans l'écho. On ne l'écoute pas, on la devine : c'est elle qui dit que le lagon est grand. midi : notes de et vers. */
  chant(t, de, vers, v) {
    const c = this.ctx, f0 = hz(de), f1 = hz(vers), g = this.gain(0.0001), sec = this.gain(0.3), s = this.gain(1), e = this.gain(0.45);
    const vib = c.createOscillator(), pv = this.gain(0);
    vib.frequency.value = 5.2; pv.gain.setValueAtTime(0, t + 0.8); pv.gain.linearRampToValueAtTime(f1 * 0.007, t + 2.6); vib.connect(pv);
    for (const [mul, niveau] of [[1, 1], [2, 0.16]]) {
      const o = c.createOscillator(), n = this.gain(niveau);
      o.frequency.setValueAtTime(f0 * mul * 0.94, t); o.frequency.exponentialRampToValueAtTime(f0 * mul, t + 0.5);
      o.frequency.setValueAtTime(f0 * mul, t + 1.3); o.frequency.exponentialRampToValueAtTime(f1 * mul, t + 2.2);
      pv.connect(o.frequency); o.connect(n); n.connect(g); o.start(t); o.stop(t + 4.6);
    }
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + 0.7); g.gain.setTargetAtTime(0.0001, t + 2.5, 0.45);
    g.connect(sec); sec.connect(this.musique); g.connect(s); s.connect(this.salle); g.connect(e); e.connect(this.echo);
    vib.start(t); vib.stop(t + 4.6);
  }

  /** L'eau qui se retire avant la reprise : un souffle qui monte et s'ouvre, coupé net sur le premier temps. */
  aspire(t, duree) {
    const c = this.ctx, s = c.createBufferSource(), f = this.filtre('bandpass', 500, 1.2), g = this.gain(0.0001), r = this.gain(0.4);
    s.buffer = this.bruit; s.loop = true;
    f.frequency.setValueAtTime(500, t); f.frequency.exponentialRampToValueAtTime(6000, t + duree);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.06, t + duree); g.gain.setTargetAtTime(0.0001, t + duree, 0.015);
    s.connect(f); f.connect(g); g.connect(this.musique); g.connect(r); r.connect(this.salle); s.start(t); s.stop(t + duree + 0.2);
  }

  /** Tom : une peau grave qui tombe d'une quinte en un instant. */
  tom(t, midi, v) {
    const c = this.ctx, f = hz(midi), o = c.createOscillator(), g = this.gain(0.0001), r = this.gain(0.25);
    o.frequency.setValueAtTime(f * 1.5, t); o.frequency.exponentialRampToValueAtTime(f, t + 0.07);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.3);
    o.connect(g); g.connect(this.musique); g.connect(r); r.connect(this.salle); o.start(t); o.stop(t + 0.33);
  }

  /** La vague de la reprise : un coup très grave qui descend, et une gerbe d'écume qui retombe dans la grotte. */
  vague(t) {
    const c = this.ctx, o = c.createOscillator(), g = this.gain(0.0001);
    o.frequency.setValueAtTime(84, t); o.frequency.exponentialRampToValueAtTime(37, t + 0.5);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.26, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t + 1.1);
    o.connect(g); g.connect(this.musique); o.start(t); o.stop(t + 1.15);
    const s = c.createBufferSource(), f = this.filtre('highpass', 5200), ge = this.gain(0.0001), r = this.gain(0.6);
    s.buffer = this.bruit; s.loop = true;
    ge.gain.setValueAtTime(0.0001, t); ge.gain.linearRampToValueAtTime(0.05, t + 0.008); ge.gain.exponentialRampToValueAtTime(0.0001, t + 1.7);
    s.connect(f); f.connect(ge); ge.connect(this.musique); ge.connect(r); r.connect(this.salle); s.start(t); s.stop(t + 1.75);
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
    this.souffle(0.16, SOUFFLE_NAGE, q === 2 ? 1500 : 850);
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
