// Essai du Garage : gains d'une course, achats, équipement, sauvegarde, raretés, articles à mériter, prix remisés.
// Lancer : node essais/essai_garage.mjs
import { Garage, ROBES, SILLAGES, GAINS, RARETES, gainsCourse, trouver } from '../js/garage.js';
import { MERS } from '../js/mers.js';

let rates = 0;
const verifier = (nom, vu, attendu) => {
  const ok = JSON.stringify(vu) === JSON.stringify(attendu);
  if (!ok) rates++;
  console.log((ok ? 'ok    ' : 'RATÉ  ') + nom + (ok ? '' : ' : vu ' + JSON.stringify(vu) + ', attendu ' + JSON.stringify(attendu)));
};
const boite = (texte = null) => { const b = { texte, ecrits: 0, lire: () => b.texte, ecrire: (t) => { b.texte = t; b.ecrits++; } }; return b; };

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

// Robe à mériter par la médaille d'or du récif
verifier('soleil : pas sans médaille d\'or', g.possede('robe', soleil), false);
verifier('soleil : ne se vend pas', [g.vendu(soleil), g.peutAcheter('robe', soleil)], [false, false]);
verifier('soleil : il manque trois médailles', [g.aMeriter(soleil), g.manque(soleil)], [true, 3]);
g.medailles = 3;
verifier('soleil : offerte avec l\'or', [g.possede('robe', soleil), g.equiper('robe', soleil), g.robe.id], [true, true, 'soleil']);

// Sauvegarde
g.gagner(300); g.acheter('sillage', lucioles);
let g2 = new Garage(b.lire, b.ecrire, 3);
verifier('relecture : bourse', g2.coquillages, 108);
verifier('relecture : tenue', [g2.robe.id, g2.sillage.id], ['soleil', 'lucioles']);
verifier('relecture : achats', [g2.achats.robe, g2.achats.sillage], [['corail'], ['lucioles']]);
verifier('le format de sauvegarde n\'a pas bougé', Object.keys(JSON.parse(b.texte)), ['coquillages', 'robes', 'sillages', 'robe', 'sillage']);
g2 = new Garage(b.lire, b.ecrire, 2);
verifier('médaille perdue de vue : retour à la robe d\'origine', g2.robe.id, 'nao');

// Sauvegardes abîmées ou trafiquées
g = new Garage(() => '{pas du json', () => {}, 0);
verifier('sauvegarde illisible : armoire neuve', [g.coquillages, g.robe.id], [0, 'nao']);
g = new Garage(() => JSON.stringify({ coquillages: -40, robes: ['soleil', 'inconnue', 'corail', 'corail', 'lanterne', 'odyssee'], robe: 'abysse', sillage: 'etoiles' }), () => {}, 0);
verifier('sauvegarde trafiquée : remise d\'aplomb', [g.coquillages, g.achats.robe, g.robe.id, g.sillage.id], [0, ['corail'], 'nao', 'bulles']);
verifier('une robe à mériter ne s\'achète pas, même inscrite dans la sauvegarde', [g.possede('robe', trouver('robe', 'lanterne')), g.possede('robe', trouver('robe', 'odyssee'))], [false, false]);

// Ancien joueur : ses médailles lui sont payées une fois
b = boite();
g = new Garage(b.lire, b.ecrire, 2);
verifier('ancien joueur argent : prime de bienvenue', g.coquillages, 150);
verifier('la prime n\'est versée qu\'une fois', new Garage(b.lire, b.ecrire, 2).coquillages, 150);

// Un joueur d'avant la refonte ne perd rien : sa sauvegarde se relit telle quelle
b = boite(JSON.stringify({ coquillages: 512, robes: ['corail', 'menthe', 'orque', 'abysse'], sillages: ['lucioles', 'etoiles'], robe: 'abysse', sillage: 'etoiles' }));
g = new Garage(b.lire, b.ecrire, 3);
verifier('ancienne sauvegarde : tout est là', [g.coquillages, g.achats.robe, g.achats.sillage, g.robe.id, g.sillage.id], [512, ['corail', 'menthe', 'orque', 'abysse'], ['lucioles', 'etoiles'], 'abysse', 'etoiles']);
verifier('ancienne sauvegarde : rien n\'est réécrit à la lecture', b.ecrits, 0);
verifier('les articles déjà sortis gardent leur prix',
  ['nao', 'corail', 'menthe', 'orque', 'abysse', 'soleil'].map((id) => trouver('robe', id).prix).concat(['bulles', 'lucioles', 'etoiles'].map((id) => trouver('sillage', id).prix)),
  [0, 150, 300, 450, 600, 0, 0, 200, 400]);
verifier('soleil reste la robe de la médaille d\'or', [soleil.medaille, soleil.palmares], [3, undefined]);

