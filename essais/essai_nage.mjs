// SILLAGE - contrôle de la nage sans affichage. Entre parenthèses : les valeurs du réglage nerveux (décembre 2026).
// Usage : node Web/essais/essai_nage.mjs
import { Moteur, REGLAGES, commandesVides } from '../js/nage.js';
import { Piste, MONDE, hauteur, distance, anneaux } from '../js/recif.js';
import { Pilote } from '../js/pilote.js';

const DT = 1 / 60;
const f = (v) => v.toFixed(2);

const SANS_CHAINE = { ...REGLAGES, chainStep: 0 }; // les mesures de base se font sans la chaîne
function libre(T = SANS_CHAINE) { const m = new Moteur(T); m.reset(0, -6, 0, 0); return m; }

// Croisière
let m = libre();
for (let i = 0; i < 60 * 12; i++) { m.pas(commandesVides(), DT); m.breath = 100; m.pos.y = -6; }
console.log('croisière', f(m.speed), '(réglage nerveux : 10,00)');

// Glisse : 1 s puis 3 s
{
  const c = commandesVides(); c.glide = true;
  for (let i = 0; i < 60; i++) { m.pas(c, DT); m.breath = 100; }
  const a = m.speed;
  for (let i = 0; i < 120; i++) { m.pas(c, DT); m.breath = 100; }
  console.log('glisse 1 s', f(a), '(7,30)  3 s', f(m.speed), '(5,07)');
}

// Sprint : battements à intervalle fixe
function sprint(intervalle, T) {
  const mm = libre(T);
  for (let i = 0; i < 600; i++) { mm.pas(commandesVides(), DT); mm.breath = 100; }
  let prochain = mm.clock, somme = 0, n = 0;
  for (let i = 0; i < 60 * 14; i++) {
    const c = commandesVides();
    if (mm.clock >= prochain - 1e-6) { c.kick = true; prochain += intervalle; }
    mm.pas(c, DT); mm.breath = 100; mm.pos.y = -6;
    if (i > 60 * 8) { somme += mm.speed; n++; }
  }
  return somme / n;
}
console.log('sprint parfait', f(sprint(0.6)), '(13,27)  bon', f(sprint(0.7)), '(11,83)  raté', f(sprint(0.85)), '(10,47)');
console.log('sprint parfait, chaîne pleine', f(sprint(0.6, REGLAGES)), '(14,47)');

// Saut : sortie à 8 m/s, 30° de pente
{
  const mm = libre(); mm.pos.y = -0.2; mm.speed = 8; mm.pitch = 30; mm.noPitchInputTime = -10; mm.avant(mm.route);
  let t0 = null, x0 = 0, haut = 0, qualite = '';
  mm.evenements.entree = (q) => { qualite = q; };
  for (let i = 0; i < 600; i++) {
    mm.pas(commandesVides(), DT);
    if (mm.airborne && t0 === null) { t0 = mm.clock; x0 = mm.pos.z; }
    if (mm.airborne) haut = Math.max(haut, mm.pos.y);
    if (t0 !== null && !mm.airborne) { console.log('saut', f(mm.clock - t0), 's', f(mm.pos.z - x0), 'm', f(haut), 'm', qualite, '(0,82 s / 5,60 m / 0,83 m)'); break; }
  }
}

// Apnée
{
  const mm = libre(); let t = 0;
  while (mm.breath > 0 && t < 100) { mm.pas(commandesVides(), DT); mm.pos.y = -6; t += DT; }
  console.log('apnée', f(t), 's (40,02)');
}

// Course complète au pilote automatique, avec le décor
{
  const piste = new Piste();
  console.log('tour', f(piste.longueur), 'm ; départ', piste.points[0], 'fond sous le départ', f(hauteur(53, 0)));
  const mm = new Moteur();
  mm.monde = MONDE;
  const d0 = piste.pointA(0), t0 = piste.tangenteA(0);
  mm.reset(d0.x, d0.y, d0.z, Math.atan2(-t0.x, t0.z) * 180 / Math.PI);
  mm.armerDepart();
  const pilote = new Pilote(mm, piste);
  let chocs = 0, sauts = 0, respirations = 0, entrees = [];
  mm.evenements.choc = () => chocs++;
  mm.evenements.saut = () => sauts++;
  mm.evenements.respire = () => respirations++;
  mm.evenements.entree = (q) => entrees.push(q);
  const portes = anneaux(piste);
  let dernierS = piste.projeter(mm.pos), progres = 0, tours = 0, debutTour = 0, t = 0, vmax = 0, passes = 0;
  const cote = portes.map(() => null);
  while (tours < 3 && t < 300) {
    mm.pas(pilote.lire(), DT);
    t += DT;
    vmax = Math.max(vmax, mm.vitesseMonde);
    const s = piste.projeter(mm.pos);
    let ds = s - dernierS;
    if (ds > piste.longueur / 2) ds -= piste.longueur;
    if (ds < -piste.longueur / 2) ds += piste.longueur;
    progres += ds; dernierS = s;
    portes.forEach((g, i) => {
      const lx = mm.pos.x - g.p.x, ly = mm.pos.y - g.p.y, lz = mm.pos.z - g.p.z;
      const le = lx * g.t.x + ly * g.t.y + lz * g.t.z;
      const lat = Math.sqrt(Math.max(0, lx * lx + ly * ly + lz * lz - le * le));
      if (cote[i] !== null && Math.sign(le) !== Math.sign(cote[i]) && Math.abs(le) < 3 && lat < g.rayon) passes++;
      cote[i] = le;
    });
    if (Math.floor(progres / piste.longueur) > tours) {
      tours++;
      console.log('  tour', tours, f(t - debutTour), 's');
      debutTour = t;
    }
    if (distance(mm.pos.x, mm.pos.y, mm.pos.z) < 0.2) { console.log('  DANS LE DECOR en', mm.pos, 't', f(t)); break; }
  }
  console.log('course', tours === 3 ? 'finie' : 'NON FINIE', 'en', f(t), 's ; chocs', chocs, 'sauts', sauts, entrees.join(','), 'respirations', respirations, 'anneaux', passes, '/ 30 ; pointe', f(vmax), 'm/s');
}
