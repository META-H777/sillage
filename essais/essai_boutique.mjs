// Essai de la Boutique : offres du jour (tirage par la date, remises, achat, minuit), cadeau quotidien (calendrier, série cassée),
// sauvegarde, joueur qui a tout. Lancer : node essais/essai_boutique.mjs
import { Boutique, REMISES, CALENDRIER, numeroDuJour, prixRemise, tirerOffres } from '../js/boutique.js';
import { Garage, ROBES, SILLAGES, trouver } from '../js/garage.js';

let rates = 0;
const verifier = (nom, ok, detail = '') => { if (!ok) rates++; console.log((ok ? 'ok    ' : 'RATÉ  ') + nom + (detail ? ' : ' + detail : '')); };
const pareil = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// Un appareil de test : deux sauvegardes en mémoire (le Garage, la Boutique) et une horloge qu'on avance à la main.
let date = new Date(2026, 11, 16, 9, 30);
const maintenant = () => new Date(date);
const a = (heure, minute = 0, seconde = 0) => { date = new Date(date.getFullYear(), date.getMonth(), date.getDate(), heure, minute, seconde); };
const lendemain = (n = 1, heure = 9, minute = 30) => { date = new Date(date.getFullYear(), date.getMonth(), date.getDate() + n, heure, minute); };
const boite = (texte = null) => { const b = { texte, ecrits: 0, lire: () => b.texte, ecrire: (t) => { b.texte = t; b.ecrits++; } }; return b; };
const garage = (coquillages = 0, robes = [], sillages = []) => { const b = boite(JSON.stringify({ coquillages, robes, sillages })); const g = new Garage(b.lire, b.ecrire, 0); g.boite = b; return g; };
const vendus = [...ROBES.map((x) => ['robe', x]), ...SILLAGES.map((x) => ['sillage', x])].filter(([, x]) => x.prix > 0 && !x.medaille && !x.palmares);
const noms = (offres) => offres.map((o) => o.article.id);
const cles = (offres) => offres.map((o) => o.rayon + ':' + o.article.id);

// Prix remisés
verifier('remises : −40 %, −30 %, −20 %', pareil(REMISES, [40, 30, 20]));
verifier('prix remisé arrondi à 5', pareil([prixRemise(150, 40), prixRemise(220, 30), prixRemise(260, 20), prixRemise(520, 30), prixRemise(1800, 40)], [90, 155, 210, 365, 1080]),
  [prixRemise(150, 40), prixRemise(220, 30), prixRemise(260, 20), prixRemise(520, 30), prixRemise(1800, 40)].join(', '));
verifier('tout le catalogue : prix remisé multiple de 5, plus bas que le prix, jamais nul',
  vendus.every(([, x]) => REMISES.every((r) => { const p = prixRemise(x.prix, r); return p % 5 === 0 && p > 0 && p < x.prix && Math.abs(p - x.prix * (100 - r) / 100) <= 2.5; })));

// Premier jour, joueur neuf et riche
let sb = boite(), B = new Boutique(sb.lire, sb.ecrire, maintenant), g = garage(5000);
verifier('rien n\'est écrit à la création', sb.ecrits === 0);
let o = B.offres(g);
verifier('trois offres', o.length === 3, noms(o).join(', '));
verifier('trois articles différents', new Set(cles(o)).size === 3);
verifier('des articles qui se vendent et que le joueur n\'a pas', o.every((x) => g.vendu(x.article) && !g.possede(x.rayon, x.article) && !x.achetee));
verifier('remises dans l\'ordre : 40, 30, 20', pareil(o.map((x) => x.remise), [40, 30, 20]));
verifier('prix = prix du catalogue remisé', o.every((x) => x.prix === prixRemise(x.article.prix, x.remise)), o.map((x) => x.article.prix + ' → ' + x.prix).join(', '));
verifier('le tirage est écrit une fois', sb.ecrits === 1);
const matin = cles(o);