// Robes à mériter par le palmarès de l'Odyssée
const lanterne = trouver('robe', 'lanterne'), givre = trouver('robe', 'givre'), feuillage = trouver('robe', 'feuillage'), colosse = trouver('robe', 'colosse'), odyssee = trouver('robe', 'odyssee');
b = boite();
g = new Garage(b.lire, b.ecrire, 0);
g.gagner(5000);
verifier('palmarès vide par défaut', g.palmares, { total: 0 });
verifier('lanterne : pas sans médailles, ne se vend pas, ne s\'achète pas', [g.possede('robe', lanterne), g.vendu(lanterne), g.peutAcheter('robe', lanterne), g.acheter('robe', lanterne), g.equiper('robe', lanterne)], [false, false, false, false, false]);
verifier('lanterne : il manque 6 médailles', [g.aMeriter(lanterne), g.avancement(lanterne), g.manque(lanterne)], [true, 0, 6]);
g.palmares = { total: 41, recif: 12, lanternes: 5, glaces: 12, emeraude: 6, cite: 6 };
verifier('lanterne : seules les médailles de sa mer comptent', [g.possede('robe', lanterne), g.manque(lanterne)], [false, 1]);
verifier('givre, feuillage, colosse et odyssée : gagnées', [g.possede('robe', givre), g.possede('robe', feuillage), g.possede('robe', colosse), g.possede('robe', odyssee)], [true, true, true, true]);
g.palmares = { total: 23, recif: 11, lanternes: 6, glaces: 6 };
verifier('lanterne : gagnée à 6 médailles dans la baie', [g.possede('robe', lanterne), g.equiper('robe', lanterne), g.robe.id], [true, true, 'lanterne']);
verifier('feuillage : la forêt n\'a encore rien donné, il manque 6 médailles', [g.possede('robe', feuillage), g.manque(feuillage)], [false, 6]);
verifier('colosse : la cité n\'a encore rien donné, il manque 6 médailles', [g.possede('robe', colosse), g.manque(colosse)], [false, 6]);
verifier('odyssée : 24 médailles au total, pas 23', [g.possede('robe', odyssee), g.manque(odyssee)], [false, 1]);
verifier('un article à mériter n\'est jamais « à portée »', g.aPortee().article.id, 'corail');
verifier('palmarès abîmé : rien n\'est gagné', (() => { const x = new Garage(() => null, () => {}, 0, { total: 'beaucoup', lanternes: NaN }); return [x.possede('robe', lanterne), x.possede('robe', odyssee)]; })(), [false, false]);
verifier('un article vendu n\'est pas « à mériter »', [g.aMeriter(corail), g.manque(corail)], [false, 0]);

// La tenue méritée survit au rechargement, que le palmarès arrive tout de suite ou plus tard
g2 = new Garage(b.lire, b.ecrire, 0, { total: 23, lanternes: 6 });
verifier('relecture avec le palmarès : la robe méritée est portée', g2.robe.id, 'lanterne');
g2 = new Garage(b.lire, b.ecrire, 0);
verifier('relecture sans le palmarès : robe d\'origine en attendant', g2.robe.id, 'nao');
g2.gagner(10);
verifier('une écriture entre-temps ne fait pas oublier la robe méritée', JSON.parse(b.texte).robe, 'lanterne');
g2.palmares = { total: 23, lanternes: 6 };
verifier('le palmarès arrive : la robe méritée revient', g2.robe.id, 'lanterne');
g2 = new Garage(b.lire, b.ecrire, 0);
g2.equiper('robe', ROBES[0]);
g2.palmares = { total: 23, lanternes: 6 };
verifier('le joueur a choisi autre chose entre-temps : on respecte son choix', [g2.robe.id, JSON.parse(b.texte).robe], ['nao', 'nao']);

// Prix remisé (les offres du jour de la Boutique)
b = boite();
g = new Garage(b.lire, b.ecrire, 0);
const orque = trouver('robe', 'orque');
g.gagner(300);
verifier('au prix du catalogue : trop cher', [g.peutAcheter('robe', orque), g.acheter('robe', orque)], [false, false]);
verifier('au prix remisé : possible', g.peutAcheter('robe', orque, 270), true);
verifier('un prix qui n\'en est pas un est refusé', [g.acheter('robe', orque, -50), g.acheter('robe', orque, NaN), g.acheter('robe', orque, null), g.acheter('robe', orque, '270'), g.coquillages], [false, false, false, false, 300]);
verifier('achat au prix remisé', [g.acheter('robe', orque, 270), g.coquillages, g.robe.id, g.achats.robe], [true, 30, 'orque', ['orque']]);
verifier('la remise ne s\'applique pas à une robe à mériter', g.acheter('robe', lanterne, 0), false);

// Ce qui reste à vendre
g = new Garage(() => JSON.stringify({ coquillages: 0, robes: ['corail', 'koi'], sillages: ['lucioles'] }), () => {}, 3, { total: 60, recif: 12, lanternes: 12, glaces: 12, emeraude: 12, cite: 12 });
const reste = g.resteAVendre();
verifier('reste à vendre : ni les achats, ni la robe de départ, ni les articles à mériter',
  reste.some((c) => ['corail', 'koi', 'lucioles', 'nao', 'bulles', 'soleil', 'lanterne', 'givre', 'feuillage', 'colosse', 'odyssee'].includes(c.article.id)), false);
