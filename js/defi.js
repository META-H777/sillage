// SILLAGE - le défi du jour : chaque jour, le même récif avec une règle qui change. Aucun affichage ici, seulement des règles.
// Le défi est tiré de la date de l'appareil : tout le monde a le même le même jour, sans serveur.
// Sa difficulté suit les médailles du joueur (0 à 3), fixée à la première visite du jour. Tout se règle dans DEFIS et PRIMES.

/** Ce que rapporte un défi réussi, selon le niveau du joueur (0 à 3 médailles), et la prime de série. */
export const PRIMES = { niveaux: [60, 80, 100, 120], parJourDeSerie: 10, serieMax: 50 };

/** Les défis. cibles : une par niveau. Chacun lit les chiffres d'une course :
    { anneaux, chaine, chocs, propres, meilleurTour (secondes, Infinity tant qu'aucun tour n'est bouclé) }. */
export const DEFIS = [
  {
    id: 'anneaux', nom: 'Collectionneur', cibles: [16, 19, 22, 25],
    texte: (c) => 'Passe au moins ' + c + ' anneaux en une course.',
    valeur: (k) => k.anneaux, reussi: (v, c) => v >= c,
    suivi: (v, c) => Math.min(v, c) + '/' + c + ' anneaux',
    essai: (v) => v + (v > 1 ? ' anneaux' : ' anneau'),
  },
  {
    id: 'chaine', nom: 'Métronome', cibles: [4, 5, 6, 8],
    texte: (c) => 'Atteins une chaîne ×' + c + ' : ' + c + ' battements parfaits de suite.',
    valeur: (k) => k.chaine, reussi: (v, c) => v >= c,
    suivi: (v, c) => 'chaîne ×' + Math.min(v, c) + ' sur ×' + c,
    essai: (v) => 'chaîne ×' + v,
  },
  {
    id: 'chocs', nom: 'Fil de l\'eau', cibles: [3, 2, 1, 0], aLaFin: true, moinsCestMieux: true,
    texte: (c) => c === 0 ? 'Finis la course sans un seul choc.' : 'Finis la course avec ' + c + (c > 1 ? ' chocs' : ' choc') + ' au plus.',
    valeur: (k) => k.chocs, reussi: (v, c) => v <= c,
    suivi: (v, c) => c === 0 ? (v === 0 ? 'aucun choc' : v + (v > 1 ? ' chocs' : ' choc')) : 'chocs ' + v + '/' + c + (c > 1 ? ' permis' : ' permis'),
    essai: (v) => v === 0 ? 'aucun choc' : v + (v > 1 ? ' chocs' : ' choc'),
  },
  {
    id: 'propres', nom: 'Acrobate', cibles: [1, 2, 3, 5],
    texte: (c) => c === 1 ? 'Réussis une entrée propre après un saut.' : 'Réussis ' + c + ' entrées propres après un saut.',
    valeur: (k) => k.propres, reussi: (v, c) => v >= c,
    suivi: (v, c) => Math.min(v, c) + '/' + c + (c > 1 ? ' entrées propres' : ' entrée propre'),
    essai: (v) => v + (v > 1 ? ' entrées propres' : ' entrée propre'),
  },
  {
    id: 'tour', nom: 'Tour éclair', cibles: [30, 26.5, 23.5, 21.5], moinsCestMieux: true,
    texte: (c) => 'Boucle un tour en moins de ' + secondes(c) + '.',
    valeur: (k) => k.meilleurTour, reussi: (v, c) => v < c,
    suivi: (v, c) => Number.isFinite(v) ? 'tour en ' + secondes(v) + ' (visé ' + secondes(c) + ')' : 'un tour sous ' + secondes(c),
    essai: (v) => 'meilleur tour ' + secondes(v),
  },
];

function secondes(s) { return s.toFixed(Number.isInteger(s) ? 0 : 1).replace('.', ',') + ' s'; }

/** Le numéro du jour, à l'heure de l'appareil : il change à minuit, chez le joueur. */
export function numeroDuJour(date) { return Math.floor(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86400000); }

/** Le défi d'un jour donné : on fait le tour de la liste, sans jamais donner deux jours de suite le même. */
export function defiNumero(jour) { return DEFIS[(((jour * 2) % DEFIS.length) + DEFIS.length) % DEFIS.length]; }

/** « 5 h 12 », « 43 min », « moins d'une minute ». */
export function formatReste(ms) {
  const min = Math.max(0, Math.floor(ms / 60000));
  if (min < 1) return 'moins d\'une minute';
  return min >= 60 ? Math.floor(min / 60) + ' h ' + String(min % 60).padStart(2, '0') : min + ' min';
}

/** Le carnet des défis du joueur, gardé sur l'appareil : le défi du jour, s'il est fait, et la série de jours réussis.
    lire() rend le texte sauvegardé (ou rien), ecrire(texte) le range, maintenant() rend la date du moment. */
