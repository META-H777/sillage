// Essai « rien ne reste planté » : Nao est piloté n'importe comment (piqués dans le fond, virages dans les parois, sauts
// vers la berge) pendant des minutes, et on vérifie qu'il ne reste jamais sur place.
// node essais/essai_blocage.mjs
import { Piste, MONDE, hauteur } from '../js/recif.js';
import { Moteur, DEG, commandesVides } from '../js/nage.js';

let rates = 0;
const verifier = (nom, ok, detail = '') => { console.log((ok ? 'ok    ' : 'RATÉ  ') + nom + (detail ? ' : ' + detail : '')); if (!ok) rates++; };
const piste = new Piste(), DT = 1 / 60;
function hasard(graine) { let a = graine >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

/** La même sécurité que le jeu (main.js) : jamais sous le sable. */
function securiteFond(m) {
  const sol = hauteur(m.pos.x, m.pos.z) + m.T.radius * 0.6;
  if (m.pos.y < sol && sol < 0.5) { m.pos.y = sol; if (!m.airborne && m.pitch < 0) m.pitch = 0; }
}

/** Une course folle de `secondes`. commande(t, m, h) rend le manche. Rend le plus long moment passé sans avancer d'un demi-mètre. */
function nager(graine, secondes, commande) {
  const h = hasard(graine), m = new Moteur(); m.monde = MONDE;
  const s0 = h() * piste.longueur, p = piste.pointA(s0), t = piste.tangenteA(s0);
  m.reset(p.x, -3 - h() * 6, p.z, Math.atan2(-t.x, t.z) / DEG + (h() - 0.5) * 90); m.armerDepart(); m.speed = 8 + h() * 10;
  let pire = 0, depuis = 0, ax = m.pos.x, ay = m.pos.y, az = m.pos.z, ou = null, enAir = 0, pireAir = 0;
  for (let k = 0; k < secondes * 60; k++) {
    const c = commande(k * DT, m, h);
    m.pas(c, DT); securiteFond(m);
    if (Math.hypot(m.pos.x - ax, m.pos.y - ay, m.pos.z - az) > 0.5) { ax = m.pos.x; ay = m.pos.y; az = m.pos.z; depuis = 0; }
    else { depuis += DT; if (depuis > pire) { pire = depuis; ou = [m.pos.x.toFixed(1), m.pos.y.toFixed(1), m.pos.z.toFixed(1), m.airborne ? 'en l\'air' : 'dans l\'eau'].join(' '); } }
    enAir = m.airborne ? enAir + DT : 0; pireAir = Math.max(pireAir, enAir);
    if (!Number.isFinite(m.pos.x + m.pos.y + m.pos.z + m.speed)) return { pire: Infinity, ou: 'position perdue', pireAir };
  }
  return { pire, ou, pireAir };
}
function serie(nom, n, secondes, commande, tolere) {
  let pire = 0, ou = '', pireAir = 0;
  for (let g = 1; g <= n; g++) { const r = nager(g * 7919, secondes, commande); if (r.pire > pire) { pire = r.pire; ou = r.ou + ' (graine ' + g + ')'; } pireAir = Math.max(pireAir, r.pireAir); }
  verifier(nom, pire < tolere && pireAir < 6, 'plus long arrêt ' + pire.toFixed(2) + ' s' + (pire > 0.3 ? ' vers ' + ou : '') + ', plus long vol ' + pireAir.toFixed(1) + ' s');
}

// Le bug d'origine : piquer dans le fond, puis lâcher le manche. Nao doit repartir.
serie('piqué dans le fond puis manche lâché', 40, 12, (t) => { const c = commandesVides(); c.kick = Math.round(t * 60) % 36 === 0; c.sy = t < 3 ? -1 : 0; return c; }, 0.6);
// Manche tenu vers le bas tout du long : il glisse sur le sable sans s'arrêter.
serie('manche tenu vers le fond', 40, 12, (t) => { const c = commandesVides(); c.kick = Math.round(t * 60) % 36 === 0; c.sy = -1; return c; }, 0.6);
// Manche tenu vers le haut : sauts à répétition, parfois sur la berge. Il revient toujours à l'eau.
serie('sauts à répétition, manche tenu vers le haut', 40, 20, (t) => { const c = commandesVides(); c.kick = Math.round(t * 60) % 36 === 0; c.sy = 1; return c; }, 0.6);
// Virage tenu d'un côté : droit dans la paroi, puis le long d'elle.
serie('virage tenu, droit dans la paroi', 40, 15, (t, m, h) => { const c = commandesVides(); c.kick = Math.round(t * 60) % 36 === 0; c.sx = Math.floor(t / 5) % 2 ? 1 : -1; c.sy = -0.3; return c; }, 0.6);
// N'importe quoi : un manche qui change au hasard, des battements au hasard, des vrilles. Tant que le manche bouge, Nao bouge.
let etat = null;
serie('pilotage au hasard', 120, 30, (t, m, h) => {
  if (t === 0 || !etat) etat = { sx: 0, sy: 0, jusqua: 0 };
  if (t >= etat.jusqua) { etat.sx = h() * 2 - 1; etat.sy = h() * 2 - 1; etat.jusqua = t + 0.3 + h() * 1.4; }
  if (t < DT) etat.jusqua = 0;
  const c = commandesVides(); c.sx = etat.sx; c.sy = etat.sy; c.kick = h() < 0.03; c.spin = h() < 0.004 ? (h() < 0.5 ? -1 : 1) : 0; return c;
}, 1.0);

console.log(rates ? rates + ' essai(s) raté(s)' : 'tout est bon');
process.exit(rates ? 1 : 0);
