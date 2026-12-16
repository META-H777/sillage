// Mesure de la bande-son, hors du temps réel et sans rien faire entendre : le navigateur calcule une course type
// d'une minute dans un contexte audio « hors ligne », puis on lit les niveaux du résultat.
// Dans la console du jeu :  (await import('./essais/mesure_son.js')).mesurer('glaces').then(console.table)
// Mers : recif (par défaut), lanternes, glaces, emeraude, cite.
import { Sons, NOIRE } from '../js/son.js';

const DUREE = 64, PAS_ETAT = 0.05;

/** Le scénario : ce que le jeu dirait à la musique pendant une course type. t en secondes. */
function scenario(t) {
  if (t < 4) return { mode: 'menu' };
  if (t < 7) return { mode: 'decompte' };
  if (t < 56) {
    const e = { mode: 'course', chaine: Math.min(8, Math.floor((t - 7) / NOIRE)), vitesse: Math.min(14, 9 + (t - 7) * 0.6) };
    if (t >= 20 && t < 21.4) e.air = true;
    if (t >= 24) { e.chaine = Math.min(8, Math.floor((t - 24) / NOIRE)); e.vitesse = Math.min(14, 8 + (t - 24) * 0.6); }
    if (t >= 30 && t < 34) e.requin = (t - 30) / 4;
    if (t >= 34 && t < 38) e.chaine = Math.min(8, Math.floor((t - 34) / NOIRE));
    if (t >= 38 && t < 43) { e.galerie = true; e.vitesse = 26; }
    if (t >= 44) { e.dernierTour = true; e.vitesse = 20; e.chaine = 8; }
    return e;
  }
  if (t < 61) return { mode: 'arrivee' };
  return { mode: 'pause' };
}

/** Les bruitages du joueur pendant ce scénario : [instant, fonction]. */
function partition(sons) {
  const L = [[4, () => { sons.montee(3); sons.bip(false); }], [5, () => sons.bip(false)], [6, () => sons.bip(false)], [7, () => { sons.bip(true); sons.depart(); }]];
  // Un battement par temps, joué avec l'imprécision d'un bon joueur (± 50 ms) : la musique doit se recaler dessus.
  let t = 7 + NOIRE, k = 0;
  while (t < 56) {
    const tt = t, e = scenario(tt);
    if (!e.air) L.push([tt, () => { sons.battement(2, scenario(tt).chaine || 0); sons.guide(NOIRE); }]);
    t += NOIRE + Math.sin(++k * 2.4) * 0.05;
  }
  L.push([12, () => sons.anneau()], [16, () => sons.veine()], [18, () => sons.derape()], [20, () => sons.plouf()], [21.4, () => sons.plouf()],
    [24, () => sons.choc()], [30, () => sons.requin()], [34, () => sons.morsure()], [38, () => sons.secret()],
    [39.5, () => sons.perle(0)], [40.3, () => sons.perle(1)], [41.1, () => sons.perle(2)], [44, () => sons.tour(true)],
    [50, () => sons.esquive(true)], [56, () => { sons.arrivee(); sons.reussi(); }]);
  return L.sort((a, b) => a[0] - b[0]);
}

function tfr(re, im) { // transformée de Fourier rapide, sur place
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) { let b = n >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; } }
  for (let l = 2; l <= n; l <<= 1) {
    const a = -2 * Math.PI / l;
    for (let i = 0; i < n; i += l) for (let k = 0; k < l / 2; k++) {
      const c = Math.cos(a * k), s = Math.sin(a * k), p = i + k, q = p + l / 2, xr = re[q] * c - im[q] * s, xi = re[q] * s + im[q] * c;
      re[q] = re[p] - xr; im[q] = im[p] - xi; re[p] += xr; im[p] += xi;
    }
  }
}

const dB = (v) => (v > 0 ? +(20 * Math.log10(v)).toFixed(1) : -120);

/** avant(sons) : pour un essai, retoucher l'orchestre avant qu'il ne joue (faire taire une couche, par exemple). */
export async function rendre(mer = 'recif', avant = null) {
  const F = 44100, ctx = new OfflineAudioContext(2, F * DUREE, F), sons = new Sons({ ctx, mer });
  if (avant) avant(sons);
  const L = partition(sons);
  let i = 0;
  const etape = (t) => { sons.etat(scenario(t), PAS_ETAT); while (i < L.length && L[i][0] <= t + 1e-6) L[i++][1](); sons.maj(); };
  etape(0);
  for (let k = 1; k * PAS_ETAT < DUREE; k++) { const t = k * PAS_ETAT; ctx.suspend(t).then(() => { etape(t); ctx.resume(); }); }
  return ctx.startRendering();
}

