// SILLAGE - le Garage : ce que Nao peut porter, ce que ça coûte, et ce que rapporte une course.
// Aucun affichage ici : seulement le catalogue, la bourse de coquillages et les règles. Tout se règle dans ce fichier.
// Les offres du jour et le cadeau quotidien sont dans js/boutique.js : ils s'appuient sur ce catalogue.

/** Coquillages gagnés en course. Les médailles ne paient qu'une fois chacune. */
export const GAINS = { anneau: 1, perle: 2, arrivee: 20, record: 15, medailles: [50, 100, 200] };

/** Les raretés, de la plus courante à la plus rare, et la fourchette de prix des articles qui se vendent.
    Un article « à mériter » (médaille ou palmarès) n'a pas de prix : sa rareté dit seulement ce qu'il vaut. */
export const RARETES = {
  commun: { nom: 'Commun', rang: 0, prix: [150, 300] },
  rare: { nom: 'Rare', rang: 1, prix: [400, 650] },
  epique: { nom: 'Épique', rang: 2, prix: [800, 1200] },
  legendaire: { nom: 'Légendaire', rang: 3, prix: [1500, Infinity] },
};

// Couleurs en valeurs d'écran (0 à 1). « lueur » fait briller la flamme, « brillance » fait luire la peau.
// « motif » (peint par js/rendu.js, « robeNao ») : 0 uni, 1 points lumineux, 2 rayures, 3 taches, 4 écailles,
// 5 dégradé du nez (dos) à la queue (dosFonce), 6 dégradé étoilé, 7 dégradé parcouru d'une onde de lumière.
// Trois façons d'obtenir une robe : « prix » (elle se vend), « medaille » (médailles de la course du récif),
// « palmares » (nombre de médailles de l'Odyssée : dans la mer « mer », ou toutes mers confondues sans « mer »).
// L'ordre est celui de la vitrine. Les identifiants et les prix déjà sortis ne changent plus : les sauvegardes en dépendent.
export const ROBES = [
  { id: 'nao', nom: 'Pervenche', prix: 0, rarete: 'commun', texte: 'La robe de naissance de Nao.',
    dos: [0.36, 0.42, 0.78], dosFonce: [0.25, 0.30, 0.66], ventre: [0.84, 0.86, 0.97], flamme: [0.66, 0.86, 1.0], iris: [0.10, 0.62, 0.92], irisFonce: [0.03, 0.22, 0.55], lueur: 0, motif: 0, brillance: 0 },
  { id: 'corail', nom: 'Corail', prix: 150, rarete: 'commun', texte: 'Rose comme le récif au couchant.',
    dos: [0.96, 0.46, 0.44], dosFonce: [0.80, 0.29, 0.36], ventre: [1.0, 0.93, 0.86], flamme: [1.0, 0.80, 0.56], iris: [0.16, 0.74, 0.64], irisFonce: [0.04, 0.34, 0.36], lueur: 0, motif: 0, brillance: 0 },
  { id: 'mandarine', nom: 'Mandarine', prix: 220, rarete: 'commun', texte: 'Orange vif : on le voit venir de loin.',
    dos: [1.0, 0.50, 0.14], dosFonce: [0.86, 0.32, 0.08], ventre: [1.0, 0.96, 0.86], flamme: [1.0, 0.90, 0.66], iris: [0.20, 0.66, 0.92], irisFonce: [0.05, 0.26, 0.54], lueur: 0, motif: 0, brillance: 0 },
  { id: 'galet', nom: 'Galet', prix: 250, rarete: 'commun', texte: 'Gris galet, tacheté comme un petit phoque.',
    dos: [0.63, 0.69, 0.75], dosFonce: [0.34, 0.40, 0.49], ventre: [0.94, 0.95, 0.93], flamme: [0.85, 0.91, 0.95], iris: [0.40, 0.33, 0.26], irisFonce: [0.12, 0.09, 0.07], lueur: 0, motif: 3, brillance: 0.1 },
  { id: 'menthe', nom: 'Menthe tigrée', prix: 300, rarete: 'commun', texte: 'Des rayures d\'eau claire sur le dos.',
    dos: [0.18, 0.74, 0.70], dosFonce: [0.06, 0.46, 0.52], ventre: [0.90, 1.0, 0.95], flamme: [0.86, 1.0, 0.58], iris: [0.98, 0.68, 0.16], irisFonce: [0.60, 0.28, 0.05], lueur: 0, motif: 2, brillance: 0 },
  { id: 'orque', nom: 'Orque', prix: 450, rarete: 'rare', texte: 'Noir et blanc, comme la grande cousine.',
    dos: [0.09, 0.10, 0.16], dosFonce: [0.04, 0.05, 0.09], ventre: [0.97, 0.97, 0.99], flamme: [0.95, 0.96, 0.99], iris: [0.10, 0.62, 0.92], irisFonce: [0.03, 0.22, 0.55], lueur: 0, motif: 0, brillance: 0.25 },
  { id: 'koi', nom: 'Koï', prix: 520, rarete: 'rare', texte: 'Nacre blanche et taches rouges, comme la carpe des bassins.',
    dos: [0.98, 0.96, 0.92], dosFonce: [0.93, 0.30, 0.16], ventre: [1.0, 0.99, 0.96], flamme: [1.0, 0.84, 0.38], iris: [0.26, 0.21, 0.17], irisFonce: [0.06, 0.05, 0.05], lueur: 0, motif: 3, brillance: 0.35 },
  { id: 'abysse', nom: 'Abysse', prix: 600, rarete: 'rare', texte: 'Elle s\'allume dans le noir des grands fonds.',
    dos: [0.08, 0.11, 0.34], dosFonce: [0.04, 0.05, 0.22], ventre: [0.26, 0.33, 0.62], flamme: [0.30, 1.0, 0.92], iris: [0.30, 1.0, 0.90], irisFonce: [0.02, 0.36, 0.50], lueur: 1.1, motif: 1, brillance: 0.1 },
  { id: 'sirene', nom: 'Sirène', prix: 900, rarete: 'epique', texte: 'Des écailles turquoise et violettes, ourlées de rose.',
    dos: [0.16, 0.78, 0.74], dosFonce: [0.42, 0.26, 0.74], ventre: [0.98, 0.90, 0.96], flamme: [1.0, 0.62, 0.86], iris: [0.74, 0.40, 0.95], irisFonce: [0.30, 0.10, 0.50], lueur: 0.25, motif: 4, brillance: 0.5 },
  { id: 'aurore', nom: 'Aurore', prix: 1100, rarete: 'epique', texte: 'Du vert au violet, comme le ciel au-dessus des glaces.',
    dos: [0.30, 0.95, 0.62], dosFonce: [0.50, 0.28, 0.92], ventre: [0.90, 1.0, 0.96], flamme: [0.62, 1.0, 0.90], iris: [0.40, 1.0, 0.70], irisFonce: [0.08, 0.40, 0.36], lueur: 0.5, motif: 5, brillance: 0.3 },
  { id: 'soleil', nom: 'Soleil d\'or', prix: 0, medaille: 3, rarete: 'epique', texte: 'Réservée à qui décroche la médaille d\'or.',
    dos: [1.0, 0.72, 0.20], dosFonce: [0.86, 0.47, 0.10], ventre: [1.0, 0.96, 0.80], flamme: [1.0, 0.98, 0.78], iris: [0.12, 0.78, 0.82], irisFonce: [0.03, 0.34, 0.46], lueur: 0.3, motif: 0, brillance: 0.6 },
  { id: 'lanterne', nom: 'Lanterne', prix: 0, palmares: 6, mer: 'lanternes', rarete: 'epique', texte: 'Elle s\'allume pour qui gagne 6 médailles dans la Baie des Lanternes.',
    dos: [0.20, 0.10, 0.34], dosFonce: [0.10, 0.05, 0.20], ventre: [0.46, 0.26, 0.52], flamme: [1.0, 0.74, 0.26], iris: [1.0, 0.76, 0.28], irisFonce: [0.60, 0.26, 0.06], lueur: 1.2, motif: 1, brillance: 0.15 },
  { id: 'givre', nom: 'Givre', prix: 0, palmares: 6, mer: 'glaces', rarete: 'epique', texte: 'Elle se couvre de glace pour qui gagne 6 médailles dans la Passe des Glaces.',
    dos: [0.82, 0.94, 1.0], dosFonce: [0.46, 0.70, 0.96], ventre: [1.0, 1.0, 1.0], flamme: [0.70, 0.96, 1.0], iris: [0.36, 0.80, 1.0], irisFonce: [0.08, 0.30, 0.62], lueur: 0.35, motif: 4, brillance: 0.8 },
  { id: 'feuillage', nom: 'Feuillage', prix: 0, palmares: 6, mer: 'emeraude', rarete: 'epique', texte: 'Des écailles posées comme des feuilles, pour qui gagne 6 médailles dans la Forêt d\'Émeraude.',
    dos: [0.13, 0.66, 0.36], dosFonce: [0.02, 0.30, 0.22], ventre: [1.0, 0.96, 0.76], flamme: [1.0, 0.84, 0.24], iris: [1.0, 0.70, 0.16], irisFonce: [0.52, 0.24, 0.03], lueur: 0.35, motif: 4, brillance: 0.5 },
  { id: 'colosse', nom: 'Colosse', prix: 0, palmares: 6, mer: 'cite', rarete: 'epique', texte: 'Bronze et vert-de-gris, comme une statue tirée de l\'eau, pour qui gagne 6 médailles dans la Cité Engloutie.',
    dos: [0.84, 0.46, 0.16], dosFonce: [0.20, 0.58, 0.50], ventre: [1.0, 0.86, 0.58], flamme: [0.44, 0.94, 0.80], iris: [0.16, 0.42, 1.0], irisFonce: [0.03, 0.10, 0.46], lueur: 0.1, motif: 3, brillance: 1 },
  { id: 'nebuleuse', nom: 'Nébuleuse', prix: 1800, rarete: 'legendaire', texte: 'Un morceau de ciel de nuit, étoiles comprises.',
    dos: [0.16, 0.10, 0.46], dosFonce: [0.62, 0.14, 0.62], ventre: [0.30, 0.22, 0.62], flamme: [0.74, 0.90, 1.0], iris: [0.80, 0.70, 1.0], irisFonce: [0.26, 0.12, 0.56], lueur: 1.0, motif: 6, brillance: 0.3 },
  { id: 'odyssee', nom: 'Odyssée', prix: 0, palmares: 24, rarete: 'legendaire', texte: 'La robe des grands voyageurs : 24 médailles, toutes mers confondues.',
    dos: [1.0, 0.62, 0.20], dosFonce: [0.22, 0.14, 0.56], ventre: [1.0, 0.96, 0.86], flamme: [1.0, 0.90, 0.55], iris: [1.0, 0.80, 0.30], irisFonce: [0.55, 0.30, 0.05], lueur: 0.9, motif: 7, brillance: 0.7 },
];

