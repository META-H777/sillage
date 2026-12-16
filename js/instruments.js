// SILLAGE - les instruments des mers. Aucun fichier audio : chaque note est calculée une seule fois (une corde qui vibre, une barre
// qu'on frappe, une voix, un souffle dans un roseau), puis rejouée comme un enregistrement. Le calcul se fait au voyage, sous le
// voile ; en course, jouer une note ne coûte presque rien.
// Aucun affichage et aucune dépendance au navigateur : des nombres en entrée, des tableaux d'échantillons en sortie.

const TAU = Math.PI * 2;
export const hz = (midi) => 440 * Math.pow(2, (midi - 69) / 12);
/** Un hasard à graine, de −1 à 1 : les instruments sont les mêmes à chaque partie. */
const alea = (graine) => { let a = graine >>> 0; return () => { a = (Math.imul(a, 1664525) + 1013904223) >>> 0; return a / 2147483648 - 1; }; };
const lisse = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));

// ------------------------------------------------------------------ la boîte à outils
/** Filtres du second ordre, échantillon par échantillon : bande (crête à 1), passe-haut, passe-bas. */
function filtre(F, type, f, q = 0.7) {
  const w = TAU * Math.min(f, F * 0.45) / F, c = Math.cos(w), al = Math.sin(w) / (2 * q), a0 = 1 + al;
  const b = type === 'bande' ? [al, 0, -al] : type === 'haut' ? [(1 + c) / 2, -(1 + c), (1 + c) / 2] : [(1 - c) / 2, 1 - c, (1 - c) / 2];
  const b0 = b[0] / a0, b1 = b[1] / a0, b2 = b[2] / a0, a1 = -2 * c / a0, a2 = (1 - al) / a0;
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  return (x) => { const y = b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2; x2 = x1; x1 = x; y2 = y1; y1 = y; return y; };
}
/** Dernières retouches : la fin s'éteint en douceur, la crête est ramenée à 1. */
function finir(d, F) {
  const n = d.length, m = Math.min(n, Math.floor(F * 0.012));
  for (let i = 0; i < m; i++) d[n - 1 - i] *= i / m;
  let c = 0; for (let i = 0; i < n; i++) { const a = Math.abs(d[i]); if (a > c) c = a; }
  if (c > 0) for (let i = 0; i < n; i++) d[i] /= c;
  return d;
}
const vide = (F, duree) => new Float32Array(Math.max(8, Math.floor(F * duree)));

/** Un corps qu'on frappe : une somme de modes qui s'éteignent chacun à son rythme.
    modes : [rapport à la note, force, secondes pour perdre 60 dB, montée en s (facultative)]. */
function modes(d, F, f, liste, de = 0) {
  const n = d.length, i0 = Math.floor(de * F);
  for (const [r, a, t60, monte] of liste) {
    const w = TAU * f * r / F;
    if (w > 2.3) continue; // trop aigu pour être rendu proprement
    const k = Math.pow(10, -3 / (t60 * F)), c = 2 * k * Math.cos(w), k2 = k * k, fin = Math.min(n, i0 + Math.ceil(t60 * F * 1.4)), km = monte ? Math.exp(-1 / (monte * F)) : 0;
    let y2 = 0, y1 = a * k * Math.sin(w), m = 1;
    for (let i = i0 + 1; i < fin; i++) { if (monte) { m *= km; d[i] += y1 * (1 - m); } else d[i] += y1; const y = c * y1 - k2 * y2; y2 = y1; y1 = y; }
  }
  return d;
}
/** Le choc du maillet, de l'ongle ou de la main : un grain de bruit très court, filtré. */
function grain(d, F, { force = 0.2, type = 'bas', f = 2000, q = 0.7, duree = 0.005, monte = 0.0004, de = 0, graine = 5 } = {}) {
  const r = alea(graine), g = filtre(F, type, f, q), i0 = Math.floor(de * F), n = Math.min(d.length - i0, Math.floor(F * duree * 7));
  for (let i = 0; i < n; i++) d[i0 + i] += force * g(r()) * Math.min(1, i / (monte * F)) * Math.exp(-i / (duree * F));
  return d;
}
/** Une sinusoïde dont la hauteur glisse (peau, bois creux, goutte d'eau). de et vers : en Hz ; vite : constante du glissement, en s. */
function glisse(d, F, { de, vers, vite, t60, force = 1, depart = 0, monte = 0.001 }) {
  const k = Math.pow(10, -3 / (t60 * F)), i0 = Math.floor(depart * F);
  let ph = 0, a = force;
  for (let i = i0; i < d.length && a > 1e-5; i++) { const t = (i - i0) / F; ph += TAU * (vers + (de - vers) * Math.exp(-t / vite)) / F; d[i] += a * Math.sin(ph) * Math.min(1, t / monte); a *= k; }
  return d;
}

