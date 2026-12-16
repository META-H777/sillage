// SILLAGE - qui vit dans quelle mer. Chaque mer nomme son fichier de modèles (Blender → modeles/*.json) et dit où vont ses
// bêtes ; js/vie.js lit cette table pour les poser et les animer. Rien ici n'est une place sur la carte : tout se dit le long
// du tour (une part du tour, un écart de côté) et en profondeur, et vie.js interroge le relief du circuit au moment de bâtir.
//
//   fichier    les modèles de la mer
//   voir       à quelle distance on montre un banc : pres (modèle complet en deçà), loin (plus rien au-delà, caméra sous l'eau),
//              dehors (plus rien au-delà, caméra hors de l'eau). 10, 44 et 30 m si rien n'est dit.
//   bancs      des bancs qui tournent en rond, répartis le long du tour. « especes » : un nom de modèle, ou un objet qui change
//              pour cette espèce les réglages du banc (parBanc, rayon, vitesse, etage, taille, monte, profondeur, matiere, ailes, lueur).
//                ecart        le centre du banc s'écarte de la ligne idéale d'au plus la moitié, en x comme en z (m)
//                monte        hauteur du centre au-dessus de la ligne idéale : base, puis part de hasard (m)
//                profondeur   le centre reste entre ces deux profondeurs
//                garde        (mers nouvelles) le centre reste à cette distance au moins du fond et des parois
//                rayon, vitesse, taille   base, puis part de hasard ; etage : hauteur du banc
//                ailes        le banc bat des ailes au lieu de battre de la queue : battement (m par mètre d'aile), demi-largeur du corps,
//                             retard le long de l'aile (rad/m), cadence (rad/s)
//                lueur        ses sommets peints « anim < 0 » éclairent : éclat, part de scintillement
//   fond       les bêtes qui ne nagent pas en rond. Trois genres :
//                crabes    ils marchent sur le sable (récif)
//                essaims   des grappes en suspension qui dérivent sur place (méduses). « cadence » : pulsations (rad/s) ; « meduse » :
//                          ampleur de la pulsation, hauteur de la cloche (m), balancement des filaments, montée à chaque pulsation (m).
//                          « tourne » : des bêtes qui ont un nez (hippocampes) regardent chacune de leur côté
//                poses     des bêtes couchées sur le relief, hors de l'eau (phoques sur la banquise). « pose » : levée de la tête (m),
//                          respiration (part de la hauteur), battement des nageoires de derrière (m)
//   public     (cité) des bêtes assises sur les gradins du circuit, tournées vers la piste : nombre, pas entre deux places (m), largeur
//              d'une marche (m), plafond (pas plus haut que cette profondeur), morceaux par tribune (chacun passe de près à loin d'un bloc)
//   vols       (cité) des oiseaux qui tournent au-dessus de l'eau. « autour » : [genre de la colonne au centre (-1 : le milieu de la mer),
//              rayon (m), hauteur (m), allure (rad/s)] ; serre : largeur du vol, etage : sa hauteur
//   statue     (cité) un modèle debout sur une colonne du circuit : « socle », le genre de cette colonne ; cap, où elle regarde
//   surface    ce qui flotte. Soit « places » : [abscisse le long du tour (m), écart de côté (m), biais du cap (°)], tel que le récif
//              l'a toujours écrit ; soit une règle de semis, et vie.js cherche les places lui-même :
//                nombre, cote [écart mini, écart maxi à la ligne idéale], ou « dedans » / « dehors » (de la boucle), rayon (emprise, m),
//                ligne (distance mini à la ligne idéale, bord de l'objet compris), eau (il faut au moins cette profondeur sous l'objet ;
//                franc : sous toute son emprise), taille [base, hasard], houle [montée (m), tangage (°), roulis (°), assiette (m)]
//   large      la grande bête qui fait le tour de la mer et vient crever la surface. « tour » : soit l'ellipse du récif, soit
//              { marge, eau } et vie.js trace une ellipse autour du circuit, à « marge » mètres au moins de la ligne, en eau profonde.
//   creature   la bête des rencontres (js/predateur.js dit où elle est ; ici, seulement comment elle bouge) : ondulation
//              [ampleur, ondes par mètre, 0 de côté / 1 de haut en bas], ouverture de la gueule (rad), battement [au repos, par m/s],
//              leurre [balancement (m), cadence (rad/s)], appoint : elle reçoit la lumière d'appoint de la nuit, pour rester lisible.
//   or         (dans une « matiere ») [part de métal partout, part de métal là où le modèle est peint « anim = 0,3 »] : [1, 0], une bête
//              de bronze dont certaines pièces n'en sont pas ; [0, 1], une bête vivante qui porte de l'or.

