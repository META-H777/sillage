// SILLAGE - les peintures de la Cité Engloutie, dessinées au pinceau par le code : fresques de dauphins à la manière de Cnossos,
// frises de spirales, fenêtres et portes, la mosaïque du Colosse, et la frise de l'Odyssée qui fait le tour du Phare.
// Chaque fonction renvoie un canevas ; js/rendu.js en fait des images à poser sur les murs. La place de chaque motif dans l'image
// des fresques est fixée par « CADRES », dans js/pierres.js.
import { CADRES } from './pierres.js';

const C = {
  creme: '#ead9b4', ivoire: '#f6ebcf', sable: '#d3ba8a', rouge: '#b03a24', brun: '#7a2417', ocre: '#dba03c', or: '#f0bd52',
  lapis: '#1f4794', nuit: '#13295c', ciel: '#5a9fca', eau: '#9ccfd2', noir: '#221c20', vert: '#4f8a52', mousse: '#7ba35a',
};
const TOUR = Math.PI * 2;

function alea(graine) {
  let a = graine >>> 0;
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
function canevas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; }

/** Une courbe fermée et douce qui passe par tous les points. */
function forme(g, pts) {
  const n = pts.length, P = (i) => pts[((i % n) + n) % n];
  g.beginPath(); g.moveTo(P(0)[0], P(0)[1]);
  for (let i = 0; i < n; i++) {
    const a = P(i - 1), b = P(i), c = P(i + 1), d = P(i + 2), k = b[2] ? 0 : 1 / 6, q = c[2] ? 0 : 1 / 6; // un troisième nombre : la courbe s'y casse
    g.bezierCurveTo(b[0] + (c[0] - a[0]) * k, b[1] + (c[1] - a[1]) * k, c[0] - (d[0] - b[0]) * q, c[1] - (d[1] - b[1]) * q, c[0], c[1]);
  }
  g.closePath();
}

/** Un dauphin de fresque : le dos bleu, un filet d'or, le ventre blanc. Le nez vers la droite ; sens = -1 le retourne. « plie » : son arc. */
function dauphin(g, x, y, L, angle, sens = 1, plie = 0.35, o = {}) {
  const dos = o.dos || C.lapis, trait = o.trait || C.nuit, ventre = o.ventre || C.ivoire, filet = o.filet || C.ocre;
  g.save(); g.translate(x, y); g.scale(sens, 1); g.rotate(angle); g.scale(L, L);
  const pl = (p) => [p[0], p[1] + plie * (p[0] * p[0] - 0.06), p[2]];
  const corps = [[0.50, 0.020, 1], [0.40, -0.022], [0.345, -0.040], [0.29, -0.092], [0.16, -0.135], [0.03, -0.142], [-0.035, -0.150, 1], [-0.115, -0.262, 1], [-0.125, -0.118, 1], [-0.24, -0.066], [-0.375, -0.020], [-0.43, -0.050], [-0.525, -0.130, 1], [-0.475, 0.002, 1], [-0.530, 0.105, 1], [-0.43, 0.036], [-0.370, 0.022], [-0.22, 0.066], [-0.04, 0.108], [0.14, 0.112], [0.27, 0.080], [0.36, 0.046], [0.43, 0.040]].map(pl);
  forme(g, corps); g.fillStyle = dos; g.fill();
  g.save(); forme(g, corps); g.clip();
  forme(g, [[0.52, 0.018], [0.36, 0.012], [0.22, 0.030], [0.04, 0.040], [-0.18, 0.030], [-0.36, 0.006], [-0.30, 0.2], [0.1, 0.3], [0.5, 0.2]].map(pl)); g.fillStyle = ventre; g.fill();
  g.lineWidth = 0.022; g.strokeStyle = filet; g.beginPath(); [[0.40, -0.004], [0.28, -0.010], [0.14, 0.004], [-0.02, 0.014], [-0.18, 0.010], [-0.36, -0.008]].map(pl).forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]))); g.stroke();
  g.restore();
  forme(g, corps); g.lineWidth = 0.011; g.strokeStyle = trait; g.stroke();
  forme(g, [[0.17, 0.060, 1], [0.10, 0.072, 1], [-0.01, 0.205, 1], [0.12, 0.165]].map(pl)); g.fillStyle = dos; g.fill(); g.stroke(); // la nageoire
  const e = pl([0.315, -0.030]); g.fillStyle = ventre; g.beginPath(); g.arc(e[0], e[1], 0.019, 0, TOUR); g.fill(); g.fillStyle = C.noir; g.beginPath(); g.arc(e[0] + 0.003, e[1], 0.010, 0, TOUR); g.fill();
  g.restore();
}

function poisson(g, x, y, l, sens, col, bande) {
  g.save(); g.translate(x, y); g.scale(sens * l, l);
  forme(g, [[0.5, 0, 1], [0.2, -0.20], [-0.15, -0.16], [-0.30, -0.04], [-0.52, -0.20, 1], [-0.42, 0, 1], [-0.52, 0.20, 1], [-0.30, 0.04], [-0.15, 0.16], [0.2, 0.20]]); g.fillStyle = col; g.fill(); g.lineWidth = 0.035; g.strokeStyle = C.nuit; g.stroke();
  g.strokeStyle = bande; g.lineWidth = 0.07; g.beginPath(); g.moveTo(0.08, -0.16); g.lineTo(0.08, 0.16); g.stroke();
  g.fillStyle = C.ivoire; g.beginPath(); g.arc(0.30, -0.04, 0.055, 0, TOUR); g.fill(); g.fillStyle = C.noir; g.beginPath(); g.arc(0.31, -0.04, 0.028, 0, TOUR); g.fill();
  g.restore();
}