verifier('reste à vendre : tout le reste y est', reste.length, [...ROBES, ...SILLAGES].filter((a) => a.prix > 0).length - 3);

// Catalogue
const tout = [...ROBES.map((a) => ['robe', a]), ...SILLAGES.map((a) => ['sillage', a])];
const vendus = tout.filter(([, a]) => a.prix > 0);
verifier('dix-sept robes, sept sillages', [ROBES.length, SILLAGES.length], [17, 7]);
verifier('identifiants uniques', new Set(tout.map(([r, a]) => r + ':' + a.id)).size, tout.length);
verifier('noms uniques', new Set(tout.map(([, a]) => a.nom)).size, tout.length);
verifier('chaque article a un nom, un texte et une rareté connue', tout.filter(([, a]) => !(a.nom && a.texte && a.texte.length > 10 && RARETES[a.rarete])).map(([, a]) => a.id), []);
verifier('le premier de chaque rayon est gratuit (c\'est la tenue de départ)', [ROBES[0].id, ROBES[0].prix, SILLAGES[0].id, SILLAGES[0].prix], ['nao', 0, 'bulles', 0]);
verifier('les prix tiennent dans la fourchette de leur rareté', vendus.filter(([, a]) => a.prix < RARETES[a.rarete].prix[0] || a.prix > RARETES[a.rarete].prix[1]).map(([, a]) => a.id + ' ' + a.prix), []);
verifier('prix ronds (multiples de 10)', vendus.filter(([, a]) => a.prix % 10 !== 0).map(([, a]) => a.id), []);
verifier('un article gratuit sans condition : seulement la tenue de départ', tout.filter(([, a]) => a.prix === 0 && !a.medaille && !a.palmares).map(([, a]) => a.id), ['nao', 'bulles']);
verifier('un article à mériter n\'a pas de prix', tout.filter(([, a]) => (a.medaille || a.palmares) && a.prix !== 0).map(([, a]) => a.id), []);
verifier('chaque rareté a au moins un article à vendre', Object.keys(RARETES).filter((r) => !vendus.some(([, a]) => a.rarete === r)), []);
const couleur = (c) => Array.isArray(c) && c.length === 3 && c.every((v) => typeof v === 'number' && v >= 0 && v <= 1);
verifier('robes : six couleurs entre 0 et 1, un motif connu', ROBES.filter((a) => !(['dos', 'dosFonce', 'ventre', 'flamme', 'iris', 'irisFonce'].every((k) => couleur(a[k])) && Number.isInteger(a.motif) && a.motif >= 0 && a.motif <= 7 && a.lueur >= 0 && a.lueur <= 1.5 && a.brillance >= 0 && a.brillance <= 1)).map((a) => a.id), []);
verifier('sillages : un genre de particule chacun (0, 2 à 7)', SILLAGES.map((a) => a.genre).sort(), [0, 2, 3, 4, 5, 6, 7]);
const mers = MERS.map((m) => m.id);
verifier('les mers des articles à mériter existent', tout.filter(([, a]) => a.mer && !mers.includes(a.mer)).map(([, a]) => a.id), []);
verifier('une robe à mériter par nouvelle mer ouverte', MERS.filter((m) => m.pret && m.id !== 'recif' && !ROBES.some((a) => a.mer === m.id && a.palmares)).map((m) => m.id), []);
verifier('on ne demande pas plus de médailles qu\'une mer n\'en donne (12)', ROBES.filter((a) => a.mer && a.palmares > 12).map((a) => a.id), []);
verifier('une légendaire pour le palmarès de toute l\'Odyssée', ROBES.filter((a) => a.palmares && !a.mer).map((a) => [a.id, a.rarete, a.palmares]), [['odyssee', 'legendaire', 24]]);
verifier('la légendaire du palmarès est atteignable avec les mers ouvertes', odyssee.palmares <= MERS.filter((m) => m.pret).length * 12, true);

const somme = (liste) => liste.reduce((s, [, a]) => s + a.prix, 0);
console.log('\nprix de tout le catalogue : ' + somme(vendus) + ' coquillages (robes ' + somme(vendus.filter(([r]) => r === 'robe')) + ', sillages ' + somme(vendus.filter(([r]) => r === 'sillage')) + ') ; primes de médailles : ' + GAINS.medailles.reduce((s, v) => s + v, 0));
for (const r of Object.keys(RARETES)) console.log('  ' + RARETES[r].nom.padEnd(11) + tout.filter(([, a]) => a.rarete === r).map(([, a]) => a.nom + (a.prix ? ' ' + a.prix : a.medaille || a.palmares ? ' (à mériter)' : '')).join(', '));
console.log(rates ? rates + ' vérification(s) ratée(s)' : 'tout est bon');
process.exit(rates ? 1 : 0);