export class Defis {
  constructor(lire, ecrire, maintenant = () => new Date()) {
    this.ecrire = ecrire;
    this.maintenant = maintenant;
    let e = null;
    try { e = JSON.parse(lire() || 'null'); } catch (_) { e = null; }
    const entier = (v, max) => Number.isInteger(v) && v >= 0 && v <= max ? v : 0;
    e = e && typeof e === 'object' ? e : {};
    this.jour = entier(e.jour, 1e6);        // le jour du défi en cours
    this.niveau = entier(e.niveau, 3);
    this.fait = e.fait === true;
    this.meilleur = typeof e.meilleur === 'number' && Number.isFinite(e.meilleur) ? e.meilleur : null; // meilleur essai du jour
    this.serie = entier(e.serie, 100000);   // jours réussis d'affilée
    this.dernier = entier(e.dernier, 1e6);  // dernier jour réussi
  }

  ranger() {
    this.ecrire(JSON.stringify({ jour: this.jour, niveau: this.niveau, fait: this.fait, meilleur: this.meilleur, serie: this.serie, dernier: this.dernier }));
  }

  /** Passe au défi d'aujourd'hui s'il a changé. Le niveau se fixe à ce moment-là, d'après les médailles du joueur. */
  ouvrir(medailles = 0) {
    const jour = numeroDuJour(this.maintenant());
    if (jour !== this.jour) {
      this.jour = jour; this.fait = false; this.meilleur = null;
      this.niveau = Math.min(3, Math.max(0, medailles | 0));
      this.ranger();
    }
    return jour;
  }

  /** La série en cours : elle tombe à zéro dès qu'un jour est sauté. */
  serieEnCours() {
    const jour = numeroDuJour(this.maintenant());
    return this.dernier === jour || this.dernier === jour - 1 ? this.serie : 0;
  }

  /** Tout ce qu'il faut pour afficher le défi du jour. */
  duJour(medailles = 0) {
    const jour = this.ouvrir(medailles), d = defiNumero(jour), cible = d.cibles[this.niveau];
    const serie = this.serieEnCours(), avant = this.fait ? serie - 1 : serie; // jours déjà réussis avant aujourd'hui
    const bonus = Math.min(PRIMES.serieMax, Math.max(0, avant) * PRIMES.parJourDeSerie);
    const demain = new Date(this.maintenant()); demain.setHours(24, 0, 0, 0);
    return {
      id: d.id, nom: d.nom, texte: d.texte(cible), cible, fait: this.fait, serie,
      prime: PRIMES.niveaux[this.niveau] + bonus, bonus,
      essai: this.meilleur === null || !Number.isFinite(this.meilleur) ? '' : d.essai(this.meilleur),
      reste: demain - this.maintenant(),
    };
  }

  /** En course : où en est le défi. etat : 'fait' (déjà réussi aujourd'hui), 'bon' (condition remplie),
      'cours' (pas encore), 'rate' (plus possible dans cette course). */
  suivre(course, medailles = 0) {
    const d = defiNumero(this.ouvrir(medailles)), cible = d.cibles[this.niveau], v = d.valeur(course);
    if (this.fait) return { texte: 'Défi du jour ✓', etat: 'fait' };
    const ok = d.reussi(v, cible);
    // Un défi « à la fin » (les chocs) n'est gagné qu'à l'arrivée ; d'ici là il est seulement tenu, ou perdu.
    return { texte: d.suivi(v, cible), etat: d.aLaFin ? (ok ? 'cours' : 'rate') : (ok ? 'bon' : 'cours') };
  }

  /** À l'arrivée d'une course finie. Rend { reussi, prime, serie, texte } ; ne paie qu'une fois par jour (prime 0 ensuite). */
  finir(course, medailles = 0) {
    const jour = this.ouvrir(medailles), d = defiNumero(jour), cible = d.cibles[this.niveau], v = d.valeur(course);
    const mieux = this.meilleur === null || (d.moinsCestMieux ? v < this.meilleur : v > this.meilleur);
    if (mieux && Number.isFinite(v)) this.meilleur = v;
    if (this.fait) { this.ranger(); return { reussi: true, deja: true, prime: 0, serie: this.serieEnCours(), texte: 'Défi du jour déjà réussi' }; }
    if (!d.reussi(v, cible)) { this.ranger(); return { reussi: false, prime: 0, serie: this.serieEnCours(), texte: 'Défi : ' + d.suivi(v, cible) }; }
    const avant = this.serieEnCours();
    const prime = PRIMES.niveaux[this.niveau] + Math.min(PRIMES.serieMax, avant * PRIMES.parJourDeSerie);
    this.fait = true; this.serie = avant + 1; this.dernier = jour;
    this.ranger();
    return { reussi: true, prime, serie: this.serie, texte: 'Défi du jour réussi !' + (this.serie > 1 ? ' Série de ' + this.serie + ' jours.' : '') };
  }
}
