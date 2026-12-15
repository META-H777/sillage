// Fabrique les courses des rivaux : le pilote automatique, bridé à l'allure de chacun, enregistré comme un fantôme.
// Lancer : node essais/fabriquer_rivaux.mjs          → fait courir chaque rival et écrit modeles/rivaux.json
//          node essais/fabriquer_rivaux.mjs --essai  → même calcul, sans rien écrire
import { writeFileSync } from 'node:fs';
import { Moteur, REGLAGES, clamp } from '../js/nage.js';
import { Piste, MONDE } from '../js/recif.js';
import { Pilote } from '../js/pilote.js';
import { RIVAUX } from '../js/rivaux.js';

const DT = 1 / 60, TOURS = 3;

/** Une course entière du pilote automatique, qui cesse de battre au-dessus de son allure (m/s). */
export function courir(allure) {
  // Sans battre, le rival plafonne à 82 % de son allure : c'est en battant qu'il l'atteint.
  const piste = new Piste(), m = new Moteur({ ...REGLAGES, thrust: Math.min(REGLAGES.thrust, REGLAGES.dragSwim * (allure * 0.82) ** 2) });
  m.monde = MONDE;
  const d0 = piste.pointA(0), t0 = piste.tangenteA(0);
  m.reset(d0.x, d0.y, d0.z, Math.atan2(-t0.x, t0.z) * 180 / Math.PI);
  m.armerDepart();
  const pilote = new Pilote(m, piste);
  let chocs = 0;
  m.evenements.choc = () => chocs++;
  const images = [];
  let dernierS = piste.projeter(m.pos), progres = 0, t = 0, tics = 0, inclinaison = 0;
  while (progres < piste.longueur * TOURS && t < 400) {
    const c = pilote.lire();
    if (c.kick && m.speed > allure) c.kick = false;
    m.pas(c, DT);
    t += DT; tics++;
    const s = piste.projeter(m.pos);
    let ds = s - dernierS;
    if (ds > piste.longueur / 2) ds -= piste.longueur;
    if (ds < -piste.longueur / 2) ds += piste.longueur;
    progres += ds; dernierS = s;
    // Même roulis que Nao à l'écran : il se penche dans les virages et tourne sur lui-même en vrille.
    const cible = m.airborne ? 0 : clamp(-m.yawRate / 130 * 40, -40, 40);
    inclinaison += (cible - inclinaison) * (1 - Math.exp(-8 * DT));
    const roulis = inclinaison + (m.vrilleEnCours ? -m.spinDir * m.progresVrille * 360 : 0);
    if (tics % 6 === 0) images.push([+m.pos.x.toFixed(2), +m.pos.y.toFixed(2), +m.pos.z.toFixed(2), Math.round(m.yaw), Math.round(m.pitch), Math.round(roulis)]);
  }
  return { temps: t, finie: progres >= piste.longueur * TOURS, chocs, images };
}

const ecrire = !process.argv.includes('--essai');
const sortie = {};
let rates = 0;
for (const r of RIVAUX) {
  const c = courir(r.allure);
  // La course est rejouée un rien plus vite ou plus lentement pour tomber pile sur le temps visé : « pas » est la durée
  // entre deux images (0,1 s à vitesse réelle). Au-delà de 12 %, le ralenti se verrait : on refuse.
  const etire = r.vise / c.temps;
  if (!c.finie || c.chocs > 0 || Math.abs(etire - 1) > 0.12) {
    rates++;
    console.log('RATÉ  ' + r.nom + ' : course ' + (c.finie ? 'en ' + c.temps.toFixed(2) + ' s' : 'non finie') + ', chocs ' + c.chocs + ', étirement ' + etire.toFixed(3));
    continue;
  }
  const pas = +(r.vise / (c.images.length + 1)).toFixed(5);
  console.log('ok    ' + r.nom.padEnd(6) + ' allure ' + String(r.allure).padEnd(5) + ' → ' + c.temps.toFixed(2) + ' s, rejouée en ' + r.vise + ' s (×' + etire.toFixed(3) + ', ' + c.images.length + ' images)');
  sortie[r.id] = { temps: r.vise, pas, images: c.images };
}
if (rates) process.exit(1);
if (ecrire) {
  const texte = JSON.stringify(sortie);
  writeFileSync(new URL('../modeles/rivaux.json', import.meta.url), texte);
  console.log('modeles/rivaux.json écrit : ' + Math.round(texte.length / 1024) + ' Ko');
}
