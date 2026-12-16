// SILLAGE - les circuits des mers, décrits par leur tracé. Le format est expliqué dans js/recif.js (« tracés libres »).
// Repère : +x vers l'ouest, +z vers le nord, y vers le haut (0 = la surface). Le tour part de l'ouest, cap au nord.
// Règle de dessin : aucun virage sous 18 m de rayon (Nao n'a pas de frein), rien de solide à moins de 3 m de la ligne idéale.
// Toucher à un tracé, c'est refaire courir ses rivaux (node essais/fabriquer_rivaux.mjs) et recaler ses médailles.

/** Baie des Lanternes : un atoll de nuit. Au nord, un jardin peu profond et sa chicane ; au sud, la Fosse, où la ligne plonge à 13 m. */
const LANTERNES = {
  id: 'lanternes', tours: 2, graine: 1,
  fond: -11, plat: 5, mur: 12.5, crete: 0.7, creteVar: 0.6, lagune: -2.6, large: -17,
  trace: [
    [60, -2, -6.5], [56, 18, -6.0], [40, 31, -5.6, -10], [20, 36, -5.5, -9.6], [0, 32, -6.0, -10],
    [-20, 25, -6.5, -10.5], [-42, 24, -6.5], [-60, 8, -7.0], [-60, -14, -8.2, -13],
    [-44, -30, -10.5, -16.5, 1.1], [-18, -36, -13.0, -20, 1.15], [12, -35, -13.0, -20, 1.15], [40, -29, -10.2, -16.5, 1.1], [56, -18, -7.6, -12.5],
  ],
  arches: [
    { nom: 'Porte des Lanternes', u: 0.075, y: -1.0, portee: 13.6, tube: 1.6, haut: [0.34, 0.42, 0.62] },
    { nom: 'Arche du Jardin', u: 0.295, y: -10.4, portee: 10.6, tube: 1.25, haut: [0.30, 0.52, 0.60] },
    { nom: 'Porte de la Fosse', u: 0.615, y: -3.0, portee: 14.6, tube: 1.7, haut: [0.36, 0.34, 0.62] },
    { nom: 'Côte de la Fosse A', u: 0.735, y: -17.5, portee: 9.4, tube: 1.15, haut: [0.24, 0.46, 0.62] },
    { nom: 'Côte de la Fosse B', u: 0.800, y: -17.5, portee: 9.4, tube: 1.15, haut: [0.24, 0.46, 0.62] },
  ],
  veines: [
    { nom: 'Corde du départ', u: 0.045, long: 28, lat: [-3.2, -4.0, -3.9, -3.2, -3.0], y: [-7.8, -8.6, -8.9, -8.4, -8.0] },
    { nom: 'Veine du jardin', u: 0.335, long: 30, lat: [3.0, 3.8, 2.2, -1.5, -3.2], y: [-7.6, -8.2, -8.4, -8.2, -8.0] },
    { nom: 'Courant de la Fosse', u: 0.690, long: 62, lat: [-1.0, -1.8, -2.2, -2.0, -1.4, -0.6], y: [-15.0, -16.6, -17.2, -17.2, -16.4, -14.6], force: 9 },
    { nom: 'Dernière corde', u: 0.925, long: 21, lat: [-3.0, -3.9, -3.8, -3.2], y: [-8.6, -9.2, -9.0, -8.6] },
  ],
  perles: [
    { nom: 'au bout de la corde du départ', veine: [0, 1] },
    { nom: 'au-dessus du jardin', u: 0.165, lat: 3.6, y: -3.6 },
    { nom: 'au ras des lanternes', u: 0.235, lat: -3.8, y: -8.6 },
    { nom: 'au bout de la veine du jardin', veine: [1, 1] },
    { nom: 'en plein saut', u: 0.500, lat: 0, y: 1.9 },
    { nom: 'à la corde de l\'épingle', u: 0.565, lat: -4.0, y: -8.4 },
    { nom: 'dans la Fosse, à l\'entrée', veine: [2, 0.30] },
    { nom: 'dans la Fosse, au plus profond', veine: [2, 0.62] },
    { nom: 'dans la Fosse, à la sortie', veine: [2, 1] },
    { nom: 'au bout de la dernière corde', veine: [3, 1] },
  ],
};

