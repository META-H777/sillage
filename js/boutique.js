// SILLAGE - la Boutique : les offres du jour et le cadeau quotidien. Aucun affichage ici, seulement des règles.
// Tout se paie en coquillages, ou ne coûte rien : il n'y a pas d'argent réel dans ce jeu.
// Les offres et le cadeau suivent la date de l'appareil : ils changent à minuit, chez le joueur, sans serveur.
// Le catalogue et la bourse sont dans js/garage.js. Tout se règle dans REMISES et CALENDRIER.

import { ROBES, SILLAGES } from './garage.js';

/** Les remises des offres du jour, en pour cent, de la première offre à la dernière. Leur nombre est le nombre d'offres. */
export const REMISES = [40, 30, 20];

/** Le cadeau du jour, en coquillages : sept jours de suite, puis on reboucle. Un jour manqué ramène à la première case. */
export const CALENDRIER = [20, 25, 30, 35, 40, 50, 100];

const JOUR = 86400000;
const CATALOGUE = { robe: ROBES, sillage: SILLAGES };
const cle = (rayon, id) => rayon + ':' + id;

/** Le numéro du jour, à l'heure de l'appareil : il change à minuit, chez le joueur. */
export function numeroDuJour(date) { return Math.floor(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / JOUR); }

/** Le prix après remise (en pour cent), arrondi à 5 coquillages. */
export function prixRemise(prix, remise) { return Math.max(5, Math.round(prix * (100 - remise) / 500) * 5); }

