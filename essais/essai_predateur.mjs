// Essai du requin : quand il vient, comment il vise, la morsure, l'esquive, et ce que le moteur de nage en fait.
// Lancer : node essais/essai_predateur.mjs
import { Predateur, REQUIN } from '../js/predateur.js';
import { Piste, hauteur } from '../js/recif.js';
import { Moteur, DEG } from '../js/nage.js';
import { Pilote } from '../js/pilote.js';
import { MONDE } from '../js/recif.js';

let rates = 0;
const verifier = (nom, ok, detail = '') => { if (!ok) rates++; console.log((ok ? 'ok    ' : 'RATÉ  ') + nom + (detail ? ' : ' + detail : '')); };
const piste = new Piste(), DT = 1 / 60, milieu = () => 0.5;

/** Un nageur simple : il suit la trajectoire à vitesse fixe ; « ecart(requin, t) » dit de combien il se décale de côté et en hauteur. */
function nageur(vitesse, ecart = () => [0, 0], s0 = 60) { // parti de 60 m : la première rencontre tombe hors de la zone des sauts
  let s = s0;
  return {
    get s() { return s; }, vitesse,
    pas(requin, t) {
      s += vitesse * DT;
      const p = piste.pointA(s), tg = piste.tangenteA(s), l = Math.hypot(tg.x, tg.z) || 1, [lat, haut] = ecart(requin, t);
      return { x: p.x + tg.z / l * lat, y: p.y + haut, z: p.z - tg.x / l * lat };
    },
  };
}

/** Fait nager jusqu'à la fin de la première rencontre (ou « duree » secondes) ; rend les événements et ce qu'on a mesuré en route. */
function rencontre(n, requin, duree = 40) {
  const evs = [], m = { haut: -Infinity, sol: Infinity, alerte: null, fin: null, large: 0 };
  for (let t = 0; t < duree; t += DT) {
    const pos = n.pas(requin, t);
    const ev = requin.pas(DT, pos, piste.projeter(pos), n.vitesse, false);
    if (ev) { evs.push({ ...ev, t }); if (ev.type === 'alerte') m.alerte = t; }
    if (requin.actif) { m.haut = Math.max(m.haut, requin.y); m.sol = Math.min(m.sol, requin.y - hauteur(requin.x, requin.z)); m.large = Math.max(m.large, Math.abs(requin.lat)); }
    else if (m.alerte !== null && m.fin === null) { m.fin = t; break; }
  }
  return { evs, m };
}

// Quand il vient
let r = new Predateur(piste, milieu);
let res = rencontre(nageur(11), r);
verifier('rien avant le délai du premier requin', res.m.alerte !== null && Math.abs(res.m.alerte - 16) < 0.1, 'alerte à ' + res.m.alerte?.toFixed(2) + ' s');
verifier('il apparaît devant, à la distance prévue', res.evs[0].type === 'alerte' && r.rencontres === 1);

// Nager droit sur lui : la morsure
verifier('qui nage tout droit est mordu', res.evs.length === 2 && res.evs[1].type === 'morsure' && res.evs[1].garde === REQUIN.garde && r.morsures === 1 && r.esquives === 0, res.evs.map((e) => e.type).join(' '));
const delai = res.evs[1].t - res.evs[0].t;
verifier('entre l\'alerte et le croisement : de quoi le voir venir', delai > 2 && delai < 3.5, delai.toFixed(2) + ' s');
verifier('il reste sous la surface et au-dessus du sable', res.m.haut <= REQUIN.plafond + 1e-6 && res.m.sol > 0.9, 'plus haut ' + res.m.haut.toFixed(2) + ' m, garde au sol ' + res.m.sol.toFixed(2) + ' m');
verifier('puis il s\'en va, et le prochain attend son tour', res.m.fin !== null && r.etat === 'absent' && !r.actif && Math.abs(r.dans - 19.5) < 1e-9, 'parti à ' + res.m.fin?.toFixed(1) + ' s');