/** Une corde pincée : une onde qui fait des allers-retours dans la corde et perd un peu d'aigu à chaque passage.
    clair : 0 (boyau sourd) à 1 (métal) ; place : où l'on pince, en part de la corde ; caisse : les résonances du bois [Hz, force, finesse]. */
function corde(F, f, { duree = 1.6, t60 = 1.4, clair = 0.6, place = 0.17, attaque = 4200, caisse = [], graine = 3 } = {}) {
  const d = vide(F, duree), r = alea(graine), s = 0.5 - 0.42 * clair, P = F / f, N = Math.floor(P - s - 0.1), reste = P - s - N, ap = (1 - reste) / (1 + reste), perte = Math.pow(10, -3 / (f * t60));
  const ligne = new Float32Array(N), doux = filtre(F, 'bas', attaque, 0.6), brut = new Float32Array(N), ecart = Math.max(1, Math.round(place * N));
  for (let i = 0; i < N; i++) brut[i] = doux(r()) * 0.6 + doux(0) * 0.4;
  for (let i = 0; i < N; i++) ligne[i] = brut[i] - brut[(i - ecart + N) % N];
  let j = 0, av = 0, fa = 0, aa = 0; const doigt = 0.0009 * F; // le doigt quitte la corde en un millième de seconde : net, sans claquement
  for (let i = 0; i < d.length; i++) {
    const x = ligne[j], y = (1 - s) * x + s * av, z = ap * y + fa - ap * aa;
    av = x; fa = y; aa = z; ligne[j] = perte * z; d[i] = i < doigt ? x * i / doigt : x; j = j + 1 === N ? 0 : j + 1;
  }
  if (caisse.length) { const bois = caisse.map(([fc, a, q]) => [filtre(F, 'bande', fc, q), a]); for (let i = 0; i < d.length; i++) { const x = d[i]; let y = x; for (const [g, a] of bois) y += a * g(x); d[i] = y; } }
  return d;
}

/** Un cycle d'onde à partir de la force de chaque harmonique, ramené à un niveau constant. */
function cycle(forces) {
  const n = 2048, t = new Float32Array(n + 1);
  forces.forEach((a, h) => { if (a < 1e-4) return; const k = h + 1, p = 0.83 * k * k; for (let i = 0; i < n; i++) t[i] += a * Math.sin(TAU * k * i / n + p); });
  let e = 0; for (let i = 0; i < n; i++) e += t[i] * t[i];
  const g = 0.3 / Math.sqrt(e / n || 1); for (let i = 0; i < n; i++) t[i] *= g;
  t[n] = t[0];
  return t;
}
/** Le timbre d'un tuyau ou d'une gorge : la pente naturelle du son, sculptée par des résonances [Hz, force, finesse]. */
function timbre(f, resonances, { pente = 1.2, pairs = 1, fond = 0.03, max = 8000 } = {}) {
  const L = [];
  for (let h = 1; h * f < max; h++) {
    let g = fond;
    for (const [fc, a, q] of resonances) { const x = h * f / fc, e = q * (x - 1 / x); g += a / Math.sqrt(1 + e * e); }
    L.push(g * Math.pow(h, -pente) * (h % 2 ? 1 : pairs));
  }
  return L;
}
/** Une note tenue : voix, flûte, hautbois, conque. ondes : [départ, milieu] (la voyelle s'ouvre de l'une à l'autre) ;
    choeur : [écart en centièmes, force] pour chaque chanteur ; vibrato : [Hz, centièmes, délai en s] ; prise : la note arrive
    de « prise » centièmes plus bas ; souffle : le bruit d'air, accordé sur la note. */