/** Un tirage qui ne dépend que de sa graine : le même jour donne toujours les mêmes nombres (entre 0 et 1). */
function hasard(graine) {
  let a = Math.imul(graine | 0, 0x9E3779B1) ^ 0x5F356495;
  return () => {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function melanger(liste, alea) {
  const m = liste.slice();
  for (let i = m.length - 1; i > 0; i--) { const j = Math.floor(alea() * (i + 1)); [m[i], m[j]] = [m[j], m[i]]; }
  return m;
}

/** Les offres d'un jour, parmi ce qui reste à vendre au joueur ([{ rayon, article }]).
    On évite de remontrer celles de la veille quand il reste assez d'autres articles, et on glisse toujours
    un article de la moitié la moins chère de ce qui reste à vendre et un de la moitié la plus chère :
    de quoi s'offrir quelque chose, et de quoi rêver. */
export function tirerOffres(jour, reste, veille = []) {
  const vus = new Set(veille.map((o) => cle(o.rayon, o.id)));
  const frais = reste.filter((c) => !vus.has(cle(c.rayon, c.article.id)));
  const candidats = frais.length >= REMISES.length ? frais : reste;
  const alea = hasard(jour);
  if (candidats.length <= REMISES.length) return melanger(candidats, alea);
  const prix = reste.map((c) => c.article.prix).sort((a, b) => a - b), median = prix[Math.ceil(prix.length / 2) - 1];
  const bas = melanger(candidats.filter((c) => c.article.prix <= median), alea), haut = melanger(candidats.filter((c) => c.article.prix > median), alea);
  const choix = [];
  if (bas.length) choix.push(bas.shift());
  if (haut.length) choix.push(haut.shift());
  const autres = melanger([...bas, ...haut], alea);
  while (choix.length < REMISES.length) choix.push(autres.shift());
  return melanger(choix, alea); // la plus grosse remise ne tombe pas toujours sur le même prix
}

/** Le carnet de la Boutique, gardé sur l'appareil : les offres du jour (figées jusqu'à minuit) et le calendrier des cadeaux.
    lire() rend le texte sauvegardé (ou rien), ecrire(texte) le range, maintenant() rend la date du moment.
    La bourse et l'armoire restent celles du Garage (js/garage.js) : on les reçoit à chaque appel. */
export class Boutique {
  constructor(lire, ecrire, maintenant = () => new Date()) {
    this.ecrire = ecrire;
    this.maintenant = maintenant;
    let e = null;
    try { e = JSON.parse(lire() || 'null'); } catch (_) { e = null; }
    e = e && typeof e === 'object' ? e : {};
    const entier = (v, min, max) => Number.isInteger(v) && v >= min && v <= max ? v : 0;
    this.jour = entier(e.jour, 0, 1e6);                 // le jour du tirage en cours
    this.tirage = [];                                   // les offres de ce jour-là : [{ rayon, id }]
    for (const o of Array.isArray(e.offres) ? e.offres : []) {
      const [rayon, id] = Array.isArray(o) ? o : [];
      const a = CATALOGUE[rayon] && CATALOGUE[rayon].find((x) => x.id === id);
      if (a && a.prix > 0 && !a.medaille && !a.palmares && this.tirage.length < REMISES.length && !this.tirage.some((t) => t.rayon === rayon && t.id === id)) this.tirage.push({ rayon, id });
    }
    const c = e.cadeau && typeof e.cadeau === 'object' ? e.cadeau : {};
    this.cadeauJour = entier(c.jour, 0, 1e6);           // le dernier jour où un cadeau a été pris (0 : jamais)
    this.cadeauRang = entier(c.rang, 1, CALENDRIER.length) || 1; // sa case dans le calendrier (1 à 7)
  }

  ranger() {
    this.ecrire(JSON.stringify({ jour: this.jour, offres: this.tirage.map((o) => [o.rayon, o.id]), cadeau: { jour: this.cadeauJour, rang: this.cadeauRang } }));
  }

  /** Les millisecondes avant minuit, heure de l'appareil : l'heure des nouvelles offres et du cadeau suivant. */
  reste() { return avantMinuit(this.maintenant()); }

  /** Les offres du jour : [{ rayon, article, prix (remisé), remise (en pour cent), achetee }].
      Tirées à la première visite du jour parmi ce qui reste à vendre au joueur, puis figées jusqu'à minuit :
      une offre achetée (ici ou au Garage) reste affichée, marquée « achetee ». Moins de trois articles à vendre :
      moins d'offres ; plus rien à vendre : liste vide. */
  offres(garage) {
    const jour = numeroDuJour(this.maintenant());
    if (jour !== this.jour) {
      this.tirage = tirerOffres(jour, garage.resteAVendre(), this.tirage).map((c) => ({ rayon: c.rayon, id: c.article.id }));
      this.jour = jour;
      this.ranger();
    }
    return this.tirage.map((o, k) => {
      const article = CATALOGUE[o.rayon].find((a) => a.id === o.id), remise = REMISES[k];
      return { rayon: o.rayon, article, prix: prixRemise(article.prix, remise), remise, achetee: garage.possede(o.rayon, article) };
    });
  }

  /** Achète l'offre numéro k (0, 1 ou 2) à son prix remisé. Rend vrai si c'est fait ; l'article est enfilé tout de suite. */
  acheterOffre(garage, k) {
    const o = this.offres(garage)[k];
    return !!o && !o.achetee && garage.acheter(o.rayon, o.article, o.prix);
  }

  /** Le cadeau du jour : { dispo, jour (1 à 7, la case d'aujourd'hui), montant, calendrier (les 7 montants), reste (ms) }.
      dispo : il attend d'être pris. reste : le temps avant minuit, quand arrive le cadeau suivant (et, tant que celui
      d'aujourd'hui n'est pas pris, le temps qu'il reste pour ne pas casser la série).
      En plus : demain (le montant du lendemain si la série tient), manque (vrai si un jour sauté vient de ramener à la case 1). */
  cadeau() { return this.cadeauLe(this.maintenant()); }

  cadeauLe(date) {
    const jour = numeroDuJour(date), dernier = this.cadeauJour;
    const pris = dernier > 0 && jour <= dernier;   // déjà pris aujourd'hui (ou horloge reculée : on attend que le jour revienne)
    const suite = dernier > 0 && jour === dernier + 1; // pris hier : la série continue
    const rang = pris ? this.cadeauRang : suite ? this.cadeauRang % CALENDRIER.length + 1 : 1;
    return {
      dispo: !pris, jour: rang, montant: CALENDRIER[rang - 1], calendrier: CALENDRIER.slice(),
      reste: avantMinuit(date) + (pris ? (dernier - jour) * JOUR : 0),
      demain: CALENDRIER[rang % CALENDRIER.length], manque: !pris && dernier > 0 && jour > dernier + 1,
    };
  }

  /** Prend le cadeau du jour et le verse dans la bourse. Rend le montant gagné (0 s'il est déjà pris). */
  prendreCadeau(garage) {
    const date = this.maintenant(), c = this.cadeauLe(date);
    if (!c.dispo) return 0;
    garage.gagner(c.montant);
    this.cadeauJour = numeroDuJour(date);
    this.cadeauRang = c.jour;
    this.ranger();
    return c.montant;
  }
}

function avantMinuit(date) {
  const demain = new Date(date);
  demain.setHours(24, 0, 0, 0);
  return demain - date;
}