// « genre » est la sorte de particule dessinée par le jeu (js/rendu.js, la réserve de particules) :
// 0 bulle, 2 luciole, 3 étoile, 4 pétale, 5 flocon, 6 arc-en-ciel, 7 comète. (1 est la goutte d'eau des gerbes.)
export const SILLAGES = [
  { id: 'bulles', nom: 'Bulles', prix: 0, rarete: 'commun', genre: 0, texte: 'Deux filets de bulles, depuis toujours.' },
  { id: 'lucioles', nom: 'Lucioles', prix: 200, rarete: 'commun', genre: 2, texte: 'Des lueurs dorées qui flottent derrière Nao.' },
  { id: 'petales', nom: 'Pétales', prix: 260, rarete: 'commun', genre: 4, texte: 'Des pétales d\'anémone qui tournoient dans le courant.' },
  { id: 'etoiles', nom: 'Poussière d\'étoiles', prix: 400, rarete: 'rare', genre: 3, texte: 'Des étincelles roses et bleues qui restent suspendues.' },
  { id: 'flocons', nom: 'Flocons', prix: 550, rarete: 'rare', genre: 5, texte: 'Une neige légère, venue de la Passe des Glaces.' },
  { id: 'arcenciel', nom: 'Arc-en-ciel', prix: 950, rarete: 'epique', genre: 6, texte: 'Deux rubans de toutes les couleurs.' },
  { id: 'comete', nom: 'Comète', prix: 1600, rarete: 'legendaire', genre: 7, texte: 'Une traîne d\'or qui file et s\'efface.' },
];

