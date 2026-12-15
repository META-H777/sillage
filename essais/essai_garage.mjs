// Essai du Garage : gains d'une course, achats, équipement, sauvegarde. Lancer : node essais/essai_garage.mjs
import { Garage, ROBES, SILLAGES, GAINS, gainsCourse, trouver } from '../js/garage.js';

let rates = 0;
const verifier = (nom, vu, attendu) => {
  const ok = JSON.stringify(vu) === JSON.stringify(attendu);
  if (!ok) rates++;
  console.log((ok ? 'ok    ' : 'RATÉ  ') + nom + (ok ? '' : ' : vu ' + JSON.stringify(vu) + ', attendu ' + JSON.stringify(attendu)));
};
const boite = (texte = null) => { const b = { texte, lire: () => b.texte, ecrire: (t) => { b.texte = t; } }; return b; };

// Gains
verifier('première course sans médaille', gainsCourse({ anneaux: 18, nouveauRecord: true, medaillesAvant: 0, medaillesApres: 0 }).total, 18 + 20 + 15);
verifier('bronze décroché', gainsCourse({ anneaux: 20, nouveauRecord: true, medaillesAvant: 0, medaillesApres: 1 }).total, 20 + 20 + 15 + 50);
verifier('or d\'un coup : les trois primes', gainsCourse({ anneaux: 26, nouveauRecord: true, medaillesAvant: 0, medaillesApres: 3 }).total, 26 + 20 + 15 + 350);
verifier('course ordinaire', gainsCourse({ anneaux: 24, nouveauRecord: false, medaillesAvant: 2, medaillesApres: 2 }).lignes, [['Anneaux', 24], ['Arrivée', 20]]);
verifier('aucun anneau : la ligne disparaît', gainsCourse({ anneaux: 0, nouveauRecord: false, medaillesAvant: 0, medaillesApres: 0 }).lignes, [['Arrivée', 20]]);

// Armoire neuve
let b = boite();
let g = new Garage(b.lire, b.ecrire, 0);
verifier('départ : bourse vide', g.coquillages, 0);
verifier('départ : robe et sillage d\'origine', [g.robe.id, g.sillage.id], ['nao', 'bulles']);
verifier('rien à portée', g.aPortee(), null);
const corail = trouver('robe', 'corail'), soleil = trouver('robe', 'soleil'), lucioles = trouver('sillage', 'lucioles');
verifier('achat refusé sans coquillages', g.acheter('robe', corail), false);
verifier('équiper refusé sans posséder', g.equiper('robe', corail), false);
g.gagner(53); g.gagner(105);
verifier('après deux courses', g.coquillages, 158);
verifier('la robe la moins chère est à portée', g.aPortee().article.id, 'corail');
verifier('achat accepté', g.acheter('robe', corail), true);
verifier('bourse débitée', g.coquillages, 8);
verifier('enfilée tout de suite', g.robe.id, 'corail');
verifier('pas de second achat', g.acheter('robe', corail), false);
verifier('retour à la robe d\'origine', [g.equiper('robe', ROBES[0]), g.robe.id], [true, 'nao']);

// Robe à mériter
verifier('soleil : pas sans médaille d\'or', g.possede('robe', soleil), false);
verifier('soleil : ne se vend pas', [g.vendu(soleil), g.peutAcheter('robe', soleil)], [false, false]);
g.medailles = 3;
verifier('soleil : offerte avec l\'or', [g.possede('robe', soleil), g.equiper('robe', soleil), g.robe.id], [true, true, 'soleil']);

// Sauvegarde
g.gagner(300); g.acheter('sillage', lucioles);
let g2 = new Garage(b.lire, b.ecrire, 3);
verifier('relecture : bourse', g2.coquillages, 108);
verifier('relecture : tenue', [g2.robe.id, g2.sillage.id], ['soleil', 'lucioles']);
verifier('relecture : achats', [g2.achats.robe, g2.achats.sillage], [['corail'], ['lucioles']]);
g2 = new Garage(b.lire, b.ecrire, 2);
verifier('médaille perdue de vue : retour à la robe d\'origine', g2.robe.id, 'nao');

// Sauvegardes abîmées ou trafiquées
g = new Garage(() => '{pas du json', () => {}, 0);
verifier('sauvegarde illisible : armoire neuve', [g.coquillages, g.robe.id], [0, 'nao']);
g = new Garage(() => JSON.stringify({ coquillages: -40, robes: ['soleil', 'inconnue', 'corail', 'corail'], robe: 'abysse', sillage: 'etoiles' }), () => {}, 0);
verifier('sauvegarde trafiquée : remise d\'aplomb', [g.coquillages, g.achats.robe, g.robe.id, g.sillage.id], [0, ['corail'], 'nao', 'bulles']);

// Ancien joueur : ses médailles lui sont payées une fois
b = boite();
g = new Garage(b.lire, b.ecrire, 2);
verifier('ancien joueur argent : prime de bienvenue', g.coquillages, 150);
verifier('la prime n\'est versée qu\'une fois', new Garage(b.lire, b.ecrire, 2).coquillages, 150);

// Catalogue
const total = [...ROBES, ...SILLAGES].filter((a) => !a.medaille).reduce((s, a) => s + a.prix, 0);
verifier('six robes, trois sillages', [ROBES.length, SILLAGES.length], [6, 3]);
verifier('identifiants uniques', new Set([...ROBES, ...SILLAGES].map((a) => a.id)).size, 9);
console.log('\nprix de tout le catalogue : ' + total + ' coquillages ; primes de médailles : ' + GAINS.medailles.reduce((s, v) => s + v, 0));
console.log(rates ? rates + ' vérification(s) ratée(s)' : 'tout est bon');
process.exit(rates ? 1 : 0);
