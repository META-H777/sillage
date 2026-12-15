// SILLAGE - les rivaux : quatre jeunes dauphins du récif à battre en duel, l'un après l'autre. Aucun affichage ici.
// Leur course est enregistrée d'avance (modeles/rivaux.json, fabriqué par essais/fabriquer_rivaux.mjs) : c'est le pilote
// automatique qui nage à l'allure du rival (« allure », en m/s : au-dessus, il cesse de battre, et sa poussée est bridée
// pour qu'il ne la dépasse pas sans battre), puis ajusté de quelques
// pour cent pour tomber pile sur son temps (« vise », en secondes).
// Les robes suivent le même format que celles du Garage (voir js/garage.js) et ne s'y vendent pas.

export const RIVAUX = [
  { id: 'pim', nom: 'Pim', vise: 93, allure: 7.5, prime: 60, devise: 'Le petit dernier. Il s\'arrête pour regarder les poissons.',
    robe: { dos: [1.0, 0.62, 0.78], dosFonce: [0.86, 0.40, 0.62], ventre: [1.0, 0.95, 0.96], flamme: [1.0, 0.90, 0.70], iris: [0.42, 0.74, 0.30], irisFonce: [0.12, 0.38, 0.14], lueur: 0, motif: 0, brillance: 0 } },
  { id: 'maia', nom: 'Maïa', vise: 75, allure: 9.6, prime: 100, devise: 'Régulière comme la marée. Elle ne lâche jamais son rythme longtemps.',
    robe: { dos: [0.62, 0.44, 0.86], dosFonce: [0.42, 0.26, 0.70], ventre: [0.96, 0.92, 1.0], flamme: [0.98, 0.78, 1.0], iris: [0.98, 0.62, 0.24], irisFonce: [0.56, 0.24, 0.06], lueur: 0, motif: 0, brillance: 0.1 } },
  { id: 'kai', nom: 'Kaï', vise: 65, allure: 11.3, prime: 150, devise: 'Le fonceur du lagon. Il coupe les virages au plus court.',
    robe: { dos: [0.10, 0.56, 0.95], dosFonce: [0.04, 0.32, 0.74], ventre: [0.90, 0.98, 1.0], flamme: [1.0, 0.88, 0.30], iris: [0.96, 0.80, 0.20], irisFonce: [0.55, 0.36, 0.04], lueur: 0.25, motif: 2, brillance: 0.2 } },
  { id: 'orage', nom: 'Orage', vise: 54.5, allure: 99, prime: 250, devise: 'La légende du récif. Personne ne l\'a vue manquer un battement.',
    robe: { dos: [0.30, 0.33, 0.42], dosFonce: [0.14, 0.16, 0.24], ventre: [0.80, 0.84, 0.92], flamme: [1.0, 0.92, 0.36], iris: [1.0, 0.86, 0.22], irisFonce: [0.60, 0.36, 0.04], lueur: 0.9, motif: 1, brillance: 0.35 } },
];

export function rival(id) { return RIVAUX.find((r) => r.id === id) || null; }

/** « de 2,31 s », « de 0,08 s ». */
export function formatAvance(s) { return 'de ' + Math.abs(s).toFixed(2).replace('.', ',') + ' s'; }

/** Le tableau de chasse du joueur, gardé sur l'appareil. lire() rend le texte sauvegardé (ou rien), ecrire(texte) le range. */
export class Rivaux {
  constructor(lire, ecrire) {
    this.ecrire = ecrire;
    let e = null;
    try { e = JSON.parse(lire() || 'null'); } catch (_) { e = null; }
    const liste = e && Array.isArray(e.battus) ? e.battus : [];
    // On ne garde que de vrais rivaux, et seulement ceux dont tous les précédents sont battus : l'échelle ne se saute pas.
    this.battus = [];
    for (const r of RIVAUX) { if (liste.includes(r.id)) this.battus.push(r.id); else break; }
  }

  ranger() { this.ecrire(JSON.stringify({ battus: this.battus })); }
  battu(id) { return this.battus.includes(id); }
  /** Un rival s'ouvre quand tous ceux d'avant sont battus. */
  ouvert(id) { const k = RIVAUX.findIndex((r) => r.id === id); return k >= 0 && k <= this.battus.length; }
  /** Le prochain à battre ; le dernier de la liste quand ils le sont tous. */
  prochain() { return RIVAUX[Math.min(this.battus.length, RIVAUX.length - 1)]; }
  tousBattus() { return this.battus.length >= RIVAUX.length; }
  /** Le voisin d'un rival dans la liste, parmi ceux qui sont ouverts (sens : -1 ou +1). Rien au bout de la liste. */
  voisin(id, sens) {
    const k = RIVAUX.findIndex((r) => r.id === id) + sens;
    return k >= 0 && k < RIVAUX.length && this.ouvert(RIVAUX[k].id) ? RIVAUX[k] : null;
  }

  /** À l'arrivée d'un duel : temps du joueur contre temps du rival.
      Rend { victoire, ecart (négatif : joueur devant), prime (seulement à la première victoire), suivant (le rival qui s'ouvre) }. */
  juger(id, temps, tempsRival) {
    const r = rival(id), ecart = temps - tempsRival;
    if (!r || !this.ouvert(id) || !(temps > 0) || !(tempsRival > 0)) return { victoire: false, ecart: 0, prime: 0, suivant: null };
    if (ecart >= 0) return { victoire: false, ecart, prime: 0, suivant: null };
    if (this.battu(id)) return { victoire: true, ecart, prime: 0, suivant: null };
    this.battus.push(id);
    this.ranger();
    const k = RIVAUX.indexOf(r);
    return { victoire: true, ecart, prime: r.prime, suivant: RIVAUX[k + 1] || null };
  }
}