const RAYONS = { robe: ROBES, sillage: SILLAGES };
export const trouver = (rayon, id) => RAYONS[rayon].find((a) => a.id === id) || RAYONS[rayon][0];

/** Ce qu'une course finie rapporte. Renvoie le total et le détail, ligne par ligne. */
export function gainsCourse({ anneaux, perles = 0, nouveauRecord, medaillesAvant, medaillesApres }) {
  const lignes = [['Anneaux', anneaux * GAINS.anneau], ['Perles', perles * GAINS.perle], ['Arrivée', GAINS.arrivee]];
  if (nouveauRecord) lignes.push(['Record', GAINS.record]);
  for (let i = medaillesAvant; i < medaillesApres; i++) lignes.push([['Bronze', 'Argent', 'Or'][i], GAINS.medailles[i]]);
  return { total: lignes.reduce((s, l) => s + l[1], 0), lignes: lignes.filter((l) => l[1] > 0) };
}

/** La bourse et l'armoire du joueur, gardées sur l'appareil.
    lire() rend le texte sauvegardé (ou rien), ecrire(texte) le range.
    medailles : celles de la course du récif (0 à 3). palmares : les médailles de l'Odyssée, { total, recif, lanternes, glaces, emeraude… } ;
    on peut le donner ici ou le poser plus tard (garage.palmares = …), le jeu le tient à jour. */