/** La spirale courante des Minoens : des volutes qui s'enchaînent. */
function volutes(g, x0, y0, w, h, n, trait, ep) {
  const l = w / n, r = h * 0.36; g.strokeStyle = trait; g.lineWidth = ep; g.lineCap = 'round';
  for (let i = -1; i <= n; i++) {
    const cx = x0 + (i + 0.5) * l, cy = y0 + h * 0.5; g.beginPath();
    for (let k = 0; k <= 46; k++) { const t = k / 46, a = -Math.PI * 0.5 + t * TOUR * 1.6, q = r * (1 - t * 0.86); const px = cx + Math.cos(a) * q, py = cy + Math.sin(a) * q; if (k === 0) g.moveTo(px, py); else g.lineTo(px, py); }
    g.stroke();
    g.beginPath(); g.moveTo(cx, cy - r); g.bezierCurveTo(cx - l * 0.42, cy - r * 1.05, cx - l * 0.40, cy + r * 1.05, cx - l, cy + r * 0.98); g.stroke(); // le lien vers la volute d'avant
  }
}

/** Le temps a passé : l'enduit s'écaille, se fend, se tache. « force » : 0 à 1. */
function user(g, x, y, w, h, force, graine, fond = '#cdb68c') {
  const r = alea(graine); g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip();
  for (let i = 0; i < w * h / 5200 * force; i++) { // les écailles : des trous aux bords clairs
    const cx = x + r() * w, cy = y + r() * h, R = (3 + Math.pow(r(), 3) * 26) * (0.6 + force * 0.6), n = 7 + Math.floor(r() * 4), pts = [];
    for (let k = 0; k < n; k++) { const a = k / n * TOUR, q = R * (0.6 + r() * 0.7); pts.push([cx + Math.cos(a) * q * 1.25, cy + Math.sin(a) * q]); }
    forme(g, pts); g.fillStyle = fond; g.fill(); g.lineWidth = 1.4; g.strokeStyle = 'rgba(255,246,220,0.55)'; g.stroke();
  }
  for (let i = 0; i < w / 90 * force; i++) { // les fentes
    let cx = x + r() * w, cy = y + r() * h, a = r() * TOUR; g.beginPath(); g.moveTo(cx, cy);
    for (let k = 0; k < 9; k++) { a += (r() - 0.5) * 1.1; cx += Math.cos(a) * 13; cy += Math.sin(a) * 13; g.lineTo(cx, cy); }
    g.lineWidth = 1 + r(); g.strokeStyle = 'rgba(70,48,36,0.42)'; g.stroke();
  }
  for (let i = 0; i < w * h / 900; i++) { const v = r(); g.fillStyle = v < 0.5 ? 'rgba(60,44,40,0.07)' : 'rgba(255,248,226,0.08)'; const R = 2 + r() * 16; g.beginPath(); g.ellipse(x + r() * w, y + r() * h, R, R * (0.4 + r() * 0.6), r() * 3, 0, TOUR); g.fill(); }
  g.restore();
}

function dans(g, cadre, f) { g.save(); g.beginPath(); g.rect(...cadre); g.clip(); g.translate(cadre[0], cadre[1]); f(cadre[2], cadre[3]); g.restore(); }
/** Le cadre peint d'un panneau : rouge, ocre, rouge. */
function bordure(g, w, h, e = 10) {
  g.lineWidth = e; g.strokeStyle = C.rouge; g.strokeRect(e / 2, e / 2, w - e, h - e);
  g.lineWidth = e * 0.45; g.strokeStyle = C.ocre; g.strokeRect(e * 1.35, e * 1.35, w - e * 2.7, h - e * 2.7);
}
const lisse = (t) => t * t * (3 - 2 * t);

