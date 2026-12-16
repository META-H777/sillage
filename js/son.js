// SILLAGE - le son. La course et les bruitages sont joués en direct par le navigateur, sans aucun fichier audio.
// Seul le thème du menu est un morceau enregistré (musique/menu.mp3) : s'il manque ou ne peut pas être lu, le menu
// retrouve sa musique jouée en direct, et rien d'autre ne change.
// La musique est une partition adaptative à 100 battements par minute, soit exactement le rythme de nage (un battement toutes
// les 0,6 s) : le pied de la musique tombe là où le joueur doit battre. Elle se construit par couches qui entrent avec
// l'intensité de la course (chaîne de battements parfaits, vitesse, dernier tour) :
//   nappe (toujours) → basse et pied → arpège → percussions → thème de Nao → renfort du dernier tour.
// Chaque mer a sa couleur : accords, thème, instruments et taille de la salle sont écrits dans musiques.js, et les notes des
// instruments propres à une mer sont calculées par instruments.js pendant le voyage. Ce fichier-ci est l'orchestre commun.
// Hors de l'eau le filtre s'ouvre d'un coup ; quand le requin approche, un bourdon grave s'installe.
// La profondeur vient de trois plans : devant, le rythme et l'arpège, secs ; au milieu, la nappe et le thème ; au loin, une
// grande salle (grotte, glace, sous-bois ou pierre) où passe de temps en temps un chant lointain. Tout en bas, une note très grave tient l'accord.
// Le mixage suit les règles d'un studio : rien de grave dans la réverbération, le bas-médium dégagé, le grave qui s'efface
// sous chaque coup de pied, et les bruits (eau, souffles, contretemps) tenus loin derrière la musique.

import { MUSIQUES, ACCENT, sous, quinteOuOctave, dansAccord, gravir } from './musiques.js';
import { FABRIQUES } from './instruments.js';

/** Le tempo : une noire dure le temps d'un battement de nage, un pas de séquenceur vaut une double croche. */
export const NOIRE = 0.6, PAS = NOIRE / 4;

const hz = (midi) => 440 * Math.pow(2, (midi - 69) / 12);
const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const lerp = (a, b, t) => a + (b - a) * clamp01(t);

// Les bruits de fond, tenus bas : ils donnent le lieu, ils ne doivent jamais passer devant la musique.
const EAU = 0.045;        // le grondement de l'eau (il était à 0,10 : −7 dB)
const SOUFFLE_NAGE = 0.12; // le souffle de chaque battement (il était à 0,20 : −4,5 dB)
// Le thème du menu est enregistré fort (−13,6 LUFS) : on le ramène 3 dB sous la musique de course, qui doit rester le sommet.
const THEME = 0.55;