export class Garage {
  constructor(lire, ecrire, medailles = 0, palmares = null) {
    this.ecrire = ecrire;
    this.medailles = medailles; // tenu à jour par le jeu : certaines robes se méritent
    this._palmares = palmares && typeof palmares === 'object' ? palmares : { total: 0 };
    let e = null;
    try { e = JSON.parse(lire() || 'null'); } catch (_) { e = null; }
    const neuf = !e || typeof e !== 'object';
    if (neuf) e = {};
    // Un joueur qui avait déjà des médailles avant l'arrivée des coquillages reçoit leur prime.
    this.coquillages = neuf ? GAINS.medailles.slice(0, medailles).reduce((s, v) => s + v, 0) : Math.max(0, Math.floor(e.coquillages) || 0);
    this.achats = { robe: ids(e.robes, ROBES), sillage: ids(e.sillages, SILLAGES) };
    this.porte = { robe: 'nao', sillage: 'bulles' };
    // Une tenue du palmarès portée à la dernière visite : on la garde en tête tant que le palmarès n'est pas connu.
    this.voeu = {};
    for (const rayon of ['robe', 'sillage']) {
      const a = trouver(rayon, e[rayon]);
      if (this.possede(rayon, a)) this.porte[rayon] = a.id;
      else if (a.palmares) this.voeu[rayon] = a.id;
    }
    if (neuf && this.coquillages > 0) this.ranger();
  }

  /** Le format de la sauvegarde n'a pas changé depuis le premier Garage : bourse, achats, tenue portée. */
  ranger() {
    this.ecrire(JSON.stringify({ coquillages: this.coquillages, robes: this.achats.robe, sillages: this.achats.sillage, robe: this.voeu.robe || this.porte.robe, sillage: this.voeu.sillage || this.porte.sillage }));
  }

