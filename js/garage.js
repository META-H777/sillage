// SILLAGE - le Garage : ce que Nao peut porter, ce que ça coûte, et ce que rapporte une course.
// Aucun affichage ici : seulement le catalogue, la bourse de coquillages et les règles. Tout se règle dans ce fichier.

/** Coquillages gagnés en course. Les médailles ne paient qu'une fois chacune. */
export const GAINS = { anneau: 1, perle: 2, arrivee: 20, record: 15, medailles: [50, 100, 200] };

// Couleurs en valeurs d'écran (0 à 1). « lueur » fait briller la flamme, « motif » : 0 uni, 1 points lumineux, 2 rayures.
export const ROBES = [
  { id: 'nao', nom: 'Pervenche', prix: 0, texte: 'La robe de naissance de Nao.',
    dos: [0.36, 0.42, 0.78], dosFonce: [0.25, 0.30, 0.66], ventre: [0.84, 0.86, 0.97], flamme: [0.66, 0.86, 1.0], iris: [0.10, 0.62, 0.92], irisFonce: [0.03, 0.22, 0.55], lueur: 0, motif: 0, brillance: 0 },
  { id: 'corail', nom: 'Corail', prix: 150, texte: 'Rose comme le récif au couchant.',
    dos: [0.96, 0.46, 0.44], dosFonce: [0.80, 0.29, 0.36], ventre: [1.0, 0.93, 0.86], flamme: [1.0, 0.80, 0.56], iris: [0.16, 0.74, 0.64], irisFonce: [0.04, 0.34, 0.36], lueur: 0, motif: 0, brillance: 0 },
  { id: 'menthe', nom: 'Menthe tigrée', prix: 300, texte: 'Des rayures d\'eau claire sur le dos.',
    dos: [0.18, 0.74, 0.70], dosFonce: [0.06, 0.46, 0.52], ventre: [0.90, 1.0, 0.95], flamme: [0.86, 1.0, 0.58], iris: [0.98, 0.68, 0.16], irisFonce: [0.60, 0.28, 0.05], lueur: 0, motif: 2, brillance: 0 },
  { id: 'orque', nom: 'Orque', prix: 450, texte: 'Noir et blanc, comme la grande cousine.',
    dos: [0.09, 0.10, 0.16], dosFonce: [0.04, 0.05, 0.09], ventre: [0.97, 0.97, 0.99], flamme: [0.95, 0.96, 0.99], iris: [0.10, 0.62, 0.92], irisFonce: [0.03, 0.22, 0.55], lueur: 0, motif: 0, brillance: 0.25 },
  { id: 'abysse', nom: 'Abysse', prix: 600, texte: 'Elle s\'allume dans le noir des grands fonds.',
    dos: [0.08, 0.11, 0.34], dosFonce: [0.04, 0.05, 0.22], ventre: [0.26, 0.33, 0.62], flamme: [0.30, 1.0, 0.92], iris: [0.30, 1.0, 0.90], irisFonce: [0.02, 0.36, 0.50], lueur: 1.1, motif: 1, brillance: 0.1 },
  { id: 'soleil', nom: 'Soleil d\'or', prix: 0, medaille: 3, texte: 'Réservée à qui décroche la médaille d\'or.',
    dos: [1.0, 0.72, 0.20], dosFonce: [0.86, 0.47, 0.10], ventre: [1.0, 0.96, 0.80], flamme: [1.0, 0.98, 0.78], iris: [0.12, 0.78, 0.82], irisFonce: [0.03, 0.34, 0.46], lueur: 0.3, motif: 0, brillance: 0.6 },
];

// « genre » est la sorte de particule dessinée par le jeu : 0 bulle, 2 luciole, 3 étoile.
export const SILLAGES = [
  { id: 'bulles', nom: 'Bulles', prix: 0, genre: 0, texte: 'Deux filets de bulles, depuis toujours.' },
  { id: 'lucioles', nom: 'Lucioles', prix: 200, genre: 2, texte: 'Des lueurs dorées qui flottent derrière Nao.' },
  { id: 'etoiles', nom: 'Poussière d\'étoiles', prix: 400, genre: 3, texte: 'Des étincelles roses et bleues qui restent suspendues.' },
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
    lire() rend le texte sauvegardé (ou rien), ecrire(texte) le range. */
export class Garage {
  constructor(lire, ecrire, medailles = 0) {
    this.ecrire = ecrire;
    this.medailles = medailles; // tenu à jour par le jeu : certaines robes se méritent
    let e = null;
    try { e = JSON.parse(lire() || 'null'); } catch (_) { e = null; }
    const neuf = !e || typeof e !== 'object';
    if (neuf) e = {};
    // Un joueur qui avait déjà des médailles avant l'arrivée des coquillages reçoit leur prime.
    this.coquillages = neuf ? GAINS.medailles.slice(0, medailles).reduce((s, v) => s + v, 0) : Math.max(0, Math.floor(e.coquillages) || 0);
    this.achats = { robe: ids(e.robes, ROBES), sillage: ids(e.sillages, SILLAGES) };
    this.porte = { robe: 'nao', sillage: 'bulles' };
    for (const rayon of ['robe', 'sillage']) {
      const a = trouver(rayon, e[rayon]);
      if (this.possede(rayon, a)) this.porte[rayon] = a.id;
    }
    if (neuf && this.coquillages > 0) this.ranger();
  }

  ranger() {
    this.ecrire(JSON.stringify({ coquillages: this.coquillages, robes: this.achats.robe, sillages: this.achats.sillage, robe: this.porte.robe, sillage: this.porte.sillage }));
  }

  possede(rayon, a) { return a.medaille ? this.medailles >= a.medaille : a.prix === 0 || this.achats[rayon].includes(a.id); }
  /** vendu : s'achète avec des coquillages (les robes à mériter ne se vendent pas). */
  vendu(a) { return !a.medaille && a.prix > 0; }
  peutAcheter(rayon, a) { return this.vendu(a) && !this.possede(rayon, a) && this.coquillages >= a.prix; }

  gagner(n) { this.coquillages += Math.max(0, Math.round(n)); this.ranger(); }

  acheter(rayon, a) {
    if (!this.peutAcheter(rayon, a)) return false;
    this.coquillages -= a.prix;
    this.achats[rayon].push(a.id);
    this.porte[rayon] = a.id; // on enfile tout de suite ce qu'on vient d'acheter
    this.ranger();
    return true;
  }

  equiper(rayon, a) {
    if (!this.possede(rayon, a)) return false;
    this.porte[rayon] = a.id;
    this.ranger();
    return true;
  }

  get robe() { return trouver('robe', this.porte.robe); }
  get sillage() { return trouver('sillage', this.porte.sillage); }

  /** L'article le moins cher que le joueur peut s'offrir tout de suite, s'il y en a un. */
  aPortee() {
    let mieux = null;
    for (const rayon of ['robe', 'sillage']) for (const a of RAYONS[rayon]) if (this.peutAcheter(rayon, a) && (!mieux || a.prix < mieux.article.prix)) mieux = { rayon, article: a };
    return mieux;
  }
}

function ids(liste, catalogue) {
  return Array.isArray(liste) ? [...new Set(liste.filter((id) => catalogue.some((a) => a.id === id && a.prix > 0 && !a.medaille)))] : [];
}