/** L'image des fresques, 1024 × 1024. */
export function peindreFresques() {
  const [c, g] = canevas(1024, 1024), r = alea(5);
  g.fillStyle = C.creme; g.fillRect(0, 0, 1024, 1024);

  // La fresque des dauphins, en deux moitiés qui se suivent.
  dans(g, CADRES.dauphins, (w, h) => {
    const d = g.createLinearGradient(0, 0, 0, h); d.addColorStop(0, '#dfe6cf'); d.addColorStop(0.55, '#bcdcd6'); d.addColorStop(1, '#e8d9b2'); g.fillStyle = d; g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(255,252,236,0.85)'; g.lineWidth = 3; // le filet de lumière qui danse dans l'eau
    for (let j = 0; j < 7; j++) { g.beginPath(); for (let i = 0; i <= 64; i++) { const x = i * 16, y = 34 + j * 31 + Math.sin(i * 0.62 + j * 2.1) * 10 + Math.sin(i * 0.27 + j) * 7; if (i) g.lineTo(x, y); else g.moveTo(x, y); } g.stroke(); }
    for (let i = 0; i < 26; i++) { const x = r() * w, y = h - 26 - r() * 16, s = 8 + r() * 14; g.fillStyle = r() < 0.5 ? C.rouge : C.ocre; g.beginPath(); for (let k = 0; k < 5; k++) { const a = -Math.PI * (0.15 + 0.7 * k / 4); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * s, y + Math.sin(a) * s); } g.lineWidth = 4; g.strokeStyle = g.fillStyle; g.lineCap = 'round'; g.stroke(); }
    for (const [x, y, s, col, b] of [[70, 176, 1, C.ocre, C.rouge], [236, 60, -1, C.rouge, C.ivoire], [330, 196, 1, C.ciel, C.ivoire], [470, 48, 1, C.ocre, C.rouge], [560, 190, -1, C.rouge, C.ivoire], [716, 66, 1, C.ciel, C.ivoire], [800, 198, 1, C.ocre, C.rouge], [962, 84, -1, C.rouge, C.ivoire], [420, 128, -1, C.ocre, C.rouge], [900, 150, 1, C.ciel, C.ivoire]]) poisson(g, x, y, 34, s, col, b);
    dauphin(g, 150, 116, 206, -0.16, 1, 0.34); dauphin(g, 372, 110, 150, 0.14, -1, 0.40); dauphin(g, 620, 112, 214, -0.10, 1, 0.36); dauphin(g, 862, 108, 178, 0.10, -1, 0.34); dauphin(g, 500, 174, 110, -0.05, 1, 0.3);
    g.fillStyle = C.rouge; g.fillRect(0, 0, w, 12); g.fillRect(0, h - 12, w, 12); g.fillStyle = C.ocre; g.fillRect(0, 13, w, 5); g.fillRect(0, h - 18, w, 5);
    user(g, 0, 0, w, h, 0.50, 11);
  });

  // Les frises. Elles se lisent par quarts : chaque quart se raccorde au suivant.
  dans(g, CADRES.spirales, (w, h) => { g.fillStyle = C.lapis; g.fillRect(0, 0, w, h); volutes(g, 0, 2, w, h - 4, 16, C.ivoire, 6.5); g.fillStyle = C.rouge; for (let i = 0; i < 16; i++) { g.beginPath(); g.arc(i * 64 + 32, 32, 5, 0, TOUR); g.fill(); } g.fillStyle = C.rouge; g.fillRect(0, 0, w, 5); g.fillRect(0, h - 5, w, 5); user(g, 0, 0, w, h, 0.5, 21); });
  dans(g, CADRES.disques, (w, h) => {
    g.fillStyle = C.brun; g.fillRect(0, 0, w, h); g.fillStyle = C.rouge; g.fillRect(0, 5, w, h - 10);
    for (let i = 0; i < 16; i++) { const x = i * 64 + 32; g.fillStyle = C.brun; g.beginPath(); g.arc(x + 2, 35, 25, 0, TOUR); g.fill(); g.fillStyle = i % 2 ? C.ivoire : C.ocre; g.beginPath(); g.arc(x, 32, 24, 0, TOUR); g.fill(); g.fillStyle = C.lapis; g.beginPath(); g.arc(x, 32, 16, 0, TOUR); g.fill(); g.fillStyle = C.ivoire; g.beginPath(); g.arc(x, 32, 6, 0, TOUR); g.fill(); }
    user(g, 0, 0, w, h, 0.4, 22);
  });
  dans(g, CADRES.vagues, (w, h) => {
    g.fillStyle = C.ivoire; g.fillRect(0, 0, w, h);
    for (let i = -1; i < 17; i++) { const x = i * 64; g.fillStyle = C.lapis; g.beginPath(); g.moveTo(x, h); g.bezierCurveTo(x + 8, 22, x + 30, 4, x + 52, 14); g.bezierCurveTo(x + 40, 14, x + 34, 26, x + 44, 34); g.bezierCurveTo(x + 52, 44, x + 60, 48, x + 64, h); g.closePath(); g.fill(); g.fillStyle = C.ciel; g.beginPath(); g.arc(x + 52, 24, 4, 0, TOUR); g.fill(); }
    g.fillStyle = C.nuit; g.fillRect(0, h - 9, w, 9); g.fillStyle = C.rouge; g.fillRect(0, 0, w, 5); user(g, 0, 0, w, h, 0.5, 23);
  });
  dans(g, CADRES.poissons, (w, h) => { g.fillStyle = C.eau; g.fillRect(0, 0, w, h); for (let i = 0; i < 8; i++) poisson(g, i * 128 + 64, 32 + (i % 2 ? 4 : -4), 74, 1, [C.rouge, C.ocre, C.lapis, C.ivoire][i % 4], [C.ivoire, C.rouge, C.ocre, C.lapis][i % 4]); g.fillStyle = C.lapis; g.fillRect(0, 0, w, 6); g.fillRect(0, h - 6, w, 6); user(g, 0, 0, w, h, 0.4, 24); });

  // Les ouvertures.
  const creux = (x, y, w, h, haut, bas) => { const d = g.createLinearGradient(0, y, 0, y + h); d.addColorStop(0, haut); d.addColorStop(1, bas); g.fillStyle = d; g.fillRect(x, y, w, h); g.fillStyle = 'rgba(0,0,0,0.45)'; g.fillRect(x, y, w, 14); g.fillRect(x, y, 10, h); };
  const colonneDe = (x, y, h, l) => { g.fillStyle = C.rouge; g.beginPath(); g.moveTo(x - l * 0.36, y + h); g.lineTo(x - l * 0.5, y + l * 1.2); g.lineTo(x + l * 0.5, y + l * 1.2); g.lineTo(x + l * 0.36, y + h); g.fill(); g.fillStyle = 'rgba(255,200,160,0.35)'; g.fillRect(x - l * 0.28, y + l * 1.2, l * 0.2, h - l * 1.2); g.fillStyle = C.nuit; g.beginPath(); g.ellipse(x, y + l * 0.75, l * 0.78, l * 0.42, 0, 0, TOUR); g.fill(); g.fillStyle = C.or; g.fillRect(x - l * 0.6, y + l * 1.10, l * 1.2, l * 0.18); g.fillStyle = C.ivoire; g.fillRect(x - l * 0.85, y, l * 1.7, l * 0.36); };
  dans(g, CADRES.fenetre, (w, h) => {
    g.fillStyle = C.creme; g.fillRect(0, 0, w, h); g.fillStyle = C.brun; g.fillRect(14, 14, w - 28, h - 28); g.fillStyle = C.rouge; g.fillRect(20, 20, w - 40, h - 40);
    for (const x of [40, 138]) { creux(x, 42, 78, 168, '#0a1f38', '#174a63'); const d = g.createRadialGradient(x + 39, 178, 6, x + 39, 160, 92); d.addColorStop(0, 'rgba(255,196,96,0.85)'); d.addColorStop(1, 'rgba(255,170,70,0)'); g.fillStyle = d; g.fillRect(x, 42, 78, 168); g.fillStyle = C.rouge; g.fillRect(x, 120, 78, 8); }
    g.fillStyle = C.ocre; g.fillRect(6, h - 30, w - 12, 18); g.fillStyle = C.brun; g.fillRect(6, h - 13, w - 12, 5); user(g, 0, 0, w, h, 0.28, 31);
  });
  dans(g, CADRES.porte, (w, h) => {
    g.fillStyle = C.creme; g.fillRect(0, 0, w, h); g.fillStyle = C.brun; g.fillRect(22, 10, w - 44, h); g.fillStyle = C.rouge; g.fillRect(30, 18, w - 60, h); creux(62, 56, w - 124, h - 56, '#061626', '#123a52');
    g.fillStyle = C.ocre; g.fillRect(30, 40, w - 60, 10); for (let i = 0; i < 5; i++) { g.fillStyle = i % 2 ? C.lapis : C.ivoire; g.beginPath(); g.arc(50 + i * 39, 29, 8, 0, TOUR); g.fill(); } g.fillStyle = 'rgba(255,190,90,0.20)'; g.beginPath(); g.ellipse(w / 2, h - 24, 46, 78, 0, 0, TOUR); g.fill(); user(g, 0, 0, w, h, 0.25, 32);
  });
  dans(g, CADRES.loggia, (w, h) => {
    g.fillStyle = C.rouge; g.fillRect(0, 0, w, h); creux(0, 26, w, h - 62, '#081a30', '#1a4d66'); const d = g.createRadialGradient(w / 2, 190, 10, w / 2, 170, 130); d.addColorStop(0, 'rgba(255,200,110,0.60)'); d.addColorStop(1, 'rgba(255,170,70,0)'); g.fillStyle = d; g.fillRect(0, 26, w, h - 62);
    colonneDe(0, 26, 194, 40); colonneDe(w / 2, 26, 194, 40); colonneDe(w, 26, 194, 40); g.fillStyle = C.ivoire; g.fillRect(0, h - 46, w, 12); g.fillStyle = C.lapis; g.fillRect(0, h - 34, w, 34); g.fillStyle = C.ivoire; for (let i = 0; i < 8; i++) { g.beginPath(); g.arc(16 + i * 32, h - 17, 8, 0, TOUR); g.fill(); } g.fillStyle = C.ocre; g.fillRect(0, 16, w, 10); user(g, 0, 0, w, h, 0.22, 33);
  });
  dans(g, CADRES.treillis, (w, h) => {
    g.fillStyle = C.creme; g.fillRect(0, 0, w, h); g.fillStyle = C.brun; g.fillRect(30, 18, w - 60, h - 36); const d = g.createRadialGradient(w / 2, h * 0.55, 8, w / 2, h * 0.5, 130); d.addColorStop(0, '#ffdf94'); d.addColorStop(0.5, '#e79a3c'); d.addColorStop(1, '#8a3d1c'); g.fillStyle = d; g.fillRect(42, 30, w - 84, h - 60);
    g.save(); g.beginPath(); g.rect(42, 30, w - 84, h - 60); g.clip(); g.strokeStyle = C.brun; g.lineWidth = 9; for (let i = -6; i < 14; i++) { g.beginPath(); g.moveTo(i * 34, 0); g.lineTo(i * 34 + h, h); g.stroke(); g.beginPath(); g.moveTo(i * 34 + h, 0); g.lineTo(i * 34, h); g.stroke(); } g.restore(); g.lineWidth = 10; g.strokeStyle = C.lapis; g.strokeRect(37, 25, w - 74, h - 50); user(g, 0, 0, w, h, 0.22, 34);
  });

  // Les panneaux peints.
  dans(g, CADRES.pieuvre, (w, h) => {
    g.fillStyle = C.ivoire; g.fillRect(0, 0, w, h); g.strokeStyle = C.lapis; g.lineCap = 'round';
    for (let k = 0; k < 8; k++) { const s = k < 4 ? -1 : 1, i = k % 4, a0 = [-0.2, 0.25, 0.75, 1.2][i]; let x = 128 + s * 16, y = 128, a = s > 0 ? a0 : Math.PI - a0; for (let j = 0; j < 40; j++) { g.lineWidth = 13 * (1 - j / 46); g.beginPath(); g.moveTo(x, y); a += s * (j < 16 ? -0.045 : 0.17 + j * 0.006) * (i % 2 ? 1 : -1); x += Math.cos(a) * 5.4; y += Math.sin(a) * 5.4; g.lineTo(x, y); g.stroke(); } }
    g.fillStyle = C.lapis; g.beginPath(); g.ellipse(128, 92, 36, 46, 0, 0, TOUR); g.fill(); for (const s of [-1, 1]) { g.fillStyle = C.ivoire; g.beginPath(); g.arc(128 + s * 15, 112, 11, 0, TOUR); g.fill(); g.fillStyle = C.noir; g.beginPath(); g.arc(128 + s * 15, 112, 5.5, 0, TOUR); g.fill(); }
    for (let i = 0; i < 24; i++) { g.fillStyle = i % 2 ? C.rouge : C.ocre; g.beginPath(); g.arc(28 + r() * 200, 28 + r() * 200, 2.5 + r() * 2.5, 0, TOUR); g.fill(); } bordure(g, w, h, 11); user(g, 0, 0, w, h, 0.36, 41);
  });
  dans(g, CADRES.bouclier, (w, h) => {
    g.fillStyle = '#cfe0d4'; g.fillRect(0, 0, w, h); forme(g, [[128, 26], [186, 46], [196, 88], [168, 126], [200, 168], [188, 214], [128, 234], [68, 214], [56, 168], [88, 126], [60, 88], [70, 46]]); g.fillStyle = C.ivoire; g.fill(); g.lineWidth = 11; g.strokeStyle = C.brun; g.stroke();
    g.save(); g.clip(); g.fillStyle = C.rouge; for (const [x, y, a, b] of [[96, 74, 26, 18], [164, 92, 18, 26], [90, 176, 20, 28], [160, 190, 30, 20], [128, 128, 14, 20], [140, 46, 22, 12]]) { g.beginPath(); g.ellipse(x, y, a, b, 0.5, 0, TOUR); g.fill(); } g.restore(); g.strokeStyle = C.ocre; g.lineWidth = 7; g.beginPath(); g.moveTo(128, 40); g.lineTo(128, 220); g.stroke(); bordure(g, w, h, 11); user(g, 0, 0, w, h, 0.36, 42);
  });
  dans(g, CADRES.lis, (w, h) => {
    const d = g.createLinearGradient(0, 0, 0, h); d.addColorStop(0, '#f3e2b4'); d.addColorStop(1, '#e2b878'); g.fillStyle = d; g.fillRect(0, 0, w, h); g.lineCap = 'round';
    for (const [x, y0, penche] of [[66, 92, -10], [128, 62, 4], [192, 96, 12]]) { g.strokeStyle = C.vert; g.lineWidth = 6; g.beginPath(); g.moveTo(x, h); g.quadraticCurveTo(x + penche * 0.4, 170, x + penche, y0); g.stroke(); for (const [s, yy] of [[-1, 206], [1, 186], [-1, 160]]) { g.fillStyle = C.mousse; g.beginPath(); g.ellipse(x + s * 15, yy, 20, 6, s * -0.7, 0, TOUR); g.fill(); } g.fillStyle = C.rouge; for (const a of [-0.95, -0.35, 0.35, 0.95]) { g.save(); g.translate(x + penche, y0); g.rotate(a); g.beginPath(); g.ellipse(0, -20, 8, 22, 0, 0, TOUR); g.fill(); g.restore(); } g.fillStyle = C.or; g.beginPath(); g.arc(x + penche, y0 - 2, 7, 0, TOUR); g.fill(); }
    bordure(g, w, h, 11); user(g, 0, 0, w, h, 0.36, 43);
  });
  dans(g, CADRES.soleil, (w, h) => { g.fillStyle = C.lapis; g.fillRect(0, 0, w, h); rosace(g, 128, 128, 104); bordure(g, w, h, 11); user(g, 0, 0, w, h, 0.3, 44); });
  return c;
}

