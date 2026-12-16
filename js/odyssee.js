// SILLAGE - l'Odyssée de Nao : les quatre épreuves de chaque mer, leurs médailles, et l'ouverture des mers.
// Aucun affichage ici. Une mer = 4 épreuves × 3 médailles = 12 médailles ; ce sont elles qui ouvrent la mer suivante.
//   course  le contre-la-montre : le meilleur temps (plus petit, c'est mieux)
//   duel    les rivaux de la mer : une médaille par rival battu, jusqu'à trois (le quatrième est pour la gloire)
//   perles  la Chasse aux perles : le plus de perles en une minute
//   traque  la Traque : tenir le plus longtemps devant la créature de la mer
import { MERS, mer as merDe } from './mers.js';

export const EPREUVES = [
  { id: 'course', nom: 'Course', titre: 'Contre-la-montre', texte: 'Le meilleur temps sur le circuit.' },
  { id: 'duel', nom: 'Duel', titre: 'Duels', texte: 'Bats les rivaux de la mer, un par un.' },
  { id: 'perles', nom: 'Perles', titre: 'Chasse aux perles', texte: 'Une minute. Suis le collier, cueille tout ce que tu peux.' },
  { id: 'traque', nom: 'Traque', titre: 'La Traque', texte: 'Il te suit, de plus en plus vite. Tiens le plus longtemps possible.' },
];
export const epreuve = (id) => EPREUVES.find((e) => e.id === id) || EPREUVES[0];
export const NOMS = ['Bronze', 'Argent', 'Or'], CLASSES = ['bronze', 'argent', 'or'];

/** La Chasse aux perles : sa durée, l'élan que donne chaque perle du collier, et la glisse (secondes pendant lesquelles
    l'eau freine deux fois moins) que donne chaque perle à partir de « serie » perles d'affilée : c'est en ne manquant
    rien qu'on prend de la vitesse, et une perle manquée la fait retomber. */
export const CHASSE = { duree: 60, elan: 1, glisse: 0.4, serie: 5 };
/** La Traque : la créature part « avance » mètres derrière Nao, à « allure » m/s, et gagne « hausse » m/s chaque seconde.
    Elle ne se laisse jamais distancer de plus de « laisse » mètres, et elle est sur Nao quand l'écart tombe sous « prise ».
    Tenir une seconde de plus, c'est donc nager plus vite qu'elle un peu plus longtemps : un joueur qui tient 1 m/s de mieux
    sur le tour gagne 1 / hausse secondes. */
export const TRAQUE = { avance: 30, allure: 10, hausse: 0.1, prise: 1.6, laisse: 30 };

/** L'allure propre de la créature au bout de t secondes, et les mètres qu'elle aurait faits si rien ne la tirait en avant
    (la laisse la fait avancer plus vite que ça quand Nao creuse l'écart : voir js/traque.js). */
export function traqueA(t, T = TRAQUE) {
  return { metres: T.allure * t + 0.5 * T.hausse * t * t - T.avance, vitesse: T.allure + T.hausse * t };
}

/** Les seuils d'une épreuve dans une mer : trois valeurs, bronze, argent, or. */
export function seuils(merId, ep) {
  if (ep === 'duel') return [1, 2, 3];
  const m = merDe(merId);
  return (m.epreuves && m.epreuves[ep]) || [0, 0, 0];
}

/** Le nombre de médailles (0 à 3) que vaut un score. Pour la course, le score est un temps : il faut passer sous le seuil. */
export function medaillesDe(merId, ep, score) {
  if (!(score > 0)) return 0;
  const s = seuils(merId, ep);
  return ep === 'course' ? s.filter((v) => score <= v).length : s.filter((v) => score >= v).length;
}

/** Un score, écrit pour le joueur. */
export function formatScore(ep, v) {
  if (ep === 'perles') return v + (v > 1 ? ' perles' : ' perle');
  if (ep === 'duel') return v + (v > 1 ? ' rivaux battus' : ' rival battu');
  if (!(v > 0)) return '-:--.--';
  const m = Math.floor(v / 60), r = v - m * 60;
  return m + ':' + (r < 10 ? '0' : '') + r.toFixed(2);
}