/** Passe des Glaces : un chenal d'eau libre entre deux banquises. Au nord, le Goulet et ses arceaux de givre ;
    au sud, le Bassin, large, planté de piliers de glace. */
const GLACES = {
  id: 'glaces', tours: 3, graine: 2,
  fond: -10.8, plat: 5, mur: 12.5, crete: 2.3, creteVar: 0.5, rugosite: 0.7, large: -16,
  trace: [
    [56, -6, -6.2], [50, 18, -5.8], [28, 33, -6.4, -10.8, 0.9], [-4, 32, -7.4, -11.2, 0.74], [-36, 26, -6.6, -10.8, 0.86],
    [-57, 8, -5.8], [-58, -16, -6.0], [-40, -31, -6.4, -11.5, 1.35], [-8, -33, -6.8, -12, 1.6], [24, -33, -6.6, -12, 1.6], [48, -25, -6.2, -11.2, 1.2],
  ],
  arches: [
    { nom: 'Arceau de givre A', u: 0.235, y: -11.2, portee: 8.6, tube: 1.05, haut: [0.62, 0.84, 0.96] },
    { nom: 'Arceau de givre B', u: 0.270, y: -11.2, portee: 8.8, tube: 1.1, haut: [0.66, 0.86, 0.98] },
    { nom: 'Arceau de givre C', u: 0.305, y: -11.2, portee: 8.6, tube: 1.05, haut: [0.62, 0.84, 0.96] },
    { nom: 'Porte de l\'Aurore', u: 0.555, y: -1.0, portee: 14.0, tube: 1.6, haut: [0.70, 0.90, 1.0] },
  ],
  colonnes: [
    { u: 0.662, lat: -4.6, rayon: 1.7, sommet: 1.6 },
    { u: 0.705, lat: 4.8, rayon: 1.9, sommet: 2.4 },
    { u: 0.748, lat: -4.8, rayon: 1.6, sommet: -1.2 },
    { u: 0.791, lat: 4.6, rayon: 1.8, sommet: 1.9 },
    { u: 0.834, lat: -4.8, rayon: 1.8, sommet: 2.8 },
    { u: 0.876, lat: 5.0, rayon: 1.6, sommet: -0.8 },
  ],
  veines: [
    { nom: 'Corde du départ', u: 0.050, long: 27, lat: [-3.2, -4.0, -3.9, -3.2, -3.0], y: [-7.8, -8.6, -8.9, -8.4, -8.0] },
    { nom: 'Veine du Goulet', u: 0.215, long: 34, lat: [0.6, 0.2, -0.2, 0.2, 0.4], y: [-8.6, -9.0, -9.2, -9.0, -8.6] },
    { nom: 'Slalom des piliers', u: 0.640, long: 66, lat: [0.4, 1.3, -1.3, 1.3, -1.3, 1.2, -0.4], y: [-8.2, -8.6, -8.8, -8.6, -8.8, -8.6, -8.2] },
    { nom: 'Dernière corde', u: 0.925, long: 20, lat: [-3.0, -3.9, -3.8, -3.2], y: [-8.4, -9.0, -8.9, -8.5] },
  ],
  perles: [
    { nom: 'au bout de la corde du départ', veine: [0, 1] },
    { nom: 'en plein saut, avant le Goulet', u: 0.150, lat: 0, y: 1.9 },
    { nom: 'sous les arceaux', veine: [1, 0.55] },
    { nom: 'au bout de la veine du Goulet', veine: [1, 1] },
    { nom: 'à la corde du grand virage', u: 0.470, lat: -4.0, y: -8.2 },
    { nom: 'sous la Porte de l\'Aurore', u: 0.555, lat: 3.0, y: -4.0 },
    { nom: 'entre les deux premiers piliers', veine: [2, 0.2] },
    { nom: 'au milieu du slalom', veine: [2, 0.6] },
    { nom: 'à la sortie du slalom', veine: [2, 1] },
    { nom: 'au bout de la dernière corde', veine: [3, 1] },
  ],
};

export const CIRCUITS = { lanternes: LANTERNES, glaces: GLACES };
/** Le circuit d'une mer : rien pour le récif, dont le tracé est celui d'origine. */
export const circuitDe = (id) => CIRCUITS[id] || null;