// Mêmes offres toute la journée
a(23, 59, 30);
verifier('mêmes offres à 23 h 59', pareil(cles(B.offres(g)), matin));
verifier('pas de nouvelle écriture dans la journée', sb.ecrits === 1);
verifier('mêmes offres après rechargement', pareil(cles(new Boutique(sb.lire, sb.ecrire, maintenant).offres(g)), matin));
verifier('compte à rebours : 30 secondes avant minuit', B.reste() === 30000, B.reste() + ' ms');
a(9, 30);
verifier('compte à rebours : 14 h 30 avant minuit', B.reste() === 14.5 * 3600000);
const ailleurs = vendus.find(([r, x]) => !matin.includes(r + ':' + x.id));
g.acheter(ailleurs[0], ailleurs[1]);
verifier('un achat au Garage ne change pas les offres du jour', pareil(cles(B.offres(g)), matin), 'acheté au Garage : ' + ailleurs[1].nom);

// Achat d'une offre
let avant = g.coquillages;
verifier('numéro d\'offre invalide : refusé', !B.acheterOffre(g, -1) && !B.acheterOffre(g, 3) && !B.acheterOffre(g, 'x') && !B.acheterOffre(g) && g.coquillages === avant);
verifier('achat de la première offre', B.acheterOffre(g, 0) === true);
verifier('bourse débitée du prix remisé', g.coquillages === avant - o[0].prix, avant + ' − ' + o[0].prix + ' = ' + g.coquillages);
verifier('l\'article est à lui, et enfilé', g.possede(o[0].rayon, o[0].article) && g.porte[o[0].rayon] === o[0].article.id);
let apres = B.offres(g);
verifier('l\'offre achetée reste affichée, marquée achetée', apres.length === 3 && pareil(cles(apres), matin) && apres[0].achetee && !apres[1].achetee && !apres[2].achetee);
avant = g.coquillages;
verifier('pas de second achat de la même offre', B.acheterOffre(g, 0) === false && g.coquillages === avant);
g.acheter(o[1].rayon, o[1].article);
verifier('une offre achetée au Garage (plein tarif) est marquée achetée aussi', B.offres(g)[1].achetee === true);
verifier('la sauvegarde de la Boutique ne bouge pas pour un achat', sb.ecrits === 1);

// Pas assez de coquillages
let pauvre = garage(40), sp = boite(), P = new Boutique(sp.lire, sp.ecrire, maintenant);
verifier('sans coquillages : achat refusé, rien ne bouge', P.offres(pauvre).length === 3 && [0, 1, 2].every((k) => !P.acheterOffre(pauvre, k)) && pauvre.coquillages === 40 && pauvre.achats.robe.length + pauvre.achats.sillage.length === 0);

// Deux appareils, même jour, même armoire : mêmes offres (le tirage ne dépend que de la date et de ce qui reste à vendre)
verifier('le tirage ne dépend que de la date', pareil(cles(P.offres(pauvre)), cles(new Boutique(() => null, () => {}, maintenant).offres(garage(0)))));

// Minuit : nouvelles offres
a(23, 59, 59);
const soir = cles(B.offres(g));
lendemain(1, 0, 1);
o = B.offres(g);
verifier('nouvelles offres à minuit passé', o.length === 3 && !pareil(cles(o), soir), noms(o).join(', '));
verifier('aucune des offres de la veille ne revient le lendemain', cles(o).every((c) => !soir.includes(c)));
verifier('ce qui a été acheté n\'est plus proposé', o.every((x) => !x.achetee && !g.possede(x.rayon, x.article)));
verifier('le nouveau tirage est écrit', sb.ecrits === 2);
verifier('le jour change à minuit, heure de l\'appareil', numeroDuJour(new Date(2026, 11, 16, 23, 59)) + 1 === numeroDuJour(new Date(2026, 11, 17, 0, 1)));

