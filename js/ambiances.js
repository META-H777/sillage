// SILLAGE - l'ambiance de chaque mer : son ciel, sa lumière, la couleur de son eau, les matières de son décor.
// Aucun calcul ici : des réglages, lus par js/rendu.js (image) et js/decor.js (décor).
// Couleurs « peintes » : telles qu'on les voit à l'écran. Les ambiantes (eauHaut…) sont des quantités de lumière.

export const AMBIANCES = {
  // Le Récif du Couchant : les valeurs d'origine du jeu, à ne pas toucher (l'image du récif en dépend au pixel près).
  recif: {
    ciel: 0,
    soleil: { hauteur: 16, cap: 100, couleur: [1, 0.88, 0.66], force: 1.05 },
    eauHaut: [0.20, 0.47, 0.58], eauBas: [0.05, 0.17, 0.34], airHaut: [0.78, 0.70, 0.86], airBas: [0.52, 0.38, 0.42],
    eauClaire: [0.05, 0.62, 0.72], eauProfonde: [0.01, 0.20, 0.44], brumeAir: [0.98, 0.66, 0.50], brume: [0.023, 0.0035],
    caustiques: [1.7, 1.3, 0.6],
    cielBas: [0.10, 0.45, 0.55], cielSoleil: [1.0, 0.88, 0.60],
    eau: { peuProfond: [0.10, 0.62, 0.72], horizon: [1.0, 0.62, 0.40], haut: [0.30, 0.38, 0.78], soleil: [1.0, 0.85, 0.60] },
    rayons: { couleur: [1, 0.97, 0.78], force: 0.11 },
    lueur: 0,
  },

  // La Baie des Lanternes : nuit de pleine lune. L'eau est d'encre, tout ce qui vit éclaire.
  lanternes: {
    ciel: 1,
    soleil: { hauteur: 34, cap: 128, couleur: [0.62, 0.78, 1.0], force: 0.62 },   // la lune
    eauHaut: [0.10, 0.19, 0.36], eauBas: [0.025, 0.05, 0.15], airHaut: [0.30, 0.36, 0.62], airBas: [0.10, 0.12, 0.26],
    eauClaire: [0.05, 0.30, 0.52], eauProfonde: [0.008, 0.035, 0.15], brumeAir: [0.10, 0.14, 0.34], brume: [0.024, 0.0030],
    caustiques: [0.55, 0.85, 1.5],
    cielBas: [0.02, 0.07, 0.20], cielSoleil: [0.80, 0.90, 1.0],
    eau: { peuProfond: [0.04, 0.24, 0.44], horizon: [0.16, 0.24, 0.52], haut: [0.05, 0.08, 0.26], soleil: [0.80, 0.90, 1.0] },
    rayons: { couleur: [0.62, 0.82, 1.0], force: 0.075 },
    lueur: 1.5, appoint: [0.30, 0.36, 0.50], plancton: [0.45, 1.0, 0.92, 0.95],
    decor: {
      genre: 'nuit',
      sable: [0.36, 0.40, 0.62], sableClair: [0.50, 0.54, 0.76], roche: [0.07, 0.09, 0.22], rocheClaire: [0.20, 0.23, 0.46],
      air: [0.24, 0.25, 0.38], mousseAir: [0.16, 0.30, 0.30], large: [0.04, 0.06, 0.20], lagune: [0.42, 0.48, 0.70],
      arche: [0.10, 0.12, 0.27],
      rocher: { sombre: [0.06, 0.08, 0.18], claire: [0.17, 0.20, 0.38], mousseSombre: [0.05, 0.30, 0.34], mousseClaire: [0.30, 1.0, 0.86], lueur: 0.5 },
      varech: { pied: [0.03, 0.12, 0.20], haut: [0.10, 0.50, 0.56], or: [0.36, 0.95, 0.90] },
      lampions: [[1.0, 0.66, 0.26], [1.0, 0.48, 0.30], [1.0, 0.80, 0.42], [1.0, 0.42, 0.62]],
      coraux: [[0.30, 0.95, 1.0], [0.95, 0.40, 1.0], [0.45, 1.0, 0.62], [1.0, 0.62, 0.30]],
    },
  },

  // La Passe des Glaces : aube polaire. L'eau est claire comme du verre, la banquise blanche, l'aurore danse au-dessus.
  glaces: {
    ciel: 2,
    soleil: { hauteur: 11, cap: 62, couleur: [1.0, 0.86, 0.80], force: 0.78 },
    // Attention à la surexposition : fond clair + eau claire + caustiques, tout s'additionne. Ces valeurs ont été réglées à l'image.
    eauHaut: [0.24, 0.42, 0.54], eauBas: [0.06, 0.17, 0.31], airHaut: [0.78, 0.84, 0.96], airBas: [0.42, 0.50, 0.66],
    eauClaire: [0.14, 0.60, 0.76], eauProfonde: [0.02, 0.20, 0.46], brumeAir: [0.80, 0.80, 0.92], brume: [0.0205, 0.0032],
    caustiques: [0.85, 1.1, 1.2],
    cielBas: [0.16, 0.50, 0.62], cielSoleil: [1.0, 0.84, 0.74],
    eau: { peuProfond: [0.22, 0.70, 0.80], horizon: [1.0, 0.78, 0.74], haut: [0.34, 0.56, 0.86], soleil: [1.0, 0.88, 0.80] },
    rayons: { couleur: [0.86, 1.0, 1.0], force: 0.085 },
    lueur: 0.55, plancton: [0.92, 1.0, 1.0, 0.5],
    decor: {
      genre: 'glace',
      sable: [0.52, 0.68, 0.84], sableClair: [0.66, 0.80, 0.92], roche: [0.16, 0.40, 0.62], rocheClaire: [0.56, 0.82, 0.94],
      air: [0.93, 0.96, 1.0], mousseAir: [0.72, 0.84, 0.96], large: [0.08, 0.24, 0.46], lagune: [0.80, 0.90, 0.96],
      arche: [0.34, 0.62, 0.82],
      rocher: { sombre: [0.24, 0.50, 0.70], claire: [0.50, 0.76, 0.90], mousseSombre: [0.80, 0.90, 0.97], mousseClaire: [1.0, 1.0, 1.0], lueur: 0 },
      varech: { pied: [0.05, 0.22, 0.26], haut: [0.16, 0.52, 0.50], or: [0.50, 0.80, 0.70] },
      pilier: { bas: [0.14, 0.42, 0.66], haut: [0.62, 0.88, 0.97], coiffe: [0.97, 0.99, 1.0] },
      cristaux: [[0.50, 0.86, 1.0], [0.70, 0.94, 1.0], [0.62, 0.78, 1.0], [0.80, 0.90, 1.0]],
      coraux: [[0.86, 0.94, 1.0], [0.60, 0.86, 0.98], [0.98, 0.80, 0.90]],
    },
  },

  // La Forêt d'Émeraude : un matin de brume. Le soleil perce la canopée et tombe en larges rais vert et or entre les troncs.
  emeraude: {
    ciel: 3,
    soleil: { hauteur: 38, cap: 78, couleur: [1.0, 0.95, 0.66], force: 0.92 },
    eauHaut: [0.22, 0.44, 0.32], eauBas: [0.04, 0.14, 0.13], airHaut: [0.74, 0.84, 0.66], airBas: [0.34, 0.42, 0.28],
    eauClaire: [0.30, 0.76, 0.54], eauProfonde: [0.01, 0.23, 0.29], brumeAir: [0.80, 0.90, 0.68], brume: [0.0215, 0.0034],
    caustiques: [1.5, 1.5, 0.6],
    cielBas: [0.12, 0.44, 0.34], cielSoleil: [1.0, 0.94, 0.66],
    eau: { peuProfond: [0.16, 0.60, 0.42], horizon: [0.88, 0.94, 0.62], haut: [0.42, 0.80, 0.62], soleil: [1.0, 0.95, 0.70] },
    rayons: { couleur: [0.86, 1.0, 0.50], force: 0.30 },
    lueur: 0.30, plancton: [0.96, 1.0, 0.60, 0.75],
    decor: {
      genre: 'foret',
      sable: [0.56, 0.53, 0.31], sableClair: [0.78, 0.72, 0.44], roche: [0.10, 0.18, 0.13], rocheClaire: [0.30, 0.42, 0.22],
      mousse: [0.26, 0.50, 0.15], mousseOr: [0.56, 0.58, 0.15], mousseSombre: [0.10, 0.36, 0.23], clair: [0.98, 0.94, 0.56],
      air: [0.32, 0.36, 0.20], mousseAir: [0.46, 0.68, 0.22], large: [0.04, 0.20, 0.18], lagune: [0.30, 0.50, 0.30],
      arche: [0.24, 0.19, 0.11],
      rocher: { sombre: [0.09, 0.13, 0.12], claire: [0.24, 0.31, 0.24], mousseSombre: [0.10, 0.32, 0.09], mousseClaire: [0.60, 0.82, 0.18], lueur: 0 },
      varech: { pied: [0.05, 0.22, 0.08], haut: [0.40, 0.66, 0.14], or: [0.88, 0.80, 0.22] },
      tronc: { bas: [0.15, 0.12, 0.07], haut: [0.46, 0.38, 0.17], mousse: [0.30, 0.52, 0.13], flotteur: [0.86, 0.80, 0.26] },
      algues: [[0.78, 0.16, 0.24], [0.92, 0.34, 0.30], [0.62, 0.16, 0.42]],
      coraux: [[1.0, 0.46, 0.36], [0.98, 0.36, 0.60], [1.0, 0.66, 0.22], [0.74, 0.44, 0.96]],
      rais: { cap: 78, penche: 0.34 },
      feuillesA: 50, // m : au-delà, sous l'eau, les feuilles ne sont plus dessinées (js/rendu.js)
    },
  },

  // La Cité Engloutie : grand soleil sur une ville minoenne. Murs crème, colonnes rouges à chapiteaux bleu et or, dans une eau de lapis.
  cite: {
    ciel: 4,
    soleil: { hauteur: 30, cap: 84, couleur: [1.0, 0.88, 0.62], force: 0.98 },
    eauHaut: [0.22, 0.38, 0.50], eauBas: [0.07, 0.13, 0.27], airHaut: [0.82, 0.82, 0.88], airBas: [0.50, 0.42, 0.36],
    eauClaire: [0.11, 0.56, 0.78], eauProfonde: [0.012, 0.13, 0.44], brumeAir: [0.98, 0.86, 0.66], brume: [0.0198, 0.0032],
    caustiques: [1.5, 1.25, 0.7],
    cielBas: [0.08, 0.40, 0.54], cielSoleil: [1.0, 0.90, 0.62],
    eau: { peuProfond: [0.10, 0.58, 0.68], horizon: [1.0, 0.86, 0.62], haut: [0.34, 0.62, 0.88], soleil: [1.0, 0.92, 0.70] },
    rayons: { couleur: [1.0, 0.80, 0.40], force: 0.36 },
    lueur: 1.0, plancton: [1.0, 0.95, 0.74, 0.7],
    decor: {
      genre: 'cite',
      sable: [0.70, 0.60, 0.44], sableClair: [0.84, 0.75, 0.56], roche: [0.36, 0.33, 0.36], rocheClaire: [0.72, 0.62, 0.50],
      air: [0.80, 0.70, 0.54], mousseAir: [0.56, 0.60, 0.34], large: [0.05, 0.16, 0.34], lagune: [0.74, 0.66, 0.50],
      arche: [0.62, 0.52, 0.40],
      pierre: [0.74, 0.64, 0.49], pierreClaire: [0.90, 0.82, 0.66], pierreOmbre: [0.44, 0.37, 0.36],
      rouge: [0.66, 0.17, 0.12], rougeClair: [0.84, 0.38, 0.25], bleu: [0.08, 0.17, 0.46], bleuClair: [0.20, 0.42, 0.72], or: [1.0, 0.72, 0.26],
      algue: [0.22, 0.40, 0.28], clair: [1.0, 0.94, 0.70],
      rocher: { sombre: [0.22, 0.22, 0.28], claire: [0.50, 0.45, 0.42], mousseSombre: [0.12, 0.30, 0.22], mousseClaire: [0.46, 0.62, 0.30], lueur: 0 },
      varech: { pied: [0.05, 0.20, 0.16], haut: [0.22, 0.52, 0.30], or: [0.72, 0.72, 0.30] },
      coraux: [[1.0, 0.40, 0.30], [1.0, 0.62, 0.24], [0.94, 0.30, 0.44], [0.98, 0.80, 0.42]],
      rais: { cap: 84, penche: 0.36 },
    },
  },
};

export const ambiance = (id) => AMBIANCES[id] || AMBIANCES.recif;