  get palmares() { return this._palmares; }
  /** Le jeu pose ici les médailles de l'Odyssée. Une tenue méritée, portée à la dernière visite, revient aussitôt. */
  set palmares(p) {
    this._palmares = p && typeof p === 'object' ? p : { total: 0 };
    for (const rayon of Object.keys(this.voeu)) {
      const a = trouver(rayon, this.voeu[rayon]);
      if (this.possede(rayon, a)) { this.porte[rayon] = a.id; delete this.voeu[rayon]; }
    }
  }

  /** aMeriter : ne se vend pas, se gagne (médaille d'or du récif, ou médailles de l'Odyssée). */
  aMeriter(a) { return !!(a.medaille || a.palmares); }
  /** Pour un article à mériter : le nombre de médailles que le joueur a déjà, là où l'article les compte. */
  avancement(a) {
    if (a.medaille) return this.medailles;
    const n = Number(this._palmares[a.mer || 'total']);
    return Number.isFinite(n) ? Math.max(0, Math.floor(n)) : 0;
  }
  /** Pour un article à mériter : le nombre de médailles qu'il manque encore (0 : il est gagné). */
  manque(a) { return Math.max(0, (a.medaille || a.palmares || 0) - this.avancement(a)); }

  possede(rayon, a) {
    if (this.aMeriter(a)) return this.manque(a) === 0;
    return a.prix === 0 || this.achats[rayon].includes(a.id);
  }
  /** vendu : s'achète avec des coquillages (les articles à mériter ne se vendent pas). */
  vendu(a) { return !this.aMeriter(a) && a.prix > 0; }
  /** prix : le prix du catalogue, ou un prix remisé (les offres du jour de la Boutique). */
  peutAcheter(rayon, a, prix = a.prix) {
    return this.vendu(a) && !this.possede(rayon, a) && Number.isFinite(prix) && prix >= 0 && this.coquillages >= Math.round(prix);
  }

  gagner(n) { this.coquillages += Math.max(0, Math.round(n)); this.ranger(); }

  acheter(rayon, a, prix = a.prix) {
    if (!this.peutAcheter(rayon, a, prix)) return false;
    this.coquillages -= Math.round(prix);
    this.achats[rayon].push(a.id);
    this.porte[rayon] = a.id; // on enfile tout de suite ce qu'on vient d'acheter
    delete this.voeu[rayon];
    this.ranger();
    return true;
  }

  equiper(rayon, a) {
    if (!this.possede(rayon, a)) return false;
    this.porte[rayon] = a.id;
    delete this.voeu[rayon];
    this.ranger();
    return true;
  }

  get robe() { return trouver('robe', this.porte.robe); }
  get sillage() { return trouver('sillage', this.porte.sillage); }

  /** L'article le moins cher que le joueur peut s'offrir tout de suite, s'il y en a un.
      prixDe(rayon, article) donne le prix du jour (offres de la Boutique) ; sans lui, c'est celui du catalogue. */
  aPortee(prixDe = (rayon, a) => a.prix) {
    let mieux = null, prixMieux = Infinity;
    for (const rayon of ['robe', 'sillage']) for (const a of RAYONS[rayon]) {
      const prix = prixDe(rayon, a);
      if (this.peutAcheter(rayon, a, prix) && prix < prixMieux) { mieux = { rayon, article: a }; prixMieux = prix; }
    }
    return mieux;
  }

  /** Tout ce qui se vend et que le joueur n'a pas encore : [{ rayon, article }], dans l'ordre de la vitrine. */
  resteAVendre() {
    const reste = [];
    for (const rayon of ['robe', 'sillage']) for (const a of RAYONS[rayon]) if (this.vendu(a) && !this.possede(rayon, a)) reste.push({ rayon, article: a });
    return reste;
  }
}

function ids(liste, catalogue) {
  return Array.isArray(liste) ? [...new Set(liste.filter((id) => catalogue.some((a) => a.id === id && a.prix > 0 && !a.medaille && !a.palmares)))] : [];
}