// Soixante jours d'un joueur qui regarde sans acheter : variété, équilibre, jamais deux jours de suite
{
  const s = boite(), X = new Boutique(s.lire, s.ecrire, maintenant), neuf = garage(0);
  const prix = vendus.map(([, x]) => x.prix).sort((p, q) => p - q), median = prix[Math.ceil(prix.length / 2) - 1];
  const vus = new Set();
  let trois = 0, propres = 0, equilibre = 0, repetes = 0, hier = [];
  for (let j = 0; j < 60; j++) {
    lendemain();
    const jour = X.offres(neuf);
    if (jour.length === 3 && new Set(cles(jour)).size === 3) trois++;
    if (jour.every((x) => neuf.vendu(x.article))) propres++;
    if (jour.some((x) => x.article.prix <= median) && jour.some((x) => x.article.prix > median)) equilibre++;
    if (cles(jour).some((c) => hier.includes(c))) repetes++;
    hier = cles(jour);
    hier.forEach((c) => vus.add(c));
  }
  verifier('60 jours : toujours trois offres différentes', trois === 60);
  verifier('60 jours : jamais un article gratuit ou à mériter', propres === 60);
  verifier('60 jours : chaque jour un article du bas des prix et un du haut', equilibre === 60, equilibre + ' jours sur 60 (prix médian ' + median + ')');
  verifier('60 jours : jamais le même article deux jours de suite', repetes === 0);
  verifier('60 jours : tout le catalogue à vendre est passé', vus.size === vendus.length, vus.size + ' articles sur ' + vendus.length);
  verifier('60 jours : une écriture par jour, pas plus', s.ecrits === 60, s.ecrits + ' écritures');
}

// Il ne reste presque plus rien à vendre
{
  const sauf = (gardes) => garage(9000, ROBES.filter((x) => x.prix > 0 && !gardes.includes(x.id)).map((x) => x.id), SILLAGES.filter((x) => x.prix > 0 && !gardes.includes(x.id)).map((x) => x.id));
  let s = boite(), X = new Boutique(s.lire, s.ecrire, maintenant), presque = sauf(['koi', 'comete']);
  let r = X.offres(presque);
  verifier('deux articles restants : deux offres', r.length === 2 && pareil(noms(r).sort(), ['comete', 'koi']) && pareil(r.map((x) => x.remise), [40, 30]), noms(r).join(', '));
  verifier('on peut les acheter toutes les deux', X.acheterOffre(presque, 0) && X.acheterOffre(presque, 1) && presque.resteAVendre().length === 0);
  r = X.offres(presque);
  verifier('elles restent affichées « achetées » jusqu\'à minuit', r.length === 2 && r.every((x) => x.achetee));
  lendemain();
  verifier('le lendemain : plus rien à vendre, liste vide', pareil(X.offres(presque), []));
  verifier('liste vide : acheter ne casse rien', X.acheterOffre(presque, 0) === false);
  lendemain();
  verifier('joueur qui a tout : liste vide, jour après jour', pareil(X.offres(presque), []) && pareil(new Boutique(s.lire, s.ecrire, maintenant).offres(presque), []));
  X = new Boutique(() => null, () => {}, maintenant);
  r = X.offres(sauf(['galet']));
  verifier('un seul article restant : une offre à −40 %', r.length === 1 && r[0].article.id === 'galet' && r[0].remise === 40 && r[0].prix === prixRemise(250, 40), r.length ? r[0].article.nom + ' ' + r[0].prix : 'aucune');
  // Trois articles restants seulement : ce sont les mêmes tous les jours, faute de mieux.
  X = new Boutique(() => null, () => {}, maintenant);
  const trois = sauf(['galet', 'koi', 'comete']);
  const j1 = noms(X.offres(trois)).sort();
  lendemain();
  verifier('trois articles restants : les trois, jour après jour', pareil(j1, ['comete', 'galet', 'koi']) && pareil(noms(X.offres(trois)).sort(), j1));
}

// Le tirage, directement
{
  const reste = garage(0).resteAVendre();
  verifier('tirage : la veille est évitée quand il reste assez d\'articles', (() => { const hier = tirerOffres(100, reste); const auj = tirerOffres(101, reste, hier.map((c) => ({ rayon: c.rayon, id: c.article.id }))); return auj.every((c) => !hier.includes(c)); })());
  verifier('tirage : même graine, même résultat', pareil(tirerOffres(4242, reste).map((c) => c.article.id), tirerOffres(4242, reste).map((c) => c.article.id)));
  verifier('tirage : rien à vendre, rien à offrir', pareil(tirerOffres(7, []), []));
}