export class Odyssee {
  /** lire / ecrire : la sauvegarde (un texte). course(mer) : le record de course de la mer, en secondes (0 : aucun).
      duels(mer) : le nombre de rivaux battus dans la mer. Ces deux-là sont rangés ailleurs, avec les fantômes et les duels. */
  constructor(lire, ecrire, course = () => 0, duels = () => 0) {
    this.ecrire = ecrire; this.course = course; this.duels = duels;
    let e = {};
    try { e = JSON.parse(lire() || '{}') || {}; } catch (_) { e = {}; }
    this.scores = e.scores && typeof e.scores === 'object' ? e.scores : {};
    this.tout = !!e.tout;
    this.ici = merDe(e.mer).id;
    this.vues = Array.isArray(e.vues) ? e.vues : ['recif']; // les mers dont l'ouverture a déjà été annoncée
    if (!this.ouverte(this.ici)) this.ici = 'recif';
  }

  ranger() { this.ecrire(JSON.stringify({ mer: this.ici, scores: this.scores, tout: this.tout, vues: this.vues })); }

  /** Le meilleur score d'une épreuve (0 : jamais jouée). */
  score(merId, ep) {
    if (ep === 'course') return this.course(merId) || 0;
    if (ep === 'duel') return this.duels(merId) || 0;
    return (this.scores[merId] && this.scores[merId][ep]) || 0;
  }

  /** Enregistre un score de Chasse ou de Traque. Rend ce qui a changé : record battu ou non, médailles avant et après. */
  noter(merId, ep, valeur) {
    const avant = this.medailles(merId, ep), ancien = this.score(merId, ep), record = valeur > ancien;
    if (record) { (this.scores[merId] = this.scores[merId] || {})[ep] = valeur; this.ranger(); }
    return { record, ancien, avant, apres: this.medailles(merId, ep) };
  }

  medailles(merId, ep) { return medaillesDe(merId, ep, this.score(merId, ep)); }
  /** Les médailles d'une mer, sur 12. */
  medaillesMer(merId) { return EPREUVES.reduce((t, e) => t + this.medailles(merId, e.id), 0); }
  /** Toutes les médailles du voyage. */
  total() { return MERS.reduce((t, m) => t + (m.pret ? this.medaillesMer(m.id) : 0), 0); }
  /** Le plus qu'on puisse avoir aujourd'hui (les mers en chantier ne comptent pas). */
  maximum() { return MERS.filter((m) => m.pret).length * 12; }

  /** La mer est-elle ouverte ? Il faut qu'elle soit prête, et avoir assez de médailles (ou le passe des testeurs). */
  ouverte(merId) { const m = merDe(merId); return m.id === merId && m.pret && (this.tout || this.total() >= m.ouvre); }
  /** Les médailles qui manquent pour ouvrir une mer (0 : elle est ouverte ou en chantier). */
  manque(merId) { const m = merDe(merId); return !m.pret || this.tout ? 0 : Math.max(0, m.ouvre - this.total()); }
  /** La prochaine mer à ouvrir, s'il en reste une de prête. */
  prochaine() { return MERS.find((m) => m.pret && !this.ouverte(m.id)) || null; }
  /** Les mers qui viennent de s'ouvrir et n'ont pas encore été annoncées ; les marque comme vues. */
  nouvelles() {
    const n = MERS.filter((m) => this.ouverte(m.id) && !this.vues.includes(m.id));
    if (n.length) { this.vues.push(...n.map((m) => m.id)); this.ranger(); }
    return n;
  }

  /** Change de mer, si elle est ouverte. */
  aller(merId) {
    if (!this.ouverte(merId)) return false;
    this.ici = merId; this.ranger();
    return true;
  }

  /** Le passe des testeurs : toutes les mers prêtes s'ouvrent, sans toucher aux médailles. */
  toutOuvrir(oui) { this.tout = !!oui; if (!this.ouverte(this.ici)) this.ici = 'recif'; this.ranger(); }
}