function tenue(F, f, { duree = 2.4, ondes, ouverture = 0.35, choeur = [[0, 1]], vibrato = [5.3, 14, 0.3], monte = 0.07, descend = 0.6, prise = 30, priseT = 0.05, tremble = 0.08, retombe = 5, souffle = 0, chiff = 0, graine = 11 } = {}) {
  const d = vide(F, duree), r = alea(graine), A = ondes[0], B = ondes[1] || null, n = d.length, LN = Math.LN2 / 1200, BLOC = 16;
  choeur.forEach(([ecart, force], v) => {
    const pas = 2048 * f / F, dv = TAU * vibrato[0] * (1 + 0.05 * v) / F, i0 = Math.floor(0.012 * v * F);
    let ph = 700 * v, hasard = 0, cible = 0, vib = v * 1.9, ampli = 0;
    for (let i = i0; i < n; i += BLOC) {                     // les réglages bougent trois mille fois par seconde : personne ne l'entend
      const t = (i - i0) / F, fin = Math.min(n, i + BLOC), pv = lisse((t - vibrato[2]) / 0.5), sv = Math.sin(vib), o = B ? lisse(t / ouverture) : 0;
      if ((i - i0) % 2048 === 0) cible = r() * 5;            // la justesse d'un vivant : quelques centièmes qui se promènent
      hasard += (cible - hasard) * 0.0064; vib += dv * BLOC;
      const avance = pas * (1 + (ecart + hasard + vibrato[1] * pv * sv - prise * Math.exp(-t / priseT)) * LN);
      const voulu = force * lisse(t / monte) * Math.exp(-t / retombe) * (1 + tremble * pv * sv) * Math.min(1, (n - i) / (descend * F)), dA = (voulu - ampli) / BLOC;
      for (let k = i; k < fin; k++) {
        ph += avance; if (ph >= 2048) ph -= 2048;
        const j = ph | 0, u = ph - j, a = A[j] + (A[j + 1] - A[j]) * u;
        ampli += dA; d[k] += ampli * (B ? a + (B[j] + (B[j + 1] - B[j]) * u - a) * o : a);
      }
    }
  });
  if (souffle || chiff) {
    const b1 = filtre(F, 'bande', f, 14), b2 = filtre(F, 'bande', f * 3, 7), b3 = filtre(F, 'haut', 3200, 0.6);
    for (let i = 0; i < n; i++) {
      const t = i / F, x = r(), e = souffle * lisse(t / 0.05) * Math.exp(-t / retombe) * Math.min(1, (n - i) / (descend * F)) + chiff * Math.min(1, t / 0.004) * Math.exp(-t / 0.028);
      d[i] += e * (1.1 * b1(x) + 0.5 * b2(x) + 0.12 * b3(x));
    }
  }
  return d;
}

const court = (f, k = 0.7) => Math.pow(440 / f, k); // plus la note est haute, plus elle s'éteint vite

// ------------------------------------------------------------------ les instruments
// Chaque fabrique rend une liste de notes [numéro MIDI, recette] : la recette ne calcule ses échantillons que lorsqu'on l'appelle,
// ce qui laisse le jeu n'en fabriquer qu'une par image. Entre deux notes fabriquées, on transpose de trois demi-tons au plus.
// Les percussions n'ont pas de note : leur numéro est un simple rang.
const gammeDe = (notes, faire) => (F) => notes.map((m) => [m, () => finir(faire(F, hz(m), m), F)]);