// Cadeau du jour : le calendrier de sept jours
date = new Date(2026, 11, 16, 9, 30);
sb = boite(); B = new Boutique(sb.lire, sb.ecrire, maintenant); g = garage(0);
let c = B.cadeau();
verifier('calendrier : 20, 25, 30, 35, 40, 50, 100', pareil(c.calendrier, [20, 25, 30, 35, 40, 50, 100]) && pareil(CALENDRIER, c.calendrier));
verifier('premier jour : le cadeau attend, case 1, 20 coquillages', c.dispo && c.jour === 1 && c.montant === 20 && !c.manque);
verifier('temps avant le cadeau suivant : jusqu\'à minuit', c.reste === 14.5 * 3600000);
verifier('regarder le cadeau n\'écrit rien', sb.ecrits === 0);
verifier('prendre : 20 coquillages dans la bourse', B.prendreCadeau(g) === 20 && g.coquillages === 20);
verifier('un seul cadeau par jour', B.prendreCadeau(g) === 0 && g.coquillages === 20);
c = B.cadeau();
verifier('après : plus dispo, toujours case 1, demain 25', !c.dispo && c.jour === 1 && c.montant === 20 && c.demain === 25);
a(23, 59);
verifier('toujours pris à 23 h 59', !B.cadeau().dispo && B.prendreCadeau(g) === 0);
verifier('un seul cadeau par jour, même après rechargement', new Boutique(sb.lire, sb.ecrire, maintenant).prendreCadeau(g) === 0 && g.coquillages === 20);
let total = 20;
const pris = [20];
for (let k = 2; k <= 7; k++) {
  lendemain(1, k % 2 ? 0 : 22, 5); // tantôt juste après minuit, tantôt tard le soir : seul le jour compte
  c = B.cadeau();
  const gain = B.prendreCadeau(g);
  pris.push(c.dispo && c.jour === k ? gain : -1);
  total += gain;
}
verifier('sept jours de suite : 20, 25, 30, 35, 40, 50, 100', pareil(pris, CALENDRIER), pris.join(', '));
verifier('sept jours : 300 coquillages en tout', total === 300 && g.coquillages === 300);
verifier('le septième jour pris : demain on reboucle sur 20', B.cadeau().demain === 20 && B.cadeau().jour === 7);
lendemain();
c = B.cadeau();
verifier('huitième jour : on reboucle à la case 1 sans avoir rien manqué', c.dispo && c.jour === 1 && c.montant === 20 && !c.manque);
verifier('huitième jour : 20 coquillages', B.prendreCadeau(g) === 20 && g.coquillages === 320);
lendemain(); B.prendreCadeau(g); lendemain(); B.prendreCadeau(g);
verifier('la série continue : case 3 prise', !B.cadeau().dispo && B.cadeau().jour === 3 && g.coquillages === 320 + 25 + 30);

// Série cassée
lendemain(2);
c = B.cadeau();
verifier('un jour manqué : retour à la case 1', c.dispo && c.jour === 1 && c.montant === 20 && c.manque === true);
verifier('après un jour manqué : 20 coquillages, pas 35', B.prendreCadeau(g) === 20);
lendemain();
verifier('et la série repart : case 2', B.cadeau().jour === 2 && B.cadeau().dispo && !B.cadeau().manque);
// Venir sans prendre le cadeau, c'est le manquer
B.offres(g);
lendemain();
c = B.cadeau();
verifier('venu hier sans prendre le cadeau : série cassée quand même', c.dispo && c.jour === 1 && c.manque);
lendemain(30);
verifier('un mois d\'absence : case 1', B.cadeau().jour === 1 && B.cadeau().dispo);
B.prendreCadeau(g);