// L'écart franc au dernier moment : l'esquive
r = new Predateur(piste, milieu);
let depart = null;
res = rencontre(nageur(11, (q, t) => { if (q.actif && q.etat === 'charge' && depart === null) depart = t; return [depart === null ? 0 : Math.min(4.5, (t - depart) * 4), 0]; }), r);
let e = res.evs[1];
verifier('un écart franc quand il charge : esquive, et de la vitesse', e && e.type === 'esquive' && e.gain >= REQUIN.gain && e.ecart > REQUIN.morsure && r.esquives === 1 && r.morsures === 0, e ? e.type + ' à ' + e.ecart.toFixed(2) + ' m, +' + e.gain + ' m/s' : 'rien');

r = new Predateur(piste, milieu); depart = null;
res = rencontre(nageur(11, (q, t) => { if (q.actif && q.etat === 'charge' && depart === null) depart = t; return [depart === null ? 0 : Math.min(1.7, (t - depart) * 3), 0]; }), r);
e = res.evs[1];
verifier('le frôler de près paie plus', e && e.type === 'esquive' && e.parfaite && e.gain === REQUIN.gainParfait, e ? e.type + ' à ' + e.ecart.toFixed(2) + ' m' : 'rien');

// Plonger marche aussi
r = new Predateur(piste, milieu); depart = null;
res = rencontre(nageur(11, (q, t) => { if (q.actif && q.etat === 'charge' && depart === null) depart = t; return [0, depart === null ? 0 : -Math.min(2.6, (t - depart) * 4)]; }), r);
e = res.evs[1];
verifier('plonger sous lui est une esquive', e && e.type === 'esquive', e ? e.type + ' à ' + e.ecart.toFixed(2) + ' m' : 'rien');

// S'écarter trop tôt et trop mollement : il suit
r = new Predateur(piste, milieu);
res = rencontre(nageur(11, (q) => [q.actif && q.etat !== 'fuite' ? Math.min(3, (REQUIN.avance - q.distance) * 0.06) : 0, 0]), r);
verifier('s\'écarter tôt et mollement ne suffit pas : il corrige sa visée', res.evs[1] && res.evs[1].type === 'morsure', res.evs[1] ? res.evs[1].type + ' à ' + res.evs[1].ecart.toFixed(2) + ' m' : 'rien');
verifier('il reste dans le chenal', res.m.large <= REQUIN.large + 1e-9);

// Respirer en surface quand il arrive : il passe dessous
r = new Predateur(piste, milieu);
res = rencontre(nageur(11, (q) => [0, q.actif ? 6.2 : 0]), r);
e = res.evs[1];
verifier('en surface il passe dessous sans mordre', e && e.type !== 'morsure' && res.m.haut <= REQUIN.plafond + 1e-6, e ? e.type + ' à ' + e.ecart.toFixed(2) + ' m' : 'rien');

// Là où il ne vient pas
r = new Predateur(piste, () => 0);
let alerte = false;
for (let t = 0; t < 30; t += DT) { const p = piste.pointA(150); if (r.pas(DT, p, 150, 11, false)) alerte = true; }
verifier('pas de rencontre là où la trajectoire monte vers la surface', !alerte && r.rencontres === 0);
r = new Predateur(piste, () => 0); alerte = false;
for (let t = 0; t < 30; t += DT) { const p = piste.pointA(20); if (r.pas(DT, p, 20, 11, true) || r.pas(DT, p, 20, 2, false)) alerte = true; }
verifier('ni pendant un saut, ni à l\'arrêt', !alerte);
r = new Predateur(piste, milieu);
rencontre(nageur(11), r, 17);
r.ranger();
verifier('rangé, il disparaît et ne revient plus', !r.actif && !r.pose.actif && r.pas(1000, piste.pointA(0), 0, 11) === null && !r.actif);
r.armer();
verifier('réarmé, il repart pour une course', r.etat === 'absent' && r.rencontres === 0 && r.dans === 16);

