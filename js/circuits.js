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

/** Forêt d'Émeraude : une vallée noyée, plantée de varech géant. Au nord, la Futaie : la ligne ondule pour de bon entre cinq troncs,
    un à chaque creux de vague. À l'est, une échappée vers la surface, puis le tunnel des Racines. Au sud, la Clairière et
    l'Ancêtre, un tronc de 6 m de large : la ligne le contourne par le nord, un passage plus court se faufile derrière lui. */
const EMERAUDE = {
  id: 'emeraude', tours: 2, graine: 3,
  fond: -11.5, plat: 5, mur: 12.5, crete: 0.9, creteVar: 0.9, large: -16,
  trace: [
    [76, -9.8, -6.6, -11.5, 1], [76, -0.5, -6.6, -11.6, 1.01], [76, 8.5, -6.7, -11.8, 1.04], [74.2, 17.5, -6.7, -12, 1.07], [69.5, 25.4, -6.8, -12.2, 1.1],
    [62.7, 31.2, -6.8, -12.3, 1.11], [54.1, 34.4, -7.1, -12.9, 1.2], [44.9, 34.5, -7.4, -13.8, 1.33], [36.2, 31.3, -7.6, -14.4, 1.41], [27.9, 27.9, -7.6, -14.4, 1.42],
    [18.7, 27.5, -7.6, -14.4, 1.42], [10, 30.6, -7.6, -14.5, 1.42], [1.8, 34, -7.7, -14.5, 1.42], [-7.4, 34.7, -7.7, -14.6, 1.42], [-16.1, 31.7, -7.7, -14.7, 1.42],
    [-24.4, 28.2, -7.8, -14.7, 1.42], [-33.5, 27.3, -7.8, -14.8, 1.42], [-42.3, 30.1, -7.8, -14.8, 1.42], [-50.8, 33.8, -7.7, -14.7, 1.4], [-59.6, 34.8, -7.1, -14.2, 1.3],
    [-68.4, 32.2, -6.4, -13.6, 1.18], [-75.5, 26.3, -6.1, -13.3, 1.14], [-79.7, 18.4, -5.1, -12.7, 1.05], [-80.6, 9.2, -4.6, -12.4, 1], [-80.6, 0, -5.6, -12.5, 0.96],
    [-79.8, -9, -7.2, -12.6, 0.9], [-75.8, -17.2, -8.2, -12.7, 0.86], [-68.8, -23.2, -8.2, -12.7, 0.86], [-60.3, -26, -8.2, -12.8, 0.87], [-51.2, -27.6, -8.2, -12.8, 0.88],
    [-42, -27.6, -7.9, -13.3, 1.02], [-33.2, -24.7, -7.2, -14.3, 1.3], [-25.7, -19.8, -7, -14.7, 1.4], [-18.2, -14.4, -6.7, -14.8, 1.48], [-10.5, -9.3, -6.2, -15, 1.6],
    [-1.9, -6.7, -5.8, -15.2, 1.69], [7.3, -7.1, -5.9, -15.1, 1.68], [15.8, -10.6, -6.1, -14.8, 1.57], [22.7, -16.4, -6.5, -14.4, 1.45], [29.3, -22.8, -6.6, -14.2, 1.4],
    [36.2, -29.1, -6.7, -13.7, 1.32], [44.4, -33.1, -6.8, -12.9, 1.18], [53.3, -34.1, -6.9, -12.2, 1.09], [62.2, -31.8, -6.9, -12.1, 1.07], [69.6, -26.4, -6.8, -11.9, 1.05],
    [74.4, -18.8, -6.7, -11.6, 1.01],
  ],
  arches: [
    { nom: 'Porte d\'Émeraude', u: 0.040, y: -1.0, portee: 13.6, tube: 1.6, haut: [0.40, 0.60, 0.24] },
    { nom: 'Grande racine A', u: 0.568, y: -12.5, portee: 9.3, tube: 1.1, haut: [0.40, 0.60, 0.24] },
    { nom: 'Grande racine B', u: 0.597, y: -12.6, portee: 9.3, tube: 1.15, haut: [0.44, 0.62, 0.22] },
    { nom: 'Grande racine C', u: 0.626, y: -12.6, portee: 9.4, tube: 1.1, haut: [0.40, 0.60, 0.24] },
  ],
  // genre 0 : les troncs qu'on contourne ; 1 : l'Ancêtre ; 2 : la forêt autour, au pied des parois.
  colonnes: [
    { u: 0.142, lat: -4.8, rayon: 1.7, sommet: 1.0 }, { u: 0.208, lat: 4.8, rayon: 1.8, sommet: 1.4 }, { u: 0.274, lat: -4.8, rayon: 1.7, sommet: 0.8 },
    { u: 0.340, lat: 4.8, rayon: 1.8, sommet: 1.5 }, { u: 0.405, lat: -4.8, rayon: 1.7, sommet: 1.0 },
    { u: 0.770, lat: 6.6, rayon: 3.2, sommet: 3.6, genre: 1 },
    { u: 0.848, lat: 4.9, rayon: 1.6, sommet: 1.2 }, { u: 0.848, lat: -4.9, rayon: 1.6, sommet: 1.0 },
    { u: 0.172, lat: 9.8, rayon: 1.3, sommet: 0.6, genre: 2 }, { u: 0.180, lat: -10.6, rayon: 1.4, sommet: 0.8, genre: 2 }, { u: 0.238, lat: -9.8, rayon: 1.4, sommet: 0.9, genre: 2 },
    { u: 0.246, lat: 10.4, rayon: 1.3, sommet: 0.5, genre: 2 }, { u: 0.304, lat: -10.2, rayon: 1.3, sommet: 0.9, genre: 2 }, { u: 0.311, lat: 9.8, rayon: 1.4, sommet: 0.7, genre: 2 },
    { u: 0.370, lat: -9.8, rayon: 1.4, sommet: 0.6, genre: 2 }, { u: 0.378, lat: 10.2, rayon: 1.3, sommet: 0.8, genre: 2 }, { u: 0.448, lat: 8.8, rayon: 1.3, sommet: 0.7, genre: 2 },
    { u: 0.655, lat: 9.0, rayon: 1.4, sommet: 0.8, genre: 2 }, { u: 0.700, lat: -9.6, rayon: 1.5, sommet: 0.9, genre: 2 }, { u: 0.742, lat: -11.5, rayon: 1.4, sommet: 0.7, genre: 2 },
    { u: 0.800, lat: -11.0, rayon: 1.5, sommet: 1.0, genre: 2 }, { u: 0.885, lat: 9.4, rayon: 1.4, sommet: 0.8, genre: 2 },
    { u: 0.018, lat: 9.2, rayon: 1.2, sommet: 0.7, genre: 2 }, { u: 0.078, lat: -9.8, rayon: 1.3, sommet: 0.6, genre: 2 }, { u: 0.112, lat: 10.2, rayon: 1.4, sommet: 0.9, genre: 2 },
    { u: 0.470, lat: -9.0, rayon: 1.2, sommet: 0.8, genre: 2 }, { u: 0.516, lat: 8.8, rayon: 1.2, sommet: 0.6, genre: 2 }, { u: 0.912, lat: -9.4, rayon: 1.3, sommet: 0.7, genre: 2 },
    { u: 0.956, lat: 9.4, rayon: 1.3, sommet: 0.9, genre: 2 },
  ],
  veines: [
    { nom: 'Corde du départ', u: 0.052, long: 29, lat: [-3.2, -4.0, -3.9, -3.2, -3.0], y: [-7.8, -8.6, -8.9, -8.4, -8.0] },
    { nom: 'Slalom de la Futaie', u: 0.190, long: 72, lat: [0.6, 1.3, 0, -1.3, 0, 1.3, 0.4], y: [-8.6, -9.2, -9.4, -9.2, -9.4, -9.2, -8.6] },
    { nom: 'Passage de l\'Ancêtre', u: 0.705, long: 55, lat: [2.4, 7.5, 12.0, 12.6, 12.0, 7.5, 2.4], y: [-7.6, -7.2, -6.8, -6.6, -6.8, -7.2, -7.6], force: 9 },
    { nom: 'Dernière corde', u: 0.925, long: 23, lat: [-3.0, -3.9, -3.8, -3.2], y: [-8.4, -9.0, -8.9, -8.5] },
  ],
  perles: [
    { nom: 'au bout de la corde du départ', veine: [0, 1] },
    { nom: 'derrière le deuxième tronc', u: 0.212, lat: 8.2, y: -6.4 },
    { nom: 'au coeur de la Futaie', veine: [1, 0.5] },
    { nom: 'à la sortie du slalom', veine: [1, 1] },
    { nom: 'en plein saut', u: 0.500, lat: 0, y: 1.9 },
    { nom: 'sous les racines', u: 0.611, lat: -2.8, y: -9.8 },
    { nom: 'au ras des herbes', u: 0.676, lat: -3.8, y: -11.8 },
    { nom: 'derrière l\'Ancêtre', veine: [2, 0.5] },
    { nom: 'à la sortie du passage', veine: [2, 1] },
    { nom: 'au bout de la dernière corde', veine: [3, 1] },
  ],
  decalages: [[0, 0], [1.7, 0.5], [-1.2, -0.7], [1.2, 0.8], [1.4, 0.4], [1.6, -0.6], [-1.0, 0.3], [0.9, 0.2], [-1.0, 0.3], [1.5, -0.5]],
};