// Sauvegarde du calendrier
let B2 = new Boutique(sb.lire, sb.ecrire, maintenant);
verifier('relecture : le cadeau du jour est bien pris', !B2.cadeau().dispo && B2.cadeau().jour === 1);
lendemain();
B2 = new Boutique(sb.lire, sb.ecrire, maintenant);
verifier('relecture le lendemain : case 2', B2.cadeau().dispo && B2.cadeau().jour === 2 && B2.prendreCadeau(g) === 25);

// Horloge reculée : pas de deuxième cadeau en trichant sur la date
lendemain(-3);
c = B2.cadeau();
verifier('horloge reculée de trois jours : pas de cadeau', !c.dispo && B2.prendreCadeau(g) === 0);
verifier('horloge reculée : il faut attendre que le vrai jour soit passé', c.reste === 14.5 * 3600000 + 3 * 86400000, Math.round(c.reste / 3600000) + ' h');
lendemain(3);
verifier('horloge remise à l\'heure : toujours pris pour aujourd\'hui', !B2.cadeau().dispo);
lendemain();
verifier('et le lendemain la série tient : case 3', B2.cadeau().dispo && B2.cadeau().jour === 3);

// Sauvegardes abîmées ou trafiquées
for (const mauvais of ['', 'pas du json', '[]', '42', '{"jour":"x","offres":"non","cadeau":7}', '{"jour":1e99,"offres":[1,[2],["robe"],["sillage","soleil"],["robe","inconnue"]],"cadeau":{"jour":-3,"rang":99}}']) {
  const X = new Boutique(() => mauvais, () => {}, maintenant), neuf = garage(0);
  const r = X.offres(neuf), k = X.cadeau();
  verifier('sauvegarde abîmée tolérée (' + (mauvais.slice(0, 14) || 'vide') + ')', r.length === 3 && r.every((x) => neuf.vendu(x.article)) && k.dispo && k.jour === 1 && k.montant === 20 && Number.isFinite(k.reste));
}
{
  // Un tirage du jour trafiqué : la robe de départ, une robe à mériter, un doublon, une quatrième offre.
  const jour = numeroDuJour(date);
  const X = new Boutique(() => JSON.stringify({ jour, offres: [['robe', 'nao'], ['robe', 'lanterne'], ['robe', 'corail'], ['robe', 'corail'], ['sillage', 'comete'], ['robe', 'koi'], ['robe', 'orque']], cadeau: { jour, rang: 4 } }), () => {}, maintenant);
  const r = X.offres(garage(0));
  verifier('tirage trafiqué : seuls les articles à vendre restent, trois au plus, sans doublon', pareil(cles(r), ['robe:corail', 'sillage:comete', 'robe:koi']), cles(r).join(', '));
  verifier('tirage trafiqué : les prix restent ceux des remises', pareil(r.map((x) => x.prix), [prixRemise(150, 40), prixRemise(1600, 30), prixRemise(520, 20)]));
  verifier('calendrier relu : case 4 prise aujourd\'hui', !X.cadeau().dispo && X.cadeau().jour === 4 && X.cadeau().demain === 40);
}

// Le format de la sauvegarde
{
  const s = boite(), X = new Boutique(s.lire, s.ecrire, maintenant), neuf = garage(0);
  X.offres(neuf); X.prendreCadeau(neuf);
  const e = JSON.parse(s.texte);
  verifier('sauvegarde : le jour, les offres, le calendrier', pareil(Object.keys(e), ['jour', 'offres', 'cadeau']) && e.jour === numeroDuJour(date) && e.offres.length === 3 && e.offres.every((x) => Array.isArray(x) && x.length === 2 && trouver(x[0], x[1]).id === x[1]) && pareil(e.cadeau, { jour: numeroDuJour(date), rang: 1 }), s.texte);
  verifier('prendre un cadeau écrit la bourse (Garage) et le calendrier (Boutique)', neuf.boite.ecrits === 1 && s.ecrits === 2);
}

console.log(rates ? rates + ' vérification(s) ratée(s)' : 'tout est bon');
process.exit(rates ? 1 : 0);