export const FABRIQUES = {
  // --- Baie des Lanternes : des lueurs qui s'allument, et une voix au loin
  /** Célesta : des lames d'acier sur du feutre. Doux, rond, une petite étoile à l'attaque. */
  celesta: gammeDe([65, 70, 75, 80, 85, 90], (F, f) => {
    const d = vide(F, 1.9), c = court(f, 0.5);
    modes(d, F, f, [[1, 1, 2.3 * c], [2.002, 0.10, 1.2 * c], [4.03, 0.15, 0.42 * c], [7.2, 0.05, 0.12 * c]]);
    return grain(d, F, { force: 0.06, f: 2600, duree: 0.004 });
  }),
  /** Voix de sirène : trois chanteuses, « ou » qui s'ouvre à peine. */
  sirene: gammeDe([62, 67, 72, 77, 82], (F, f) => tenue(F, f, {
    duree: 2.7, ondes: [cycle(timbre(f, [[360, 1, 4], [780, 0.42, 5], [2500, 0.05, 8]], { pente: 1.25 })), cycle(timbre(f, [[520, 1, 3.5], [980, 0.6, 5], [2650, 0.12, 8], [3500, 0.05, 9]], { pente: 1.1 }))],
    ouverture: 0.6, choeur: [[0, 1], [-9, 0.7], [8, 0.7]], vibrato: [5.1, 20, 0.35], monte: 0.13, descend: 0.8, prise: 45, priseT: 0.08, souffle: 0.12, tremble: 0.1,
  })),
  /** Gouttes d'eau : la bulle qui se referme chante en montant. Trois tailles. */
  goutte: (F) => [620, 880, 1240].map((f, i) => [i, () => {
    const d = vide(F, 0.22);
    glisse(d, F, { de: f, vers: f * 2.3, vite: 0.06, t60: 0.11 });
    glisse(d, F, { de: f * 1.5, vers: f * 3.1, vite: 0.05, t60: 0.06, force: 0.3, depart: 0.052 });
    return finir(d, F);
  }]),
  /** Vaguelette : le claquement des autres mers devient un clapot. */
  clapot: (F) => [[0, () => {
    const d = vide(F, 0.5), r = alea(9), a = filtre(F, 'bande', 900, 0.8), b = filtre(F, 'bande', 2400, 0.9);
    for (let i = 0; i < d.length; i++) { const t = i / F, x = r(); d[i] = a(x) * Math.min(1, t / 0.012) * Math.exp(-t / 0.075) + 0.7 * b(x) * Math.min(1, t / 0.03) * Math.exp(-t / 0.11); }
    glisse(d, F, { de: 260, vers: 150, vite: 0.03, t60: 0.14, force: 0.35 });
    return finir(d, F);
  }]],

  // --- Passe des Glaces : tout est dur, clair et rapide
  /** Cloche de glace : une barre de verre. Ses modes ne sont pas des harmoniques, c'est ce qui la rend froide. */
  glace: gammeDe([69, 74, 79, 84, 89], (F, f) => {
    const d = vide(F, 2.2), c = court(f, 0.5);
    modes(d, F, f, [[1, 1, 2.6 * c], [1.0035, 0.5, 2.3 * c], [2.756, 0.34, 0.8 * c], [5.404, 0.16, 0.26 * c], [8.933, 0.07, 0.09 * c]]);
    return grain(d, F, { force: 0.14, type: 'haut', f: 5200, duree: 0.0025 });
  }),
  /** Pizzicato de givre : très court, très net. C'est lui qui donne la vitesse. */
  givre: gammeDe([69, 74, 79, 84, 89, 94], (F, f) => {
    const d = vide(F, 0.6), c = court(f, 0.4);
    modes(d, F, f, [[1, 1, 0.5 * c], [2.0, 0.34, 0.26 * c], [3.01, 0.26, 0.17 * c], [4.22, 0.14, 0.09 * c], [6.3, 0.07, 0.05 * c]]);
    return grain(d, F, { force: 0.22, type: 'haut', f: 4800, duree: 0.002 });
  }),
  /** La glace qui craque : une volée de petites ruptures, et le bloc qui encaisse. */
  fissure: (F) => [[0, () => {
    const d = vide(F, 0.42), r = alea(23); let t = 0.0006;
    for (let i = 0; i < 17; i++) { const a = Math.exp(-i / 6.5); modes(d, F, 1500 + 2100 * (r() + 1), [[1, 0.5 * a, 0.045], [1.62, 0.35 * a, 0.03]], t); grain(d, F, { force: 0.7 * a, type: 'bande', f: 3300, q: 0.8, duree: 0.0035, de: t, graine: 40 + i }); t += 0.0015 + 0.0052 * (r() + 1) * (0.4 + i / 14); }
    glisse(d, F, { de: 330, vers: 170, vite: 0.02, t60: 0.1, force: 0.8 });
    return finir(d, F);
  }]],
  /** Éclat de givre : la charleston des glaces, deux grains différents. */
  eclat: (F) => [[8600, 0.016], [10400, 0.03]].map(([f, duree], i) => [i, () => {
    const d = vide(F, 0.2);
    grain(d, F, { force: 1, type: 'haut', f: f * 0.8, duree, graine: 60 + i });
    modes(d, F, f, [[1, 0.10, 0.06], [0.763, 0.09, 0.07], [1.19, 0.07, 0.05]]);
    return finir(d, F);
  }]),
  /** Le patin : une lame qui glisse sur la glace, en s'ouvrant. */
  patin: (F) => [[0, () => {
    const d = vide(F, 0.34), r = alea(31), n = d.length; let p1 = 0, p2 = 0;
    for (let i = 0; i < n; i++) { const t = i / n, f = 2300 + 5200 * t, w = TAU * f / F, q = 0.12; p1 += w * p2; p2 += w * (r() - p1 - q * 2 * p2); d[i] = p2 * Math.sin(Math.PI * t) * (0.7 + 0.3 * Math.sin(i / F * TAU * 38)); }
    return finir(d, F);
  }]],

  // --- Forêt d'Émeraude : le bois, les peaux et le souffle
  /** Marimba : la lame de bois accordée (1, 4, 10) au-dessus de son tube. */
  marimba: gammeDe([64, 69, 74, 79, 84, 90], (F, f) => {
    const d = vide(F, 1.0), c = court(f, 0.75);
    modes(d, F, f, [[1, 1, 0.75 * c], [3.984, 0.30, 0.17 * c], [9.7, 0.09, 0.05 * c]]);
    return grain(d, F, { force: 0.22, f: 1500, duree: 0.004 });
  }),
  /** Flûte de roseau : un tuyau bouché d'un côté (les harmoniques impairs dominent), et beaucoup d'air. */
  roseau: gammeDe([74, 79, 84, 89], (F, f) => {
    const o = cycle([1, 0.05, 0.20, 0.025, 0.06, 0.01, 0.018]);
    return tenue(F, f, { duree: 2.4, ondes: [o], vibrato: [5.0, 17, 0.3], monte: 0.045, descend: 0.5, prise: 55, priseT: 0.035, souffle: 0.5, chiff: 1.5, tremble: 0.16, graine: 17 });
  }),
  /** Maracas : des graines, jamais toutes en même temps. */
  graines: (F) => [0.030, 0.055].map((duree, i) => [i, () => {
    const d = vide(F, 0.3);
    grain(d, F, { force: 1, type: 'bande', f: 6400, q: 0.9, duree, monte: 0.011, graine: 70 + i });
    grain(d, F, { force: 0.5, type: 'haut', f: 8200, duree: duree * 0.7, monte: 0.006, graine: 80 + i });
    return finir(d, F);
  }]),
  /** Clés de bois : deux bâtons durs. */
  cles: (F) => [[0, () => { const d = vide(F, 0.25); modes(d, F, 2210, [[1, 1, 0.10], [2.71, 0.28, 0.045], [0.52, 0.2, 0.06]]); return finir(grain(d, F, { force: 0.3, f: 5000, duree: 0.0015 }), F); }]],
  /** Deux peaux à la main : grave ouverte (0), aiguë ouverte (1), claquée (2). */
  peaux: (F) => [
    ...[[174, 0.36], [262, 0.28]].map(([f, t60], i) => [i, () => {
      const d = vide(F, 0.5); glisse(d, F, { de: f * 1.28, vers: f, vite: 0.018, t60 });
      modes(d, F, f, [[1.59, 0.34, t60 * 0.42], [2.14, 0.2, t60 * 0.3], [2.92, 0.1, t60 * 0.2]]);
      return finir(grain(d, F, { force: 0.28, type: 'bande', f: 1500, duree: 0.006 }), F);
    }]),
    [2, () => { const d = vide(F, 0.25); grain(d, F, { force: 1.4, type: 'bande', f: 2300, q: 0.9, duree: 0.014 }); return finir(modes(d, F, 392, [[1, 0.5, 0.09], [1.6, 0.35, 0.06], [2.6, 0.25, 0.04]]), F); }],
  ],
  /** Le tronc creux : le pied de la forêt. */
  tronc: (F) => [[0, () => { const d = vide(F, 0.4); glisse(d, F, { de: 152, vers: 58, vite: 0.026, t60: 0.27 }); modes(d, F, 318, [[1, 0.30, 0.085], [2.36, 0.17, 0.05], [3.7, 0.08, 0.03]]); return finir(grain(d, F, { force: 0.2, f: 1400, duree: 0.004 }), F); }]],

  // --- Cité Engloutie : des cordes de boyau, du roseau double et du bronze
  /** Lyre : sept cordes de boyau sur une carapace de tortue. */
  lyre: gammeDe([64, 69, 74, 79, 84, 90], (F, f, m) => corde(F, f, { duree: 1.5, t60: 1.5 * court(f, 0.5), clair: 0.62, place: 0.19, attaque: 5200, caisse: [[230, 0.5, 2.2], [520, 0.7, 2.6], [1150, 0.5, 2.2]], graine: 100 + m })),
  /** Aulos : le hautbois double des Grecs. Grave, boisé, il pleure un peu. */
  aulos: gammeDe([57, 62, 67, 72, 77], (F, f) => {
    const R = [[560, 1, 2.2], [1180, 0.75, 3.4], [2450, 0.30, 4.5], [3500, 0.12, 6]];
    return tenue(F, f, { duree: 2.6, ondes: [cycle(timbre(f, R, { pente: 0.75, pairs: 0.6 })), cycle(timbre(f, R, { pente: 0.55, pairs: 0.72 }))], ouverture: 0.4, choeur: [[0, 1], [6, 0.45]], vibrato: [5.5, 24, 0.34], monte: 0.05, descend: 0.5, prise: 70, priseT: 0.045, souffle: 0.1, chiff: 0.25, tremble: 0.13, graine: 29 });
  }),
  /** Crotales : les petites cymbales antiques, accordées. Elles piquent chaque note de l'aulos d'un point de lumière. */
  crotale: gammeDe([74, 79, 84, 89], (F, f) => {
    const d = vide(F, 2.2), c = court(f, 0.5);
    modes(d, F, f, [[1, 1, 3 * c], [1.004, 0.6, 2.6 * c], [2.42, 0.2, 0.9 * c], [4.3, 0.15, 0.42 * c], [6.6, 0.07, 0.18 * c]]);
    return grain(d, F, { force: 0.12, type: 'haut', f: 6000, duree: 0.002 });
  }),
  /** Conque : un grand coquillage dans lequel on souffle. L'appel de la ville, au loin. */
  conque: gammeDe([57, 62, 67], (F, f) => tenue(F, f, { duree: 3.0, ondes: [cycle(timbre(f, [[420, 1, 2.5], [900, 0.25, 4]], { pente: 1.6 })), cycle(timbre(f, [[520, 1, 2.2], [1050, 0.5, 4], [1900, 0.16, 5]], { pente: 1.2 }))], ouverture: 0.9, vibrato: [4.4, 9, 0.8], monte: 0.22, descend: 1.0, prise: 120, priseT: 0.09, souffle: 0.16, graine: 37 })),
  /** Tympanon : la grande peau tendue sur un cadre. « Doum » au centre (0), « tak » au bord (1), effleurée (2). */
  tympanon: (F) => [
    [0, () => { const d = vide(F, 0.9); glisse(d, F, { de: 124, vers: 76, vite: 0.022, t60: 0.62 }); modes(d, F, 76, [[1.59, 0.42, 0.30], [2.3, 0.26, 0.2], [2.92, 0.16, 0.15], [3.6, 0.1, 0.1]]); return finir(grain(d, F, { force: 0.5, f: 900, duree: 0.009 }), F); }],
    [1, () => { const d = vide(F, 0.35); modes(d, F, 540, [[1, 0.8, 0.12], [1.62, 0.55, 0.085], [2.33, 0.42, 0.06], [3.4, 0.3, 0.045]]); return finir(grain(d, F, { force: 1.1, type: 'bande', f: 2700, q: 0.9, duree: 0.01 }), F); }],
    [2, () => { const d = vide(F, 0.2); modes(d, F, 470, [[1, 0.4, 0.06], [1.62, 0.3, 0.05]]); return finir(grain(d, F, { force: 0.8, type: 'bande', f: 2100, q: 0.8, duree: 0.009, monte: 0.002 }), F); }],
  ],
  /** Sistre : des rondelles de bronze qui se bousculent sur leur tige. */
  sistre: (F) => [1, 2].map((k, i) => [i, () => {
    const d = vide(F, 0.3), r = alea(50 + i);
    for (const [t, a] of k === 1 ? [[0, 1], [0.011, 0.5]] : [[0, 0.8], [0.010, 0.7], [0.024, 0.5], [0.041, 0.3]]) {
      modes(d, F, 5100 * (1 + 0.04 * r()), [[1, 0.30 * a, 0.08], [1.37, 0.28 * a, 0.07], [1.71, 0.2 * a, 0.06], [2.05, 0.12 * a, 0.05]], t);
      grain(d, F, { force: 0.7 * a, type: 'haut', f: 7200, duree: 0.009, de: t, graine: 55 + i });
    }
    return finir(d, F);
  }]),
  /** Le bouclier de bronze : un grand coup de métal, pour le dernier tour. */
  bouclier: (F) => [[0, () => {
    const d = vide(F, 0.75);
    modes(d, F, 392, [[1, 0.5, 0.6], [1.498, 0.6, 0.5], [1.834, 0.42, 0.46], [2.31, 0.75, 0.36], [2.97, 0.6, 0.3], [3.61, 0.5, 0.24], [4.52, 0.35, 0.18], [5.63, 0.26, 0.13], [7.4, 0.16, 0.08]]);
    return finir(grain(d, F, { force: 1.2, type: 'bande', f: 3000, q: 0.7, duree: 0.008 }), F);
  }]],
  /** Le gong : la vague des autres mers. Le grave part tout de suite, le métal s'ouvre derrière. */
  gong: (F) => [[0, () => {
    const d = vide(F, 3.8);
    modes(d, F, 73.4, [[1, 1, 3.6], [1.51, 0.6, 3.0], [2.02, 0.55, 2.8, 0.02], [2.57, 0.42, 2.4, 0.05], [3.02, 0.36, 2.2, 0.08], [3.71, 0.32, 2.0, 0.11], [4.46, 0.3, 1.8, 0.14], [5.43, 0.26, 1.6, 0.17], [6.79, 0.22, 1.4, 0.2], [8.21, 0.18, 1.2, 0.22], [10.1, 0.14, 1.0, 0.24], [12.6, 0.1, 0.9, 0.26]]);
    return finir(grain(d, F, { force: 0.4, f: 500, duree: 0.02 }), F);
  }]],
};