/** Cité Engloutie : la dernière course de l'Odyssée, et un vrai plan de ville. On part de l'hippodrome, entre ses gradins. Au nord,
    l'Avenue : deux rangées de colonnes rouges, dont deux se sont couchées en travers ; la ligne plonge dessous, un courant passe
    par-dessus. À l'est, on tourne autour du Phare, une tour de 25 m de large. Puis le grand escalier, d'où l'on saute, les rues
    du Quartier, le Temple au bout, et la Grande Place, où le Colosse se contourne par devant ou par derrière. */
const rang = (n, f) => Array.from({ length: n }, (_, i) => f(i)).flat();
const PHARE = [-59, 24.9];
// Les maisons : [part du tour, écart de côté, demi-longueur, demi-profondeur, sommet]. Leur façade regarde le chenal.
const MAISONS = [
  // le coin de la grande fresque
  [0.117, 12.6, 3.8, 2.8, 1.8], [0.139, 13.4, 3.4, 2.6, -0.4],
  // derrière les colonnades de l'avenue
  [0.165, -14.4, 4.2, 2.6, 2.2], [0.200, -11.4, 3.4, 2.4, -0.6], [0.228, -11.8, 4.4, 2.6, 3.0], [0.262, -14.6, 3.6, 2.4, -1.0], [0.288, -17.4, 4.2, 2.6, 2.0], [0.318, -17.6, 3.6, 2.4, 0.2],
  [0.168, 14.8, 4.0, 2.6, -0.8], [0.198, 17.2, 4.2, 2.6, 2.6], [0.228, 17.0, 3.4, 2.4, -0.8], [0.258, 14.4, 4.2, 2.6, 1.6], [0.288, 11.6, 3.6, 2.4, -0.6], [0.316, 11.6, 4.4, 2.6, 2.8], [0.346, 13.8, 3.6, 2.6, 0.4],
  // la place du Phare, vue du large
  [0.392, 16.4, 4.2, 2.8, 1.8], [0.419, 17.0, 3.8, 2.8, -0.6], [0.445, 17.2, 4.6, 3.0, 3.2], [0.472, 17.2, 3.8, 2.8, 0.2], [0.499, 17.0, 4.4, 2.8, 2.4], [0.526, 16.2, 3.8, 2.8, -0.8],
  // le Quartier : des rues plus étroites
  [0.562, 11.2, 3.4, 2.6, 1.8], [0.646, -10.4, 3.8, 2.8, 2.0], [0.668, -10.2, 3.4, 2.6, -0.8], [0.690, -10.4, 3.6, 2.8, 2.6], [0.716, -10.6, 2.6, 2.6, -0.4], [0.742, -11.4, 2.6, 2.8, 1.8],
  [0.652, 10.4, 2.4, 2.6, -0.6], [0.676, 10.4, 2.6, 2.8, 2.2], [0.708, 10.4, 3.2, 2.6, 0.2],
  // la Grande Place
  [0.792, 16.8, 4.6, 2.8, 2.4], [0.818, 18.2, 4.2, 2.8, -0.4], [0.844, 18.2, 4.8, 3.0, 3.0], [0.872, 17.4, 3.8, 2.8, 0.4], [0.905, 14.4, 3.6, 2.8, 1.6],
];
const CITE = {
  id: 'cite', tours: 2, graine: 4,
  fond: -12, plat: 5, mur: 14, crete: 1.4, creteVar: 0.3, rugosite: 0.35, calme: 0.25, terrasses: 4.4, large: -18,
  collier: { large: 1.9, ecart: 3.4, passage: 1.9 }, // le ruban de la Chasse aux perles passe au large des colonnes, et ne plonge pas sur celles qui sont couchées
  // Le pied de la grande fresque, qu'on voit de face en quittant l'hippodrome ; le parvis du Temple.
  esplanades: [{ x: 79.5, z: 46, long: 9.5, prof: 8.2, y: -12 }, { x: -5, z: -49.5, long: 8.5, prof: 9.5, y: -11.9 }],
  trace: [
    [80, 2.3, -6.6, -11.6, 1.45], [80, 10.3, -6.6, -11.6, 1.44], [80, 18, -6.7, -11.6, 1.43], [79.9, 26, -6.7, -11.6, 1.42], [78, 33.5, -6.8, -11.8, 1.37],
    [73.7, 40.2, -7, -12, 1.29], [67.6, 44.9, -7, -12.1, 1.28], [60.1, 47.6, -7.1, -12.4, 1.26], [52.1, 47.9, -7.2, -12.6, 1.25], [44.4, 47.7, -7.6, -12.8, 1.28],
    [36.5, 46.5, -8.3, -13.1, 1.34], [28.9, 44.7, -8.7, -13.2, 1.35], [21, 43.9, -9.7, -13.4, 1.35], [13.2, 44.2, -9.7, -13.4, 1.35], [5.4, 45.7, -8.5, -13.3, 1.35],
    [-2.2, 48.3, -7.6, -13.2, 1.35], [-9.6, 50.5, -8.2, -13.3, 1.35], [-17.5, 51.8, -9.5, -13.4, 1.35], [-25.2, 51.9, -9.8, -13.4, 1.35], [-33.2, 50.9, -8.9, -13.4, 1.37],
    [-40.7, 49, -7.9, -13.4, 1.4], [-48.6, 48, -7.9, -13.5, 1.45], [-56.6, 47.9, -8.1, -14.1, 1.62], [-64.3, 47.3, -8.4, -14.5, 1.77], [-71.6, 44, -8.4, -14.6, 1.81],
    [-77.2, 38.7, -8.6, -14.7, 1.85], [-80.7, 31.6, -8.8, -14.8, 1.9], [-81.7, 23.9, -8.8, -14.8, 1.89], [-80, 16.2, -8.5, -14.7, 1.86], [-75.7, 9.5, -8.3, -14.6, 1.82],
    [-69.6, 4.7, -8.2, -14.6, 1.8], [-62.1, 2.2, -7.9, -14.4, 1.58], [-54.4, 2, -7.5, -14.1, 1.3], [-46.4, 2, -7.1, -13.5, 1.23], [-38.6, 2, -5.8, -11, 1.13],
    [-30.6, 2, -5, -9.6, 1.08], [-22.9, 1.6, -4.6, -9.1, 1.05], [-15.4, -1.2, -4.9, -10, 1.04], [-9.5, -6.4, -5.6, -11.6, 1.02], [-5.8, -13.2, -6.2, -11.9, 1.01],
    [-4.8, -21.1, -7.2, -12.3, 1], [-4.6, -28.8, -7.4, -12.4, 1.01], [-2.1, -36.4, -7.5, -12.6, 1.05], [2.7, -42.4, -7.6, -12.8, 1.09], [9.5, -46.5, -7.5, -12.9, 1.16],
    [17.3, -47.9, -7.2, -13.4, 1.5], [25.1, -47.9, -6.9, -13.8, 1.75], [33.1, -47.9, -6.7, -14, 1.83], [40.8, -47.9, -6.5, -14.2, 1.95], [48.8, -47.9, -6.5, -14.1, 1.92],
    [56.6, -47.9, -6.5, -14, 1.86], [64.4, -46.4, -6.5, -13.9, 1.81], [71.3, -42.4, -6.6, -13.4, 1.63], [76.4, -36.6, -6.7, -13.2, 1.55], [79.4, -29.2, -6.6, -12.4, 1.48],
    [80, -21.5, -6.6, -11.8, 1.42], [80, -13.5, -6.6, -11.8, 1.43], [80, -5.8, -6.6, -11.7, 1.44],
  ],
  arches: [{ nom: 'Arc du Quartier', u: 0.6945, y: -3.6, portee: 10.6, tube: 1.3, haut: [0.94, 0.86, 0.68] }],
  // genre 0 : les colonnes de l'avenue ; 1 : le fût du Phare ; 2 : le socle du Colosse ; 3 : le Temple ; 4 : la loge ; 9 : rien à bâtir
  // (le corps du Colosse et les étages du Phare, déjà dessinés avec ce qui les porte).
  colonnes: [
    ...rang(11, (i) => [56.4, 39.6].map((z, k) => ({ x: 45 - i * 9.2, z, rayon: 0.95, sommet: i + k * 2 === 4 ? -6.4 : i + k * 5 === 9 ? -8.2 : 0.3 }))),
    { x: PHARE[0], z: PHARE[1], rayon: 12.6, sommet: 2.4, genre: 1 }, { x: PHARE[0], z: PHARE[1], rayon: 7.4, sommet: 9.4, genre: 9 }, { x: PHARE[0], z: PHARE[1], rayon: 4.2, sommet: 19, genre: 9 },
    { u: 0.826, lat: -8.2, rayon: 2.7, sommet: -10.2, genre: 2 }, { u: 0.826, lat: -8.2, rayon: 2.1, sommet: -7.5, genre: 9 },
    ...rang(6, (i) => ({ x: -14.5 + i * 3.8, z: -53.4, rayon: 0.75, sommet: 0.2, genre: 3 })),
    ...rang(4, (i) => ({ x: 92.6, z: -4.6 + i * 4.4, rayon: 0.42, sommet: 1.5, genre: 4 })),
  ],
  blocs: [
    // L'hippodrome : six gradins de chaque côté, et la porte du départ.
    ...rang(6, (k) => [1, -1].map((c) => ({ x: 80 + c * (7.0 + 1.7 * k + (k === 5 ? 2 : 1.3)), z: 1, cap: 90, long: 23 - k * 0.4, prof: k === 5 ? 2 : 1.3, sommet: -9.7 + 1.75 * k, genre: 'gradin' }))),
    ...[1, -1].map((c) => ({ x: 80 + c * 7.8, z: 2, long: 1.1, prof: 1.1, sommet: 5.0, genre: 'pylone' })), { x: 80, z: 2, long: 9.4, prof: 0.9, bas: 5.0, sommet: 6.8, genre: 'linteau' },
    { x: 94.4, z: 2, cap: 90, long: 8.2, prof: 3.0, bas: 1.5, sommet: 2.3, genre: 'toit' },
    // La grande fresque, au bout de la ligne droite.
    { x: 80, z: 55.4, long: 11, prof: 1.4, sommet: 1.6, genre: 'fresque' },
    // Le Temple : le podium, le mur du fond, le toit.
    { x: -5, z: -56.6, long: 11.6, prof: 4.8, sommet: -9.0, genre: 'podium' }, { x: -5, z: -62.4, long: 14, prof: 4.0, sommet: 1.4, genre: 'cella' }, { x: -5, z: -56.4, long: 11.2, prof: 4.2, bas: 0.2, sommet: 1.9, genre: 'toit' },
    { x: -18.6, z: -50.6, cap: 90, lat: 1, long: 8.2, prof: 2.4, sommet: 2.2, genre: 'maison' }, // l'aile du Temple : elle ferme le parvis du côté du large
    ...MAISONS.map(([u, lat, long, prof, sommet]) => ({ u, lat, long, prof, sommet, genre: 'maison' })),
  ],
  poutres: [{ a: [21.0, -12.9, 57.4], b: [18.0, -0.7, 38.6], rayon: 0.85 }, { a: [-23.8, -12.9, 38.6], b: [-20.8, -0.7, 57.4], rayon: 0.85 },
    // Le corps du Colosse, penché vers le chenal : un modèle (js/faune.js), ces deux-là ne sont que l'obstacle.
    { a: [40.1, -8.2, -38.9], b: [40.1, -3.6, -38.9], rayon: 1.15, genre: 'cachee' }, { a: [40.1, -3.2, -39.1], b: [40.1, 0.9, -41.8], rayon: 1.3, genre: 'cachee' }],
  veines: [
    { nom: 'Corde du départ', u: 0.052, long: 30, lat: [-3.2, -4.0, -3.9, -3.2, -3.0], y: [-7.8, -8.6, -8.9, -8.4, -8.0] },
    { nom: 'Courant de l\'Avenue', u: 0.165, long: 78, lat: [1.2, 3.6, 3.4, -0.2, -3.6, -3.4, -0.8], y: [-5.2, -3.8, -3.6, -4.4, -3.6, -3.8, -5.4], force: 9 },
    { nom: 'Ronde du Phare', u: 0.405, long: 58, lat: [-2.4, -5.0, -5.8, -5.8, -5.0, -2.4], y: [-9.2, -10.4, -10.8, -10.8, -10.0, -8.6], force: 9 },
    { nom: 'Passage du Colosse', u: 0.786, long: 38, lat: [-2.6, -9.0, -12.9, -13.1, -9.2, -2.8], y: [-8.2, -7.8, -7.2, -7.2, -7.6, -8.0] },
    { nom: 'Dernière corde', u: 0.905, long: 21, lat: [-3.0, -3.9, -3.8, -3.2], y: [-8.4, -9.0, -8.9, -8.5] },
  ],
  perles: [
    { nom: 'au bout de la corde du départ', veine: [0, 1] },
    { nom: 'par-dessus la colonne couchée', u: 0.216, lat: 8.2, y: -6.2 },
    { nom: 'au bout du courant de l\'Avenue', veine: [1, 1] },
    { nom: 'au ras du Phare', veine: [2, 0.5] },
    { nom: 'au bout de la ronde', veine: [2, 1] },
    { nom: 'en plein saut, en haut de l\'escalier', u: 0.628, lat: 0, y: 1.9 },
    { nom: 'sous l\'arc du Quartier', u: 0.698, lat: 3.4, y: -9.8 },
    { nom: 'sur les marches du Temple', u: 0.739, lat: 9.6, y: -6.2 },
    { nom: 'derrière le Colosse', veine: [3, 0.5] },
    { nom: 'au bout de la dernière corde', veine: [4, 1] },
  ],
  decalages: [[0, 0], [1.7, 0.5], [-1.2, -0.5], [1.2, 0.3], [-1.6, 0.4], [1.6, -0.6], [-1.0, 0.3], [0.9, 0.2], [1.4, 0.3], [1.5, -0.5]],
};

export const CIRCUITS = { lanternes: LANTERNES, glaces: GLACES, emeraude: EMERAUDE, cite: CITE };
/** Le circuit d'une mer : rien pour le récif, dont le tracé est celui d'origine. */
export const circuitDe = (id) => CIRCUITS[id] || null;
