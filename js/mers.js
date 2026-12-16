// SILLAGE - l'Odyssée de Nao : les mers du jeu. Aucun affichage ici, seulement la carte du monde.
// Chaque mer a son circuit (voir js/recif.js, « choisirCircuit »), sa lumière (js/rendu.js, « ambiance »), son décor
// (js/decor.js), sa faune (js/faune.js), sa créature à esquiver et ses quatre épreuves (js/odyssee.js).
// L'ordre de ce tableau est l'ordre du voyage. « ouvre » : le nombre de médailles, toutes mers confondues, qu'il faut
// pour y entrer. « pret » : faux tant que la mer est encore en chantier (elle se montre sur la carte, sans s'ouvrir).
// « epreuves » : les seuils bronze, argent, or de chaque épreuve. course : un temps à battre, en secondes (bronze : piloter
// proprement suffit ; argent : tenir le rythme ; or : un rien mieux que le pilote parfait sur la ligne). perles : un nombre
// de perles en une minute (28 %, 50 % et 72 % de ce que cueille le pilote chasseur). traque : des secondes tenues devant la
// créature (bronze : sans même battre ; argent : en tenant le rythme ; or : mieux que le pilote sur la ligne, il faut aller
// chercher perles et veines). Les duels n'ont pas de seuil : une médaille par rival battu.
// Premières estimations, sorties de essais/essai_mers.mjs et essais/essai_epreuves.mjs, à recaler sur de vrais joueurs.

export const MERS = [
  {
    id: 'recif', numero: 1, nom: 'Récif du Couchant', court: 'Récif', pret: true, ouvre: 0,
    accroche: 'Le récif de corail où Nao a grandi, à l\'heure où le soleil se couche.',
    creature: { id: 'requin', nom: 'le requin', cri: 'Requin !', conseil: 'Requin ! Écarte-toi quand il charge' },
    vignette: ['#ffb46a', '#ff7a6e', '#2bb6c9', '#0b3a6e'],
    epreuves: { course: [77, 66, 56], perles: [30, 52, 75], traque: [20, 34, 52] },
  },
  {
    id: 'lanternes', numero: 2, nom: 'Baie des Lanternes', court: 'Lanternes', pret: true, ouvre: 3,
    accroche: 'Une baie de nuit où tout ce qui vit s\'allume. Suis les lueurs, la fosse est profonde.',
    creature: { id: 'baudroie', nom: 'la baudroie', cri: 'Baudroie !', conseil: 'Baudroie ! Écarte-toi quand elle fonce' },
    vignette: ['#101a4a', '#1b2f7a', '#19d3c5', '#ff5fd2'],
    epreuves: { course: [68.5, 58.5, 50], perles: [30, 52, 75], traque: [20, 33, 51] },
  },
  {
    id: 'glaces', numero: 3, nom: 'Passe des Glaces', court: 'Glaces', pret: true, ouvre: 9,
    accroche: 'Un couloir d\'eau libre entre deux banquises, sous l\'aurore. Ici tout va plus vite.',
    creature: { id: 'leopard', nom: 'le léopard de mer', cri: 'Léopard de mer !', conseil: 'Léopard ! Écarte-toi quand il charge' },
    vignette: ['#b8f1ff', '#7ad0ff', '#3f7fe0', '#7b5cff'],
    epreuves: { course: [97, 83, 70.5], perles: [32, 56, 80], traque: [20, 33, 51] },
  },
  {
    id: 'emeraude', numero: 4, nom: 'Forêt d\'Émeraude', court: 'Émeraude', pret: true, ouvre: 18,
    accroche: 'Une forêt de varech géant, des troncs à slalomer et des rais de lumière verte.',
    creature: { id: 'murene', nom: 'la murène', cri: 'Murène !', conseil: 'Murène ! Écarte-toi quand elle bondit' },
    vignette: ['#d9f27a', '#57c46a', '#167a5a', '#0a3a3a'],
    epreuves: { course: [87, 74.5, 63], perles: [26, 46, 68], traque: [22, 38, 60] },
  },
  {
    id: 'cite', numero: 5, nom: 'Cité Engloutie', court: 'Cité', pret: true, ouvre: 28,
    accroche: 'Des colonnes, des arches et des places noyées. La dernière course de l\'Odyssée.',
    creature: { id: 'gardien', nom: 'le gardien', cri: 'Le gardien !', conseil: 'Gardien ! Écarte-toi quand il charge' },
    vignette: ['#ffe2a8', '#e8a25c', '#3aa6a0', '#16406a'],
    epreuves: { course: [96.5, 82.5, 70], perles: [26, 47, 67], traque: [18, 31, 51] },
  },
];

export const mer = (id) => MERS.find((m) => m.id === id) || MERS[0];
