// Essai des épreuves de l'Odyssée : la Chasse aux perles et la Traque, jouées par le pilote automatique dans chaque mer.
// Il vérifie que les épreuves tiennent debout (collier en eau libre, médailles atteignables et dans l'ordre) et donne
// les chiffres qui servent à régler les seuils de js/mers.js.
// Lancer : node essais/essai_epreuves.mjs          → toutes les mers prêtes
//          node essais/essai_epreuves.mjs glaces   → une seule
import { Moteur, DEG, clamp, lerp, invLerp, deltaAngle, commandesVides } from '../js/nage.js';
import { Piste, MONDE, distance, anneaux, perles, perlesChasse, choisirCircuit, ELAN_ANNEAU, ELAN_PERLE, GLISSE_PERLE } from '../js/recif.js';
import { circuitDe } from '../js/circuits.js';
import { MERS } from '../js/mers.js';
import { Pilote } from '../js/pilote.js';
import { CHASSE, TRAQUE, seuils, medaillesDe, traqueA } from '../js/odyssee.js';
import { Traqueur } from '../js/traque.js';

const DT = 1 / 60;
let rates = 0;
const verifier = (nom, ok, detail = '') => { if (!ok) rates++; console.log((ok ? 'ok    ' : 'RATÉ  ') + nom + (detail ? ' : ' + detail : '')); };

/** Le pilote qui va chercher les perles : il vise la prochaine perle encore là, devant lui, au lieu de la ligne idéale.
    Il respire en suivant le collier (qui remonte crever la surface) ; à bout de souffle seulement, il remonte de lui-même. */
class Chasseur extends Pilote {
  constructor(moteur, piste, cibles) { super(moteur, piste); this.cibles = cibles; }
  lire() {
    const c = super.lire(), m = this.m;
    if (m.airborne || (this.monte && m.breath < 16)) return c;
    const L = this.piste.longueur, s = this.piste.projeter(m.pos);
    let mieux = null, dMieux = Infinity;
    for (const p of this.cibles) {
      if (p.prise) continue;
      let d = p.s - s; if (d < -L / 2) d += L; if (d > L / 2) d -= L;
      if (d > 1.5 && d < dMieux) { dMieux = d; mieux = p; }
    }
    if (!mieux || dMieux > 22) return c;
    const tx = mieux.p.x - m.pos.x, ty = mieux.p.y - m.pos.y, tz = mieux.p.z - m.pos.z;
    const pente = clamp(Math.atan2(ty, Math.max(0.01, Math.hypot(tx, tz))) / DEG, -45, 45);
    c.sx = clamp(deltaAngle(m.yaw, Math.atan2(-tx, tz) / DEG) / 22, -1, 1);
    c.sy = clamp(deltaAngle(m.pitch, pente) / 15, -1, 1);
    if (this.sprint && m.breath > 20 && m.clock - m.lastKickTime >= m.T.beatPeriod - 0.5 / 60) c.kick = true;
    return c;
  }
}

/** Une partie jouée par un pilote. mode : 'perles' (60 s) ou 'traque' (jusqu'à la prise). genre : chasseur, ligne ou calme. */
function jouer(mode, genre) {
  const piste = new Piste(), m = new Moteur();
  m.monde = MONDE;
  const d0 = piste.pointA(0), t0 = piste.tangenteA(0);
  m.reset(d0.x, d0.y, d0.z, Math.atan2(-t0.x, t0.z) / DEG);
  m.armerDepart();
  const collier = (mode === 'perles' ? perlesChasse(piste) : perles(piste)).map((p) => ({ ...p, prise: false }));
  const pilote = genre === 'chasseur' ? new Chasseur(m, piste, collier) : new Pilote(m, piste);
  if (genre === 'calme') pilote.sprint = false;
  const portes = anneaux(piste), cotePorte = portes.map(() => null), cotePerle = collier.map(() => null);
  const traqueur = new Traqueur(piste);
  if (mode === 'traque') traqueur.armer();
  let chocs = 0, prises = 0, dernierS = piste.projeter(m.pos), progres = 0, fait = 0, t = 0, vSomme = 0, n = 0, soufflePire = 100, serie = 0, serieMax = 0;
  m.evenements.choc = () => chocs++;
  while (t < 400) {
    m.pas(pilote.lire(), DT); t += DT; vSomme += m.vitesseMonde; n++;
    soufflePire = Math.min(soufflePire, m.breath);
    const s = piste.projeter(m.pos);
    let ds = s - dernierS;
    if (ds > piste.longueur / 2) ds -= piste.longueur;
    if (ds < -piste.longueur / 2) ds += piste.longueur;
    progres += ds; dernierS = s;
    portes.forEach((g, i) => {
      const lx = m.pos.x - g.p.x, ly = m.pos.y - g.p.y, lz = m.pos.z - g.p.z, axe = lx * g.t.x + ly * g.t.y + lz * g.t.z;
      const cote = Math.sqrt(Math.max(0, lx * lx + ly * ly + lz * lz - axe * axe));
      if (cotePorte[i] !== null && Math.sign(axe) !== Math.sign(cotePorte[i]) && Math.abs(axe) < 3 && cote < g.rayon && !g.depart) m.elan(ELAN_ANNEAU);
      cotePorte[i] = axe;
    });
    collier.forEach((a, i) => {
      const lx = m.pos.x - a.p.x, ly = m.pos.y - a.p.y, lz = m.pos.z - a.p.z, axe = lx * a.t.x + ly * a.t.y + lz * a.t.z;
      const c2 = lx * lx + ly * ly + lz * lz - axe * axe;
      // Même règle que le jeu : la perle est prise en traversant son anneau ; passer à côté (à moins de 10 m) casse la série.
      if (!a.prise && cotePerle[i] !== null && Math.sign(axe) !== Math.sign(cotePerle[i]) && Math.abs(axe) < 3 && c2 < 100) {
        if (c2 < a.rayon * a.rayon) {
          a.prise = true; prises++; serie++; serieMax = Math.max(serieMax, serie);
          if (mode === 'perles') m.elan(CHASSE.elan, serie >= CHASSE.serie ? CHASSE.glisse : 0); else m.elan(ELAN_PERLE, GLISSE_PERLE);
        } else serie = 0;
      }
      cotePerle[i] = axe;
    });
    if (Math.floor(progres / piste.longueur) > fait) { fait++; collier.forEach((p) => { p.prise = false; }); }
    if (mode === 'perles' && t >= CHASSE.duree) break;
    if (mode === 'traque' && traqueur.pas(DT, progres, m.pos) === 'pris') break;
  }
  return { temps: t, prises, chocs, vitesse: vSomme / n, metres: progres, tours: progres / piste.longueur, soufflePire, serieMax, collier: collier.length };
}