/** Une rosace : pétales crème et or autour d'un coeur rouge. */
function rosace(g, x, y, R) {
  g.fillStyle = C.ivoire; g.beginPath(); g.arc(x, y, R, 0, TOUR); g.fill(); g.fillStyle = C.rouge; g.beginPath(); g.arc(x, y, R * 0.93, 0, TOUR); g.fill();
  for (let k = 0; k < 16; k++) { g.save(); g.translate(x, y); g.rotate(k / 16 * TOUR); g.fillStyle = k % 2 ? C.or : C.ivoire; g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(R * 0.30, -R * 0.30, R * 0.16, -R * 0.86, 0, -R * 0.88); g.bezierCurveTo(-R * 0.16, -R * 0.86, -R * 0.30, -R * 0.30, 0, 0); g.fill(); g.restore(); }
  g.fillStyle = C.lapis; g.beginPath(); g.arc(x, y, R * 0.30, 0, TOUR); g.fill(); g.fillStyle = C.or; g.beginPath(); g.arc(x, y, R * 0.18, 0, TOUR); g.fill(); g.fillStyle = C.rouge; g.beginPath(); g.arc(x, y, R * 0.08, 0, TOUR); g.fill();
}

/** La mosaïque au pied du Colosse, 512 × 512 : un soleil, huit dauphins qui tournent autour, un anneau de vagues. */
export function peindreMosaique() {
  const N = 512, M = N / 2, [c, g] = canevas(N, N), r = alea(77);
  g.fillStyle = C.ivoire; g.fillRect(0, 0, N, N);
  const disque = (R, col) => { g.fillStyle = col; g.beginPath(); g.arc(M, M, R, 0, TOUR); g.fill(); };
  disque(254, C.brun); disque(246, C.or); disque(240, C.lapis);
  for (let k = 0; k < 28; k++) { g.save(); g.translate(M, M); g.rotate(k / 28 * TOUR); g.strokeStyle = C.ivoire; g.lineWidth = 6; g.lineCap = 'round'; g.beginPath(); g.arc(0, -220, 11, Math.PI * 0.9, Math.PI * 2.55); g.stroke(); g.restore(); }
  disque(200, C.ivoire); disque(194, C.rouge); disque(187, '#a9d6d6');
  for (let k = 0; k < 8; k++) { const a = k / 8 * TOUR; g.save(); g.translate(M + Math.cos(a) * 140, M + Math.sin(a) * 140); g.rotate(a + Math.PI / 2); dauphin(g, 0, 0, 98, 0, 1, 0.42); g.restore(); }
  disque(88, C.rouge); disque(82, C.ocre); rosace(g, M, M, 76);
  // Les tesselles : des joints en cercles et en rayons, et de petits carreaux plus clairs ou plus sombres.
  for (let R = 8; R < 252; R += 6) { const n = Math.max(6, Math.round(R * TOUR / 7)); for (let k = 0; k < n; k++) { const v = r(); if (v < 0.5) { const a = (k + 0.5) / n * TOUR; g.save(); g.translate(M + Math.cos(a) * R, M + Math.sin(a) * R); g.rotate(a); g.fillStyle = v < 0.25 ? 'rgba(40,24,20,0.16)' : 'rgba(255,250,232,0.18)'; g.fillRect(-3, -3, 6, 6); g.restore(); } } g.strokeStyle = 'rgba(60,44,36,0.20)'; g.lineWidth = 1; g.beginPath(); g.arc(M, M, R + 3, 0, TOUR); g.stroke(); }
  user(g, 0, 0, N, N, 0.34, 78, '#c2ad84');
  return c;
}