export async function mesurer(mer = 'recif') { return tableau(await rendre(mer)); }
export function tableau(buf) {
  const F = buf.sampleRate, g = buf.getChannelData(0), d = buf.getChannelData(1);
  const plages = [['menu', 0, 4], ['décompte', 4, 7], ['course, chaîne qui monte', 7, 14], ['course, pleine chaîne', 14, 20], ['saut (hors de l\'eau)', 20, 21.4],
    ['après un choc', 24, 26], ['requin', 30, 34], ['galerie secrète', 38, 43], ['dernier tour', 44, 56], ['arrivée', 56, 61], ['pause', 61, 64]];
  const BANDES = [0, 120, 400, 2000, 6000, 22050], N = 4096;
  const lignes = plages.map(([nom, a, b]) => {
    const i0 = Math.floor(a * F), i1 = Math.floor(b * F);
    let crete = 0, somme = 0, gd = 0, gg = 0, dd = 0, satures = 0;
    for (let i = i0; i < i1; i++) {
      const x = g[i], y = d[i], m = Math.max(Math.abs(x), Math.abs(y));
      if (m > crete) crete = m;
      if (m >= 0.999) satures++;
      somme += (x * x + y * y) / 2; gd += x * y; gg += x * x; dd += y * y;
    }
    const e = new Array(BANDES.length - 1).fill(0);
    let milieuHaut = 0, cotesHaut = 0;
    for (let p = i0; p + N <= i1; p += N) {
      const re = new Float64Array(N), im = new Float64Array(N), rc = new Float64Array(N), ic = new Float64Array(N);
      for (let k = 0; k < N; k++) { const w = 0.5 - 0.5 * Math.cos(2 * Math.PI * k / N); re[k] = (g[p + k] + d[p + k]) * 0.5 * w; rc[k] = (g[p + k] - d[p + k]) * 0.5 * w; }
      tfr(re, im); tfr(rc, ic);
      for (let k = 1; k < N / 2; k++) {
        const f = k * F / N, b = BANDES.findIndex((x, j) => j > 0 && f < x) - 1, m = re[k] * re[k] + im[k] * im[k];
        e[b] += m;
        if (f >= 400) { milieuHaut += m; cotesHaut += rc[k] * rc[k] + ic[k] * ic[k]; }
      }
    }
    const tot = e.reduce((s, v) => s + v, 0) || 1, pc = e.map((v) => Math.round(v / tot * 100));
    return { passage: nom, 'crête dB': dB(crete), 'moyen dB': dB(Math.sqrt(somme / (i1 - i0))), 'saturés': satures,
      'largeur stéréo': +(1 - gd / Math.sqrt(gg * dd || 1)).toFixed(2), 'côtés > 400 Hz %': Math.round(100 * cotesHaut / (milieuHaut + cotesHaut || 1)),
      '< 120 Hz %': pc[0], '120-400 %': pc[1], '400-2k %': pc[2], '2k-6k %': pc[3], '> 6k %': pc[4] };
  });
  return lignes;
}

/** Le même rendu en fichier son (WAV 16 bits), pour l'écouter ou le garder. */
export async function fichier(mer = 'recif') {
  const buf = await rendre(mer), n = buf.length, F = buf.sampleRate, vue = new DataView(new ArrayBuffer(44 + n * 4));
  const txt = (o, s) => { for (let i = 0; i < s.length; i++) vue.setUint8(o + i, s.charCodeAt(i)); };
  txt(0, 'RIFF'); vue.setUint32(4, 36 + n * 4, true); txt(8, 'WAVEfmt '); vue.setUint32(16, 16, true); vue.setUint16(20, 1, true); vue.setUint16(22, 2, true);
  vue.setUint32(24, F, true); vue.setUint32(28, F * 4, true); vue.setUint16(32, 4, true); vue.setUint16(34, 16, true); txt(36, 'data'); vue.setUint32(40, n * 4, true);
  const g = buf.getChannelData(0), d = buf.getChannelData(1);
  for (let i = 0; i < n; i++) { vue.setInt16(44 + i * 4, Math.max(-1, Math.min(1, g[i])) * 32767, true); vue.setInt16(46 + i * 4, Math.max(-1, Math.min(1, d[i])) * 32767, true); }
  return new Blob([vue], { type: 'audio/wav' });
}