// Le hasard décide du moment, pas de la règle
const suite = (g) => () => ((g = (g * 16807) % 2147483647) / 2147483647);
const moments = [1, 2, 3, 4, 5, 6].map((g) => rencontre(nageur(11), new Predateur(piste, suite(g * 104729 + 12345))).m.alerte);
verifier('le moment change d\'une course à l\'autre, dans les bornes', new Set(moments.map((t) => t.toFixed(1))).size >= 5 && moments.every((t) => t >= REQUIN.premier[0] && t <= REQUIN.premier[1]), moments.map((t) => t.toFixed(1)).join(' '));
const a = rencontre(nageur(11), new Predateur(piste, suite(42))), b = rencontre(nageur(11), new Predateur(piste, suite(42)));
verifier('même hasard, même rencontre', JSON.stringify(a.evs) === JSON.stringify(b.evs));

// Avec le vrai moteur de nage : le pilote suit la ligne ; on braque à fond dès que le requin charge.
function course(braquer, secondes = 60) {
  const m = new Moteur(); m.monde = MONDE; const pilote = new Pilote(m, piste), q = new Predateur(piste, milieu);
  const d = piste.pointA(0), tg = piste.tangenteA(0);
  m.reset(d.x, d.y, d.z, Math.atan2(-tg.x, tg.z) / DEG); m.armerDepart();
  const evs = [];
  let avant = 0, apres = 0, serie = 0, sonne = false;
  for (let t = 0; t < secondes; t += DT) {
    const c = pilote.lire();
    if (braquer && q.actif && q.etat === 'charge') { c.sx = braquer; c.kick = false; }
    m.pas(c, DT);
    const ev = q.pas(DT, m.pos, piste.projeter(m.pos), m.speed, m.airborne);
    if (ev) {
      evs.push(ev);
      if (ev.type === 'morsure') { avant = m.speed; m.mordre(ev.garde, ev.sonne); apres = m.speed; serie = m.chain; sonne = m.sonne; }
      if (ev.type === 'esquive') { avant = m.speed; m.elan(ev.gain); }
    }
    if (evs.length >= 2 && q.etat === 'absent') break;
  }
  return { evs, avant, apres, m, serie, sonne };
}
let c = course(0);
verifier('le pilote qui ne s\'écarte pas est mordu : il perd 60 % de sa vitesse, sa série, et reste sonné', c.evs[1] && c.evs[1].type === 'morsure' && Math.abs(c.apres - c.avant * REQUIN.garde) < 1e-9 && c.serie === 0 && c.sonne, c.evs.map((x) => x.type).join(' ') + ' ; ' + c.avant.toFixed(1) + ' → ' + c.apres.toFixed(1) + ' m/s');
for (const cote of [1, -1]) {
  c = course(cote);
  verifier('braquer à fond ' + (cote > 0 ? 'd\'un côté' : 'de l\'autre') + ' quand il charge : esquive', c.evs[1] && c.evs[1].type === 'esquive', c.evs[1] ? c.evs[1].type + ' à ' + c.evs[1].ecart.toFixed(2) + ' m, +' + (c.evs[1].gain || 0) + ' m/s' : 'rien');
}
const mo = new Moteur(); mo.monde = MONDE; mo.reset(53, -6.5, 0, 0); mo.armerDepart(); mo.speed = 8; mo.elan(4);
for (let i = 0; i < 60; i++) mo.pas({ sx: 0, sy: 0, kick: false, kickAge: 0, glide: true, spin: 0, brake: false }, DT);
const sans = new Moteur(); sans.monde = MONDE; sans.reset(53, -6.5, 0, 0); sans.armerDepart(); sans.speed = 8;
for (let i = 0; i < 60; i++) sans.pas({ sx: 0, sy: 0, kick: false, kickAge: 0, glide: true, spin: 0, brake: false }, DT);
verifier('l\'élan de l\'esquive se retrouve dans la vitesse', mo.speed > sans.speed + 1, mo.speed.toFixed(2) + ' contre ' + sans.speed.toFixed(2) + ' m/s une seconde après');

console.log(rates ? rates + ' essai(s) raté(s)' : 'tout est bon');
process.exit(rates ? 1 : 0);