/** La frise de l'Odyssée, 2048 × 256 : les cinq mers de Nao. Elle fait le tour du Phare ; qui tourne autour la voit défiler de droite à
    gauche, dans l'ordre du voyage : le récif est donc à droite, la cité à gauche, et tous les dauphins nagent vers la gauche. */
export function peindreOdyssee() {
  const W = 2048, H = 256, [c, g] = canevas(W, H), r = alea(303), l = W / 5, haut = 26, bas = H - 26, n = H - 52;
  const scene = (rang, f) => { const x = W - (rang + 1) * l; g.save(); g.beginPath(); g.rect(x, haut, l, n); g.clip(); g.translate(x, haut); f(l, n); g.restore(); };
  const fond = (a, b, w, h) => { const d = g.createLinearGradient(0, 0, 0, h); d.addColorStop(0, a); d.addColorStop(1, b); g.fillStyle = d; g.fillRect(0, 0, w, h); };
  const houle = (w, y, col, amp, pas) => { g.fillStyle = col; g.beginPath(); g.moveTo(0, n); for (let x = 0; x <= w; x += 6) g.lineTo(x, y + Math.sin(x / pas) * amp); g.lineTo(w, n); g.fill(); };
  const corail = (x, y, s, col) => { g.strokeStyle = col; g.lineCap = 'round'; const br = (a, b, an, L, e) => { const x2 = a + Math.cos(an) * L, y2 = b + Math.sin(an) * L; g.lineWidth = e; g.beginPath(); g.moveTo(a, b); g.lineTo(x2, y2); g.stroke(); if (L > 6) { br(x2, y2, an - 0.5, L * 0.68, e * 0.75); br(x2, y2, an + 0.45, L * 0.64, e * 0.75); } }; br(x, y, -Math.PI / 2, s, s * 0.28); };
  g.fillStyle = C.creme; g.fillRect(0, 0, W, H);
  // 1. Le Récif du Couchant : le soleil s'enfonce dans la mer, les coraux rougissent.
  scene(0, (w, h) => {
    fond('#f2b866', '#e8794a', w, h); g.fillStyle = '#fbe3a0'; g.beginPath(); g.arc(w * 0.62, h * 0.56, 58, 0, TOUR); g.fill(); g.strokeStyle = 'rgba(251,227,160,0.75)'; g.lineWidth = 7; for (let k = 0; k < 13; k++) { const a = -Math.PI * k / 12; g.beginPath(); g.moveTo(w * 0.62 + Math.cos(a) * 70, h * 0.56 + Math.sin(a) * 70); g.lineTo(w * 0.62 + Math.cos(a) * 102, h * 0.56 + Math.sin(a) * 102); g.stroke(); }
    houle(w, h * 0.60, C.ciel, 5, 15); houle(w, h * 0.72, C.lapis, 5, 19); for (let i = 0; i < 9; i++) corail(20 + i * 46 + r() * 14, h, 24 + r() * 20, [C.rouge, '#f08a5a', C.ocre][i % 3]); dauphin(g, w * 0.36, h * 0.40, 176, -0.10, -1, 0.55);
  });
  // 2. La Baie des Lanternes : la pleine lune et les lampions.
  scene(1, (w, h) => {
    fond(C.nuit, '#2a4a9a', w, h); g.fillStyle = C.ivoire; g.beginPath(); g.arc(w * 0.22, 46, 30, 0, TOUR); g.fill(); g.fillStyle = '#d9cfb4'; for (const [a, b, q] of [[-8, -6, 6], [9, 6, 8], [-4, 12, 4]]) { g.beginPath(); g.arc(w * 0.22 + a, 46 + b, q, 0, TOUR); g.fill(); }
    for (let i = 0; i < 40; i++) { g.fillStyle = 'rgba(246,235,207,0.8)'; g.beginPath(); g.arc(r() * w, r() * h * 0.5, 1.2 + r() * 1.4, 0, TOUR); g.fill(); } houle(w, h * 0.64, C.lapis, 5, 17); houle(w, h * 0.80, '#16306f', 4, 23);
    for (let i = 0; i < 9; i++) { const x = 34 + i * 43, y = h * 0.66 - (i % 3) * 26 + r() * 10; g.strokeStyle = '#7fc9c0'; g.lineWidth = 3; g.beginPath(); g.moveTo(x, h); g.quadraticCurveTo(x - 9, (h + y) / 2, x, y); g.stroke(); const d = g.createRadialGradient(x, y, 2, x, y, 25); d.addColorStop(0, 'rgba(255,220,130,0.95)'); d.addColorStop(1, 'rgba(255,170,70,0)'); g.fillStyle = d; g.fillRect(x - 26, y - 26, 52, 52); g.fillStyle = i % 2 ? C.or : '#f2856a'; g.beginPath(); g.ellipse(x, y, 9, 12, 0, 0, TOUR); g.fill(); g.strokeStyle = C.brun; g.lineWidth = 1.5; g.stroke(); } dauphin(g, w * 0.58, h * 0.38, 168, -0.06, -1, 0.5, { dos: '#4f7fd0', trait: C.ivoire });
  });
  // 3. La Passe des Glaces : les icebergs et l'aurore.
  scene(2, (w, h) => {
    fond('#1f4f86', '#bfe0e4', w, h); for (let k = 0; k < 4; k++) { g.strokeStyle = ['rgba(120,232,180,0.75)', 'rgba(150,240,200,0.55)', 'rgba(170,150,240,0.60)', 'rgba(120,232,180,0.45)'][k]; g.lineWidth = 12; g.beginPath(); for (let x = 0; x <= w; x += 8) { const y = 20 + k * 15 + Math.sin(x * 0.022 + k * 0.7) * 14; if (x) g.lineTo(x, y); else g.moveTo(x, y); } g.stroke(); }
    const ice = (x, l2, hh) => { g.fillStyle = C.ivoire; g.beginPath(); g.moveTo(x - l2, h * 0.70); g.lineTo(x - l2 * 0.5, h * 0.70 - hh * 0.7); g.lineTo(x - l2 * 0.1, h * 0.70 - hh); g.lineTo(x + l2 * 0.35, h * 0.70 - hh * 0.55); g.lineTo(x + l2, h * 0.70); g.fill(); g.fillStyle = C.eau; g.beginPath(); g.moveTo(x - l2 * 0.1, h * 0.70 - hh); g.lineTo(x + l2 * 0.35, h * 0.70 - hh * 0.55); g.lineTo(x + l2, h * 0.70); g.lineTo(x + l2 * 0.05, h * 0.70); g.fill(); }; ice(70, 60, 92); ice(w - 70, 64, 78); ice(w * 0.5, 40, 42);
    houle(w, h * 0.70, C.ciel, 4, 14); houle(w, h * 0.84, C.lapis, 4, 20); for (const x of [w - 110, w - 84, 108]) { g.fillStyle = C.noir; g.beginPath(); g.ellipse(x, h * 0.60, 8, 15, 0, 0, TOUR); g.fill(); g.fillStyle = C.ivoire; g.beginPath(); g.ellipse(x - 2, h * 0.62, 4.5, 11, 0, 0, TOUR); g.fill(); g.fillStyle = C.ocre; g.fillRect(x - 12, h * 0.55, 6, 3); } dauphin(g, w * 0.50, h * 0.42, 172, -0.08, -1, 0.55);
  });
  // 4. La Forêt d'Émeraude : des troncs, des feuilles, des rais de lumière.
  scene(3, (w, h) => {
    fond('#e3e28c', '#2f7d58', w, h); g.fillStyle = 'rgba(255,250,190,0.38)'; for (let k = 0; k < 5; k++) { const x = 20 + k * 92; g.beginPath(); g.moveTo(x, 0); g.lineTo(x + 34, 0); g.lineTo(x + 92, h); g.lineTo(x + 24, h); g.fill(); }
    for (let k = 0; k < 6; k++) { const x = 34 + k * 70 + r() * 10; g.strokeStyle = k % 2 ? '#5a4a22' : '#3f5a2a'; g.lineWidth = 15 - (k % 3) * 3; g.beginPath(); g.moveTo(x, h); for (let j = 1; j <= 8; j++) g.lineTo(x + Math.sin(j * 0.9 + k) * 6, h - j * h / 8); g.stroke(); for (let j = 0; j < 9; j++) { const s = j % 2 ? 1 : -1, y = 14 + j * 22; g.fillStyle = [C.vert, C.mousse, '#c9b440'][(j + k) % 3]; g.beginPath(); g.ellipse(x + s * 22, y + 8, 20, 6, s * 0.5, 0, TOUR); g.fill(); g.fillStyle = C.or; g.beginPath(); g.arc(x + s * 7, y, 3.6, 0, TOUR); g.fill(); } }
    dauphin(g, w * 0.5, h * 0.50, 178, -0.05, -1, 0.5);
  });
  // 5. La Cité : les colonnes, le Phare allumé, et Nao qui arrive.
  scene(4, (w, h) => {
    fond('#f5dfa4', '#8ecfd0', w, h); const x = w * 0.20; g.fillStyle = 'rgba(255,236,160,0.55)'; for (const a of [-0.5, -0.15, 0.2, 0.55]) { g.beginPath(); g.moveTo(x, 34); g.lineTo(x + Math.cos(a) * 240, 34 + Math.sin(a) * 240 - 14); g.lineTo(x + Math.cos(a) * 240, 34 + Math.sin(a) * 240 + 26); g.fill(); }
    for (const [l2, y0, y1, col] of [[34, 138, h, C.ivoire], [25, 88, 138, C.creme], [15, 52, 88, C.ivoire]]) { g.fillStyle = col; g.fillRect(x - l2, y0, l2 * 2, y1 - y0); g.fillStyle = C.rouge; g.fillRect(x - l2 - 5, y0, l2 * 2 + 10, 8); } g.fillStyle = C.or; g.beginPath(); g.arc(x, 48, 15, Math.PI, 0); g.fill(); g.fillStyle = '#fff3c4'; g.beginPath(); g.arc(x, 34, 7, 0, TOUR); g.fill();
    for (let k = 0; k < 4; k++) { const cx = w * 0.46 + k * 58; g.fillStyle = C.rouge; g.beginPath(); g.moveTo(cx - 8, h); g.lineTo(cx - 12, 92); g.lineTo(cx + 12, 92); g.lineTo(cx + 8, h); g.fill(); g.fillStyle = C.nuit; g.beginPath(); g.ellipse(cx, 86, 18, 9, 0, 0, TOUR); g.fill(); g.fillStyle = C.or; g.fillRect(cx - 14, 91, 28, 4); g.fillStyle = C.ivoire; g.fillRect(cx - 22, 70, 44, 9); } g.fillStyle = C.lapis; g.fillRect(w * 0.40, 56, w * 0.6, 14); houle(w, h * 0.82, 'rgba(31,71,148,0.75)', 4, 16); dauphin(g, w * 0.60, h * 0.60, 190, -0.12, -1, 0.5);
  });
  // Entre deux mers, un montant rouge ; en haut et en bas, des filets.
  for (let k = 0; k <= 5; k++) { const x = Math.min(W - 9, Math.max(9, k * l)); g.fillStyle = C.brun; g.fillRect(x - 9, 0, 18, H); g.fillStyle = C.ocre; g.fillRect(x - 3, 0, 6, H); }
  g.fillStyle = C.rouge; g.fillRect(0, 0, W, 14); g.fillRect(0, H - 14, W, 14); g.fillStyle = C.ocre; g.fillRect(0, 16, W, 7); g.fillRect(0, H - 23, W, 7);
  user(g, 0, 0, W, H, 0.42, 304);
  return c;
}