const voulu = process.argv[2];
for (const mer of MERS.filter((x) => x.pret && (!voulu || x.id === voulu))) {
  choisirCircuit(circuitDe(mer.id));
  const piste = new Piste();
  console.log('\n— ' + mer.nom + ' (' + piste.longueur.toFixed(1) + ' m le tour)');

  // Le collier de la Chasse
  const collier = perlesChasse(piste);
  const libres = collier.map((p) => distance(p.p.x, p.p.y, p.p.z));
  verifier('le collier tient en eau libre', Math.min(...libres) > 0.9, collier.length + ' perles, la plus serrée à ' + Math.min(...libres).toFixed(2) + ' m, ' + collier.filter((p) => p.saut).length + ' en l\'air');
  const ecarts = collier.map((p, i) => { const q = collier[(i + 1) % collier.length].p; return Math.hypot(q.x - p.p.x, q.y - p.p.y, q.z - p.p.z); });
  verifier('deux perles ne se touchent pas', Math.min(...ecarts) > 4, 'écart ' + Math.min(...ecarts).toFixed(1) + ' à ' + Math.max(...ecarts).toFixed(1) + ' m');

  // La Chasse aux perles
  const [bp, ap, op] = seuils(mer.id, 'perles');
  const ch = jouer('perles', 'chasseur'), li = jouer('perles', 'ligne'), ca = jouer('perles', 'calme');
  console.log('      chasse : chasseur ' + ch.prises + ' perles (' + ch.tours.toFixed(2) + ' tours, ' + ch.vitesse.toFixed(1) + ' m/s, série ' + ch.serieMax + ', chocs ' + ch.chocs + ', souffle au pire ' + Math.round(ch.soufflePire)
    + ') · ligne ' + li.prises + ' · calme ' + ca.prises + '   → seuils ' + [bp, ap, op].join(' / '));
  verifier('chasse : seuils dans l\'ordre', bp > 0 && bp < ap && ap < op);
  verifier('chasse : l\'or est à la portée d\'un bon chasseur', op <= ch.prises * 0.9, 'or ' + op + ' pour ' + ch.prises + ' au pilote chasseur');
  verifier('chasse : suivre la piste ne suffit pas, il faut aller chercher les perles', bp > li.prises && bp <= ch.prises * 0.4, 'bronze ' + bp + ', la ligne en donne ' + li.prises);
  console.log('      proposition chasse : ' + [0.28, 0.5, 0.72].map((k) => Math.round(ch.prises * k)).join(' / '));
  verifier('chasse : le chasseur ne se cogne pas et respire', ch.chocs === 0 && ch.soufflePire > 0, 'chocs ' + ch.chocs);

  // La Traque
  const [bt, at, ot] = seuils(mer.id, 'traque');
  const tp = jouer('traque', 'ligne'), tc = jouer('traque', 'calme'), th = jouer('traque', 'chasseur');
  console.log('      traque : pilote ' + tp.temps.toFixed(1) + ' s (' + tp.vitesse.toFixed(1) + ' m/s, ' + tp.tours.toFixed(2) + ' tours) · sans battre ' + tc.temps.toFixed(1)
    + ' s · avec les perles ' + th.temps.toFixed(1) + ' s (' + th.prises + ' perles)   → seuils ' + [bt, at, ot].join(' / ') + ' s');
  verifier('traque : seuils dans l\'ordre', bt > 0 && bt < at && at < ot);
  console.log('      proposition traque : ' + [0.375, 0.65, 1.06].map((k) => Math.round(tp.temps * k)).join(' / '));
  verifier('traque : le bronze vient sans battre', bt <= tc.temps + 3, 'bronze ' + bt + ' s, sans battre ' + tc.temps.toFixed(1) + ' s');
  verifier('traque : l\'or demande plus que la ligne, mais reste possible', ot > tp.temps * 0.9 && ot <= Math.max(tp.temps, th.temps) * 1.2, 'or ' + ot + ' s, pilote ' + tp.temps.toFixed(1) + ' s, avec perles ' + th.temps.toFixed(1) + ' s');
  verifier('traque : la bête finit toujours par gagner', th.temps < 240 && tp.temps < 240);
}

// Les règles de la Traque
const a0 = traqueA(0), a1 = traqueA(10);
verifier('la bête part derrière et accélère', a0.metres === -TRAQUE.avance && a1.vitesse > a0.vitesse && a1.metres > a0.metres);
verifier('les médailles se comptent dans le bon sens', medaillesDe('recif', 'course', 55) === 3 && medaillesDe('recif', 'course', 80) === 0 && medaillesDe('recif', 'duel', 2) === 2);

console.log(rates ? '\n' + rates + ' essai(s) raté(s)' : '\ntout est bon');
process.exit(rates ? 1 : 0);