export class Sons {
  /** muet : aucun son (essais automatiques) ; sourd : tout le son tourne mais rien ne sort (essais du son lui-même) ;
      lire / ecrire : le réglage gardé sur l'appareil ;
      ctx : un contexte audio déjà prêt (pour mesurer la musique hors du temps réel) ;
      theme : l'adresse du morceau du menu, s'il y en a un ; mer : la mer de départ, donc la couleur de la musique. */
  constructor({ muet = false, sourd = false, lire = () => null, ecrire = () => {}, ctx = null, theme = '', mer = 'recif' } = {}) {
    this.ecrire = ecrire; this.sourd = sourd;
    this.couleur = MUSIQUES[mer] || MUSIQUES.recif; this.suivante = null; this.changeA = 0; this.banc = {}; this.aFaire = [];
    this.adresseTheme = ctx ? '' : theme; this.theme = null; this.themeJoue = false; this.themeEnAttente = false; this.themeRefuse = false; this.themeRepos = 0;
    this.voulu = !muet && lire() !== '0';
    this.actif = false; this.ctx = null; this.tic = null;
    this.mode = 'menu'; this.I = 0; this.chaine = 0; this.dernierTour = false; this.sourdJusqua = 0;
    this.pas = 0; this.tPas = 0; this.vus = new Map(); this.reprise = -1;
    if (ctx) { this.ctx = ctx; this.monter(); this.fabriquer(true); this.actif = true; this.sortie.gain.value = 1; }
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
    const c = this.ctx, M = this.couleur;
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
    this.avance = c.createDelay(0.1); this.voile = this.filtre('lowpass', M.salle.voile, 0.5);
    this.avance.delayTime.value = 0.024;
    this.retour = this.gain(M.salle.retour); // elle revient dans la musique : quand le thème du menu joue, tout se tait ensemble
    this.salle.connect(this.avance); this.voile.connect(this.retour); this.retour.connect(this.musique);
    this.batirSalle(M.salle);
    const versSalle = this.gain(0.16);
    this.effets.connect(versSalle); versSalle.connect(this.salle);

    // L'écho : un ping-pong en croche pointée (0,45 s) à gauche, croche (0,3 s) à droite.
    this.echo = this.gain(1);
    const eg = c.createDelay(1), ed = c.createDelay(1), ef = this.filtre('lowpass', 2400, 0.5), eh = this.filtre('highpass', 320, 0.5), boucle = this.gain(0.34);
    this.echo.connect(eh); eh.connect(eg); eg.connect(ef); ef.connect(ed); ed.connect(boucle); boucle.connect(eg);
    const pg = this.cote(-0.65), pd = this.cote(0.65), niveauEcho = this.gain(0.55);
    eg.connect(pg); ed.connect(pd); pg.connect(niveauEcho); pd.connect(niveauEcho); niveauEcho.connect(this.musique);
    this.reglerEcho = (E) => { eg.delayTime.value = E.gauche; ed.delayTime.value = E.droite; ef.frequency.value = E.voile; boucle.gain.value = E.boucle; niveauEcho.gain.value = E.niveau; };
    this.reglerEcho(M.echo);

    // Nappe : quatre voix, deux dents de scie désaccordées par voix, étalées de gauche à droite. Le pied la fait respirer.
    this.nappeFiltre = this.filtre('lowpass', 600, 0.8);
    this.nappe = this.gain(1);
    this.entreeNappe = this.gain(0.0001);
    this.entreeNappe.gain.setTargetAtTime(M.nappe.niveau, c.currentTime, 2.2);
    this.nappeFiltre.connect(this.entreeNappe); this.entreeNappe.connect(this.nappe); this.nappe.connect(this.musique);
    const nappeSalle = this.gain(0.45);
    this.nappe.connect(nappeSalle); nappeSalle.connect(this.salle);
    this.voix = [];
    // Deux ondulations très lentes, une par côté, font flotter la justesse de quelques centièmes : la nappe devient un choeur
    // large, et la gauche ne dit jamais tout à fait la même chose que la droite.
    const flotte = [0.13, 0.19].map((f) => { const l = c.createOscillator(), a = this.gain(5); l.frequency.value = f; l.connect(a); l.start(); return a; });
    M.accords[0].nappe.forEach((n, i) => {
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
    houle.connect(ampleur); ampleur.connect(this.nappeFiltre.detune);
    this.reglerNappe = (N) => {
      const onde = N.onde ? c.createPeriodicWave(new Float32Array(N.onde.length + 1), Float32Array.from([0, ...N.onde])) : null;
      for (const v of this.voix) { if (onde) v.o.setPeriodicWave(onde); else v.o.type = 'sawtooth'; }
      houle.frequency.value = N.houle[0]; ampleur.gain.value = N.houle[1];
    };
    this.reglerNappe(M.nappe); houle.start();
    // Un scintillement à l'octave, presque tout en réverbération : il monte avec l'intensité et dans la galerie.
    this.scintille = this.gain(0);
    this.voixHaute = c.createOscillator(); this.voixHaute.type = 'sine'; this.voixHaute.frequency.value = hz(78);
    this.voixHaute.connect(this.scintille); this.scintille.connect(this.salle); this.voixHaute.start();

    // Le fond : une seule note très grave qui tient la fondamentale de l'accord, et s'efface sous chaque coup de pied.
    // Un téléphone ne la rend pas ; au casque ou sur des enceintes, c'est elle qui donne le sol sous la musique.
    this.sub = c.createOscillator(); this.sub.frequency.value = hz(M.accords[0].basse);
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

    this.installerBanc(M);
    this.tPas = c.currentTime + 0.1; this.pas = 0;
    if (this.adresseTheme) this.monterTheme();
  }

  // ------------------------------------------------------------------ la couleur de chaque mer
  /** Change de mer. La musique en direct s'efface en un tiers de seconde, la table de mixage et les instruments sont changés dans
      le silence (sous le voile du voyage), puis elle revient. Même instant, même tempo : seul l'habit change. */
  mer(id) {
    const M = MUSIQUES[id] || MUSIQUES.recif;
    if (M === (this.suivante || this.couleur)) return;
    if (!this.ctx) { this.couleur = M; return; } // pas encore de son : monter() prendra la bonne couleur
    this.suivante = M === this.couleur ? null : M;
    this.changeA = this.ctx.currentTime + 0.35;
  }
  habiller(M) {
    const t = this.ctx.currentTime;
    this.couleur = M; this.suivante = null;
    for (const [g, v] of [[this.retour.gain, M.salle.retour], [this.entreeNappe.gain, M.nappe.niveau]]) { g.cancelScheduledValues(t); g.setValueAtTime(v, t); }
    this.batirSalle(M.salle); this.reglerEcho(M.echo); this.reglerNappe(M.nappe); this.installerBanc(M);
    this.tPas = t + 0.1; this.pas = 0; this.reprise = -1;
  }
  batirSalle(S) {
    const grotte = this.ctx.createConvolver();
    grotte.buffer = this.reponse(S);
    if (this.grotte) { this.avance.disconnect(this.grotte); this.grotte.disconnect(); }
    this.avance.connect(grotte); grotte.connect(this.voile); this.grotte = grotte;
    this.voile.frequency.value = S.voile;
  }
  /** Les instruments propres à une mer, chacun à sa place dans la pièce : devant, dans l'écho, ou au fond de la salle.
      Leurs notes sont calculées une par image (fabriquer), donc sans saccade ; un instrument se tait tant qu'il n'est pas complet. */
  installerBanc(M) {
    for (const b of Object.values(this.banc)) { b.somme.disconnect(); b.places.forEach((p) => p.disconnect()); }
    this.banc = {}; this.aFaire = [];
    for (const [nom, r] of Object.entries(M.instruments)) {
      const b = { notes: [], reste: 0, fin: r.fin, large: r.large, somme: this.gain(1), places: new Map() };
      for (const [niveau, vers] of [[r.sec, this.musique], [r.echo, this.echo], [r.salle, this.salle]]) if (niveau) { const g = this.gain(niveau); b.somme.connect(g); g.connect(vers); }
      for (const [num, recette] of FABRIQUES[nom](this.ctx.sampleRate)) { b.reste++; this.aFaire.push([b, num, recette]); }
      this.banc[nom] = b;
    }
  }
  fabriquer(tout = false) {
    while (this.aFaire.length) {
      const [b, num, recette] = this.aFaire.shift(), d = recette(), son = this.ctx.createBuffer(1, d.length, this.ctx.sampleRate);
      son.copyToChannel(d, 0); b.notes.push([num, son]); b.reste--;
      if (!tout) return;
    }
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

  /** La réponse de la salle : quelques échos nets tout de suite (les parois proches), puis une queue dont l'aigu s'éteint vite
      et dont le médium sombre tient longtemps. Gauche et droite diffèrent. sombre et clair : [voile, force, durée en s] ;
      parois : [combien, premier écho en s, écart en s, force gardée d'un écho au suivant]. */
  reponse({ duree, sombre: [gs, vs, ts], clair: [gc, vc, tc], parois: [combien, premier, ecart, perte] }) {
    const c = this.ctx, F = c.sampleRate, n = Math.floor(F * duree), buf = c.createBuffer(2, n, F);
    for (let v = 0; v < 2; v++) {
      const d = buf.getChannelData(v);
      let sombre = 0, clair = 0;
      for (let i = 0; i < n; i++) {
        const s = i / F, blanc = Math.random() * 2 - 1;
        sombre += (blanc - sombre) * gs; clair += (blanc - clair) * gc;
        d[i] = (clair * vc * Math.exp(-s / tc) + sombre * vs * Math.exp(-s / ts)) * Math.min(1, i / (F * 0.006)) * Math.min(1, (n - i) / (F * 0.4));
      }
      for (let k = 0; k < combien; k++) d[Math.floor(F * (premier + ecart * k + Math.random() * 0.007))] += (k % 2 ? -1 : 1) * 0.8 * Math.pow(perte, k);
    }
    return buf;
  }

  // ------------------------------------------------------------------ ce que la course dit à la musique
  /** À chaque image. e : { mode: 'menu' | 'decompte' | 'course' | 'arrivee' | 'pause', chaine (0 à 8), vitesse (m/s),
      air (hors de l'eau), dernierTour, requin (0 à 1), galerie }. */
  etat(e, dt) {
    if (!this.actif) return;
    if (this.suivante && this.ctx.currentTime >= this.changeA) this.habiller(this.suivante);
    if (this.aFaire.length) this.fabriquer();
    const M = this.couleur;
    this.mode = e.mode; this.dernierTour = !!e.dernierTour; this.galerie = !!e.galerie;
    this.suivreTheme(e.mode, dt);
    const cible = e.mode === 'course' ? clamp01(0.22 + 0.5 * (e.chaine || 0) / 8 + 0.28 * clamp01(((e.vitesse || 0) - 10) / 10) + (e.dernierTour ? 0.12 : 0))
      : e.mode === 'arrivee' ? 0.35 : e.mode === 'menu' ? 0.25 : 0;
    // L'intensité monte vite (une seconde) et retombe lentement : la musique ne s'effondre pas au premier faux pas.
    this.I += (cible - this.I) * (1 - Math.exp(-dt / (cible > this.I ? 0.9 : 2.4)));
    const I = this.I, sourd = this.ctx.currentTime < this.sourdJusqua, menace = clamp01(e.requin || 0);
    this.vers(this.nappeFiltre.frequency, lerp(M.nappe.filtre[0], M.nappe.filtre[1], I) * (e.galerie ? 0.75 : 1), 0.3);
    this.vers(this.clarte.frequency, e.mode === 'pause' ? 480 : sourd ? 360 : e.air ? 17000 : e.mode === 'menu' ? 3400 : lerp(2800, 11000, I), e.air || sourd ? 0.04 : 0.2);
    this.vers(this.eau.gain, EAU * M.eau * (e.air ? 0.15 : this.themeJoue ? 0.5 : 1), 0.1);
    this.vers(this.subNiveau.gain, M.fond * (e.mode === 'course' ? 0.026 + 0.03 * I : e.mode === 'menu' ? 0.02 : e.mode === 'arrivee' ? 0.03 : 0), 0.5);
    this.vers(this.vent.gain, e.air ? 0.05 : 0, e.air ? 0.05 : 0.12);
    this.vers(this.scintille.gain, M.scintille * (e.galerie ? 0.03 : 0.014 * clamp01((I - 0.55) / 0.45)), 0.6);
    this.vers(this.tension.gain, 0.15 * menace, 0.25);
    this.vers(this.pouls.frequency, 4 + 6 * menace, 0.3);
    // Quand le thème du menu joue, la musique en direct se tait tout entière (nappe, écho et salle compris). Pendant un voyage aussi.
    this.vers(this.musique.gain, this.themeJoue || this.suivante ? 0 : M.volume * (e.mode === 'pause' ? 0.45 : 0.9 - 0.22 * menace), this.suivante ? 0.07 : 0.3);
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
    this.signature(t);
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
    const M = this.couleur, k = n % 16, dans = n % 32, rang = Math.floor(n / 32), A = M.accords[rang % M.accords.length];
    const I = this.I, mode = this.mode, course = mode === 'course';
    if (dans === 0) {
      this.voix.forEach((v) => v.o.frequency.setTargetAtTime(hz(A.nappe[v.i]), t, 0.14));
      this.voixHaute.frequency.setTargetAtTime(hz(A.nappe[3] + 12), t, 0.3);
      this.sub.frequency.setTargetAtTime(hz(A.basse), t, 0.06);
    }
    if (mode === 'pause' || mode === 'decompte' || (mode === 'menu' && this.themeJoue)) return;
    // Le chant lointain : au calme toutes les dix secondes, en course une fois par tour à peu près, et plus discret.
    if (dans === 8 && (course ? rang % 4 === 1 : rang % 2 === 1)) {
      const monte = rang % 4 === 1, v = course ? 0.03 * (1 - 0.4 * I) : 0.034;
      if (A.appel) { this.joue(M.lointain.de, t, A.appel[0], v * M.lointain.v, -0.6, 6 * PAS); this.joue(M.lointain.de, t + 6 * PAS, A.appel[1], v * M.lointain.v, 0.6, 12 * PAS); }
      else this.chant(t, A.nappe[monte ? 2 : 3], A.nappe[monte ? 3 : 2], v);
    }

    const phrase = M.phrases[rang % M.phrases.length];
    if (mode === 'menu') {
      // Au calme : une basse tenue, et le thème qui chante une note sur deux.
      if (dans === 0) this.basse(t, A.basse + 12, 30, 0.06, 0.2);
      for (const [p, note, long] of phrase) if (p === dans && p % 8 === 0) this.melodie(t, note + (M.melodie ? M.melodie.menu : -12), long + 6, 0.075);
      return;
    }

    // Les doubles croches impaires traînent d'un rien : l'arpège et les contretemps balancent au lieu de mitrailler.
    const tb = k % 2 === 1 ? t + PAS * M.balance : t;
    // Pied : un coup sourd sur chaque temps. C'est le métronome du joueur, dans toutes les mers.
    if (course && k % 4 === 0) {
      this.pied(t, 0.26 + 0.14 * I, M.pied.duree);
      this.pomper(t);
    }
    // Toutes les huit mesures (un tour de piste, à peu près), la reprise s'annonce : l'eau se retire, un roulement descend,
    // puis une vague s'abat sur le premier temps.
    if (course && rang % 4 === 3) {
      if (dans === 20 && I >= 0.5) { this.aspire(t, 12 * PAS); this.reprise = rang + 1; }
      if (this.reprise === rang + 1) for (const [p, de, num, v, pan] of M.annonce) if (p === dans) this.frapper(de, t, num, v, pan);
    }
    if (course && dans === 0 && this.reprise === rang) { this.vague(t); this.reprise = -1; }
    // Basse : tenue quand c'est calme, syncopée quand la course s'anime.
    for (const [p, plus, long] of I < 0.42 ? M.basse.calme : M.basse.vive) {
      if (p === k) this.basse(t, A.basse + (plus === 'quinte' ? 12 + quinteOuOctave(A) : plus), long, M.basse.v[I < 0.42 ? 0 : 1], I);
    }
    // Arpège : croches d'abord, doubles croches quand la chaîne monte.
    const R = M.arpege;
    if (I >= R.entre && (I >= R.double || k % 2 === 0)) {
      const rangArp = I >= R.double ? n : n / 2, voix = R.ordre[rangArp % R.ordre.length];
      // Accents : le temps devant, la croche juste derrière, les doubles croches en retrait. Un arpège joué, pas tapé.
      const accent = R.accents ? R.accents[rangArp % R.accents.length] : k % 4 === 0 ? 1.12 : k % 2 === 0 ? 0.95 : 0.78, v = (R.v[0] + R.v[1] * I) * accent;
      if (R.egrene && dans === 0) for (let i = 0; i < 4; i++) this.joue(R.de, t + i * 0.024, A.jeu[i], v * R.egrene, i % 2 ? 0.7 : -0.7);
      else if (R.de) this.joue(R.de, tb, A.jeu[voix], v, rangArp % 2 ? 1 : -1);
      else this.pince(tb, A.nappe[voix] + (I > 0.82 && rangArp % 4 === 3 ? 24 : 12), v, rangArp % 2 ? 0.7 : -0.7, I); // au récif, une octave plus haut à pleine intensité
    }
    // Percussions : les grilles de la partition. Celles du dernier tour entrent aussi tout en haut de l'intensité : la course s'emballe.
    if (course) for (const p of M.percussions) {
      if (I < p.des || (p.dernier && !this.dernierTour && I < 0.9)) continue;
      const a = ACCENT[p.pas[n % p.pas.length]];
      if (a) this.frapper(p.de, tb, p.n, p.v * a * (p.fixe ? 1 : 0.7 + 0.5 * I), p.pan);
    }
    // Le thème de Nao : il entre quand la chaîne est belle, et reste pour l'arrivée.
    if (I >= (M.melodie ? M.melodie.des : 0.6) || this.dernierTour || mode === 'arrivee') {
      // Au dernier tour, tout en haut de l'intensité et à l'arrivée, une seconde voix double le chant, plus bas et plus loin.
      const deux = this.dernierTour || I >= 0.85 || mode === 'arrivee';
      for (const [p, note, long] of phrase) {
        if (p !== dans) continue;
        this.melodie(t, note, long, mode === 'arrivee' ? 0.095 : 0.115);
        if (deux) this.melodie(t + 0.012, sous(note, M.crans, M.mode), long, 0.045, true);
      }
    }
  }

  /** Sous chaque coup de pied, la nappe, la note du fond et la salle s'effacent un instant puis reviennent : le coup passe
      net, et tout le mixage respire avec le rythme. */
  pomper(t) {
    const S = this.couleur.salle;
    for (const [g, creux, plein] of [[this.nappe.gain, 0.58, 1], [this.subPompe.gain, 0.2, 1], [this.retour.gain, S.creux, S.retour]]) {
      g.setTargetAtTime(creux, t, 0.005); g.setTargetAtTime(plein, t + 0.04, 0.1);
    }
  }

  // ------------------------------------------------------------------ les instruments
  /** Joue une note d'un instrument de la mer. midi : la note (ou le rang, pour une percussion) ; pan : de −1 à 1 ; duree : en
      secondes, pour un instrument qu'on tient (une voix, une flûte) ; 0 laisse la note s'éteindre d'elle-même ; allure : 1, ou un
      rien de plus ou de moins pour qu'un coup ne ressemble jamais tout à fait au précédent. */
  joue(nom, t, midi, v, pan = 0, duree = 0, allure = 1) {
    const b = this.banc[nom];
    if (!b || b.reste) return;
    let pres = b.notes[0];
    for (const x of b.notes) if (Math.abs(x[0] - midi) < Math.abs(pres[0] - midi)) pres = x;
    const c = this.ctx, s = c.createBufferSource(), g = this.gain(v), ou = Math.round(pan * 4);
    if (!b.places.has(ou)) { const p = this.cote(ou / 4 * b.large); p.connect(b.somme); b.places.set(ou, p); }
    s.buffer = pres[1]; if (midi !== pres[0] || allure !== 1) s.playbackRate.value = allure * Math.pow(2, (midi - pres[0]) / 12);
    s.connect(g); g.connect(b.places.get(ou)); s.start(t);
    if (duree) { g.gain.setValueAtTime(v, t + duree); g.gain.setTargetAtTime(0, t + duree, b.fin); s.stop(t + duree + b.fin * 7); }
  }
  /** Frappe un instrument par son nom : ceux du moteur (tom, souffle, claque) ou ceux de la mer. */
  frapper(de, t, n, v, pan = 0) {
    if (de === 'tom') this.tom(t, n, v); else if (de === 'souffle') this.souffleSec(t, v, pan); else if (de === 'claque') this.claque(t, v);
    else this.joue(de, t, n, v * (0.9 + 0.2 * Math.random()), pan, 0, 0.98 + 0.04 * Math.random());
  }
  /** La voix qui porte le thème de Nao : des cloches au récif, l'instrument du lieu ailleurs. long : en pas ; loin : la seconde voix. */
  melodie(t, midi, long, v, loin = false) {
    const C = this.couleur.melodie;
    if (!C) { this.cloche(t, midi, long, v); return; }
    // Une voix ou une flûte met un instant à s'ouvrir : elle part un souffle en avance pour que sa note tombe sur le temps.
    this.joue(C.de, C.avance ? Math.max(this.ctx.currentTime, t - C.avance) : t, midi, v * C.v, loin ? 0.75 : 0, C.tenue * long * PAS);
    if (C.pointe && !loin) this.joue(C.pointe.de, t, midi + C.pointe.plus, v * C.pointe.v, -0.5); // un point de lumière sur chaque attaque
  }

  pied(t, v, duree) {
    const c = this.ctx, P = this.couleur.pied, o = c.createOscillator(), g = this.gain(0.0001);
    if (P.corps) this.joue(P.corps[0], t, P.corps[1], v * P.corps[2]);
    o.frequency.setValueAtTime(P.de, t); o.frequency.exponentialRampToValueAtTime(P.a, t + P.chute);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + duree);
    o.connect(g); g.connect(this.musique); o.start(t); o.stop(t + duree + 0.02);
    // Un « toc » plus haut : le haut-parleur d'un téléphone ne rend pas le grave, le rythme doit s'y entendre quand même.
    const o2 = c.createOscillator(), g2 = this.gain(0.0001);
    o2.type = 'triangle'; o2.frequency.setValueAtTime(P.tocDe, t); o2.frequency.exponentialRampToValueAtTime(P.tocA, t + 0.05);
    g2.gain.setValueAtTime(0.0001, t); g2.gain.linearRampToValueAtTime(v * P.toc, t + 0.003); g2.gain.exponentialRampToValueAtTime(0.0001, t + 0.075);
    o2.connect(g2); g2.connect(this.musique); o2.start(t); o2.stop(t + 0.1);
  }

  /** long : durée en pas. La seconde voix, une octave plus haut, la rend audible sur un petit haut-parleur. */
  basse(t, midi, long, v, I) {
    const B = this.couleur.basse, c = this.ctx, f = hz(midi), duree = long * PAS, o1 = c.createOscillator(), o2 = c.createOscillator(), fl = this.filtre('lowpass', B.filtre[0] + B.filtre[1] * I, 1.1), g = this.gain(0.0001), g2 = this.gain(B.grain);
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
    this.signature(t);
    const V = this.couleur.vague;
    if (!V.ecume) return;
    const s = c.createBufferSource(), f = this.filtre('highpass', 5200), ge = this.gain(0.0001), r = this.gain(0.6);
    s.buffer = this.bruit; s.loop = true;
    ge.gain.setValueAtTime(0.0001, t); ge.gain.linearRampToValueAtTime(0.05 * V.ecume, t + 0.008); ge.gain.exponentialRampToValueAtTime(0.0001, t + 1.7);
    s.connect(f); f.connect(ge); ge.connect(this.musique); ge.connect(r); r.connect(this.salle); s.start(t); s.stop(t + 1.75);
  }

  /** La signature de la mer : une guirlande de célesta, des éclats de glace, une poignée de graines, un gong. Rien au récif. */
  signature(t) { for (const [apres, de, num, v, pan] of this.couleur.vague.plus) this.joue(de, t + apres, num, v, pan); }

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
  /** L'accord qui sonne à cet instant, dans les mers où l'harmonie voyage loin de la gamme. Rien au récif, ni sous le thème
      enregistré du menu : les notes y restent comme elles sont écrites. */
  accordDuMoment() {
    const M = this.couleur;
    if (!M.suitAccord || !this.actif || this.themeJoue) return null;
    const pas = Math.max(0, Math.round((this.pas + (this.ctx.currentTime - this.tPas) / PAS) / 4) * 4);
    return M.accords[Math.floor(pas / 32) % M.accords.length].nappe;
  }
  /** La note du joueur, prise dans cet accord. */
  accorder(f) { const A = this.accordDuMoment(); return A ? dansAccord(f, A) : f; }
  /** Un petit motif qui monte, pris dans cet accord lui aussi : il ne frotte jamais contre la musique. */
  motif(notes) { const A = this.accordDuMoment(); return A ? gravir(notes, A) : notes; }
  battement(q, chaine) {
    this.souffle(0.16, SOUFFLE_NAGE, q === 2 ? 1500 : 850);
    if (q === 0) { this.note(150, 0.16, 0.08, 'triangle', -40); return; }
    this.caler();
    const G = this.couleur.effets.gamme, f = this.accorder(G[Math.min(chaine, G.length - 1)]);
    this.note(f, q === 2 ? 0.42 : 0.25, q === 2 ? 0.1 : 0.065, 'triangle');
    if (q === 2) this.note(f * 2, 0.3, 0.032);
  }
  /** Petit « tic » à l'instant idéal du prochain battement : le rythme s'entend autant qu'il se voit. */
  guide(dans) {
    if (this.tic) { try { this.tic.stop(); } catch (_) { /* déjà joué */ } }
    this.tic = dans > 0.05 ? this.note(this.couleur.effets.tic, 0.04, 0.03, 'sine', 0, dans) : null;
  }
  touche() { this.note(520, 0.07, 0.05, 'sine', 420); } // petite bulle sous le doigt, pour chaque bouton
  anneau() { const [a, b] = this.motif(this.couleur.effets.anneau); this.note(a, 0.12, 0.08); this.note(b, 0.18, 0.07, 'sine', 0, 0.07); }
  plouf() { this.souffle(0.5, 0.32, 1800); }
  /** Le décompte tient la dominante ; le « GO » tombe sur la tonique : la tension se résout au départ. */
  bip(haut) { const [a, b, c] = this.couleur.effets.bip; if (haut) { this.note(b, 0.6, 0.11, 'triangle'); this.note(c, 0.5, 0.07); } else this.note(a, 0.16, 0.12, 'triangle'); }
  medaille(rang) { this.note(this.motif(this.couleur.effets.medailles)[rang], 0.25, 0.1, 'triangle'); }
  choc() { this.note(110, 0.25, 0.16, 'sawtooth', -60); this.chute(); }
  // Une perle : un tintement clair qui monte la gamme à chaque perle du tour. Une veine : un souffle qui s'ouvre.
  perle(rang) { const P = this.couleur.effets.perles, f = P[Math.min(P.length - 1, rang)]; this.note(f, 0.16, 0.09, 'triangle'); this.note(f * 1.5, 0.28, 0.07, 'sine', 0, 0.06); this.note(f * 2, 0.34, 0.045, 'sine', 0, 0.12); }
  veine() { const [f, monte] = this.couleur.effets.veine, n = this.accorder(f); this.souffle(0.9, 0.2, 3200); this.note(n, 0.5, 0.05, 'sine', monte * n / f); }
  derape() { this.souffle(0.4, 0.11, 2300); }
  secret() { this.motif([587.33, 739.99, 880, 1174.66, 1479.98]).forEach((f, i) => this.note(f, 0.36, 0.08, 'triangle', 0, i * 0.075)); }
  // Le requin : deux notes graves qui montent quand il arrive, un claquement sourd s'il mord, un souffle qui file si on l'esquive.
  requin() { [82, 87, 82, 87].forEach((f, i) => this.note(f, 0.34, 0.18, 'sawtooth', 0, i * 0.3)); }
  morsure() { this.note(140, 0.32, 0.2, 'sawtooth', -100); this.note(70, 0.4, 0.18, 'square', -30, 0.04); this.souffle(0.35, 0.36, 900); this.chute(); }
  esquive(parfaite) { this.souffle(0.45, 0.28, 2600); this.motif(this.couleur.effets.esquive).slice(0, parfaite ? 3 : 2).forEach((f, i) => this.note(f, 0.22, 0.09, 'triangle', 0, i * 0.07)); }
  coeur() { this.note(62, 0.16, 0.2); this.note(55, 0.2, 0.16, 'sine', 0, 0.2); }
  /** Un tour bouclé : trois notes. À l'entrée du dernier tour, la phrase monte d'une octave et une cymbale s'ouvre. */
  tour(dernier) {
    const M = this.motif([587.33, 739.99, 880, 1174.66, 1479.98, 1760]);
    M.slice(0, 3).forEach((f, i) => this.note(f, 0.22, 0.09, 'triangle', 0, i * 0.09));
    if (dernier) { M.slice(3).forEach((f, i) => this.note(f, 0.3, 0.06, 'sine', 0, 0.27 + i * 0.09)); this.ecume(0.09, 1.2); }
  }
  /** La ligne d'arrivée : l'accord du lieu s'ouvre en éventail, sur une grande cymbale d'écume. */
  arrivee() {
    if (!this.actif) return;
    const t = this.ctx.currentTime + 0.02, M = this.couleur, F = M.fete;
    if (F) { // la mesure repart du premier accord : la ligne se franchit toujours sur la tonique
      this.tPas = t; this.pas = 0; this.reprise = -1;
      M.effets.arrivee.forEach((n, i) => this.joue(F.de, t + i * 0.07, n, 0.07 * F.v, i % 2 ? 0.75 : -0.75));
      if (F.plus) this.joue(F.plus[0], t, F.plus[1], F.plus[2]);
    } else M.effets.arrivee.forEach((n, i) => this.cloche(t + i * 0.07, n, 10, 0.07));
    this.pied(t, 0.65, 0.6); this.ecume(0.14, 2.2);
  }
  ecume(v, duree) {
    if (!this.actif) return;
    const t = this.ctx.currentTime + 0.02, s = this.ctx.createBufferSource(), f = this.filtre('highpass', 4500), g = this.gain(0.0001);
    s.buffer = this.bruit; s.loop = true;
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + duree);
    s.connect(f); f.connect(g); g.connect(this.effets); s.start(t); s.stop(t + duree + 0.05);
  }
  reussi() { this.motif([587.33, 739.99, 880, 1174.66]).forEach((f, i) => this.note(f, 0.32, 0.09, 'triangle', 0, i * 0.11)); }
}