/** La pierre de taille, 256 × 256, qui se répète sans couture : huit assises de blocs en quinconce. Rouge : clair ou creux (le joint, l'arête
    au jour, l'usure) ; vert : le ton de chaque bloc. */
export function peindreAppareil() {
  const N = 256, A = 8, hs = N / A, [c, g] = canevas(N, N), h = (a, b) => { const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return v - Math.floor(v); };
  g.fillStyle = 'rgb(70,90,0)'; g.fillRect(0, 0, N, N);
  for (let j = 0; j < A; j++) {
    let x = h(j, 9) * 40; const fin = x + N;
    while (x < fin - 1) {
      let l = 44 + Math.floor(h(j, x * 0.1) * 5) * 10; if (fin - x - l < 34) l = fin - x;
      const y = j * hs, teinte = h(j * 3.1, x * 0.37), clair = 0.62 + h(x * 0.21, j * 1.7) * 0.26;
      for (const d of [0, -N]) {
        const X = x + d; if (X + l < 0 || X > N) continue;
        const rgb = (k) => `rgb(${Math.round(Math.min(1, clair * k) * 255)},${Math.round(teinte * 255)},0)`;
        g.fillStyle = rgb(1); g.fillRect(X + 2, y + 2, l - 4, hs - 4);
        g.fillStyle = rgb(1.22); g.fillRect(X + 2, y + 2, l - 4, 3); g.fillRect(X + 2, y + 2, 2, hs - 4);      // l'arête au jour
        g.fillStyle = rgb(0.74); g.fillRect(X + 2, y + hs - 5, l - 4, 3); g.fillRect(X + l - 4, y + 2, 2, hs - 4); // celle dans l'ombre
        for (let k = 0; k < 4; k++) { const a = h(x + k, j + 2), b = h(x - k, j + 5); g.fillStyle = `rgba(${k % 2 ? 60 : 235},${Math.round(teinte * 255)},0,0.14)`; g.beginPath(); g.ellipse(X + 8 + a * (l - 16), y + 7 + b * (hs - 14), 4 + a * 9, 2 + b * 4, a * 3, 0, TOUR); g.fill(); }
      }
      x += l;
    }
  }
  return c;
}