export const FAUNE = {
  // ---------------------------------------------------------------- Récif du Couchant
  // Tel qu'il était écrit en dur dans vie.js avant les autres mers : mêmes graines, mêmes chiffres, donc les mêmes bêtes
  // aux mêmes places. Y toucher, c'est déplacer le décor vivant du récif (essais/essai_faune.mjs le remarque).
  recif: {
    fichier: './modeles/faune.json',
    bancs: {
      graine: 23, nombre: 12, parBanc: 12, especes: ['clown', 'chirurgien', 'papillon'],
      ecart: 9, monte: [0.6, 2.6], profondeur: [-9.5, -1.8],
      rayon: [1.8, 2.6], vitesse: [0.32, 0.2], etage: 1.7, taille: [0.95, 0.65],
      matiere: { caust: 0.35, rim: 0.5, brillance: 0.35 },
    },
    fond: {
      genre: 'crabes', modele: 'crabe', graine: 77, nombre: 26, essais: 400,
      cote: [0.5, 5.5], sable: -9, entreEux: 5,
      matiere: { caust: 0.9, rim: 0.3, brillance: 0.2 },
    },
    surface: [{
      modele: 'bateau', eau: -5,
      // Mouillés dans le chenal, le long de la trajectoire et à 6,5 m sur le côté : deux encadrent la zone des sauts.
      places: [[180, -6.5, 8], [210, 6.5, 172], [102, 6.5, -10], [12, -6.5, 186]],
      matiere: { lampe: true, caust: 0.5, rim: 0.25, brillance: 0.5 },
    }],
    large: {
      modele: 'baleine', tour: { cx: 0, cz: 0, ax: 96, az: 64 }, vitesse: 0.028, depart: 0.6,
      periode: 15, part: 0.42, repos: -2.6, monte: 2.1, pente: 24, nage: 1.5,
      ondule: [0.5, 0.35, 1],
      matiere: { longueur: 13, caust: 0.2, rim: 0.4, brillance: 0.6 },
    },
    creature: {
      modele: 'requin', ondule: [0.22, 1.9, 0], ouverture: 0.72, battement: [3.2, 0.75],
      matiere: { longueur: 3.4, caust: 0.45, rim: 1.1, brillance: 0.5 },
    },
  },

  // ---------------------------------------------------------------- Baie des Lanternes
  // La nuit : tout ce qui vit ici porte sa lumière. Poissons-lanternes en bancs, méduses qui montent de la Fosse,
  // barques à lampions au mouillage, une raie manta au large, et la baudroie.
  lanternes: {
    fichier: './modeles/faune-lanternes.json',
    bancs: {
      graine: 41, nombre: 9, parBanc: 12, especes: ['lanterne'],
      ecart: 9, monte: [0.6, 2.6], profondeur: [-19, -1.8], garde: 1.8,
      rayon: [1.8, 2.6], vitesse: [0.32, 0.2], etage: 1.7, taille: [0.95, 0.65],
      lueur: [2.8, 0.30],
      matiere: { caust: 0.2, rim: 0.5, brillance: 0.3 },
    },
    fond: {
      genre: 'essaims', modele: 'meduse', graine: 57, nombre: 7, parEssaim: 6,
      cote: [1.5, 5.5], monte: [-3.5, 7], plafond: -2.6, garde: 2.0,
      etale: 3.0, etage: 2.6, derive: [0.3, 0.5], cadence: [1.7, 0.9], taille: [0.8, 0.9],
      meduse: [0.16, 0.27, 0.14, 0.07], lueur: [2.2, 0.35],
      matiere: { caust: 0.1, rim: 0.7, brillance: 0.15 },
    },
    surface: [
      // Quatre barques le long du chenal, à 6,5 m de la ligne au moins (comme les bateaux du récif), et deux dans le lagon.
      { modele: 'barque', graine: 71, nombre: 4, cote: [6.5, 8], rayon: 2.2, ligne: 5.5, eau: -1.5, franc: true, biais: 28, entreEux: 14,
        houle: [0.07, 1.8, 3.4, -0.02], lueur: [2.6, 0.12], matiere: { caust: 0.3, rim: 0.25, brillance: 0.5 } },
      { modele: 'barque', graine: 72, nombre: 2, ou: 'dedans', cote: [24, 34], rayon: 2.2, ligne: 20, eau: -1.2, franc: true, biais: 180, entreEux: 12,
        houle: [0.05, 1.4, 2.6, -0.02], lueur: [2.6, 0.12], matiere: { caust: 0.3, rim: 0.25, brillance: 0.5 } },
    ],
    large: {
      modele: 'manta', tour: { marge: 34, eau: -6 }, vitesse: 0.024, depart: 2.1,
      periode: 17, part: 0.30, repos: -1.7, monte: 3.3, pente: 34, nage: 0, garde: 1.2,
      ailes: [0.40, 0.45, 0.55, 1.7], lueur: [3.0, 0.2],
      matiere: { caust: 0.1, rim: 0.5, brillance: 0.5 },
    },
    creature: {
      modele: 'baudroie', ondule: [0.12, 1.9, 0], ouverture: 0.80, battement: [2.6, 0.6],
      lueur: [3.0, 0.22], leurre: [0.08, 2.3], appoint: true,
      matiere: { longueur: 3.3, caust: 0.2, rim: 0.9, brillance: 0.35 },
    },
  },

  // ---------------------------------------------------------------- Passe des Glaces
  // Un chenal d'eau libre entre deux banquises : des manchots qui volent sous l'eau, des bancs argentés qu'ils poursuivent,
  // des phoques couchés au bord de la glace, des plaques et des icebergs à la dérive, un narval au large, et le léopard de mer.
  glaces: {
    fichier: './modeles/faune-glaces.json',
    bancs: {
      graine: 83, nombre: 11, parBanc: 16, especes: [
        'argent',
        { modele: 'manchot', parBanc: 7, monte: [1.6, 3.0], profondeur: [-9, -1.3], rayon: [2.4, 2.4], vitesse: [0.42, 0.22], etage: 1.5, taille: [0.9, 0.4],
          ailes: [0.75, 0.085, 2.0, 7.5], matiere: { caust: 0.45, rim: 0.6, brillance: 0.4 } },
      ],
      ecart: 9, monte: [0.4, 2.4], profondeur: [-10.5, -1.8], garde: 1.8,
      rayon: [1.1, 1.7], vitesse: [0.55, 0.3], etage: 1.1, taille: [0.9, 0.5],
      matiere: { caust: 0.5, rim: 0.6, brillance: 0.9 },
    },
    fond: {
      genre: 'poses', modele: 'phoque', graine: 91, nombre: 6, essais: 600,
      cote: [8, 22], haut: [0.3, 1.9], pente: 0.45, entreEux: 7, taille: [0.95, 0.35],
      pose: [0.16, 0.035, 0.10],
      matiere: { caust: 0, rim: 0.5, brillance: 0.45 },
    },
    surface: [
      // Jamais au-dessus du chenal de course, où l'on saute : tout le bord de l'objet reste à 9 m au moins de la ligne idéale.
      { modele: 'plaque', graine: 101, nombre: 9, cote: [10, 19], rayon: 2.1, ligne: 9, eau: -0.8, franc: true, biais: 180, entreEux: 1.2, taille: [0.6, 0.75],
        houle: [0.035, 1.1, 1.4, 0], matiere: { caust: 0.6, rim: 0.5, brillance: 0.7 } },
      { modele: 'iceberg', graine: 102, nombre: 2, cote: [14, 21], rayon: 5.0, ligne: 9, eau: -2, biais: 180, entreEux: 6, taille: [0.75, 0.3],
        houle: [0.02, 0.35, 0.45, 0], matiere: { caust: 0.5, rim: 0.6, brillance: 0.8 } },
      { modele: 'iceberg', graine: 103, nombre: 3, ou: 'dehors', cote: [38, 62], rayon: 5.0, ligne: 30, eau: -8, biais: 180, entreEux: 16, taille: [0.95, 0.5],
        houle: [0.02, 0.3, 0.4, 0], matiere: { caust: 0.5, rim: 0.6, brillance: 0.8 } },
    ],
    large: {
      modele: 'narval', tour: { marge: 30, eau: -6 }, vitesse: 0.030, depart: 4.0,
      periode: 13, part: 0.42, repos: -2.3, monte: 2.0, pente: 32, nage: 1.7, garde: 1.5,
      ondule: [0.32, 0.55, 1],
      matiere: { longueur: 6.6, caust: 0.3, rim: 0.5, brillance: 0.6 },
    },
    creature: {
      modele: 'leopard', ondule: [0.20, 1.9, 0], ouverture: 0.70, battement: [3.2, 0.75],
      matiere: { longueur: 3.5, caust: 0.45, rim: 1.0, brillance: 0.6 },
    },
  },

  // ---------------------------------------------------------------- Forêt d'Émeraude
  // Le vert partout, alors les bêtes portent l'orange, l'or et le violet. Garibaldis et sardines d'or entre les troncs,
  // hippocampes pendus aux lianes, loutres qui font la planche (deux par deux, patte dans la patte), nénuphars le long des
  // berges, un dragon des feuilles au large, et la murène.
  emeraude: {
    fichier: './modeles/faune-emeraude.json',
    bancs: {
      graine: 29, nombre: 12, parBanc: 10, especes: [
        'garibaldi',
        { modele: 'sardine', parBanc: 18, monte: [0.2, 3.0], rayon: [1.2, 1.9], vitesse: [0.55, 0.35], etage: 1.4, taille: [1.15, 0.5], matiere: { caust: 0.6, rim: 0.6, brillance: 1.0 } },
      ],
      ecart: 9, monte: [0.2, 2.6], profondeur: [-11, -1.8], garde: 1.6,
      rayon: [1.6, 2.4], vitesse: [0.34, 0.2], etage: 1.7, taille: [1.1, 0.7],
      matiere: { caust: 0.45, rim: 0.5, brillance: 0.35 },
    },
    fond: {
      genre: 'essaims', modele: 'hippocampe', graine: 37, nombre: 9, parEssaim: 4, tourne: true,
      cote: [2.4, 3.0], monte: [-2.6, 4.2], plafond: -1.9, garde: 1.0,
      etale: 2.2, etage: 2.0, derive: [0.10, 0.22], cadence: [1.2, 0.7], taille: [0.9, 0.6],
      meduse: [0, 0.32, 0.16, 0.07],
      matiere: { caust: 0.35, rim: 0.7, brillance: 0.4 },
    },
    surface: [
      { modele: 'loutres', graine: 111, nombre: 3, cote: [5.5, 10], rayon: 1.4, ligne: 3.6, eau: -2, franc: true, biais: 180, entreEux: 18, taille: [1.25, 0.2],
        houle: [0.05, 2.6, 4.5, 0.01], matiere: { caust: 0.3, rim: 0.5, brillance: 0.6 } },
      { modele: 'loutre', graine: 112, nombre: 4, cote: [5, 10], rayon: 1.1, ligne: 3.4, eau: -2, franc: true, biais: 180, entreEux: 12, taille: [1.2, 0.25],
        houle: [0.05, 3.2, 6.0, 0.01], matiere: { caust: 0.3, rim: 0.5, brillance: 0.6 } },
      { modele: 'nenuphar', graine: 113, nombre: 14, cote: [7, 14], rayon: 1.7, ligne: 5, eau: -0.5, biais: 180, entreEux: 0.6, taille: [0.85, 0.75],
        houle: [0.02, 0.7, 0.9, 0.0], matiere: { caust: 0.2, rim: 0.4, brillance: 0.5 } },
    ],
    large: {
      modele: 'dragon', tour: { marge: 30, eau: -6 }, vitesse: 0.026, depart: 1.2,
      periode: 15, part: 0.46, repos: -2.7, monte: 3.05, pente: 20, nage: 1.3, garde: 1.5,
      ondule: [0.34, 0.62, 1],
      matiere: { longueur: 7.4, caust: 0.3, rim: 0.6, brillance: 0.35 },
    },
    creature: {
      modele: 'murene', ondule: [0.85, 1.75, 0], ouverture: 0.66, battement: [3.4, 0.8],
      lueur: [2.0, 0.12],
      matiere: { longueur: 4.8, caust: 0.45, rim: 0.35, brillance: 0.6 },
    },
  },

  // ---------------------------------------------------------------- Cité Engloutie
  // Les bêtes des fresques sont sorties des murs : poissons à bandes jaunes et noires, nuages d'anthias roses, argonautes en spirale.
  // Des poulpes remplissent les gradins et suivent la course des yeux ; des mouettes tournent autour du Phare ; trois nefs d'offrandes
  // sont au mouillage ; au large nage une tortue qui porte un temple. Et le Gardien, un poisson de bronze, une forge dans le ventre.
  cite: {
    fichier: './modeles/faune-cite.json',
    bancs: {
      graine: 47, nombre: 12, parBanc: 8, especes: [
        'idole',
        { modele: 'anthias', parBanc: 18, monte: [0.2, 3.2], rayon: [1.2, 2.0], vitesse: [0.50, 0.30], etage: 1.6, taille: [1.25, 0.55], matiere: { caust: 0.55, rim: 0.5, brillance: 0.5 } },
      ],
      ecart: 9, monte: [0.2, 2.8], profondeur: [-10.5, -1.8], garde: 1.5,
      rayon: [1.6, 2.2], vitesse: [0.30, 0.18], etage: 1.6, taille: [1.15, 0.65],
      matiere: { caust: 0.45, rim: 0.5, brillance: 0.35 },
    },
    fond: {
      genre: 'essaims', modele: 'argonaute', graine: 53, nombre: 8, parEssaim: 4, tourne: true, uneRobe: true,
      cote: [2.4, 3.2], monte: [-2.2, 4.6], plafond: -1.7, garde: 1.0,
      etale: 2.2, etage: 2.0, derive: [0.15, 0.30], cadence: [1.3, 0.7], taille: [1.1, 0.7],
      meduse: [0, 0.22, 0.10, 0.12],
      matiere: { caust: 0.4, rim: 0.6, brillance: 0.6 },
    },
    public: {
      modele: 'poulpe', graine: 67, nombre: 90, pas: 1.25, marche: 1.7, plafond: -2.0, morceaux: 4, taille: [1.45, 0.75], cadence: [1.5, 1.1],
      matiere: { caust: 0.5, rim: 0.6, brillance: 0.6 },
    },
    vols: {
      modele: 'goeland', graine: 73, parVol: 5, serre: 5, etage: 3, taille: [2.0, 0.6], ailes: [0.42, 0.06, 1.6, 5.2],
      autour: [[1, 19, 15, 0.30], [1, 27, 9.5, 0.21], [-1, 22, 8.5, 0.26]],
      matiere: { caust: 0, rim: 0.4, brillance: 0.15 },
    },
    statue: { modele: 'colosse', socle: 2, cap: 180, matiere: { caust: 0.35, rim: 0.4, brillance: 0.4, or: [1, 0] } },
    surface: [
      // Les nefs restent parallèles au chenal : leur flanc est à 4 m au moins de la ligne.
      { modele: 'nef', graine: 121, nombre: 3, cote: [5.9, 5], rayon: 4.2, ligne: 1.6, eau: -1.5, biais: 10, entreEux: 24,
        houle: [0.06, 1.5, 2.8, 0.04], matiere: { caust: 0.4, rim: 0.3, brillance: 0.5, or: [0, 1] } },
      { modele: 'mouette', graine: 122, nombre: 11, cote: [4.4, 8], rayon: 0.6, ligne: 3.0, eau: -0.8, biais: 180, entreEux: 0.8, taille: [1.5, 0.5],
        houle: [0.05, 2.4, 4.0, 0], matiere: { caust: 0.2, rim: 0.4, brillance: 0.2 } },
    ],
    large: {
      modele: 'tortue', tour: { marge: 30, eau: -8 }, vitesse: 0.022, depart: 0.9,
      periode: 18, part: 0.55, repos: -2.4, monte: 2.5, pente: 7, nage: 0, garde: 1.5,
      ailes: [0.30, 2.5, 0.42, 1.15],
      matiere: { caust: 0.35, rim: 0.5, brillance: 0.5, or: [0, 1] },
    },
    creature: {
      modele: 'gardien', ondule: [0.16, 1.7, 0], ouverture: 0.62, battement: [3.0, 0.7],
      lueur: [2.6, 0.22],
      matiere: { longueur: 3.7, caust: 0.4, rim: 0.7, brillance: 0.5, or: [1, 0] },
    },
  },
};

/** La faune d'une mer, ou rien si elle n'en a pas (encore). */
export const fauneDe = (id) => FAUNE[id] || null;
