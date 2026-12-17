// SILLAGE - la partie : boucle de jeu, course, caméra, affichage des infos, sons.
import { Moteur, commandesVides, clamp, clamp01, lerp, invLerp, deltaAngle, DEG } from './nage.js';
import { Piste, MONDE, hauteur, distance, veineA, veines, dansSecret, choisirCircuit, perlesChasse, ELAN_ANNEAU, ELAN_PERLE, GLISSE_PERLE } from './recif.js';
import { circuitDe } from './circuits.js';
import { MERS, mer as merDe } from './mers.js';
import { Odyssee, EPREUVES, epreuve as epreuveDe, CHASSE, NOMS, CLASSES, seuils, medaillesDe } from './odyssee.js';
import { Traqueur } from './traque.js';
import { Pilote } from './pilote.js';
import { Rendu, poser } from './rendu.js';
import { Commandes } from './commandes.js';
import { Garage, GAINS, ROBES, SILLAGES, trouver, gainsCourse } from './garage.js';
import { Boutique } from './boutique.js';
import { EcranBoutique, pastilleArticle } from './ecran-boutique.js';
import { Defis, formatReste } from './defi.js';
import { Rivaux, RIVAUX, rival, formatAvance } from './rivaux.js';
import { Predateur, REQUIN } from './predateur.js';
import { Sons } from './son.js';
import { Liaison, nouveauCode, lireCode } from './liaison.js';
import { Versus, hasardCommun } from './versus.js';

const DT = 1 / 60;
const DECOMPTE = 3;
// Chaque mer a son record, son fantôme et son tableau de duels (le récif garde ses clés d'origine).
const cleRecord = (mer) => 'sillage.meilleur.' + mer, cleFantome = (mer) => 'sillage.fantome.' + mer;
const cleRivaux = (mer) => (mer === 'recif' ? CLE_RIVAUX : CLE_RIVAUX + '.' + mer);
const CLE_ODYSSEE = 'sillage.odyssee';
const CLE_APPRIS = 'sillage.appris';
const CLE_SON = 'sillage.son';
const CLE_HALO = 'sillage.halo';
const CLE_CARNET = 'sillage.carnet';
const CLE_GARAGE = 'sillage.garage';
const CLE_BOUTIQUE = 'sillage.boutique'; // les offres du jour et le calendrier des cadeaux
const CLE_DEFI = 'sillage.defi';
const CLE_RIVAUX = 'sillage.rivaux';
const CLE_REQUIN = 'sillage.requin';
const CLE_NOM = 'sillage.nom'; // le nom choisi pour le 1 contre 1
// L'adresse publique du jeu : c'est elle qu'on envoie pour inviter, même si on joue depuis une autre page.
const ADRESSE = 'https://meta-h777.github.io/sillage/';
// La nage a changé (plus rapide, avec du dérapage) : les temps d'avant ne se comparent plus. Changer ce numéro
// efface le record et son fantôme au prochain lancement ; coquillages, garage et rivaux battus restent.
const CLE_NAGE = 'sillage.nage', NAGE = '3';
// Le son est retiré du jeu pour l'instant (17 décembre 2026), à revoir plus tard. SON = true le rend en entier : musique,
// bruitages, boutons et touche M. D'ici là rien n'est joué, ni même téléchargé.
const SON = false;
const SOURD = /[?&]sourd\b/.test(location.search); // essais du son : tout tourne, rien ne sort des haut-parleurs
const MUET = /[?&]muet\b/.test(location.search) || (!SON && !SOURD); // « ?muet » : pour les essais automatiques
// Les temps à battre de chaque mer sont dans js/mers.js (« epreuves ») ; les règles des médailles dans js/odyssee.js.
const podiumDe = (mer) => seuils(mer, 'course').map((temps, k) => ({ nom: CLASSES[k], titre: NOMS[k], temps }));
const majuscule = (t) => t.charAt(0).toUpperCase() + t.slice(1);
const vibrer = (ms) => { try { if (navigator.vibrate) navigator.vibrate(ms); } catch (_) { /* pas de vibreur */ } };

const $ = (id) => document.getElementById(id);
// Une page d'accueil restée en mémoire du navigateur n'a pas les écrans que ce fichier attend : on la recharge une fois.
if (!document.getElementById('versus') || !document.getElementById('carte')) {
  let deja = true;
  try { deja = sessionStorage.getItem('sillage.rechargee') === 'carte'; sessionStorage.setItem('sillage.rechargee', 'carte'); } catch (_) { /* pas de mémoire : on ne boucle pas */ }
  if (!deja) location.reload();
}

const el = {
  jeu: $('jeu'), zone: $('zone'), hud: $('hud'), tour: $('tour'), record: $('record'), chrono: $('chrono'), passage: $('passage'),
  vitesse: $('vitesse'), souffle: $('souffle'), jauge: $('jauge'), souffleTitre: $('souffle-titre'), rythme: $('rythme'), pulsation: $('pulsation'),
  qualite: $('qualite'), message: $('message'), alerte: $('alerte'), joyBase: $('joy-base'), joyPouce: $('joy-pouce'), joyRepos: $('joy-repos'),
  titre: $('titre'), plonger: $('plonger'), lagon: $('lagon'), fondu: $('fondu'), jouer: $('jouer'), arrivee: $('arrivee'), arriveeTitre: $('arrivee-titre'), arriveeTemps: $('arrivee-temps'),
  arriveeDetail: $('arrivee-detail'), rejouer: $('rejouer'), son: $('son'), recommencer: $('recommencer'), chargement: $('chargement'), aide: $('aide'), aideSon: $('aide-son'),
  objectif: $('objectif'), etiquette: $('etiquette'), lecon: $('lecon'), leconEtape: $('lecon-etape'), leconTexte: $('lecon-texte'), leconPas: $('lecon-pas'),
  passer: $('passer'), palmares: $('palmares'), revoir: $('revoir'), podium: $('podium'), arriveeSuite: $('arrivee-suite'),
  halo: $('halo'), son2: $('son-2'), lagonObjectif: $('lagon-objectif'), lagonMedailles: $('lagon-medailles'), versLagon: $('vers-lagon'),
  reglages: $('reglages'), ouvrirReglages: $('ouvrir-reglages'), reglagesFermer: $('reglages-fermer'),
  defi: $('defi'), ouvrirDefi: $('ouvrir-defi'), defiNom: $('defi-nom'), defiTexte: $('defi-texte'), defiGain: $('defi-gain'), defiSerie: $('defi-serie'),
  defiEtat: $('defi-etat'), defiJouer: $('defi-jouer'), defiFermer: $('defi-fermer'), defiSuivi: $('defi-suivi'),
  rivaux: $('rivaux'), ouvrirRivaux: $('ouvrir-rivaux'), rivauxResume: $('rivaux-resume'), rivauxListe: $('rivaux-liste'), rivalTexte: $('rival-texte'),
  versus: $('versus'), ouvrirVersus: $('ouvrir-versus'), versusTitre: $('versus-titre'), versusTexte: $('versus-texte'), versusCode: $('versus-code'),
  versusNomLigne: $('versus-nom-ligne'), versusNom: $('versus-nom'), versusAction: $('versus-action'), versusRejoindre: $('versus-rejoindre'),
  versusSaisie: $('versus-saisie'), versusEntrer: $('versus-entrer'), versusFermer: $('versus-fermer'), pauseTitre: $('pause-titre'),
  rivalDefier: $('rival-defier'), rivauxFermer: $('rivaux-fermer'), nomRival: $('nom-rival'), danger: $('danger'), sonar: $('sonar'), repere: $('repere-requin'), repereMetres: $('repere-metres'),
  bientot: $('bientot'), bientotTitre: $('bientot-titre'), bientotTexte: $('bientot-texte'), bientotFermer: $('bientot-fermer'),
  ouvrirBoutique: $('ouvrir-boutique'),
  garage: $('garage'), ouvrirGarage: $('ouvrir-garage'), garageRetour: $('garage-retour'), etal: $('etal'), ficheNom: $('fiche-nom'), ficheTexte: $('fiche-texte'),
  garageAction: $('garage-action'), arriveeGain: $('arrivee-gain'), gainTotal: $('gain-total'), gainDetail: $('gain-detail'), versGarage: $('vers-garage'),
  pause: $('pause'), pauseBouton: $('pause-bouton'), reprendre: $('reprendre'), pauseLagon: $('pause-lagon'),
  barreTours: $('barre-tours'), barreFantome: $('barre-fantome'), ecart: $('ecart'),
  carnet: $('carnet'), carnetTexte: $('carnet-texte'), ouvrirCarnet: $('ouvrir-carnet'), ouvrirCarnet2: $('ouvrir-carnet-2'),
  carnetCopier: $('carnet-copier'), carnetNouveau: $('carnet-nouveau'), carnetFermer: $('carnet-fermer'),
  // L'Odyssée : la mer et ses épreuves sur la carte de course, la carte des mers, l'annonce d'une mer ouverte, le voile du voyage.
  merNom: $('mer-nom'), merRang: $('mer-rang'), ouvrirCarte: $('ouvrir-carte'), epreuves: $('epreuves'), epreuveTitre: $('epreuve-titre'), duels: $('duels'),
  carte: $('carte'), carteRetour: $('carte-retour'), carteMers: $('carte-mers'), carteTotal: $('carte-total'), toutOuvrir: $('tout-ouvrir'), rivauxMer: $('rivaux-mer'),
  annonce: $('annonce'), annonceTitre: $('annonce-titre'), annonceTexte: $('annonce-texte'), annonceAller: $('annonce-aller'), annonceFermer: $('annonce-fermer'),
  merVoile: $('mer-voile'), merVoileRang: $('mer-voile-rang'), merVoileNom: $('mer-voile-nom'), merVoileTexte: $('mer-voile-texte'),
};

function formatTemps(s) {
  if (!(s > 0)) return '-:--.--';
  const m = Math.floor(s / 60), r = s - m * 60;
  return m + ':' + (r < 10 ? '0' : '') + r.toFixed(2);
}

/** Un écart au fantôme : « −0,42 » devant lui, « +1,10 » derrière. */
/** Une couleur de robe (trois valeurs de 0 à 1) pour la page. */
function couleur(c) { return 'rgb(' + c.map((v) => Math.round(v * 255)).join(',') + ')'; }

function formatEcart(s) {
  const v = Math.abs(s).toFixed(2).replace('.', ',');
  return (v === '0,00' ? '±' : s < 0 ? '−' : '+') + v;
}

function memoire(cle, valeur) {
  try {
    if (valeur === undefined) return localStorage.getItem(cle);
    localStorage.setItem(cle, valeur);
  } catch (_) { /* stockage indisponible : le jeu marche sans */ }
  return null;
}

// Le son et la musique vivent dans son.js : une partition adaptative calée sur le rythme de nage.

// ------------------------------------------------------------------ carnet de test
// Ce que le joueur a fait, gardé sur l'appareil seulement : rien n'est envoyé nulle part.
function carnetVide() {
  return { etapes: [null, null, null], ecole: '', lancees: 0, finies: 0, relances: 0, rejouees: 0, temps: [], parfaits: 0, bons: 0, rates: 0, premierParfait: null, chaine: 0, chocs: 0, sauts: 0, jeu: 0, achats: 0 };
}
function lireCarnet() {
  try { return Object.assign(carnetVide(), JSON.parse(memoire(CLE_CARNET) || '{}')); } catch (_) { return carnetVide(); }
}

// ------------------------------------------------------------------ vitrine du Garage
function coquillage() {
  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg'), use = document.createElementNS(NS, 'use');
  svg.setAttribute('class', 'coq'); svg.setAttribute('viewBox', '0 0 24 24'); svg.setAttribute('aria-hidden', 'true');
  use.setAttribute('href', '#coquillage');
  svg.append(use);
  return svg;
}
// ------------------------------------------------------------------ outils de lissage
function amortir(actuel, cible, vit, temps, dt) {
  const omega = 2 / Math.max(0.0001, temps), x = omega * dt, e = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x);
  const ecart = actuel - cible, tmp = (vit.v + omega * ecart) * dt;
  vit.v = (vit.v - omega * tmp) * e;
  let sortie = cible + (ecart + tmp) * e;
  if ((cible - actuel > 0) === (sortie > cible)) { sortie = cible; vit.v = 0; }
  return sortie;
}
const amortirAngle = (a, cible, vit, temps, dt) => amortir(a, a + deltaAngle(a, cible), vit, temps, dt);

// ------------------------------------------------------------------ partie
// Les plans de présentation. tour : angle autour de Nao (0 dans son dos, 180 face à lui) ; recul et haut : distance et hauteur
// de la caméra ; vise : ce qu'elle regarde (0 Nao, 1 le récif devant lui) ; champ : ouverture ; balance : va-et-vient dans les menus.
const PLANS = {
  titre:    { tour: 24, recul: 3.9, haut: 1.25, vise: 0.6, champ: 56, balance: 10 },
  lagon:    { tour: 26, recul: 3.8, haut: 1.2, vise: 0.6, champ: 56, balance: 10 },
  robes:    { tour: 118, recul: 4.0, haut: 0.7, vise: 0, champ: 44, balance: 9 },
  sillages: { tour: 24, recul: 4.4, haut: 1.0, vise: 0, champ: 44, balance: 9 },
  depart:   { tour: 24, recul: 4.2, haut: 1.3, vise: 0.6, champ: 58, balance: 0 },
  arrivee:  { tour: 32, recul: 4.4, haut: 1.4, vise: 0.5, champ: 58, balance: 0 },
};

class Partie {
  constructor() {
    // La nage a changé : les records d'avant ne se comparent plus (voir NAGE). On les efface, dans toutes les mers.
    if (memoire(CLE_NAGE) !== NAGE) {
      try { Object.keys(localStorage).filter((k) => k.startsWith('sillage.meilleur.') || k.startsWith('sillage.fantome.')).forEach((k) => localStorage.removeItem(k)); } catch (_) { /* rien à effacer */ }
      memoire(CLE_NAGE, NAGE);
    }
    // L'Odyssée : les médailles de chaque épreuve dans chaque mer, et les mers qu'elles ouvrent. Les records de course et
    // les rivaux battus sont rangés mer par mer ; elle les lit pour compter.
    this.recordsMer = {}; this.rivauxMer = {}; this.parcoursMer = {};
    this.odyssee = new Odyssee(() => memoire(CLE_ODYSSEE), (t) => { if (!this.fige) memoire(CLE_ODYSSEE, t); },
      (id) => this.recordDe(id), (id) => Math.min(3, this.rivauxDe(id).battus.length));
    // La mer où l'on se trouve : celle de la dernière visite (ou celle de l'adresse, pour les essais : ?mer=glaces).
    const voulue = (/[?&]mer=([a-z]+)/.exec(location.search) || [])[1];
    this.mer = merDe(voulue && merDe(voulue).id === voulue && merDe(voulue).pret ? voulue : this.odyssee.ici);
    this.epreuve = 'course';     // l'épreuve choisie au Lagon : course, duel, perles ou traque
    this.mode = 'course';        // ce qui va se jouer : course (contre-la-montre ou duel), perles, traque
    this.genre = 'course';       // le mode de la partie en cours (la promenade des menus est une course sans enjeu)
    this.cache = {};
    this.moteur = new Moteur();
    this.moteur.monde = MONDE;
    this.duel = null; this.trace = null; this.parcours = null;
    this.installerMer();
    this.rendu = new Rendu(el.jeu, this.piste, this.mer.id);
    this.commandes = new Commandes(el.zone);
    this.requinAvant = null; this.traqueAvant = null; this.danger = 0; this.secousse = 0;
    this.creaturesVues = {}; // combien de fois chaque créature a été croisée : les trois premières fois, l'alerte dit quoi faire
    this.sons = new Sons({ muet: MUET, sourd: SOURD, lire: () => memoire(CLE_SON), ecrire: (v) => memoire(CLE_SON, v), theme: './musique/menu.mp3', mer: this.mer.id });
    document.addEventListener('pointerdown', () => this.sons.geste(), { passive: true }); // le thème du menu ne peut démarrer que sous le doigt
    this.demo = true;            // écran-titre et Lagon : Nao se promène tout seul sur le récif
    this.ecran = 'titre';        // titre, lagon, garage, jeu
    this.etat = 'decompte';      // decompte, course, arrivee
    this.avant = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0 };
    this.cam = { face: 0, ox: 0, oy: 0, tour: 24, recul: 3.9, haut: 1.25, vise: 0.6, champ: 56, yaw: 0, pitch: 0, roll: 0, dist: 3, fov: 62, vy: { v: 0 }, vp: { v: 0 }, px: { v: 0 }, py: { v: 0 }, pz: { v: 0 }, pret: false };
    this.visuel = { roulis: 0, phase: 0, amplitude: 0, inclinaison: 0 };
    this.mine = { rx: 0, ry: 0, attention: 0, clin: 0, prochainClin: 2, double: false, joie: 0, fronce: 0, penche: 0 };
    this.message = { jusqua: 0 }; this.qualite = { jusqua: 0 }; this.passage = { jusqua: 0 };
    this.acc = 0; this.dernier = 0; this.horloge = 0;
    this.mesure = { somme: 0, n: 0, attente: 3 };
    this.bulles = 0;
    this.ecole = null;           // apprentissage en jouant : { etape, fait, but, temps }
    this.appris = memoire(CLE_APPRIS) === '1';
    this.carnet = lireCarnet();
    // Le Garage : la bourse de coquillages, ce que Nao possède et ce qu'il porte.
    this.defis = new Defis(() => memoire(CLE_DEFI), (t) => { if (!this.fige) memoire(CLE_DEFI, t); });
    // Les duels : le tableau de chasse, le rival défié (rien : contre-la-montre) et les courses enregistrées des rivaux.
    this.rival = null; this.suivi = null; this.duelSuivant = null; this.rivalArrive = false;
    // Le 1 contre 1 : un autre joueur, en direct. enVersus : la course en cours (ou sa carte d'arrivée) est un duel entre joueurs.
    this.versus = new Versus({
      version: NAGE, moi: { nom: memoire(CLE_NOM) || '', robe: '' }, // la robe est lue au moment de créer ou de rejoindre un duel
      change: () => this.afficherVersus(), partir: (dans, graine) => this.partirVersus(dans, graine),
      dire: (texte) => this.dire(texte, 'blanc', 2, 'moyen'),
    });
    this.enVersus = false; this.versusGo = 0; this.versusTop = 0; this.versusFete = false;
    this.invitation = /[?&]duel=/i.test(location.search) ? lireCode(location.search) : ''; // arrivé par un lien d'invitation : on ira droit au duel
    this.garage = new Garage(() => memoire(CLE_GARAGE), (t) => { if (!this.fige) memoire(CLE_GARAGE, t); }, medaillesDe('recif', 'course', this.recordDe('recif')));
    this.majPalmares();
    this.rayon = 'robe';
    this.choix = { robe: this.garage.porte.robe, sillage: this.garage.porte.sillage }; // ce qui est regardé dans la vitrine
    this.porterTenue();
    // La Boutique : les offres et le cadeau du jour. Elle essaie ses articles sur Nao, comme le Garage.
    this.boutique = new Boutique(() => memoire(CLE_BOUTIQUE), (t) => { if (!this.fige) memoire(CLE_BOUTIQUE, t); });
    this.rayonEssai = null;
    this.ecranBoutique = new EcranBoutique({
      garage: this.garage, boutique: this.boutique, vibrer, sons: { reussi: () => this.sons.reussi() },
      essayer: (rayon, a) => this.essayerTenue(rayon, a),
      surChange: () => this.afficherBourse(true),
      surFerme: () => this.fermerBoutique(),
      versGarage: (rayon, id) => this.ouvrirGarage(rayon, id),
    });
    this.chaineMax = 0; this.anneauxPasses = 0; this.dernierCoeur = 0; this.battementPrec = -10;
    this.enPause = false; this.reprise = 0;   // pause : la course est figée ; reprise : le « 3, 2, 1 » avant de repartir
    this.fin = null; this.fete = null;        // séquence de fin : le résultat arrive ligne par ligne, Nao fête
    this.brancher();
    this.recommencer();
  }

  // ------------------------------------------------------------------ les mers de l'Odyssée
  /** Le record de course d'une mer (0 : aucun). */
  recordDe(id) {
    if (!(id in this.recordsMer)) this.recordsMer[id] = parseFloat(memoire(cleRecord(id))) || 0;
    return this.recordsMer[id];
  }
  /** Le tableau de duels d'une mer. */
  rivauxDe(id) {
    return this.rivauxMer[id] || (this.rivauxMer[id] = new Rivaux(() => memoire(cleRivaux(id)), (t) => { if (!this.fige) memoire(cleRivaux(id), t); }));
  }
  /** Le nombre de médailles que vaut un temps de course, dans la mer où l'on est. */
  medailles(t) { return medaillesDe(this.mer.id, 'course', t); }
  /** Les médailles de course du récif : c'est sur elles que se règlent le défi du jour et la robe « Soleil d'or ». */
  medaillesRecif() { return medaillesDe('recif', 'course', this.recordDe('recif')); }
  /** Dit au Garage où en est le voyage : certaines robes se méritent (médailles du récif, d'une mer, ou de toute l'Odyssée). */
  majPalmares() {
    if (!this.garage) return;
    this.garage.medailles = this.medaillesRecif();
    const p = { total: this.odyssee.total() };
    for (const m of MERS) if (m.pret) p[m.id] = this.odyssee.medaillesMer(m.id);
    this.garage.palmares = p;
  }
  /** Les mers ouvertes en ce moment. */
  mersOuvertes() { return MERS.filter((m) => this.odyssee.ouverte(m.id)); }

  /** Tout ce qui dépend de la mer, côté jeu : le circuit, son pilote, son prédateur, le record, le fantôme, les rivaux, la musique. */
  installerMer() {
    const id = this.mer.id;
    if (this.sons) this.sons.mer(id);
    this.tours = choisirCircuit(circuitDe(id)).tours;
    this.piste = new Piste();
    this.pilote = new Pilote(this.moteur, this.piste);
    this.requin = new Predateur(this.piste, this.requin ? this.requin.hasard : Math.random);
    this.traqueur = new Traqueur(this.piste);
    this.podium = podiumDe(id);
    this.record = this.recordDe(id);
    this.fantomeRecord = null;
    try { this.fantomeRecord = JSON.parse(memoire(cleFantome(id)) || 'null'); } catch (_) { this.fantomeRecord = null; }
    this.rivaux = this.rivauxDe(id);
    this.rivalVu = this.rivaux.prochain().id;
    this.duel = null; this.trace = null;
    // Les courses enregistrées des rivaux de cette mer (voir essais/fabriquer_rivaux.mjs).
    this.parcours = this.parcoursMer[id] || null;
    if (!this.parcours) {
      fetch('./modeles/' + (id === 'recif' ? 'rivaux.json' : 'rivaux-' + id + '.json')).then((r) => (r.ok ? r.json() : null)).then((d) => {
        this.parcoursMer[id] = d;
        if (this.mer.id === id) { this.parcours = d; this.afficherPalmares(); }
      }).catch(() => { /* sans ses rivaux, la mer garde ses trois autres épreuves */ });
    }
    this.majBarre();
  }

  /** Change de mer, tout de suite : circuit, décor, lumière, faune, records. Rend vrai si l'on a bougé. */
  allerA(id) {
    const m = merDe(id);
    if (m.id !== id || id === this.mer.id || !this.odyssee.aller(id)) return false; // inconnue, déjà là, ou encore fermée
    this.mer = m;
    this.installerMer();
    this.rendu.changerMer(id, this.piste);
    this.demo = true;
    this.recommencer();
    this.afficherPalmares();
    return true;
  }

  /** Le voyage vers une autre mer : un écran à son nom, le temps de bâtir son décor ; « puis » est appelé une fois arrivé. */
  voyager(id, puis) {
    const m = merDe(id);
    if (id === this.mer.id) { if (puis) puis(); return; }
    if (m.id !== id || !this.odyssee.ouverte(id)) return; // inconnue ou encore fermée : on ne bouge pas
    if (!el.merVoile) { this.allerA(id); if (puis) puis(); return; }
    el.merVoileRang.textContent = 'Mer ' + m.numero + ' sur ' + MERS.length;
    el.merVoileNom.textContent = m.nom;
    el.merVoileTexte.textContent = m.accroche;
    m.vignette.forEach((c, k) => el.merVoile.style.setProperty('--c' + (k + 1), c));
    el.merVoile.classList.remove('part');
    el.merVoile.hidden = false;
    clearTimeout(this.voyage);
    // Deux temps : le voile s'affiche, puis la mer se bâtit dessous (une demi-seconde sur téléphone), puis il se lève.
    this.voyage = setTimeout(() => {
      this.allerA(id);
      this.voyage = setTimeout(() => {
        el.merVoile.classList.add('part');
        this.voyage = setTimeout(() => { el.merVoile.hidden = true; }, 460);
        if (puis) puis();
      }, 900);
    }, 90);
  }

  /** La barre du haut de l'écran : un segment par tour en course, trois segments (bronze, argent, or) dans les autres épreuves. */
  majBarre() {
    if (!el.barreTours) return;
    const n = this.mode === 'course' ? this.tours : 3;
    const segments = [...el.barreTours.querySelectorAll('i')];
    if (segments.length !== n) {
      segments.forEach((x) => x.remove());
      for (let i = 0; i < n; i++) { const x = document.createElement('i'); x.append(document.createElement('b')); el.barreTours.insertBefore(x, el.barreFantome); }
    }
    el.barreTours.dataset.genre = this.mode === 'course' ? 'tours' : 'medailles';
    this.cache.barre = -1;
  }

  brancher() {
    const m = this.moteur, r = this.rendu;
    const queue = (dist) => { const f = m.avant({}); return [m.pos.x - f.x * dist, m.pos.y - f.y * dist, m.pos.z - f.z * dist]; };
    m.evenements.battement = (q) => {
      const enRythme = m.lastKickTime - this.battementPrec <= m.T.beatPeriod * 2;
      const perdue = this.chainePrec >= 3 && m.chain === 0;
      this.battementPrec = m.lastKickTime;
      this.chainePrec = m.chain;
      if (!this.demo) {
        const texte = perdue ? 'Chaîne perdue' : q === 2 ? (m.chain >= 2 ? 'Parfait ×' + m.chain : 'Parfait') : q === 1 ? 'Bon' : 'Raté';
        this.afficherQualite(texte, q === 2 ? 'or' : q === 1 ? 'blanc' : 'rate');
        this.sons.battement(q, m.chain);
        this.sons.intensite(m.chain); if (q === 2) this.cam.coup = Math.max(this.cam.coup || 0, 1.8);
        this.sons.guide(m.T.beatPeriod - (m.clock - m.lastKickTime));
        vibrer(q === 2 ? 18 : q === 1 ? 8 : 0);
        this.chaineMax = Math.max(this.chaineMax, m.chain);
        this.noter((c) => {
          if (q === 2) c.parfaits++; else if (q === 1) c.bons++; else c.rates++;
          if (q === 2 && c.premierParfait === null) c.premierParfait = Math.round(c.jeu);
          c.chaine = Math.max(c.chaine, m.chain);
        });
        if (this.ecole && this.ecole.etape === 2) { this.ecole.touche = true; if (enRythme && q >= 1) this.ecole.fait++; }
      }
      const [x, y, z] = queue(1.1);
      r.gerbe(x, y, z, (q === 2 ? 9 : 5) + m.chain, 1.2, 0);
    };
    m.evenements.respire = () => { if (this.ecole && this.ecole.etape === 3) this.ecole.fait++; };
    m.evenements.vrilleBonus = (parfait) => { if (!this.demo) this.dire(parfait ? 'Vrille parfaite  +3 m/s' : 'Vrille  +1,5 m/s', parfait ? 'or' : 'lagon', 1.1, 'moyen'); };
    m.evenements.choc = (angle) => {
      if (angle >= m.T.frontalAngle && !this.demo) {
        this.dire('Choc !', 'rouge', 0.8, 'moyen'); this.sons.choc(); vibrer(60);
        this.chainePrec = 0; this.sons.intensite(0);
        this.chocs++;
        this.noter((c) => { c.chocs++; });
      }
      r.gerbe(m.pos.x, m.pos.y, m.pos.z, 8, 2.2, 0);
    };
    m.evenements.saut = () => {
      if (!this.demo) { this.afficherQualite('Saut', 'lagon'); this.sons.plouf(); this.sons.guide(0); this.noter((c) => { c.sauts++; }); }
      r.gerbe(m.pos.x, 0, m.pos.z, 26, 2.6, 1);
    };
    m.evenements.entree = (q) => {
      r.gerbe(m.pos.x, 0, m.pos.z, 30, 3.0, 1);
      r.gerbe(m.pos.x, -0.5, m.pos.z, 22, 2.4, 0);
      if (this.demo) return;
      this.sons.plouf();
      if (q === 'propre' || q === 'propreVrille') this.propres++;
      if (q === 'propreVrille') this.dire('Vrille + entrée propre  +4 m/s', 'or', 1.3, 'moyen');
      else if (q === 'propre') this.dire('Entrée propre  +2,5 m/s', 'lagon', 1.1, 'moyen');
      else if (q === 'plat') this.dire('À plat !', 'rouge', 0.9, 'moyen');
    };

    el.titre.addEventListener('click', () => this.plonger());
    el.jouer.addEventListener('click', () => this.jouer());
    // L'Odyssée : choisir l'épreuve, ouvrir la carte des mers, partir pour une autre mer.
    if (el.epreuves) el.epreuves.addEventListener('click', (e) => {
      const b = e.target.closest && e.target.closest('.epreuve');
      if (b) { this.epreuve = epreuveDe(b.dataset.epreuve).id; this.afficherPalmares(); }
    });
    if (el.carte) {
      el.ouvrirCarte.addEventListener('click', () => this.ouvrirCarte());
      el.carteRetour.addEventListener('click', () => this.fermerCarte());
      el.carteMers.addEventListener('click', (e) => {
        const b = e.target.closest && e.target.closest('button[data-mer]');
        if (!b || b.disabled) return;
        this.fermerCarte();
        this.voyager(b.dataset.mer);
      });
    }
    if (el.annonce) {
      el.annonceFermer.addEventListener('click', () => { el.annonce.hidden = true; });
      el.annonceAller.addEventListener('click', () => { el.annonce.hidden = true; this.voyager(el.annonce.dataset.mer); });
    }
    // Le passe des testeurs : toutes les mers prêtes s'ouvrent, sans toucher aux médailles.
    if (el.toutOuvrir) el.toutOuvrir.addEventListener('click', () => {
      this.odyssee.toutOuvrir(!this.odyssee.tout);
      if (!this.odyssee.ouverte(this.mer.id)) this.voyager('recif');
      this.afficherPalmares();
    });
    if (el.rivaux) {
      el.ouvrirRivaux.addEventListener('click', () => { this.rivalVu = this.rivaux.prochain().id; this.afficherRivaux(); el.rivaux.hidden = false; el.rivalDefier.focus({ preventScroll: true }); });
      el.rivauxFermer.addEventListener('click', () => { el.rivaux.hidden = true; });
      el.rivauxListe.addEventListener('click', (e) => {
        const b = e.target.closest && e.target.closest('.rival');
        if (!b || b.disabled) return;
        this.rivalVu = b.dataset.rival;
        this.afficherRivaux();
      });
      el.rivalDefier.addEventListener('click', () => { if (this.parcours) this.lancer(this.rivalVu); });
    }
    // « if » : une page d'accueil restée en mémoire du navigateur n'a pas encore le panneau du 1 contre 1.
    if (el.versus) {
      el.ouvrirVersus.addEventListener('click', () => this.ouvrirVersus());
      el.versusAction.addEventListener('click', () => this.agirVersus());
      el.versusEntrer.addEventListener('click', () => this.rejoindreVersus(lireCode(el.versusSaisie.value)));
      el.versusSaisie.addEventListener('keydown', (e) => { if (e.key === 'Enter') this.rejoindreVersus(lireCode(el.versusSaisie.value)); });
      el.versusFermer.addEventListener('click', () => this.fermerVersus());
      if (this.invitation && el.plonger) el.plonger.textContent = 'Touche pour rejoindre le duel';
    }
    el.revoir.addEventListener('click', () => { el.reglages.hidden = true; this.appris = false; this.lancer(); });
    el.rejouer.addEventListener('click', () => {
      if (this.enVersus && this.versus.relie) { this.versus.pret(true); return; } // la revanche part quand les deux la demandent
      this.noter((c) => { c.rejouees++; }); this.fondu(); this.rejouer();
    });
    el.versLagon.addEventListener('click', () => this.montrerLagon());
    if (el.garage) {
      el.ouvrirGarage.addEventListener('click', () => this.ouvrirGarage());
      el.garageRetour.addEventListener('click', () => this.fermerGarage());
      el.versGarage.addEventListener('click', () => { const o = this.aPortee(); this.montrerLagon(); this.ouvrirGarage(o && o.rayon, o && o.article.id); });
      document.querySelectorAll('#rayons [data-rayon]').forEach((b) => b.addEventListener('click', () => { this.rayon = b.dataset.rayon; this.afficherGarage(); }));
      el.etal.addEventListener('click', (e) => {
        const t = e.target.closest('.tuile');
        if (t) { this.choix[this.rayon] = t.dataset.id; this.afficherGarage(); }
      });
      el.garageAction.addEventListener('click', () => this.agirGarage());
    }
    if (el.ouvrirBoutique) el.ouvrirBoutique.addEventListener('click', () => this.ouvrirBoutique());
    el.ouvrirReglages.addEventListener('click', () => { el.reglages.hidden = false; });
    el.reglagesFermer.addEventListener('click', () => { el.reglages.hidden = true; });
    el.son2.addEventListener('click', () => this.basculerSon());
    // Les lieux pas encore ouverts disent ce qui arrive, au lieu de ne rien faire.
    document.querySelectorAll('.onglet[data-bientot]').forEach((b) => b.addEventListener('click', () => {
      el.bientotTitre.textContent = b.textContent.trim();
      el.bientotTexte.textContent = b.dataset.bientot;
      el.bientot.hidden = false;
    }));
    el.bientotFermer.addEventListener('click', () => { el.bientot.hidden = true; });
    if (el.defi) {
      el.ouvrirDefi.addEventListener('click', () => { this.afficherDefi(); el.defi.hidden = false; el.defiJouer.focus({ preventScroll: true }); });
      el.defiFermer.addEventListener('click', () => { el.defi.hidden = true; });
      el.defiJouer.addEventListener('click', () => this.jouerDefi());
    }
    // Chaque bouton répond : une petite bulle et une vibration courte.
    document.addEventListener('click', (e) => {
      const b = e.target.closest && e.target.closest('button');
      if (!b) return;
      this.sons.touche(); vibrer(8);
      if (this.ecran === 'jeu') b.blur(); // sinon la barre d'espace, qui sert à battre, rappuierait sur ce bouton
    });
    el.recommencer.addEventListener('click', () => {
      if (this.demo || this.ecole) return;
      if (this.etat === 'course') this.noter((c) => { c.relances++; });
      this.fondu();
      this.recommencer();
    });
    if (el.pause) {
      el.pauseBouton.addEventListener('click', () => this.pauser());
      el.reprendre.addEventListener('click', () => this.reprendre());
      el.pauseLagon.addEventListener('click', () => this.montrerLagon());
    }
    // Séquence de fin : un toucher n'importe où montre tout le résultat d'un coup.
    el.arrivee.addEventListener('pointerdown', () => this.passerFin());
    el.passer.addEventListener('click', () => { if (this.ecole) this.finirEcole('passé'); });
    el.son.addEventListener('click', () => this.basculerSon());
    this.rendu.halo.voulu = memoire(CLE_HALO) !== '0';
    this.afficherHalo();
    // « if » : une page d'accueil restée en mémoire du navigateur peut ne pas encore avoir ce bouton.
    if (el.halo) el.halo.addEventListener('click', () => {
      const h = this.rendu.halo;
      h.voulu = !h.voulu;
      h.coupe = false; // le joueur le redemande : on lui redonne sa chance
      memoire(CLE_HALO, h.voulu ? '1' : '0');
      this.afficherHalo();
    });
    el.ouvrirCarnet.addEventListener('click', () => this.montrerCarnet());
    el.ouvrirCarnet2.addEventListener('click', () => this.montrerCarnet());
    el.carnetFermer.addEventListener('click', () => { el.carnet.hidden = true; });
    el.carnetCopier.addEventListener('click', () => {
      try { navigator.clipboard.writeText(el.carnetTexte.textContent).then(() => { el.carnetCopier.textContent = 'Copié'; }).catch(() => {}); } catch (_) { /* copie refusée */ }
    });
    el.carnetNouveau.addEventListener('click', () => {
      // Remet l'appareil à neuf pour le testeur suivant : apprentissage, records, médailles, mers ouvertes, bourse et carnet.
      this.fige = true; // plus rien ne doit être réécrit pendant le rechargement
      try { Object.keys(localStorage).filter((k) => k.startsWith('sillage.') && ![CLE_SON, CLE_HALO, CLE_NOM, CLE_NAGE].includes(k)).forEach((k) => localStorage.removeItem(k)); } catch (_) { /* rien à effacer */ }
      location.reload();
    });
    window.addEventListener('keydown', (e) => {
      if (e.repeat || (e.target && e.target.tagName === 'INPUT')) return; // dans un champ, on écrit
      if (e.code === 'KeyR' && !this.demo && !this.ecole && !this.enVersus) this.recommencer();
      if (SON && e.code === 'KeyM') this.basculerSon();
      const panneau = !el.reglages.hidden || !el.bientot.hidden || !el.carnet.hidden || !el.defi.hidden || !el.rivaux.hidden || !!(el.versus && !el.versus.hidden) || !!(el.carte && !el.carte.hidden) || !!(el.annonce && !el.annonce.hidden);
      if (e.code === 'KeyP' && !panneau) { if (this.enPause) this.reprendre(); else this.pauser(); return; }
      if (this.fin && !this.fin.fini && e.code !== 'Enter') this.passerFin();
      if (e.code === 'Escape') {
        if (el.versus && !el.versus.hidden) this.fermerVersus();
        else if (panneau) { el.reglages.hidden = el.bientot.hidden = el.carnet.hidden = el.defi.hidden = el.rivaux.hidden = true; if (el.carte) el.carte.hidden = true; if (el.annonce) el.annonce.hidden = true; }
        else if (this.ecran === 'garage') this.fermerGarage();
        else if (this.ecran === 'boutique') this.ecranBoutique.fermer();
        else if (this.enPause) this.reprendre();
        else if (this.etat === 'arrivee' && !this.demo) this.montrerLagon();
        else this.pauser();
      }
      else if (panneau || (e.target.closest && e.target.closest('button'))) return; // le bouton qui a le focus s'occupe de la touche
      else if ((e.code === 'Enter' || e.code === 'Space') && this.ecran === 'titre') { e.preventDefault(); this.plonger(); }
      else if ((e.code === 'Enter' || e.code === 'Space') && this.ecran === 'lagon') this.jouer();
      else if (e.code === 'Enter' && this.etat === 'arrivee') this.rejouer();
    });
    window.addEventListener('resize', () => { this.rendu.redimensionner(); this.cadreSonar = true; });
    // Le téléphone passe à autre chose (appel, notification, autre appli) : la course se met en pause toute seule.
    document.addEventListener('visibilitychange', () => { this.dernier = 0; this.sons.veille(document.hidden); if (document.hidden) { this.rangerCarnet(); this.pauser(); } });
    this.afficherSon();
    this.afficherPalmares();
  }

  // ------------------------------------------------------------------ carnet de test
  noter(f, auMenu) { if (!this.auto && (!this.demo || auMenu)) { f(this.carnet); this.carnetSale = true; } }
  rangerCarnet() { if (this.carnetSale && !this.fige) { this.carnetSale = false; memoire(CLE_CARNET, JSON.stringify(this.carnet)); } }
  montrerCarnet() {
    this.rangerCarnet();
    const c = this.carnet, total = c.parfaits + c.bons + c.rates, pc = (v) => (total ? Math.round(v / total * 100) : 0) + ' %';
    const noms = ['diriger', 'battre', 'respirer'];
    const etapes = c.etapes.map((t, i) => noms[i] + ' ' + (t === null ? 'non fait' : t + ' s')).join(', ');
    el.carnetTexte.textContent = [
      'Apprentissage : ' + (c.ecole || 'pas commencé') + ' (' + etapes + ')',
      'Courses : ' + c.lancees + ' lancées, ' + c.finies + ' finies',
      'Recommencées en route : ' + c.relances + ' · Rejouées après l\'arrivée : ' + c.rejouees,
      'Temps : ' + (c.temps.length ? c.temps.map(formatTemps).join(', ') : 'aucun'),
      'Battements : ' + total + ' · parfaits ' + pc(c.parfaits) + ' · bons ' + pc(c.bons) + ' · ratés ' + pc(c.rates),
      'Premier « Parfait » : ' + (c.premierParfait === null ? 'jamais' : 'après ' + c.premierParfait + ' s de jeu'),
      'Plus longue chaîne : ' + c.chaine + ' · Chocs : ' + c.chocs + ' · Sauts : ' + c.sauts,
      'Temps de jeu : ' + Math.floor(c.jeu / 60) + ' min ' + Math.round(c.jeu % 60) + ' s',
      'Coquillages en bourse : ' + this.garage.coquillages + ' · Achats au Garage : ' + c.achats + ' · Tenue : ' + this.garage.robe.nom + ', ' + this.garage.sillage.nom,
      'Odyssée : ' + this.odyssee.total() + '/' + this.odyssee.maximum() + ' médailles · mers ouvertes : ' + this.mersOuvertes().map((x) => x.court).join(', ') + ' · ici : ' + this.mer.nom,
    ].join('\n');
    el.carnetCopier.textContent = 'Copier';
    el.carnet.hidden = false;
  }

  afficherSon() {
    if (el.aideSon) el.aideSon.hidden = !SON;
    for (const b of [el.son, el.son2]) {
      b.hidden = !SON;
      b.setAttribute('aria-pressed', this.sons.voulu ? 'true' : 'false');
      b.textContent = this.sons.voulu ? 'Son : oui' : 'Son : non';
    }
  }

  afficherHalo() {
    const oui = this.rendu.halo.voulu;
    if (!el.halo) return;
    el.halo.setAttribute('aria-pressed', oui ? 'true' : 'false');
    el.halo.textContent = oui ? 'Halo lumineux : oui' : 'Halo lumineux : non';
  }

  /** La carte de course du Lagon : la mer, ses quatre épreuves et, pour l'épreuve choisie, le record, les médailles et l'objectif. */
  afficherPalmares() {
    const o = this.odyssee, id = this.mer.id, ep = this.epreuve, n = o.medailles(id, ep), s = seuils(id, ep), score = o.score(id, ep);
    if (el.merNom) {
      el.merNom.textContent = this.mer.nom;
      el.merRang.textContent = 'Mer ' + this.mer.numero + ' · ' + o.medaillesMer(id) + '/12 médailles';
    }
    if (el.epreuves) for (const b of el.epreuves.children) {
      const k = o.medailles(id, b.dataset.epreuve);
      b.setAttribute('aria-selected', b.dataset.epreuve === ep ? 'true' : 'false');
      b.querySelectorAll('i').forEach((d, j) => { d.className = j < k ? CLASSES[j] : ''; });
    }
    const tours = this.tours + ' tours', prochain = this.rivaux.prochain(), tous = this.rivaux.tousBattus();
    let titre, palmares, objectif, bouton = 'Jouer';
    if (ep === 'duel') {
      const t = this.parcours && this.parcours[prochain.id] ? formatTemps(this.parcours[prochain.id].temps) : '';
      titre = 'Duels · ' + tours;
      palmares = this.rivaux.battus.length + ' sur ' + RIVAUX.length + ' rivaux battus';
      objectif = tous ? 'Tous les rivaux sont battus' : 'À battre : ' + prochain.nom + (t ? ' · ' + t : '');
      bouton = !this.parcours ? 'Chargement…' : (tous ? 'Rebattre ' : 'Défier ') + prochain.nom;
    } else if (ep === 'perles') {
      titre = 'Chasse aux perles · 1 minute';
      palmares = score > 0 ? 'Record ' + score + ' perles' : 'Suis le collier de perles';
      objectif = n < 3 ? 'Objectif : ' + NOMS[n] + ' à ' + s[n] + ' perles' : 'Les trois médailles sont à toi';
    } else if (ep === 'traque') {
      titre = 'La Traque · ' + this.mer.creature.nom;
      palmares = score > 0 ? 'Record ' + formatTemps(score) : 'Tiens le plus longtemps possible';
      objectif = n < 3 ? 'Objectif : ' + NOMS[n] + ' en tenant ' + s[n] + ' s' : 'Les trois médailles sont à toi';
    } else {
      titre = 'Contre-la-montre · ' + tours;
      palmares = this.record > 0 ? 'Record ' + formatTemps(this.record) : 'Aucun record pour l\'instant';
      objectif = n < 3 ? 'Objectif : ' + NOMS[n] + ' en ' + formatTemps(s[n]) : 'Les trois médailles sont à toi';
    }
    if (el.epreuveTitre) el.epreuveTitre.textContent = titre;
    el.palmares.textContent = palmares;
    [...el.lagonMedailles.children].forEach((d, k) => { d.className = k < n ? CLASSES[k] : ''; });
    el.lagonObjectif.textContent = objectif;
    if (el.epreuves) { el.jouer.textContent = bouton; el.jouer.disabled = ep === 'duel' && !this.parcours; }
    if (el.duels && el.epreuves) el.duels.hidden = ep !== 'duel';
    if (el.toutOuvrir) { el.toutOuvrir.setAttribute('aria-pressed', o.tout ? 'true' : 'false'); el.toutOuvrir.textContent = 'Toutes les mers ouvertes : ' + (o.tout ? 'oui' : 'non'); }
    el.ouvrirCarnet.hidden = !(this.carnet.jeu > 0);
    this.majPalmares();
    this.afficherBourse();
    this.afficherDefi();
    this.afficherRivaux();
  }

  /** Le bouton doré du Lagon : lance l'épreuve choisie, dans la mer où l'on est. */
  jouer() {
    if (this.epreuve === 'duel') this.lancer(this.rivaux.prochain().id);
    else this.lancer(null, this.epreuve);
  }

  /** Le défi du jour se joue au récif, en contre-la-montre : on y retourne s'il le faut. */
  jouerDefi() {
    el.defi.hidden = true;
    this.epreuve = 'course';
    this.voyager('recif', () => this.lancer());
  }

  // ------------------------------------------------------------------ carte des mers
  /** La carte de l'Odyssée : une carte par mer, avec ses médailles, ce qu'il manque pour l'ouvrir, ou « en chantier ». */
  afficherCarte() {
    if (!el.carte) return;
    const o = this.odyssee, creer = (balise, classe, texte) => { const x = document.createElement(balise); if (classe) x.className = classe; if (texte !== undefined) x.textContent = texte; return x; };
    el.carteTotal.textContent = o.total() + '/' + o.maximum();
    el.carteMers.replaceChildren(...MERS.map((m) => {
      const ouverte = o.ouverte(m.id), ici = m.id === this.mer.id, manque = o.manque(m.id);
      const c = creer('article', 'mer-carte verre' + (ici ? ' ici' : '') + (!m.pret ? ' chantier' : !ouverte ? ' fermee' : ''));
      c.setAttribute('role', 'listitem');
      m.vignette.forEach((v, k) => c.style.setProperty('--c' + (k + 1), v));
      const vue = creer('div', 'mer-vue');
      vue.append(creer('span', 'mer-numero', 'Mer ' + m.numero));
      if (!ouverte) { const cadenas = creer('div', 'mer-cadenas'); cadenas.append(creer('span', '', m.pret ? 'Encore ' + manque + (manque > 1 ? ' médailles' : ' médaille') : 'En chantier')); vue.append(cadenas); }
      c.append(vue, creer('h3', '', m.nom), creer('p', '', m.accroche));
      if (m.pret) {
        const ligne = creer('div', 'mer-epreuves');
        ligne.append(...EPREUVES.map((e) => {
          const x = creer('span', '', e.nom), points = creer('span', 'points'), k = o.medailles(m.id, e.id);
          for (let j = 0; j < 3; j++) points.append(creer('i', j < k ? CLASSES[j] : ''));
          x.append(points);
          return x;
        }));
        c.append(ligne);
      }
      c.append(creer('p', 'mer-etat', !m.pret ? 'Prévue à ' + m.ouvre + ' médailles' : ouverte ? o.medaillesMer(m.id) + '/12 médailles' : 'S\'ouvre à ' + m.ouvre + ' médailles : tu en as ' + o.total()));
      const b = creer('button', 'petit' + (ouverte && !ici ? ' aller' : ''), ici ? 'Tu y es' : ouverte ? 'Y aller' : m.pret ? 'Fermée' : 'Bientôt');
      b.type = 'button'; b.dataset.mer = m.id; b.disabled = !ouverte || ici;
      c.append(b);
      return c;
    }));
  }

  ouvrirCarte() {
    if (!el.carte) return;
    this.afficherCarte();
    el.carte.hidden = false;
    const la = el.carteMers.querySelector('.ici');
    if (la && la.scrollIntoView) la.scrollIntoView({ inline: 'center', block: 'nearest' });
    el.carteRetour.focus({ preventScroll: true });
  }

  fermerCarte() {
    if (el.carte) el.carte.hidden = true;
    if (this.ecran === 'lagon') el.jouer.focus({ preventScroll: true });
  }

  /** Une mer vient de s'ouvrir : on le dit une fois, au retour au Lagon, avec de quoi y partir tout de suite. */
  annoncerMers() {
    if (!el.annonce || this.odyssee.tout) return; // avec le passe des testeurs, rien ne s'annonce (et rien n'est marqué comme vu)
    const neuves = this.odyssee.nouvelles();
    if (!neuves.length) return;
    const m = neuves[neuves.length - 1];
    el.annonce.dataset.mer = m.id;
    el.annonceTitre.textContent = m.nom;
    el.annonceTexte.textContent = m.accroche;
    el.annonce.hidden = false;
    el.annonceAller.focus({ preventScroll: true });
  }

  // ------------------------------------------------------------------ duels
  /** Le bouton Duel de la carte de course et le panneau des rivaux : qui est battu, qui est ouvert, qui est choisi. */
  afficherRivaux() {
    if (!el.rivaux) return;
    const prochain = this.rivaux.prochain(), tous = this.rivaux.tousBattus();
    el.ouvrirRivaux.hidden = !this.appris; // les duels viennent après l'école
    el.ouvrirRivaux.style.setProperty('--robe', couleur(prochain.robe.dos));
    el.rivauxResume.textContent = tous ? 'Rivaux ✓' : 'Rivaux ›';
    if (el.rivauxMer) el.rivauxMer.textContent = 'Duels · ' + this.mer.nom;
    if (!this.rivaux.ouvert(this.rivalVu)) this.rivalVu = prochain.id;
    const vu = rival(this.rivalVu);
    el.rivauxListe.replaceChildren(...RIVAUX.map((r, k) => {
      const ouvert = this.rivaux.ouvert(r.id), battu = this.rivaux.battu(r.id);
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'rival'; b.dataset.rival = r.id; b.disabled = !ouvert;
      b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', r === vu ? 'true' : 'false');
      const p = document.createElement('i'); p.className = 'pastille'; p.style.setProperty('--robe', couleur(r.robe.dos));
      const nom = document.createElement('b'); nom.textContent = r.nom;
      const t = document.createElement('span'); t.textContent = this.parcours && this.parcours[r.id] ? formatTemps(this.parcours[r.id].temps) : '…';
      const e = document.createElement('em');
      if (battu) e.textContent = 'Battu ✓';
      else if (!ouvert) e.textContent = 'Bats ' + RIVAUX[k - 1].nom;
      else { e.innerHTML = '<svg class="coq" viewBox="0 0 24 24" aria-hidden="true"><use href="#coquillage"/></svg>'; e.append('+' + r.prime); }
      b.append(p, nom, t, e);
      return b;
    }));
    el.rivalTexte.textContent = vu.devise + (this.record > 0 ? ' Ton record : ' + formatTemps(this.record) + '.' : '');
    el.rivalDefier.textContent = !this.parcours ? 'Chargement…' : (this.rivaux.battu(vu.id) ? 'Rebattre ' : 'Défier ') + vu.nom;
    el.rivalDefier.disabled = !this.parcours;
  }

  /** Le bouton principal de l'arrivée : la même course, ou le rival suivant après une première victoire. */
  rejouer() {
    if (this.enVersus) this.finVersus(); // l'autre n'est plus là : on rejoue seul
    if (this.duelSuivant) this.duel = this.duelSuivant;
    this.recommencer();
  }

  // ------------------------------------------------------------------ défi du jour
  /** Les chiffres de la course en cours, tels que les défis les lisent. */
  chiffres() {
    return { anneaux: this.anneauxPasses, chaine: this.chaineMax, chocs: this.chocs, propres: this.propres, meilleurTour: this.tempsTours.length ? Math.min(...this.tempsTours) : Infinity };
  }

  /** Le panneau Défis du Lagon, et la pastille rouge de son onglet tant que le défi du jour reste à faire. */
  afficherDefi() {
    if (!el.defi) return;
    const d = this.defis.duJour(this.medaillesRecif());
    el.ouvrirDefi.classList.toggle('neuf', !d.fait);
    el.defi.dataset.fait = d.fait ? '1' : '0';
    el.defiNom.textContent = d.nom;
    el.defiTexte.textContent = d.texte;
    el.defiGain.textContent = '+' + d.prime;
    el.defiSerie.textContent = d.serie > 0
      ? 'Série de ' + d.serie + (d.serie > 1 ? ' jours' : ' jour') + (d.bonus ? ' : +' + d.bonus + ' compris' : '')
      : 'Chaque jour de suite ajoute +10, jusqu\'à +50';
    const demain = 'Nouveau défi dans ' + formatReste(d.reste);
    el.defiEtat.textContent = d.fait ? 'Réussi, les coquillages sont dans ta bourse. ' + demain + '.' : (d.essai ? 'Ton meilleur essai : ' + d.essai + '. ' : '') + demain + '.';
    el.defiJouer.textContent = d.fait ? 'Rejouer le récif' : this.mer.id === 'recif' ? 'Relever le défi' : 'Relever le défi au Récif';
  }

  // ------------------------------------------------------------------ garage
  /** Le nombre de coquillages, partout où il est affiché ; la pastille rouge du Garage dit qu'un achat est possible. */
  afficherBourse(saute) {
    document.querySelectorAll('[data-bourse]').forEach((b) => {
      b.textContent = this.garage.coquillages;
      if (saute) { b.parentElement.classList.remove('saute'); void b.parentElement.offsetWidth; b.parentElement.classList.add('saute'); }
    });
    if (el.ouvrirGarage) el.ouvrirGarage.classList.toggle('neuf', !!this.aPortee());
    if (el.ouvrirBoutique) el.ouvrirBoutique.classList.toggle('neuf', this.ecranBoutique.aNouveau); // le cadeau du jour attend
  }

  // ------------------------------------------------------------------ boutique
  /** La Boutique s'ouvre à la place du Lagon : Nao reste visible à côté du panneau, et essaie l'offre qu'on touche. */
  ouvrirBoutique() {
    if (this.ecran !== 'lagon') return;
    this.fondu();
    this.ecran = 'boutique';
    this.rayonEssai = null;
    el.lagon.hidden = true;
    this.ecranBoutique.ouvrir();
  }

  /** Appelée par le panneau à chaque fermeture, d'où qu'elle vienne. Si le jeu est déjà ailleurs (course), elle ne touche à rien. */
  fermerBoutique() {
    if (this.ecran !== 'boutique') return;
    this.fondu();
    this.ecran = 'lagon';
    el.lagon.hidden = false;
    this.porterTenue();
    this.afficherPalmares();
    if (el.ouvrirBoutique) el.ouvrirBoutique.focus({ preventScroll: true });
  }

  /** Nao essaie une robe ou un sillage de la Boutique ; sans article, il reprend sa tenue. */
  essayerTenue(rayon, a) {
    this.rayonEssai = a ? rayon : null;
    this.porterTenue();
    if (!a) return;
    if (rayon === 'sillage') this.sillageVu = a;
    else if (this.rendu.habiller) this.rendu.habiller(a);
  }

  ouvrirGarage(rayon, id) {
    if (!el.garage) return;
    this.fondu();
    this.ecran = 'garage';
    el.lagon.hidden = true;
    el.garage.hidden = false;
    this.rayon = rayon || 'robe';
    this.choix = { robe: this.garage.porte.robe, sillage: this.garage.porte.sillage };
    if (id) this.choix[this.rayon] = id;
    this.afficherGarage();
  }

  /** L'offre du jour qui porte sur cet article, s'il y en a une et qu'il n'est pas encore acheté. */
  offreSur(rayon, a) { return this.boutique ? this.boutique.offres(this.garage).find((o) => o.rayon === rayon && o.article.id === a.id && !o.achetee) : null; }

  /** Le prix d'un article aujourd'hui : le même à la Boutique et au Garage. */
  prixDuJour(rayon, a) { const o = this.offreSur(rayon, a); return o ? o.prix : a.prix; }

  aPortee() { return this.garage.aPortee((rayon, a) => this.prixDuJour(rayon, a)); }

  /** Quitter le Garage rend à Nao ce qu'il porte vraiment : l'essayage ne coûte rien et ne reste pas. */
  fermerGarage() {
    this.fondu();
    this.ecran = 'lagon';
    el.garage.hidden = true;
    el.lagon.hidden = false;
    this.porterTenue();
    this.afficherPalmares();
  }

  porterTenue() {
    if (this.rendu.habiller) this.rendu.habiller(this.garage.robe); // « if » : un ancien fichier d'affichage resté en mémoire du navigateur n'a pas de robes
    this.sillageVu = this.garage.sillage;
  }

  /** La vitrine : les articles du rayon, celui qu'on regarde (essayé tout de suite sur Nao), et le bouton qui convient. */
  afficherGarage() {
    const g = this.garage, rayon = this.rayon, articles = rayon === 'robe' ? ROBES : SILLAGES;
    const vu = trouver(rayon, this.choix[rayon]);
    document.querySelectorAll('#rayons [data-rayon]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.rayon === rayon ? 'true' : 'false'));
    // La vitrine défile : on la refait sans perdre l'endroit où le joueur en était (sauf s'il change de rayon).
    const defile = this.rayonEtale === rayon ? el.etal.scrollTop : 0;
    this.rayonEtale = rayon;
    el.etal.replaceChildren(...articles.map((a) => {
      const t = document.createElement('button');
      t.type = 'button'; t.className = 'tuile' + (g.porte[rayon] === a.id ? ' portee' : ''); t.dataset.id = a.id;
      if (a.rarete) t.dataset.rarete = a.rarete; // le liseré de la pastille dit la rareté (voir le CSS du Garage)
      t.setAttribute('aria-pressed', a.id === vu.id ? 'true' : 'false');
      const pastille = document.createElement('i'); pastille.className = 'pastille'; pastille.style.background = pastilleArticle(rayon, a);
      const nom = document.createElement('span'); nom.textContent = a.nom;
      const prix = document.createElement('span'); prix.className = 'prix';
      if (g.possede(rayon, a)) { prix.classList.add('acquis'); prix.textContent = g.porte[rayon] === a.id ? 'Portée' : 'À toi'; if (rayon === 'sillage' && g.porte[rayon] === a.id) prix.textContent = 'Porté'; }
      else if (a.medaille) prix.textContent = 'Médaille d\'or';
      else if (a.palmares) { prix.classList.add('merite'); prix.textContent = 'À mériter'; } // au palmarès : ça ne s'achète pas
      else {
        const o = this.offreSur(rayon, a);
        prix.append(coquillage(), String(o ? o.prix : a.prix));
        if (o) { const r = document.createElement('em'); r.className = 'remise'; r.textContent = '−' + o.remise + ' %'; t.append(r); } // en offre aujourd'hui à la Boutique
      }
      t.append(pastille, nom, prix);
      return t;
    }));
    // L'article regardé reste sous les yeux, même au bout d'une longue vitrine.
    el.etal.scrollTop = defile;
    const choisie = el.etal.querySelector('.tuile[aria-pressed="true"]');
    if (choisie) {
      const cadre = el.etal.getBoundingClientRect(), c = choisie.getBoundingClientRect();
      const haut = cadre.top + 8, bas = cadre.bottom - 16; // les marges de l'étal : la coche en haut, le bas qui s'estompe
      if (c.top < haut) el.etal.scrollTop -= haut - c.top;
      else if (c.bottom > bas) el.etal.scrollTop += c.bottom - bas;
    }
    el.ficheNom.textContent = vu.nom;
    if (vu.rarete) el.ficheNom.dataset.rarete = vu.rarete; else delete el.ficheNom.dataset.rarete; // l'étiquette de rareté, à côté du nom
    el.ficheTexte.textContent = vu.texte;
    // Essayage : Nao enfile ce qu'on regarde, même sans l'avoir acheté.
    if (this.rendu.habiller) this.rendu.habiller(trouver('robe', this.choix.robe));
    this.sillageVu = trouver('sillage', this.choix.sillage);
    const b = el.garageAction;
    b.disabled = false;
    if (g.porte[rayon] === vu.id) { b.textContent = rayon === 'robe' ? 'Portée' : 'Porté'; b.disabled = true; }
    else if (g.possede(rayon, vu)) b.textContent = 'Équiper';
    else if (vu.medaille) { b.textContent = 'Décroche l\'or'; b.disabled = true; }
    else if (vu.palmares) { const reste = g.manque(vu); b.textContent = 'Encore ' + reste + (reste > 1 ? ' médailles' : ' médaille'); b.disabled = true; }
    else if (g.peutAcheter(rayon, vu, this.prixDuJour(rayon, vu))) b.replaceChildren('Acheter ', coquillage(), String(this.prixDuJour(rayon, vu)));
    else { b.replaceChildren('Il manque ', coquillage(), String(this.prixDuJour(rayon, vu) - g.coquillages)); b.disabled = true; }
    this.afficherBourse();
  }

  agirGarage() {
    const g = this.garage, rayon = this.rayon, vu = trouver(rayon, this.choix[rayon]);
    if (g.possede(rayon, vu)) g.equiper(rayon, vu);
    else if (g.acheter(rayon, vu, this.prixDuJour(rayon, vu))) {
      this.sons.reussi(); vibrer(30);
      // Un bouquet jaillit autour de Nao et l'accompagne un instant : les particules du sillage acheté, des étoiles pour une robe.
      const m = this.moteur, f = m.avant({}), elan = m.speed * 0.85, sorte = rayon === 'sillage' && vu.genre >= 2 ? vu.genre : 3;
      for (let i = 0; i < 22; i++) {
        const a = Math.random() * 6.283, h = Math.random() * 2 - 1, k = Math.sqrt(1 - h * h), vit = 0.8 + Math.random() * 2.0;
        this.rendu.emettre(m.pos.x, m.pos.y, m.pos.z, Math.cos(a) * k * vit + f.x * elan, h * vit + f.y * elan, Math.sin(a) * k * vit + f.z * elan, 0.12 + Math.random() * 0.16, 0.8 + Math.random() * 0.9, sorte);
      }
      this.noter((c) => { c.achats++; }, true);
      this.rangerCarnet();
      this.afficherGarage();
      this.afficherBourse(true);
      return;
    }
    this.afficherGarage();
  }

  basculerSon() { this.sons.basculer(); this.afficherSon(); }

  /** Court fondu bleu nuit, pour passer d'un lieu à l'autre sans saute d'image. */
  fondu() {
    el.fondu.classList.remove('va');
    void el.fondu.offsetWidth; // relance l'animation
    el.fondu.classList.add('va');
  }

  /** Écran-titre : le premier toucher lance le son et le plein écran, puis mène au jeu.
      La toute première fois, pas de menu : on plonge droit dans l'apprentissage. */
  plonger() {
    if (!this.pret || this.ecran !== 'titre') return;
    if (navigator.maxTouchPoints > 0) {
      // Sur téléphone : plein écran en paysage quand le navigateur l'accepte.
      try {
        const p = document.documentElement.requestFullscreen && document.documentElement.requestFullscreen();
        if (p && p.then) p.then(() => screen.orientation && screen.orientation.lock && screen.orientation.lock('landscape').catch(() => {})).catch(() => {});
      } catch (_) { /* refusé : on joue dans la fenêtre */ }
    }
    this.sons.demarrer();
    this.sons.touche();
    el.titre.hidden = true;
    if (this.appris || (this.invitation && el.versus)) {
      this.fondu(); this.ecran = 'lagon'; el.lagon.hidden = false; this.afficherPalmares(); el.jouer.focus({ preventScroll: true });
      if (!this.invitation) this.annoncerMers();
      // Venu par un lien d'invitation : droit au duel, même pour une toute première visite.
      if (this.invitation && el.versus) { const code = this.invitation; this.invitation = ''; this.oublierInvitation(); this.ouvrirVersus(); this.rejoindreVersus(code); }
    }
    else this.lancer();
  }

  // ------------------------------------------------------------------ 1 contre 1
  /** Le panneau du 1 contre 1 : créer un duel, le rejoindre, attendre l'autre, se dire prêt. */
  ouvrirVersus() {
    if (!el.versus) return;
    if (this.mer.id !== 'recif') this.voyager('recif'); // le 1 contre 1 se court au récif, pour les deux joueurs
    el.versusNom.value = this.versus.moi.nom;
    el.versus.hidden = false;
    this.afficherVersus();
  }

  /** Le nom tapé (dix lettres au plus), gardé pour la prochaine fois ; la robe portée aujourd'hui. */
  nommerVersus(parDefaut) {
    const nom = el.versusNom.value.replace(/\s+/g, ' ').trim().slice(0, 10);
    memoire(CLE_NOM, nom);
    this.versus.moi.nom = nom || parDefaut;
    this.versus.moi.robe = this.garage.porte.robe;
  }

  nouerVersus() { return new Liaison({ etat: (nom, detail) => this.versus.etat(nom, detail), message: (m) => this.versus.recevoir(m) }); }

  creerVersus() {
    this.nommerVersus('Joueur 1');
    const code = nouveauCode(), fil = this.nouerVersus();
    this.versus.ouvrir(fil, code);
    fil.ouvrir(code);
  }

  rejoindreVersus(code) {
    if (!code) { el.versusTexte.textContent = 'Le code fait cinq lettres ou chiffres. Tu peux aussi coller le lien entier.'; el.versusSaisie.focus({ preventScroll: true }); return; }
    this.nommerVersus('Joueur 2');
    const fil = this.nouerVersus();
    this.versus.rejoindre(fil, code);
    fil.rejoindre(code);
  }

  /** Le gros bouton du panneau : créer, envoyer le lien, se dire prêt, réessayer. */
  agirVersus() {
    const v = this.versus;
    if (v.phase === 'accueil') this.creerVersus();
    else if (v.phase === 'attente') this.inviterVersus();
    else if (v.phase === 'salon') v.pret(true);
    else if (v.phase === 'erreur') { v.quitter(); this.afficherVersus(); }
  }

  /** Envoie le lien d'invitation : la feuille de partage du téléphone, sinon le presse-papiers, sinon le lien à l'écran. */
  async inviterVersus() {
    const ici = /(^|\.)github\.io$|^localhost$|^127\.0\.0\.1$/.test(location.hostname) ? location.origin + location.pathname : ADRESSE;
    const lien = ici + '?duel=' + this.versus.code;
    const dit = (texte) => { el.versusAction.textContent = texte; clearTimeout(this.versusDit); this.versusDit = setTimeout(() => this.afficherVersus(), 2200); };
    try {
      if (navigator.share && navigator.maxTouchPoints > 0) { await navigator.share({ title: 'SILLAGE', text: 'Je te défie en 1 contre 1 sur SILLAGE !', url: lien }); return; }
      await navigator.clipboard.writeText(lien);
      dit('Lien copié ✓');
    } catch (e) {
      if (e && e.name === 'AbortError') return; // le partage a été refermé : rien à dire
      el.versusTexte.textContent = lien;        // ni partage ni presse-papiers : le lien s'affiche, à recopier
    }
  }

  /** « Fermer », « Annuler » ou « Quitter le duel » : tout ce qui était ouvert est refermé, l'autre est prévenu. */
  fermerVersus() {
    this.versus.quitter();
    if (el.versus) el.versus.hidden = true;
  }

  /** Retire le code d'invitation de l'adresse : recharger la page ne rejoint pas deux fois le même duel. */
  oublierInvitation() {
    try {
      const reste = location.search.replace(/([?&])duel=[^&]*&?/i, '$1').replace(/[?&]$/, '');
      history.replaceState(null, '', location.pathname + reste + location.hash);
    } catch (_) { /* tant pis : l'adresse reste telle quelle */ }
  }

  afficherVersus() {
    if (!el.versus) return;
    const v = this.versus, ph = v.phase, lui = v.nomLui;
    if (this.enVersus && this.etat === 'arrivee') this.afficherVerdict();
    let titre = 'Défie un ami', action = 'Créer un duel', fermer = 'Fermer', actif = true;
    let texte = 'La même course, le même départ, chacun sur son écran. Crée un duel et envoie le lien, ou entre le code qu\'on t\'a donné.';
    if (ph === 'attente') {
      titre = 'Invite ton adversaire'; fermer = 'Annuler'; action = 'Envoyer le lien'; actif = !!v.ouvert;
      texte = v.ouvert ? 'Envoie-lui le lien, ou dicte-lui ce code. Le duel s\'ouvre dès qu\'il arrive.' : 'Ouverture du duel…';
      el.versusCode.textContent = v.code;
    } else if (ph === 'connexion') { titre = 'Duel ' + v.code; texte = 'Connexion à ton adversaire…'; action = ''; fermer = 'Annuler'; }
    else if (ph === 'salon') {
      titre = v.moi.nom + ' contre ' + lui; fermer = 'Quitter le duel'; actif = !v.moi.pret; action = v.moi.pret ? 'Prêt ✓' : 'Prêt';
      texte = v.moi.pret ? 'En attente de ' + lui + '…' : v.lui.pret ? lui + ' est prêt. À toi !' : lui + ' est là. Trois tours, départ commun dès que vous êtes prêts tous les deux.';
      if (!this.appris) texte += ' Première fois ? Pouce gauche pour diriger, pouce droit pour battre en rythme.';
    } else if (ph === 'course') { action = ''; texte = ''; }
    else if (ph === 'erreur') {
      titre = v.erreur === 'introuvable' ? 'Duel introuvable' : 'Duel interrompu'; action = 'Recommencer';
      texte = v.erreur === 'introuvable' ? 'Ce duel n\'existe pas, ou n\'attend plus personne. Vérifie le code, ou demande un nouveau lien.'
        : v.erreur === 'plein' ? 'Ce duel a déjà ses deux joueurs.'
        : v.erreur === 'version' ? 'Vous n\'avez pas la même version du jeu. Rechargez la page tous les deux, puis recommencez.'
        : v.erreur === 'perdu' ? 'La liaison avec ton adversaire est tombée.'
        : v.erreur === 'navigateur' ? 'Ce navigateur ne permet pas le jeu en direct.'
        : v.erreur === 'biblio' && location.origin + location.pathname !== ADRESSE && !/^localhost$|^127\./.test(location.hostname) ? 'Le 1 contre 1 se joue sur le site du jeu : ' + ADRESSE
        : 'Impossible de joindre le service de mise en relation. Vérifie ta connexion, puis recommence.';
    }
    el.versusTitre.textContent = titre;
    el.versusTexte.textContent = texte;
    el.versusCode.hidden = ph !== 'attente';
    el.versusNomLigne.hidden = el.versusRejoindre.hidden = ph !== 'accueil';
    el.versusAction.hidden = !action;
    el.versusAction.textContent = action;
    el.versusAction.disabled = !actif;
    el.versusFermer.textContent = fermer;
    // Le duel est tombé pendant qu'on regardait un autre écran du Lagon : on le dit.
    if (ph === 'erreur' && this.ecran === 'lagon') el.versus.hidden = false;
  }

  /** Le départ est donné par l'hôte : dans `dans` millisecondes, les deux joueurs commencent le même décompte. */
  partirVersus(dans, graine) {
    this.fondu();
    if (el.versus) el.versus.hidden = true;
    clearTimeout(this.versusTop);
    this.versusTop = setTimeout(() => {
      if (this.versus.phase !== 'course') return;
      if (this.mer.id !== 'recif') this.allerA('recif');
      this.enVersus = true;
      this.duel = null; this.mode = 'course'; this.majBarre();
      this.requin.hasard = hasardCommun(graine); // le même requin, au même moment, pour les deux
      this.demo = false;
      this.ecran = 'jeu';
      this.entrerEnCourse();
      this.recommencer();
    }, dans);
  }

  /** La carte d'arrivée d'un 1 contre 1 : qui a gagné, de combien, et la revanche. Redessinée quand l'autre arrive. */
  afficherVerdict() {
    const v = this.versus, r = v.verdict(), lui = v.nomLui, de = r.ecart === undefined ? '' : formatAvance(r.ecart);
    const manches = v.manches[0] + v.manches[1] > 1 ? '  Manches ' + v.manches[0] + ' – ' + v.manches[1] + '.' : '';
    el.arriveeTitre.textContent = r.etat === 'perdu' ? 'Défaite' : r.etat === 'devant' ? 'Premier !' : 'Victoire !';
    el.arriveeSuite.textContent = r.etat === 'gagne' ? 'Tu bats ' + lui + ' ' + de + '.' + manches
      : r.etat === 'perdu' ? lui + ' te devance ' + de + '.' + manches
      : r.etat === 'forfait' ? lui + ' a quitté le duel.'
      : lui + ' nage encore…';
    if ((r.etat === 'gagne' || r.etat === 'forfait') && !this.versusFete) { this.versusFete = true; this.sons.reussi(); }
    el.rejouer.disabled = v.relie && v.moi.pret;
    el.rejouer.textContent = !v.relie ? 'Rejouer seul' : v.moi.pret ? 'En attente de ' + lui + '…' : v.lui.pret ? 'Revanche : ' + lui + ' est prêt' : 'Revanche';
  }

  /** Sort du 1 contre 1 : l'autre est prévenu, le requin retrouve son propre hasard. */
  finVersus() {
    clearTimeout(this.versusTop);
    if (!this.enVersus && this.versus.phase === 'accueil') return;
    this.versus.quitter();
    this.enVersus = false;
    this.rival = null;
    this.requin.hasard = Math.random;
    if (el.versus) el.versus.hidden = true;
    if (el.rejouer) el.rejouer.disabled = false;
    if (this.rendu.rival) this.rendu.rival.visible = false;
  }

  // ------------------------------------------------------------------ pause
  /** Fige la course (pas le menu, ni l'arrivée). Recommencer, le son et le retour au Lagon sont rangés ici. */
  pauser() {
    if (!el.pause || this.demo || this.enPause || this.etat === 'arrivee') return;
    // Un duel en direct ne s'arrête pas : le panneau s'ouvre (son, retour au Lagon), la course continue dessous.
    if (this.enVersus) { el.recommencer.hidden = true; if (el.pauseTitre) el.pauseTitre.textContent = 'Le duel continue'; el.pause.hidden = false; return; }
    if (el.pauseTitre) el.pauseTitre.textContent = 'Pause';
    this.enPause = true;
    this.reprise = 0;
    this.sons.guide(0);
    el.recommencer.hidden = !!this.ecole; // pendant l'apprentissage, il n'y a pas de course à recommencer
    el.pause.hidden = false;
    el.reprendre.focus({ preventScroll: true });
  }

  /** La course repart après un court « 3, 2, 1 », le temps de reposer les pouces. */
  reprendre() {
    if (this.enVersus) { el.pause.hidden = true; return; }
    if (!this.enPause) return;
    this.enPause = false;
    el.pause.hidden = true;
    this.commandes.vider();
    this.reprise = this.etat === 'decompte' ? 0 : 1.5;
    this.dernierRepris = 0;
  }

  /** Retour au Lagon, l'accueil du jeu : Nao reprend sa promenade. */
  montrerLagon() {
    this.finVersus();
    this.fondu();
    this.demo = true;
    this.ecran = 'lagon';
    this.ecranBoutique.fermer();
    el.hud.hidden = true;
    el.arrivee.hidden = el.reglages.hidden = el.bientot.hidden = el.defi.hidden = el.rivaux.hidden = true;
    if (el.garage) el.garage.hidden = true;
    if (el.carte) el.carte.hidden = true;
    el.lagon.hidden = false;
    this.porterTenue();
    this.afficherPalmares();
    this.recommencer();
    this.annoncerMers();
  }

  /** Quitte le menu et donne les commandes au joueur. duel : le rival défié (rien pour un contre-la-montre) ;
      mode : course, perles (la Chasse aux perles) ou traque. */
  lancer(duel = null, mode = 'course') {
    this.finVersus();
    this.mode = this.appris && (mode === 'perles' || mode === 'traque') ? mode : 'course';
    this.duel = this.mode === 'course' && this.appris && rival(duel) ? duel : null;
    this.majBarre();
    this.fondu();
    this.demo = false;
    this.ecran = 'jeu';
    this.entrerEnCourse();
    if (this.appris) this.recommencer(); else this.commencerEcole();
  }

  /** Range les menus et montre la course. */
  entrerEnCourse() {
    el.titre.hidden = el.lagon.hidden = el.reglages.hidden = el.bientot.hidden = el.defi.hidden = el.rivaux.hidden = true;
    if (el.versus) el.versus.hidden = true;
    if (el.carte) el.carte.hidden = true;
    if (el.annonce) el.annonce.hidden = true;
    if (el.garage) el.garage.hidden = true;
    this.ecranBoutique.fermer();
    this.porterTenue();
    el.hud.hidden = false;
    this.sons.demarrer();
  }

  /** Ramène Nao sur la ligne de départ et remet la course à zéro. */
  auDepart() {
    const d = this.piste.pointA(0), t = this.piste.tangenteA(0);
    this.moteur.reset(d.x, d.y, d.z, Math.atan2(-t.x, t.z) / DEG);
    this.memoriser();
    this.dernierCompte = 0;
    this.tics = 0; this.temps = 0; this.tour = 1; this.toursFaits = 0; this.debutTour = 0;
    this.tempsTours = [];
    this.nouveauRecord = false;
    this.dernierS = this.piste.projeter(this.moteur.pos);
    this.progres = 0;
    this.enregistrement = [];
    this.cotes = this.rendu.anneaux.map(() => null);
    this.chaineMax = 0; this.chainePrec = 0; this.anneauxPasses = 0; this.battementPrec = -10;
    this.chocs = 0; this.propres = 0; this.defiVu = ''; this.defiProchain = 0;
    if (el.defiSuivi) { el.defiSuivi.textContent = ''; el.defiSuivi.dataset.etat = ''; } // rien ne reste de la course d'avant
    // Ce qui se joue : la promenade des menus est une course sans enjeu ; la Chasse aux perles a son propre collier.
    const genre = this.genre = this.demo ? 'course' : this.mode;
    this.rendu.elans.changerPerles(genre === 'perles' ? perlesChasse(this.piste) : null);
    // Perles, veines et galerie : tout revient, rien n'est encore trouvé.
    this.perles = 0; this.perlesTour = 0; this.cotesPerles = this.rendu.elans.perles.map(() => null);
    this.serie = 0; this.serieMax = 0; this.palier = 0; this.bipFin = 0;
    this.rendu.elans.rendre();
    this.veine = -1; this.veinesPrises = 0; this.secretTrouve = false;
    // Le requin ne rôde qu'en course : ni dans la promenade des menus, ni à l'école (qui ne le fait jamais avancer),
    // ni dans la Chasse aux perles. Dans la Traque, la créature de la mer part derrière Nao et ne le lâche plus.
    this.requin.armer();
    if (this.demo || genre !== 'course') this.requin.ranger();
    if (genre === 'traque') this.traqueur.armer(); else this.traqueur.ranger();
    this.requinAvant = null; this.traqueAvant = null; this.danger = 0; this.secousse = 0;
    this.commandes.vider();
    this.cam.pret = false;
    this.cam.face = 0;
    this.enPause = false; this.reprise = 0;
    if (el.pause) el.pause.hidden = true;
    this.fin = null; this.fete = null;
    this.ecartVu = null; this.ecartProchain = 0;
    // Ce que Nao poursuit : son rival en duel, sinon le fantôme de son record.
    const defie = !this.demo && genre === 'course' && this.duel && this.parcours ? rival(this.duel) : null;
    this.rival = defie && this.parcours[defie.id] && this.rivaux.ouvert(defie.id) ? defie : null;
    this.suivi = this.rival ? this.parcours[this.rival.id] : genre === 'course' ? this.fantomeRecord : null;
    // En 1 contre 1, celui qu'on poursuit est l'autre joueur, dans sa propre robe : pas de course enregistrée, il nage en direct.
    if (this.enVersus) {
      const lui = this.versus.lui;
      this.rival = { id: 'ami', nom: this.versus.nomLui, robe: trouver('robe', lui && lui.robe) || ROBES[0] };
      this.suivi = null; this.versusFete = false;
    }
    this.rivalArrive = false; this.duelSuivant = null;
    if (el.nomRival) {
      el.nomRival.hidden = true;
      const robe = this.rival ? couleur(this.rival.robe.dos) : '';
      el.barreFantome.style.background = robe; el.barreFantome.style.boxShadow = robe ? '0 0 8px ' + robe : '';
      if (this.rival) { this.rendu.habillerRival(this.rival.robe); el.nomRival.textContent = this.rival.nom; el.nomRival.style.setProperty('--robe', couleur(this.rival.robe.flamme)); }
    }
    if (this.rendu.rival) this.rendu.rival.visible = false;
    this.tracerFantome();
    el.hud.dataset.fin = '0';
    el.arrivee.hidden = true;
    this.message.jusqua = 0;
    this.sons.intensite(0);
    this.rendu.fantome && (this.rendu.fantome.visible = false);
  }

  recommencer() {
    this.ecole = null;
    if (!this.demo) { this.courses = (this.courses || 0) + 1; this.noter((c) => { c.lancees++; }); }
    this.auDepart();
    this.etat = 'decompte';
    this.decompte = this.demo ? 0.6 : DECOMPTE;
    if (!this.demo) this.sons.montee(DECOMPTE);
    this.passage.jusqua = 0; // le dernier tour de la partie d'avant ne traîne pas sous le chrono
    // Les deux épreuves nouvelles disent leur règle en une ligne, sous le chrono, pendant le décompte.
    if (!this.demo && this.genre !== 'course') {
      el.passage.textContent = this.genre === 'perles' ? 'Une minute : suis le collier de perles' : majuscule(this.mer.creature.nom) + ' est derrière toi : file !';
      this.passage.jusqua = this.horloge + DECOMPTE + 2.5;
    }
  }

  // ------------------------------------------------------------------ apprentissage en jouant
  // Un geste à la fois, sans texte à lire avant : diriger, puis battre en rythme, puis remonter respirer.
  commencerEcole() {
    this.auDepart();
    this.etat = 'ecole';
    this.ecole = { etape: 0, fait: 0, but: 0, temps: 0, debut: 0 };
    this.noter((c) => { c.ecole = 'commencé'; });
    this.etapeSuivante();
  }

  etapeSuivante() {
    const e = this.ecole;
    if (e.etape >= 1 && e.etape <= 3) {
      const reussi = e.fait >= e.but, duree = Math.round(e.temps);
      this.noter((c) => { c.etapes[e.etape - 1] = reussi ? duree : null; });
      if (reussi) { this.sons.reussi(); vibrer(25); }
    }
    e.etape++; e.fait = 0; e.temps = 0; e.touche = false;
    e.but = [0, 2, 3, 1, 0][e.etape];
    if (e.etape === 3) this.moteur.breath = 40;
    if (e.etape === 4) e.attente = 1.6;
  }

  finirEcole(comment) {
    this.appris = true;
    memoire(CLE_APPRIS, '1');
    this.noter((c) => { c.ecole = comment; });
    this.rangerCarnet();
    this.recommencer();
  }

  pasEcole() {
    const e = this.ecole, m = this.moteur;
    const joueur = this.commandes.lire();
    let c = joueur;
    if (this.auto) c = this.pilote.lire();
    else if (e.etape === 1) { c.kick = false; c.spin = 0; }                        // on ne fait que diriger
    else if (e.etape === 2) { c = this.pilote.lire(); c.kick = joueur.kick; c.kickAge = joueur.kickAge; } // Nao suit la piste seul, on ne fait que battre
    m.pas(c, DT);
    this.securiteFond();
    if (e.etape < 3) m.breath = m.T.breathCapacity;
    this.suivreAnneaux();
    e.temps += DT;
    if (e.etape === 4) { e.attente -= DT; if (e.attente <= 0) this.finirEcole('terminé'); return; }
    if (e.fait >= e.but || e.temps > 45) this.etapeSuivante();
  }

  memoriser() {
    const m = this.moteur, a = this.avant;
    a.x = m.pos.x; a.y = m.pos.y; a.z = m.pos.z; a.yaw = m.yaw; a.pitch = m.pitch;
  }

  // ------------------------------------------------------------------ simulation
  pas() {
    const m = this.moteur;
    this.memoriser();
    if (this.etat === 'ecole') { this.pasEcole(); return; }
    if (this.etat === 'decompte') {
      this.commandes.vider();
      this.decompte -= DT;
      if (this.decompte <= 0) {
        this.etat = 'course';
        m.armerDepart();
        if (!this.demo) { this.dire('GO !', 'or', 0.9, 'grand'); this.sons.bip(true); this.sons.depart(); }
        this.versusGo = performance.now();
      }
      return;
    }
    if (this.etat === 'course') {
      let c;
      if (this.demo) {
        // Promenade des menus : Nao suit la piste sans battre et sans manquer d'air.
        m.breath = m.T.breathCapacity;
        c = this.pilote.lire(); c.kick = false; c.spin = 0;
      } else c = this.auto ? this.pilote.lire() : this.commandes.lire();
      m.pas(c, DT);
      this.securiteFond();
      if (!this.demo) this.pasRequin();
      this.tics++;
      this.temps = this.tics * DT;
      this.suivreProgres();
      this.suivreAnneaux();
      if (!this.demo) this.suivreElans();
      if (this.genre !== 'course' && this.etat === 'course') this.pasEpreuve();
      if (this.etat !== 'course') return; // la partie vient de finir
      if (this.enVersus && this.tics % 6 === 0) this.versus.image(this.temps, m.pos.x, m.pos.y, m.pos.z, m.yaw, m.pitch, this.visuel.roulis, this.progres);
      if (this.tics % 6 === 0 && !this.demo) this.enregistrement.push([+m.pos.x.toFixed(2), +m.pos.y.toFixed(2), +m.pos.z.toFixed(2), Math.round(m.yaw), Math.round(m.pitch), Math.round(this.visuel.roulis)]);
      return;
    }
    // Après l'arrivée : tour d'honneur. Nao suit la piste tout seul, sans battre, pendant que la caméra le montre de face.
    m.breath = m.T.breathCapacity; // la course est finie : plus besoin de remonter respirer
    const c = this.pilote.lire();
    c.kick = false; c.spin = 0;
    m.pas(c, DT);
    this.securiteFond();
  }

  /** La rencontre avec la créature de la mer (le requin au récif) : l'alerte, puis la morsure ou l'esquive (voir js/predateur.js). */
  pasRequin() {
    const m = this.moteur, q = this.requin, r = this.rendu;
    this.requinAvant = q.actif ? q.pose : null;
    const ev = q.pas(DT, m.pos, this.dernierS, m.speed, m.airborne);
    if (!ev) return;
    if (ev.type === 'alerte') {
      const c = this.mer.creature, cle = c.id === 'requin' ? CLE_REQUIN : CLE_REQUIN + '.' + c.id;
      const vues = c.id in this.creaturesVues ? this.creaturesVues[c.id] : Number(memoire(cle)) || 0;
      if (vues < 3 && !this.auto) {
        this.dire(c.conseil || c.cri, 'rouge', 2.2, 'moyen');
        this.creaturesVues[c.id] = vues + 1;
        memoire(cle, String(vues + 1));
      } else this.dire(c.cri, 'rouge', 1.3, c.cri.length > 10 ? 'moyen' : 'grand');
      this.sons.requin(); vibrer(40);
    } else if (ev.type === 'morsure') {
      m.mordre(ev.garde, ev.sonne);
      this.dire('Mordu !  −' + Math.round((1 - ev.garde) * 100) + ' % de vitesse', 'rouge', 1.3, 'moyen');
      this.sons.morsure(); this.sons.intensite(0); vibrer([70, 40, 110]);
      this.chainePrec = 0; this.secousse = 1; this.danger = 1.6;
      r.gerbe(m.pos.x, m.pos.y, m.pos.z, 34, 3.2, 0);
    } else if (ev.type === 'esquive') {
      m.elan(ev.gain);
      this.dire((ev.parfaite ? 'Esquive parfaite  +' : 'Esquive  +') + ev.gain + ' m/s', ev.parfaite ? 'or' : 'lagon', 1.3, 'moyen');
      this.sons.esquive(ev.parfaite); vibrer(ev.parfaite ? [20, 30, 20] : 20);
      r.gerbe(q.x, q.y, q.z, 22, 2.6, 0); // sa gueule claque dans le vide
    }
  }

  /** Chasse aux perles : le temps file. Traque : la créature gagne du terrain. Chaque médaille passée se fête en route. */
  pasEpreuve() {
    const m = this.moteur, perles = this.genre === 'perles', s = seuils(this.mer.id, this.genre);
    const valeur = perles ? this.perles : this.temps;
    while (this.palier < 3 && valeur >= s[this.palier]) {
      this.dire(NOMS[this.palier] + ' !', 'or', 1.1, 'moyen');
      this.sons.tour(this.palier === 2); vibrer(20);
      this.palier++;
    }
    if (perles) {
      const reste = CHASSE.duree - this.temps, n = Math.ceil(reste);
      if (n <= 5 && n > 0 && n !== this.bipFin) { this.bipFin = n; this.sons.bip(false); }
      if (reste <= 0) { this.sons.arrivee(); this.finirEpreuve(); }
      return;
    }
    const q = this.traqueur;
    this.traqueAvant = q.pose;
    if (q.pas(DT, this.progres, m.pos) !== 'pris') return;
    this.dire('Rattrapé !', 'rouge', 1.6, 'grand');
    this.sons.morsure(); this.sons.intensite(0); vibrer([70, 40, 110]);
    this.secousse = 1; this.danger = 1.6;
    this.rendu.gerbe(m.pos.x, m.pos.y, m.pos.z, 34, 3.2, 0);
    this.finirEpreuve();
  }

  securiteFond() {
    const p = this.moteur.pos;
    const sol = hauteur(p.x, p.z) + this.moteur.T.radius * 0.6;
    if (p.y < sol && sol < 0.5) {
      p.y = sol;
      if (!this.moteur.airborne && this.moteur.pitch < 0) this.moteur.pitch = 0;
    }
  }

  suivreProgres() {
    const L = this.piste.longueur;
    const s = this.piste.projeter(this.moteur.pos);
    let d = s - this.dernierS;
    if (d > L / 2) d -= L;
    if (d < -L / 2) d += L;
    this.progres += d;
    this.dernierS = s;
    const faits = Math.floor(this.progres / L);
    if (faits > this.toursFaits) {
      this.toursFaits = faits;
      this.perlesTour = 0; this.rendu.elans.rendre(); // nouveau tour : les perles reviennent
      const t = this.temps - this.debutTour;
      this.debutTour = this.temps;
      this.tempsTours.push(t);
      if (this.demo) return; // la promenade des menus ne s'arrête pas
      const libre = this.genre !== 'course'; // Chasse aux perles et Traque : on tourne tant que l'épreuve dure
      const ec = !libre && faits < this.tours ? this.ecartFantome() : null;
      el.passage.textContent = 'Tour ' + faits + '   ' + formatTemps(t) + (ec === null ? '' : '   ' + formatEcart(ec));
      this.passage.jusqua = this.horloge + 3;
      if (!libre && faits >= this.tours) { this.sons.arrivee(); this.finir(); return; }
      this.sons.tour(!libre && faits === this.tours - 1);
    }
    this.tour = this.genre !== 'course' ? this.toursFaits + 1 : clamp(this.toursFaits + 1, 1, this.tours);
  }

  suivreAnneaux() {
    const p = this.moteur.pos;
    this.rendu.anneaux.forEach((a, i) => {
      const lx = p.x - a.p.x, ly = p.y - a.p.y, lz = p.z - a.p.z;
      const axe = lx * a.t.x + ly * a.t.y + lz * a.t.z;
      const cote = Math.sqrt(Math.max(0, lx * lx + ly * ly + lz * lz - axe * axe));
      if (this.cotes[i] !== null && Math.sign(axe) !== Math.sign(this.cotes[i]) && Math.abs(axe) < 3 && cote < a.rayon) {
        a.pulse = 1;
        this.anneauxPasses++;
        if (this.ecole && this.ecole.etape === 1 && i > 0) this.ecole.fait++; // l'anneau de départ se franchit tout seul : il ne compte pas
        if (!this.demo) { this.sons.anneau(); vibrer(12); if (!a.depart) this.moteur.elan(ELAN_ANNEAU); }
      }
      this.cotes[i] = axe;
    });
  }

  /** Perles, veines de courant, galerie secrète : ce qui se mérite hors de la trajectoire (voir js/recif.js). */
  suivreElans() {
    const m = this.moteur, p = m.pos, E = this.rendu.elans;
    const chasse = this.genre === 'perles';
    E.perles.forEach((a, i) => {
      const lx = p.x - a.p.x, ly = p.y - a.p.y, lz = p.z - a.p.z;
      const axe = lx * a.t.x + ly * a.t.y + lz * a.t.z, cote2 = lx * lx + ly * ly + lz * lz - axe * axe;
      const passe = !a.prise && this.cotesPerles[i] !== null && Math.sign(axe) !== Math.sign(this.cotesPerles[i]) && Math.abs(axe) < 3;
      if (passe && cote2 < a.rayon * a.rayon) {
        E.prendre(i);
        this.perles++;
        if (chasse) {
          // Le collier : chaque perle pousse un peu ; à partir de cinq d'affilée, l'eau glisse et Nao prend de la vitesse.
          this.serie++; this.serieMax = Math.max(this.serieMax, this.serie);
          const lance = this.serie >= CHASSE.serie;
          m.elan(CHASSE.elan, lance ? CHASSE.glisse : 0); this.cam.coup = lance ? 2.2 : 1;
          if (this.serie === CHASSE.serie) this.dire('Série ! L\'eau glisse', 'lagon', 1.0, 'moyen');
          else if (this.serie % 10 === 0) this.dire('Série ×' + this.serie, 'or', 0.9, 'moyen');
          this.sons.perle(Math.min(11, this.serie - 1)); vibrer(10);
        } else {
          m.elan(ELAN_PERLE, GLISSE_PERLE); this.cam.coup = 3.5;
          this.dire('Perle  +' + ELAN_PERLE + ' m/s', 'or', 0.9, 'moyen');
          this.sons.perle(this.perlesTour++); vibrer(18);
        }
      } else if (chasse && passe && cote2 < 100) {
        // Passée à côté : la série retombe (une perle de l'autre bout du circuit, elle, ne compte pas).
        if (this.serie >= CHASSE.serie) this.dire('Série perdue', 'blanc', 0.8, 'moyen');
        this.serie = 0;
      }
      this.cotesPerles[i] = axe;
    });
    // Entrer dans une veine : le souffle, les bulles, et un mot la première fois de la course.
    const v = veineA(p).veine;
    if (v >= 0 && v !== this.veine) {
      this.sons.veine(); vibrer(15);
      this.rendu.gerbe(p.x, p.y, p.z, 16, 2.6, 0);
      // Dans la galerie, « Passage secret ! » dit déjà tout : la veine se tait.
      // Le mot dit ce qu'elle donne : un tube bleu n'explique rien tout seul.
      if (!veines()[v].secrete && this.veinesPrises++ === 0) this.dire('Veine de courant  +' + String(veines()[v].force).replace('.', ',') + ' m/s', 'lagon', 1.2, 'moyen');
    }
    this.veine = v;
    // La galerie : on la découvre en y entrant pour de bon, derrière la paroi.
    if (!this.secretTrouve && dansSecret(p)) {
      this.secretTrouve = true;
      this.dire('Passage secret !', 'or', 1.6, 'moyen');
      this.sons.secret(); vibrer([20, 40, 20]);
    }
  }

  finir() {
    this.etat = 'arrivee';
    this.requin.ranger();
    const id = this.mer.id, ouvertes = this.mersOuvertes().map((x) => x.id);
    const avant = this.medailles(this.record), avantRecif = this.medaillesRecif();
    this.nouveauRecord = !(this.record > 0) || this.temps < this.record;
    if (this.nouveauRecord) {
      this.record = this.recordsMer[id] = this.temps;
      this.fantomeRecord = { temps: this.temps, images: this.enregistrement };
      memoire(cleRecord(id), String(this.temps));
      memoire(cleFantome(id), JSON.stringify(this.fantomeRecord));
    }
    const gagnees = this.medailles(this.temps), total = this.medailles(this.record);
    // Coquillages : un par anneau, une prime d'arrivée, une de record, et chaque médaille payée une fois.
    const gain = this.auto ? null : gainsCourse({ anneaux: this.anneauxPasses, perles: this.perles, nouveauRecord: this.nouveauRecord, medaillesAvant: avant, medaillesApres: total });
    // Le défi du jour : payé une fois, le jour où il est réussi dans une course finie.
    const defi = this.auto || id !== 'recif' ? null : this.defis.finir(this.chiffres(), avantRecif); // le défi du jour est celui du récif
    if (gain && defi && defi.prime > 0) { gain.total += defi.prime; gain.lignes.push(['Défi', defi.prime]); }
    // Le duel : il suffit d'arriver avant le rival ; la prime est payée à la première victoire, et le suivant s'ouvre.
    const duel = !this.auto && this.rival && !this.enVersus ? this.rivaux.juger(this.rival.id, this.temps, this.suivi.temps) : null;
    if (gain && duel && duel.prime > 0) { gain.total += duel.prime; gain.lignes.push(['Duel', duel.prime]); }
    // Les médailles de l'Odyssée viennent de bouger (temps de course, rival battu) : une mer s'ouvre peut-être.
    this.majPalmares();
    const neuve = this.mersOuvertes().find((x) => !ouvertes.includes(x.id)) || null;
    if (gain) this.garage.gagner(gain.total);
    if (el.arriveeGain) {
      el.arriveeGain.hidden = !gain;
      if (gain) { this.ecrire(el.gainTotal, '+0'); 
        // Sur la carte, les primes de médailles tiennent en une seule entrée : la ligne reste courte.
        const primes = gain.lignes.filter((l) => ['Bronze', 'Argent', 'Or'].includes(l[0]));
        const detail = gain.lignes.filter((l) => !primes.includes(l)).map((l) => l[0] + ' ' + l[1]);
        if (primes.length) detail.push((primes.length > 1 ? 'Médailles ' : 'Médaille ') + primes.reduce((t, l) => t + l[1], 0));
        // Quand tout tombe d'un coup (défi, duel, médailles), les gains de la course elle-même se regroupent : la ligne tient sur l'écran.
        if (detail.length > 4) {
          const course = gain.lignes.filter((l) => ['Anneaux', 'Perles', 'Arrivée', 'Record'].includes(l[0]));
          const reste = detail.filter((d) => !course.some((l) => d === l[0] + ' ' + l[1]));
          detail.length = 0;
          detail.push('Course ' + course.reduce((t, l) => t + l[1], 0), ...reste);
        }
        el.gainDetail.textContent = detail.join(' · ');
      }
      const offre = this.aPortee();
      el.versGarage.hidden = !offre;
      if (offre) el.versGarage.textContent = 'Garage : ' + offre.article.nom + ' ›';
    }
    el.arriveeTitre.textContent = duel && duel.prime > 0 ? 'Victoire !' : total > avant ? 'Médaille ' + ['', 'de bronze', 'd\'argent', 'd\'or'][total] + ' !' : this.nouveauRecord ? 'Nouveau record !' : 'Arrivée';
    this.ecrire(el.arriveeTemps, formatTemps(0.001));
    // Le podium arrive vide ; la séquence de fin y frappe les médailles une par une.
    el.podium.replaceChildren(...this.podium.map((md) => {
      const d = document.createElement('div');
      d.className = 'medaille ' + md.nom;
      const nom = document.createElement('b'); nom.textContent = md.titre;
      const t = document.createElement('span'); t.textContent = formatTemps(md.temps);
      d.append(nom, t);
      return d;
    }));
    const suivante = this.podium[total];
    el.arriveeSuite.textContent = suivante
      ? suivante.titre + ' : il te manque ' + (this.record - suivante.temps).toFixed(2).replace('.', ',') + ' s'
      : 'Les trois médailles sont à toi. Bats ton fantôme !';
    if (defi && defi.reussi && !defi.deja) el.arriveeSuite.textContent = defi.texte;
    this.duelSuivant = null;
    let bouton = 'Rejouer';
    if (duel) {
      const nom = this.rival.nom, de = formatAvance(duel.ecart);
      if (!duel.victoire) { el.arriveeSuite.textContent = nom + ' te devance ' + de + '. Prends ta revanche !'; bouton = 'Revanche'; }
      else if (duel.prime > 0 && duel.suivant) { el.arriveeSuite.textContent = 'Tu bats ' + nom + ' ' + de + '. ' + duel.suivant.nom + ' t\'attend !'; this.duelSuivant = duel.suivant.id; bouton = 'Défier ' + duel.suivant.nom; }
      else if (duel.prime > 0) el.arriveeSuite.textContent = 'Tu bats ' + nom + ' ' + de + '. Te voilà la légende des lieux !';
      else el.arriveeSuite.textContent = 'Tu bats encore ' + nom + ', ' + de + '.';
    }
    if (neuve) el.arriveeSuite.textContent = 'Nouvelle mer ouverte : ' + neuve.nom + ' !';
    el.rejouer.textContent = bouton;
    el.rejouer.disabled = false;
    el.arriveeDetail.textContent = this.tempsTours.map((t, i) => 'T' + (i + 1) + ' ' + formatTemps(t)).join('   ')
      + '\nAnneaux ' + this.anneauxPasses + '/' + this.rendu.anneaux.length * this.tours + ' · Chaîne ×' + this.chaineMax
      + (defi && !defi.reussi ? ' · ' + defi.texte : this.nouveauRecord ? '' : ' · Record ' + formatTemps(this.record));
    this.message.jusqua = 0;
    this.qualite.jusqua = 0;
    this.sons.guide(0);
    if (gagnees > 0 || this.nouveauRecord || (defi && defi.prime > 0) || (duel && duel.victoire) || neuve) this.sons.reussi();
    this.noter((c) => { c.finies++; c.temps.push(+this.temps.toFixed(2)); if (c.temps.length > 12) c.temps.shift(); });
    this.rangerCarnet();
    this.afficherPalmares();
    // Le 1 contre 1 : mon temps part chez l'autre, et la carte dit qui a gagné (tout de suite, ou dès qu'il arrive).
    // Le chrono officiel ne peut pas être plus court que le temps réellement écoulé depuis le « GO ».
    if (this.enVersus) { this.versus.finir(Math.max(this.temps, (performance.now() - this.versusGo) / 1000 - 0.05)); this.afficherVerdict(); }
    el.arrivee.hidden = false;
    el.hud.dataset.fin = '1';
    // Séquence de fin : titre, temps qui défile, médailles frappées une à une, coquillages comptés, puis les boutons.
    const lignes = [...el.arrivee.querySelectorAll('.carte > *')];
    lignes.forEach((l) => l.classList.remove('vu'));
    const tGain = 1.9 + 0.3 * total, tSuite = tGain + (gain ? 0.85 : 0.1);
    this.fin = {
      debut: this.horloge, total, gain: gain ? gain.total : 0, medaillesVues: 0, dernierTic: -1, fini: false,
      // À quel instant chaque ligne de la carte apparaît (les lignes cachées, comme le gain du pilote automatique, ne comptent pas).
      quand: new Map(lignes.map((l) => [l, l === el.arriveeTitre ? 0.35 : l === el.arriveeTemps ? 0.7 : l === el.podium ? 1.7 : l === el.arriveeGain ? tGain : (l === el.arriveeSuite || l === el.arriveeDetail) ? tSuite : tSuite + 0.3])),
      tGain, duree: tSuite + 0.3,
    };
    // Nao fête : une vrille s'il y a une médaille de plus ou un record, et une gerbe d'étoiles ou de bulles.
    this.fete = { debut: this.horloge + 0.45, vrille: total > avant || this.nouveauRecord || !!(defi && defi.prime > 0) || !!(duel && duel.victoire), gerbe: false };
    let sansAnimation = false;
    try { sansAnimation = matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (_) { /* vieux navigateur */ }
    if (sansAnimation) this.passerFin(true);
  }

  /** La fin d'une Chasse aux perles ou d'une Traque : le score, ses médailles, les coquillages, sur la même carte que la course. */
  finirEpreuve() {
    const genre = this.genre, perles = genre === 'perles', id = this.mer.id, o = this.odyssee;
    const score = perles ? this.perles : +this.temps.toFixed(2);
    this.etat = 'arrivee';
    this.requin.ranger(); this.traqueur.ranger();
    const ouvertes = this.mersOuvertes().map((x) => x.id);
    const sans = { record: false, ancien: o.score(id, genre), avant: o.medailles(id, genre), apres: o.medailles(id, genre) };
    const r = this.auto ? sans : o.noter(id, genre, score);
    this.nouveauRecord = r.record;
    this.majPalmares();
    const neuve = this.mersOuvertes().find((x) => !ouvertes.includes(x.id)) || null;
    // Coquillages : les anneaux, le score, une prime d'épreuve, une de record, et chaque médaille payée une fois.
    let gain = null;
    if (!this.auto) {
      const lignes = [];
      if (this.anneauxPasses > 0) lignes.push(['Anneaux', this.anneauxPasses * GAINS.anneau]);
      lignes.push(perles ? ['Perles', Math.floor(score / 2)] : ['Traque', Math.floor(score / 3)], ['Épreuve', 10]);
      if (r.record) lignes.push(['Record', GAINS.record]);
      for (let i = r.avant; i < r.apres; i++) lignes.push([NOMS[i], GAINS.medailles[i]]);
      gain = { total: lignes.reduce((t, l) => t + l[1], 0), lignes };
      this.garage.gagner(gain.total);
    }
    if (el.arriveeGain) {
      el.arriveeGain.hidden = !gain;
      if (gain) {
        this.ecrire(el.gainTotal, '+0');
        const primes = gain.lignes.filter((l) => NOMS.includes(l[0]));
        const detail = gain.lignes.filter((l) => !primes.includes(l) && l[1] > 0).map((l) => l[0] + ' ' + l[1]);
        if (primes.length) detail.push((primes.length > 1 ? 'Médailles ' : 'Médaille ') + primes.reduce((t, l) => t + l[1], 0));
        el.gainDetail.textContent = detail.join(' · ');
      }
      const offre = this.aPortee();
      el.versGarage.hidden = !offre;
      if (offre) el.versGarage.textContent = 'Garage : ' + offre.article.nom + ' ›';
    }
    const s = seuils(id, genre), total = r.apres, meilleur = o.score(id, genre);
    const ecrit = (v) => (perles ? Math.round(v) + (Math.round(v) > 1 ? ' perles' : ' perle') : formatTemps(Math.max(0.001, v)));
    el.arriveeTitre.textContent = total > r.avant ? 'Médaille ' + ['', 'de bronze', 'd\'argent', 'd\'or'][total] + ' !' : r.record && r.ancien > 0 ? 'Nouveau record !' : perles ? 'Temps écoulé' : 'Rattrapé !';
    this.ecrire(el.arriveeTemps, ecrit(0));
    el.podium.replaceChildren(...s.map((v, k) => {
      const d = document.createElement('div');
      d.className = 'medaille ' + CLASSES[k];
      const nom = document.createElement('b'); nom.textContent = NOMS[k];
      const t = document.createElement('span'); t.textContent = perles ? v + ' perles' : v + ' s';
      d.append(nom, t);
      return d;
    }));
    const manque = total < 3 ? s[total] - meilleur : 0;
    el.arriveeSuite.textContent = total >= 3 ? 'Les trois médailles sont à toi. Bats ton record !'
      : NOMS[total] + ' : ' + (perles ? 'encore ' + manque + (manque > 1 ? ' perles' : ' perle') : 'tiens ' + manque.toFixed(1).replace('.', ',') + ' s de plus');
    if (neuve) el.arriveeSuite.textContent = 'Nouvelle mer ouverte : ' + neuve.nom + ' !';
    this.duelSuivant = null;
    el.rejouer.textContent = 'Rejouer';
    el.rejouer.disabled = false;
    el.arriveeDetail.textContent = (perles ? 'Plus longue série ×' + this.serieMax : 'Perles ' + this.perles + ' · Chaîne ×' + this.chaineMax)
      + ' · Tours ' + this.toursFaits + ' · Anneaux ' + this.anneauxPasses
      + (r.record ? '' : ' · Record ' + (perles ? meilleur + ' perles' : formatTemps(meilleur)));
    if (perles) this.message.jusqua = 0;
    this.qualite.jusqua = 0;
    this.sons.guide(0);
    if (total > r.avant || r.record || neuve) this.sons.reussi();
    this.noter((c) => { c.finies++; c.epreuves = (c.epreuves || 0) + 1; });
    this.rangerCarnet();
    this.afficherPalmares();
    el.arrivee.hidden = false;
    el.hud.dataset.fin = '1';
    const lignes = [...el.arrivee.querySelectorAll('.carte > *')];
    lignes.forEach((l) => l.classList.remove('vu'));
    const tGain = 1.9 + 0.3 * total, tSuite = tGain + (gain ? 0.85 : 0.1);
    this.fin = {
      debut: this.horloge, total, gain: gain ? gain.total : 0, medaillesVues: 0, dernierTic: -1, fini: false,
      quand: new Map(lignes.map((l) => [l, l === el.arriveeTitre ? 0.35 : l === el.arriveeTemps ? 0.7 : l === el.podium ? 1.7 : l === el.arriveeGain ? tGain : (l === el.arriveeSuite || l === el.arriveeDetail) ? tSuite : tSuite + 0.3])),
      tGain, duree: tSuite + 0.3, valeur: (doux) => ecrit(score * doux),
    };
    this.fete = { debut: this.horloge + 0.45, vrille: total > r.avant || r.record, gerbe: false };
    let sansAnimation = false;
    try { sansAnimation = matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (_) { /* vieux navigateur */ }
    if (sansAnimation) this.passerFin(true);
  }

  /** Fait avancer la séquence de fin, image après image. */
  sequenceFin() {
    const f = this.fin;
    if (!f || f.fini) return;
    const t = f.passe ? Infinity : this.horloge - f.debut;
    for (const [ligne, quand] of f.quand) if (t >= quand && !ligne.classList.contains('vu')) ligne.classList.add('vu');
    // Le temps défile de zéro jusqu'au temps final, en ralentissant sur la fin.
    const u = clamp01((t - 0.7) / 0.8), doux = 1 - (1 - u) * (1 - u) * (1 - u);
    this.ecrire(el.arriveeTemps, f.valeur ? f.valeur(doux) : formatTemps(Math.max(0.001, this.temps * doux)));
    // Les médailles gagnées sont frappées l'une après l'autre.
    while (f.medaillesVues < f.total && t >= 1.9 + 0.3 * f.medaillesVues) {
      const md = el.podium.children[f.medaillesVues];
      if (md) md.classList.add('gagnee', 'tampon');
      if (!f.passe) { this.sons.medaille(f.medaillesVues); vibrer(18); }
      f.medaillesVues++;
    }
    // Les coquillages se comptent, avec un petit tintement.
    if (f.gain > 0 && el.gainTotal) {
      const g = clamp01((t - f.tGain - 0.1) / 0.6), vu = Math.round(f.gain * g);
      this.ecrire(el.gainTotal, '+' + vu);
      const tic = Math.floor(g * 8);
      if (g > 0 && g < 1 && tic !== f.dernierTic && !f.passe) { f.dernierTic = tic; this.sons.note(880 + tic * 60, 0.05, 0.04); }
      if (g >= 1 && !f.bourse) { f.bourse = true; this.afficherBourse(true); }
    }
    if (t >= f.duree) {
      f.fini = true;
      if (!f.passe) el.rejouer.focus({ preventScroll: true });
    }
  }

  /** Le joueur est pressé : tout le résultat s'affiche d'un coup. Le toucher qui a servi à passer ne doit pas appuyer sur un bouton. */
  passerFin(sansAttendre) {
    const f = this.fin;
    if (!f || f.fini) return;
    // La première seconde ne se passe pas : le pouce qui battait encore le rythme sur la ligne ne doit rien sauter.
    if (!sansAttendre && this.horloge - f.debut < 1) return;
    f.passe = true;
    el.arrivee.style.pointerEvents = 'none';
    setTimeout(() => { el.arrivee.style.pointerEvents = ''; }, 350);
    this.sequenceFin();
    el.rejouer.focus({ preventScroll: true });
  }

  // ------------------------------------------------------------------ messages
  dire(texte, couleur, duree, taille) {
    el.message.textContent = texte.replace(/-/g, '\u2060-\u2060'); // « Écarte-toi » ne se coupe pas en bout de ligne
    el.message.className = 'message ' + couleur + ' ' + taille;
    this.message.jusqua = this.horloge + duree;
  }

  afficherQualite(texte, couleur) {
    el.qualite.textContent = texte;
    el.qualite.className = 'qualite ' + couleur;
    this.qualite.jusqua = this.horloge + 0.7;
  }

  ecrire(element, texte) {
    if (this.cache[element.id] !== texte) { this.cache[element.id] = texte; element.textContent = texte; }
  }

  // ------------------------------------------------------------------ image
  /** Le visage de Nao : il suit la caméra des yeux quand elle est devant lui, cligne, plisse les yeux de joie
      à l'arrivée et prend un regard décidé au départ. */
  jouerVisage(dt) {
    const r = this.rendu, mi = this.mine, m = this.moteur, e = r.nao.matrix.elements, c = r.camera.position;
    // La caméra, vue depuis la tête de Nao (x à sa gauche, y vers son dos, z devant son nez).
    const dx = c.x - e[12], dy = c.y - e[13], dz = c.z - e[14];
    const lx = dx * e[0] + dy * e[1] + dz * e[2], ly = dx * e[4] + dy * e[5] + dz * e[6] - 0.19, lz = dx * e[8] + dy * e[9] + dz * e[10] - 0.6;
    const devant = clamp01((lz - 0.2) / 0.8);
    let rx = 0, ry = 0;
    if (devant > 0) { rx = clamp(lx / Math.max(0.3, lz), -0.62, 0.62); ry = clamp(ly / Math.max(0.3, lz), -0.30, 0.34); }
    else { rx = 0.10 * Math.sin(this.horloge * 0.9); ry = 0.05 * Math.sin(this.horloge * 0.63 + 1); } // en course : il regarde où il va
    const k = 1 - Math.exp(-9 * dt);
    mi.rx += (rx - mi.rx) * k; mi.ry += (ry - mi.ry) * k; mi.attention += (devant - mi.attention) * k;

    // Clignement : toutes les 2 à 5 secondes, parfois deux de suite.
    mi.prochainClin -= dt;
    if (mi.prochainClin <= -0.17) {
      mi.double = !mi.double && Math.random() < 0.22;
      mi.prochainClin = mi.double ? 0.09 : 2.2 + Math.random() * 3.2;
    }
    const t = -mi.prochainClin; // 0 → 0,17 s pendant le clignement
    mi.clin = t <= 0 ? 0 : t < 0.06 ? t / 0.06 : Math.max(0, 1 - (t - 0.06) / 0.11);

    // Joie à l'arrivée (yeux qui rient pendant la fête, sourire ensuite s'il y a de quoi) ; regard décidé au départ et dans l'élan.
    let joie = this.demo ? 0.10 : 0, fronce = 0;
    if (this.etat === 'arrivee' && this.fete && !this.demo) {
      const depuis = this.horloge - this.fete.debut;
      joie = depuis < 0 ? 0 : this.fete.vrille ? (depuis < 1.7 ? 1 : 0.42) : 0.25;
    } else if (!this.demo && this.etat === 'decompte') fronce = 0.65 * clamp01(1.25 - this.decompte / DECOMPTE * 1.25);
    else if (!this.demo && this.etat === 'course') fronce = m.boost ? 0.7 : 0.35;
    mi.joie += (joie - mi.joie) * (1 - Math.exp(-7 * dt));
    mi.fronce += (fronce - mi.fronce) * (1 - Math.exp(-5 * dt));
    r.visage(mi.rx, mi.ry, mi.attention, mi.clin, mi.joie, mi.fronce);
  }

  /** Le sonar : dans la Traque, un hublot montre la créature dans le dos de Nao. Le rond est dessiné par js/rendu.js, à la place du cadre de la page. */
  montrerSonar(oui) {
    const S = this.rendu.sonar;
    if (!el.sonar || !S) return;
    if (S.actif !== oui) { S.actif = oui; el.sonar.hidden = !oui; this.cadreSonar = oui; }
    if (!oui) return;
    if (this.cadreSonar) { // mesuré à l'ouverture et quand l'écran change de taille, jamais à chaque image
      this.cadreSonar = false;
      const c = el.sonar.getBoundingClientRect(), bord = 2;
      S.x = c.left + bord; S.y = c.top + bord; S.taille = c.width - 2 * bord;
    }
    S.ecart = this.traqueur.ecart;
    const etat = S.ecart < 7 ? 'danger' : S.ecart < 15 ? 'pres' : 'loin';
    if (el.sonar.dataset.etat !== etat) el.sonar.dataset.etat = etat;
  }

  image(dt, alpha) {
    const m = this.moteur, a = this.avant, r = this.rendu, T = m.T;
    const x = a.x + (m.pos.x - a.x) * alpha, y = a.y + (m.pos.y - a.y) * alpha, z = a.z + (m.pos.z - a.z) * alpha;
    const yaw = a.yaw + deltaAngle(a.yaw, m.yaw) * alpha, pitch = a.pitch + (m.pitch - a.pitch) * alpha;

    // Le requin, montré entre deux pas de simulation comme Nao ; et le rouge qui gagne les bords de l'écran quand il approche.
    if (r.vie) {
      // Dans la Traque, c'est la créature de la mer qu'on montre, derrière Nao ; ailleurs, le prédateur qui vient en face.
      const tq = this.traqueur, traque = tq.actif, q = this.requin, b = traque ? tq.pose : q.pose, av = traque ? this.traqueAvant : this.requinAvant;
      if (b.actif && av && av.actif) { b.x = av.x + (b.x - av.x) * alpha; b.y = av.y + (b.y - av.y) * alpha; b.z = av.z + (b.z - av.z) * alpha; b.cap = av.cap + deltaAngle(av.cap, b.cap) * alpha; }
      r.vie.montrerRequin(b, dt);
      this.montrerSonar(traque && this.etat === 'course' && !this.demo);
      const menace = this.etat !== 'course' ? 0 : traque ? clamp01(1.3 - tq.ecart / 13) * (0.5 + 0.2 * Math.sin(this.horloge * 12))
        : q.actif && q.etat !== 'fuite' ? clamp01(1.15 - q.distance / REQUIN.avance) * (0.55 + 0.2 * Math.sin(this.horloge * 12)) : 0;
      this.danger = Math.max(menace, this.danger - dt * 2.2);
      if (el.danger) { const o = clamp01(this.danger).toFixed(2); if (el.danger.style.opacity !== o) el.danger.style.opacity = o; }
    }

    // Nao : roulis dans les virages, vrille, ondulation calée sur les battements.
    const v = this.visuel;
    const cibleInclin = m.airborne ? 0 : clamp(-m.yawRate / 150 * 46, -46, 46);
    v.inclinaison += (cibleInclin - v.inclinaison) * (1 - Math.exp(-8 * dt));
    v.roulis = v.inclinaison + (m.vrilleEnCours ? -m.spinDir * m.progresVrille * 360 : 0);
    const depuis = m.clock - m.lastKickTime;
    if (depuis < T.beatPeriod * 2) v.phase = depuis / T.beatPeriod * Math.PI * 2;
    else v.phase += dt * Math.PI * 2 * 1.3;
    let amp = m.airborne ? 0.02 : (m.gliding || m.braking) ? 0.012 : 0.06;
    amp += 0.09 * Math.exp(-Math.max(0, depuis) * 5);
    v.amplitude += (amp - v.amplitude) * (1 - Math.exp(-12 * dt));
    // À l'arrivée, Nao fête : une vrille s'il y a de quoi, et une gerbe autour de lui.
    let tourFete = 0;
    if (this.fete && this.etat === 'arrivee') {
      const u = clamp01((this.horloge - this.fete.debut) / 0.8);
      if (this.fete.vrille) tourFete = 360 * u * u * (3 - 2 * u);
      if (u > 0 && !this.fete.gerbe) { this.fete.gerbe = true; r.gerbe(x, y, z, 26, 2.2, 0); }
      // Pendant la vrille, des étoiles jaillissent autour de lui et l'accompagnent un instant.
      if (this.fete.vrille && u > 0 && u < 1) {
        const f = m.avant({}), elan = m.speed * 0.85;
        this.fete.reste = (this.fete.reste || 0) + dt * 80;
        while (this.fete.reste >= 1) {
          this.fete.reste -= 1;
          const a = Math.random() * 6.283, h = Math.random() * 2 - 1, k = Math.sqrt(1 - h * h), vit = 1 + Math.random() * 2.6;
          r.emettre(x, y, z, Math.cos(a) * k * vit + f.x * elan, h * vit + f.y * elan, Math.sin(a) * k * vit + f.z * elan, 0.12 + Math.random() * 0.2, 0.8 + Math.random() * 1.0, 3);
        }
      }
    }
    if (r.nao) {
      // Dans les menus, il penche un peu la tête d'un côté puis de l'autre, comme quelqu'un qui écoute.
      const mi = this.mine;
      mi.penche += ((this.demo ? 5 * Math.sin(this.horloge * 0.55) : 0) - mi.penche) * (1 - Math.exp(-4 * dt));
      poser(r.nao, x, y, z, yaw, pitch, v.roulis + tourFete + mi.penche);
      this.jouerVisage(dt);
      r.matNao.uniforms.uBendAmp.value = v.amplitude;
      r.matNao.uniforms.uBendPhase.value = v.phase;
    }
    r.placerOmbre(x, y, z);

    // Sillage : deux filets de bulles partent des pointes de la queue, plus denses avec la vitesse et la chaîne.
    if (!m.airborne && this.etat !== 'decompte') {
      const genre = this.sillageVu.genre; // 0 bulles, 2 lucioles, 3 étoiles, 4 pétales, 5 flocons, 6 arc-en-ciel, 7 comète
      let cadence = Math.max(0, m.speed - 2) * (m.boost || m.speed > 9.8 ? 26 : 11 + m.chain * 1.5); // particules par seconde
      if (genre === 6 && cadence > 0) cadence = Math.max(cadence, m.speed * 14); // un ruban ne doit pas se défaire en perles : au moins 7 particules par mètre de chaque côté
      this.bulles += cadence * dt;
      const f = m.avant({});
      const cx = Math.cos(yaw * DEG), cz = Math.sin(yaw * DEG); // travers de Nao
      while (this.bulles >= 1) {
        this.bulles -= 1;
        if (genre === 4 || genre === 5) { if (Math.random() < (genre === 4 ? 0.68 : 0.5)) continue; } // pétales et flocons sont gros : il en faut moins
        else if (genre === 6) {
          // Arc-en-ciel : deux rubans nets, une particule à gauche puis une à droite, sans hasard, pour que les couleurs se suivent.
          // Chaque particule fait 2,6 fois l'écart qui la sépare de la suivante : elles se fondent en un ruban, plus fin quand il est plus serré.
          this.ruban = !this.ruban;
          const bord = this.ruban ? 0.3 : -0.3, suit = m.speed * 0.3;
          const fin = clamp(5.2 * m.speed / Math.max(1, cadence), 0.16, 0.34);
          r.emettre(x - f.x * 1.3 + cx * bord, y - f.y * 1.3, z - f.z * 1.3 + cz * bord, f.x * suit, f.y * suit, f.z * suit, fin * (0.95 + Math.random() * 0.1), 1.3 + Math.random() * 0.4, 6);
          continue;
        }
        const cote = (Math.random() < 0.5 ? -1 : 1) * (0.2 + Math.random() * 0.22), gros = Math.random() < 0.05;
        const ex = x - f.x * 1.3 + cx * cote + (Math.random() - 0.5) * 0.16, ey = y - f.y * 1.3 + (Math.random() - 0.5) * 0.2, ez = z - f.z * 1.3 + cz * cote + (Math.random() - 0.5) * 0.16;
        // Lucioles et étoiles gardent un peu de l'élan de Nao : elles traînent derrière lui au lieu de rester sur place.
        const elan = m.speed * (0.35 + Math.random() * 0.25);
        if (genre === 2) r.emettre(ex, ey, ez, cx * cote * 0.4 + f.x * elan, (Math.random() - 0.4) * 0.3 + f.y * elan, cz * cote * 0.4 + f.z * elan, gros ? 0.24 : 0.10 + Math.random() * 0.08, 1.5 + Math.random() * 1.3, 2);
        else if (genre === 3) r.emettre(ex, ey + (Math.random() - 0.5) * 0.3, ez, cx * cote * 0.8 + f.x * elan, (Math.random() - 0.5) * 0.5 + f.y * elan, cz * cote * 0.8 + f.z * elan, gros ? 0.34 : 0.13 + Math.random() * 0.12, 1.1 + Math.random() * 1.2, 3);
        // Pétales et flocons s'écartent de la queue, puis descendent en tournoyant.
        else if (genre === 4) r.emettre(ex, ey + (Math.random() - 0.5) * 0.3, ez, cx * cote * 0.9 + f.x * elan, (Math.random() - 0.3) * 0.5 + f.y * elan, cz * cote * 0.9 + f.z * elan, gros ? 0.28 : 0.12 + Math.random() * 0.10, 1.5 + Math.random() * 1.2, 4);
        else if (genre === 5) r.emettre(ex, ey + (Math.random() - 0.5) * 0.3, ez, cx * cote * 0.7 + f.x * elan, (Math.random() - 0.3) * 0.4 + f.y * elan, cz * cote * 0.7 + f.z * elan, gros ? 0.24 : 0.09 + Math.random() * 0.09, 1.6 + Math.random() * 1.3, 5);
        // Comète : une seule traîne, au milieu de la queue, serrée à la naissance ; elle s'étire et s'éteint derrière Nao.
        else if (genre === 7) r.emettre(x - f.x * 1.3 + cx * cote * 0.3 + (Math.random() - 0.5) * 0.08, y - f.y * 1.3 + (Math.random() - 0.5) * 0.12, z - f.z * 1.3 + cz * cote * 0.3 + (Math.random() - 0.5) * 0.08, f.x * elan * 0.5, f.y * elan * 0.5 + (Math.random() - 0.5) * 0.2, f.z * elan * 0.5, gros ? 0.38 : 0.16 + Math.random() * 0.08, 0.9 + Math.random() * 0.6, 7);
        else r.emettre(ex, ey, ez, cx * cote * 0.5, 0.15, cz * cote * 0.5, gros ? 0.07 + Math.random() * 0.03 : 0.02 + Math.random() * 0.04, 1.1 + Math.random() * 1.1, 0);
      }
    }

    // Dérapage : l'eau gicle du flanc qui glisse, et siffle quand ça dérape fort.
    const derive = Math.abs(m.derive);
    if (!m.airborne && derive > 6 && m.speed > 8 && this.etat === 'course') {
      this.ecume = (this.ecume || 0) + (derive - 6) * 6 * dt;
      const cote = m.derive > 0 ? 1 : -1, cx = Math.cos(yaw * DEG), cz = Math.sin(yaw * DEG);
      while (this.ecume >= 1) {
        this.ecume -= 1;
        const jet = 1.5 + Math.random() * 1.8;
        r.emettre(x + cx * cote * 0.35, y + (Math.random() - 0.5) * 0.3, z + cz * cote * 0.35, cx * cote * jet, 0.3 + Math.random() * 0.7, cz * cote * jet, 0.03 + Math.random() * 0.05, 0.5 + Math.random() * 0.5, 0);
      }
      if (derive > 11 && !this.demo && this.horloge - (this.dernierDerapage || -9) > 0.9) { this.dernierDerapage = this.horloge; this.sons.derape(); }
    }
    // Traits de vitesse : ils s'allongent à partir de 11 m/s.
    const vite = m.airborne ? 0 : invLerp(11, 19, m.vitesseMonde);
    r.filer(m.route, vite);

    this.fantome();
    this.camera(dt, x, y, z);
    this.etiquetteRival();
    this.repereRequin();
    this.infos(dt);
    this.sequenceFin();
    const sJoueur = this.piste.projeter(m.pos);
    let prochain = r.anneaux.findIndex((an) => an.s > sJoueur + 0.5);
    if (prochain < 0) prochain = 0;
    r.dessiner(dt, this.etat === 'arrivee' ? -1 : prochain);
  }

  /** Prépare l'écart en direct : pour chaque image du fantôme (une tous les dixièmes de seconde), les mètres parcourus depuis le départ. */
  tracerFantome() {
    const g = this.suivi;
    if (!g || !g.images || g.images.length < 3) { this.trace = null; return; }
    if (this.trace && this.trace.de === g) return;
    const L = this.piste.longueur, n = g.images.length, m = new Float32Array(n), p = { x: 0, y: 0, z: 0 };
    let avant = this.dernierS, somme = 0, haut = 0;
    for (let i = 0; i < n; i++) {
      p.x = g.images[i][0]; p.y = g.images[i][1]; p.z = g.images[i][2];
      const s = this.piste.projeter(p);
      let d = s - avant;
      if (d > L / 2) d -= L;
      if (d < -L / 2) d += L;
      somme += d; avant = s;
      haut = Math.max(haut, somme); // jamais en arrière : la recherche a besoin d'une suite qui monte
      m[i] = haut;
    }
    // pas : la durée entre deux images. Un dixième de seconde pour le fantôme ; à peine plus ou moins pour un rival.
    this.trace = { de: g, metres: m, pas: g.pas || DT * 6 };
  }

  /** Les mètres parcourus par le fantôme (ou le rival) à l'instant t de sa course. */
  metresFantome(t) {
    const m = this.trace.metres, k = t / this.trace.pas - 1;
    if (k <= 0) return m[0] * clamp01(k + 1);
    const i = Math.min(m.length - 2, Math.floor(k));
    return m[i] + (m[i + 1] - m[i]) * clamp01(k - i);
  }

  /** L'écart avec le fantôme ou le rival, en secondes : négatif quand on est devant lui. Rien tant qu'il n'y a personne à suivre. */
  ecartFantome() {
    if (this.enVersus) return this.versus.ecart(this.temps, this.progres);
    if (!this.trace || this.temps < 1) return null;
    const m = this.trace.metres, n = m.length, ici = this.progres;
    if (ici <= m[0] || ici >= m[n - 1]) return null;
    let a = 0, b = n - 1;
    while (b - a > 1) { const c = (a + b) >> 1; if (m[c] <= ici) a = c; else b = c; }
    const tFantome = (a + 1 + (ici - m[a]) / Math.max(1e-4, m[b] - m[a])) * this.trace.pas;
    return this.temps - tFantome;
  }

  /** Pose le fantôme du record, ou le rival du duel, là où il était à cet instant de sa course. */
  fantome() {
    const f = this.rendu.fantome, rv = this.rendu.rival;
    if (!f || !rv) return;
    if (this.enVersus) { f.visible = false; this.adversaire(); return; }
    const g = this.suivi, enDuel = !!this.rival;
    const pret = !this.demo && g && g.images && g.images.length > 2;
    if (enDuel && pret && this.etat === 'course' && !this.rivalArrive && this.temps >= g.temps) {
      this.rivalArrive = true;
      this.dire(this.rival.nom + ' a fini. Termine ta course !', 'blanc', 1.8, 'moyen');
    }
    // Le fantôme n'existe que pendant la course ; le rival, lui, attend déjà sur la ligne pendant le décompte.
    const visible = pret && this.temps < g.temps && (this.etat === 'course' || (enDuel && this.etat === 'decompte'));
    f.visible = !!visible && !enDuel;
    rv.visible = !!visible && enDuel;
    if (!visible) return;
    const k = this.temps / (g.pas || DT * 6) - 1;
    const i = clamp(Math.floor(k), 0, g.images.length - 2), t = clamp01(k - i);
    const A = g.images[i], B = g.images[i + 1];
    let x = A[0] + (B[0] - A[0]) * t, z = A[2] + (B[2] - A[2]) * t;
    const y = A[1] + (B[1] - A[1]) * t, cap = A[3] + deltaAngle(A[3], B[3]) * t, pente = A[4] + (B[4] - A[4]) * t, roulis = A[5] + deltaAngle(A[5], B[5]) * t;
    if (!enDuel) {
      poser(f, x, y, z, cap, pente, roulis);
      this.rendu.matFantome.uniforms.uBendAmp.value = 0.06;
      this.rendu.matFantome.uniforms.uBendPhase.value = this.horloge * 8;
      return;
    }
    this.poserRival(x, y, z, cap, pente, roulis);
  }

  /** L'autre joueur du 1 contre 1, là où il nage en ce moment (à un quart de seconde près). */
  adversaire() {
    const rv = this.rendu.rival, v = this.versus;
    const la = !!v.lui && !v.lui.parti && v.lui.fini === null && (this.etat === 'course' || this.etat === 'decompte');
    rv.visible = la;
    if (!la) return;
    const P = this.etat === 'course' ? v.pose(this.temps) : null;
    if (P) { this.poserRival(P[1], P[2], P[3], P[4], P[5], P[6]); return; }
    // Avant le départ et tant que rien n'est arrivé : il attend sur la ligne.
    const d = this.piste.pointA(0), t = this.piste.tangenteA(0);
    this.poserRival(d.x, d.y, d.z, Math.atan2(-t.x, t.z) / DEG, 0, 0);
  }

  /** Pose le dauphin d'en face (rival enregistré ou joueur en direct) et règle ce qui le fait vivre. */
  poserRival(x, y, z, cap, pente, roulis) {
    const rv = this.rendu.rival;
    // Sur la ligne, le rival se range à côté de Nao ; il rejoint sa vraie trajectoire dans les premières secondes.
    const u = invLerp(2, 8, this.temps), cote = 1.5 * (1 - u * u * (3 - 2 * u));
    x += Math.cos(cap * DEG) * cote; z += Math.sin(cap * DEG) * cote;
    poser(rv, x, y, z, cap, pente, roulis);
    const mat = this.rendu.matRival.uniforms, h = this.horloge;
    mat.uBendAmp.value = this.etat === 'decompte' ? 0.03 : 0.07;
    mat.uBendPhase.value = h * 8 + 1.7;
    mat.uPaupiere.value.x = clamp01(1 - Math.abs((h % 3.7) - 0.09) / 0.09); // il cligne des yeux, lui aussi
    // Il s'efface quand il frôle la caméra ou traverse Nao : il ne bouche jamais la vue.
    const cam = this.rendu.camera.position, p = this.moteur.pos;
    const dCam = Math.hypot(x - cam.x, y - cam.y, z - cam.z), dNao = Math.hypot(x - p.x, y - p.y, z - p.z);
    this.rendu.opaciteRival(Math.min(clamp01((dCam - 0.9) / 1.6), 0.35 + 0.65 * clamp01((dNao - 0.5) / 0.9)));
    this.rivalPos = this.rivalPos || { x: 0, y: 0, z: 0, d: 0 };
    this.rivalPos.x = x; this.rivalPos.y = y; this.rivalPos.z = z; this.rivalPos.d = dCam;
  }

  /** Le nom du rival, posé au-dessus de lui à l'écran : on le reconnaît de loin, il s'efface de près et au-delà de 60 m. */
  /** Le repère du requin : un losange rouge posé sur lui à l'écran, avec les mètres qui restent. Nao le cache souvent, le repère jamais. */
  repereRequin() {
    if (!el.repere) return;
    const q = this.requin, montre = q.actif && q.etat !== 'fuite' && this.etat === 'course' && q.distance > 2.5;
    if (el.repere.hidden !== !montre) el.repere.hidden = !montre;
    if (!montre) return;
    const cam = this.rendu.camera, v = this._w || (this._w = cam.position.clone());
    cam.updateMatrixWorld();
    v.set(q.x, q.y + 1.1, q.z).project(cam);
    const devant = v.z > -1 && v.z < 1;
    const x = devant ? clamp(v.x, -0.86, 0.86) : 0, y = devant ? clamp(v.y, -0.5, 0.62) : 0.3;
    el.repere.style.transform = 'translate(' + ((x * 0.5 + 0.5) * el.hud.clientWidth).toFixed(1) + 'px,' + ((0.5 - y * 0.5) * el.hud.clientHeight).toFixed(1) + 'px) translate(-50%, -100%)';
    el.repere.dataset.charge = q.etat === 'charge' ? '1' : '0';
    const metres = Math.max(0, Math.round(q.distance)) + ' m';
    if (el.repereMetres.textContent !== metres) el.repereMetres.textContent = metres;
  }

  etiquetteRival() {
    if (!el.nomRival) return;
    const rv = this.rendu.rival, montre = !!(rv && rv.visible && this.rival && this.rivalPos);
    let op = 0;
    if (montre) {
      const cam = this.rendu.camera, v = this._v || (this._v = cam.position.clone());
      cam.updateMatrixWorld();
      v.set(this.rivalPos.x, this.rivalPos.y + 0.85, this.rivalPos.z).project(cam);
      if (v.z > -1 && v.z < 1 && Math.abs(v.x) < 1.1 && Math.abs(v.y) < 1.1) {
        op = clamp01((this.rivalPos.d - 1.6) / 1.4) * clamp01((60 - this.rivalPos.d) / 20);
        el.nomRival.style.transform = 'translate(' + ((v.x * 0.5 + 0.5) * el.hud.clientWidth).toFixed(1) + 'px,' + ((0.5 - v.y * 0.5) * el.hud.clientHeight).toFixed(1) + 'px) translate(-50%, -100%)';
      }
    }
    if (el.nomRival.hidden !== !(op > 0)) el.nomRival.hidden = !(op > 0);
    if (op > 0) el.nomRival.style.opacity = op.toFixed(2);
  }

  /** Caméra de poursuite : derrière et un peu au-dessus, elle s'éloigne et s'ouvre avec la vitesse. */
  camera(dt, fx, fy, fz) {
    const m = this.moteur, c = this.cam, cam = this.rendu.camera;
    const HAUTEUR = 1.0, DISTANCE = 3.0, DISTANCE_AIR = 4.6;
    const voulue = (out) => {
      const cy = Math.cos(c.yaw * DEG), sy = Math.sin(c.yaw * DEG), cp = Math.cos(c.pitch * DEG), sp = Math.sin(c.pitch * DEG);
      out.fx = -sy * cp; out.fy = sp; out.fz = cy * cp;
      out.x = fx - out.fx * c.dist; out.y = fy - out.fy * c.dist + HAUTEUR + 1.0 * c.alerte; out.z = fz - out.fz * c.dist;
      return out;
    };
    const d = this._d || (this._d = {});
    // Quand le requin arrive, la caméra prend un mètre de hauteur et un peu de recul : on le voit par-dessus Nao.
    const menace = this.etat === 'course' && ((this.requin.actif && this.requin.etat !== 'fuite') || (this.traqueur.actif && this.traqueur.ecart < 12)) ? 1 : 0;
    c.alerte = c.pret ? (c.alerte || 0) + (menace - (c.alerte || 0)) * (1 - Math.exp(-3.5 * dt)) : 0;
    if (!c.pret) {
      c.yaw = m.capRoute; c.pitch = 0; c.roll = 0; c.dist = DISTANCE; c.fov = 60;
      c.vy.v = c.vp.v = c.px.v = c.py.v = c.pz.v = 0;
      voulue(d);
      cam.position.set(d.x, d.y, d.z);
      c.pret = true;
    }
    // La caméra suit la route réelle, pas le nez : quand Nao dérape, on le voit de travers.
    c.yaw = amortirAngle(c.yaw, m.capRoute, c.vy, 0.13, dt);
    c.pitch = amortirAngle(c.pitch, m.airborne ? -6 : m.pitch * 0.55, c.vp, 0.25, dt);
    c.dist += ((m.airborne ? DISTANCE_AIR : DISTANCE + 0.9 * c.alerte + 0.7 * invLerp(12, 21, m.vitesseMonde)) - c.dist) * (1 - Math.exp(-4 * dt));
    const roulis = m.airborne ? 0 : clamp(-m.yawRate / 150 * 13, -13, 13);
    c.roll += (roulis - c.roll) * (1 - Math.exp(-5 * dt));
    // Le champ s'ouvre avec la vitesse, et encore un peu dans une veine : on sent l'élan.
    // Chaque battement parfait et chaque perle donnent un petit coup de champ : l'élan se voit.
    c.coup = Math.max(0, (c.coup || 0) - dt * 7);
    c.fov += (lerp(60, 78, invLerp(8, 16, m.vitesseMonde)) + 10 * invLerp(17, 26, m.vitesseMonde) - c.fov) * (1 - Math.exp(-3.5 * dt));

    voulue(d);
    // La caméra reste du même côté de la surface que le dauphin.
    if (m.airborne) d.y = Math.max(d.y, 0.45);
    else if (fy < -0.35) d.y = Math.min(d.y, -0.3);

    // Ne pas traverser le décor : on avance du dauphin vers la caméra et on s'arrête au premier obstacle.
    const tx = d.x - fx, ty = d.y - fy, tz = d.z - fz, len = Math.hypot(tx, ty, tz);
    if (len > 0.01) {
      let libre = len;
      for (let i = 1; i <= 10; i++) {
        const t = len * i / 10;
        if (distance(fx + tx / len * t, fy + ty / len * t, fz + tz / len * t) < 0.3) { libre = Math.max(1.2, len * (i - 1) / 10); break; }
      }
      if (libre < len) { d.x = fx + tx / len * libre; d.y = fy + ty / len * libre; d.z = fz + tz / len * libre; }
    }

    let px = amortir(cam.position.x, d.x, c.px, 0.15, dt), py = amortir(cam.position.y, d.y, c.py, 0.15, dt), pz = amortir(cam.position.z, d.z, c.pz, 0.15, dt);
    if (m.airborne) py = Math.max(py, 0.3);
    else if (fy < -0.35) py = Math.min(py, -0.2);
    let vx = fx + d.fx * 2.5, vy = fy + d.fy * 2.5 + 0.35, vz = fz + d.fz * 2.5, champ = c.fov + c.coup, roulisCam = c.roll;

    // Plans de présentation : une vue à la troisième personne. La caméra se tient derrière Nao, plus loin et plus haut
    // qu'en course, et regarde devant lui : c'est le récif qu'on montre, avec lui dedans. Au décompte elle vient se ranger
    // dans son dos ; à l'arrivée elle s'écarte de nouveau. Seul le Garage le montre en entier de trois quarts, pour voir sa robe.
    let face = 0;
    if (this.demo) face = 1;
    else if (this.etat === 'decompte') { const u = invLerp(0.1, 0.86, 1 - this.decompte / DECOMPTE); face = 1 - u * u * (3 - 2 * u); }
    else if (!this.demo && this.etat === 'arrivee') { c.face = Math.min(1, c.face + dt / 1.7); face = c.face * c.face * (3 - 2 * c.face); }
    const enBoutique = this.ecran === 'boutique', auGarage = this.ecran === 'garage' || enBoutique; // la Boutique montre Nao comme le Garage
    const rayonSillage = auGarage && (enBoutique ? this.rayonEssai : this.rayon) === 'sillage';
    const plan = rayonSillage ? PLANS.sillages : auGarage ? PLANS.robes : this.ecran === 'titre' ? PLANS.titre
      : this.demo ? PLANS.lagon : this.etat === 'arrivee' ? PLANS.arrivee : PLANS.depart;
    const vite = this.demo ? 1 - Math.exp(-2.6 * dt) : 1;
    c.tour += (plan.tour - c.tour) * vite; c.recul += (plan.recul - c.recul) * vite; c.haut += (plan.haut - c.haut) * vite;
    c.vise += (plan.vise - c.vise) * vite; c.champ += (plan.champ - c.champ) * vite;
    if (face > 0) {
      const balance = this.demo ? plan.balance * Math.sin(this.horloge * 0.21) : 0; // dans les menus, elle se balance doucement
      const an = (c.yaw - face * (c.tour + balance)) * DEG, dist = lerp(c.dist, c.recul, face);
      let ox = fx + Math.sin(an) * dist, oy = fy + lerp(HAUTEUR, c.haut, face), oz = fz - Math.cos(an) * dist;
      if (fy < -0.35) oy = Math.min(oy, -0.2);
      // Même garde-fou que la caméra de poursuite : on ne traverse pas le décor.
      const ux = ox - fx, uy = oy - fy, uz = oz - fz, ul = Math.hypot(ux, uy, uz);
      for (let i = 1; i <= 8; i++) {
        const t = ul * i / 8;
        if (distance(fx + ux / ul * t, fy + uy / ul * t, fz + uz / ul * t) < 0.3) { const k = Math.max(1.3, ul * (i - 1) / 8) / ul; ox = fx + ux * k; oy = fy + uy * k; oz = fz + uz * k; break; }
      }
      const k = Math.min(1, face * 4); // raccord en douceur avec la caméra de poursuite
      if (k >= 1) c.px.v = c.py.v = c.pz.v = 0; // la poursuite repartira sans à-coup
      px = lerp(px, ox, k); py = lerp(py, oy, k); pz = lerp(pz, oz, k);
      // « vise » dit ce qu'on regarde : 0, Nao lui-même ; 1, le récif devant lui, comme en course.
      const vers = face * (1 - c.vise);
      vx = lerp(vx, fx, vers); vy = lerp(vy, fy + 0.1, vers); vz = lerp(vz, fz, vers);
      champ = lerp(champ, c.champ, face);
      roulisCam *= 1 - face;
    }
    // Nao se range dans l'image pour laisser la place à ce qui est affiché : résultat à l'arrivée, logo du titre, carte du Lagon.
    const paysage = this.rendu.aspect >= 1.2;
    let ox = 0, oy = 0;
    if (this.ecran === 'titre') oy = paysage ? 0.03 : 0;
    else if (this.ecran === 'lagon') { ox = paysage ? 0.07 : 0; oy = paysage ? 0.10 : 0.17; }
    else if (auGarage) { ox = paysage ? 0.2 : 0; oy = paysage ? 0.04 : 0.2; }
    else if (this.etat === 'arrivee') { ox = paysage ? 0.21 * face : 0; oy = paysage ? 0 : 0.2 * face; }
    const suit = this.demo ? 1 - Math.exp(-3 * dt) : 1;
    c.ox += (ox - c.ox) * suit; c.oy += (oy - c.oy) * suit;
    if (Math.abs(c.ox) > 0.001 || Math.abs(c.oy) > 0.001) {
      const H = 1000, W = H * this.rendu.aspect;
      cam.setViewOffset(W, H, W * c.ox, H * c.oy, W, H);
    } else if (cam.view && cam.view.enabled) cam.clearViewOffset();

    if (this.secousse > 0) {
      // La morsure secoue la caméra, un tiers de seconde.
      const k = this.secousse * this.secousse * 0.28, t = this.horloge * 70;
      px += Math.sin(t) * k; py += Math.sin(t * 1.31 + 1) * k; pz += Math.sin(t * 0.83 + 2) * k;
      this.secousse = Math.max(0, this.secousse - dt * 3);
    }
    // À très grande vitesse, l'image vibre à peine : on sent que ça pousse.
    const fremit = this.etat === 'course' && !m.airborne ? 0.022 * invLerp(16.5, 24, m.vitesseMonde) : 0;
    if (fremit > 0) { const t = this.horloge * 53; px += Math.sin(t) * fremit; py += Math.sin(t * 1.37 + 2) * fremit; }
    cam.position.set(px, py, pz);
    cam.up.set(0, 1, 0);
    cam.lookAt(vx, vy, vz);
    cam.rotateZ(roulisCam * DEG);
    this.rendu.regleChamp(champ);
  }

  infos(dt) {
    const m = this.moteur, T = m.T, t = this.horloge;
    if (this.demo) return;
    const genre = this.genre, id = this.mer.id;
    if (genre !== 'course') {
      // Chasse aux perles : le temps qui reste et les perles cueillies. Traque : le temps tenu et l'avance sur la créature.
      const perles = genre === 'perles', s = seuils(id, genre), meilleur = this.odyssee.score(id, genre), n = this.odyssee.medailles(id, genre);
      this.ecrire(el.chrono, formatTemps(Math.max(0.001, perles ? CHASSE.duree - this.temps : this.temps)));
      this.ecrire(el.tour, perles ? 'PERLES ' + this.perles : this.traqueur.actif ? 'AVANCE ' + Math.max(0, Math.round(this.traqueur.ecart)) + ' m' : 'LA TRAQUE');
      this.ecrire(el.record, 'Record  ' + (meilleur > 0 ? (perles ? meilleur + ' perles' : formatTemps(meilleur)) : 'aucun'));
      const vise = Math.max(n, this.palier); // la prochaine médaille à décrocher : celles déjà passées dans cette manche ne comptent plus
      this.ecrire(el.objectif, vise < 3 ? 'Objectif  ' + NOMS[vise] + ' ' + s[vise] + (perles ? ' perles' : ' s') : 'Trois médailles');
    } else {
    this.ecrire(el.chrono, formatTemps(Math.max(0.001, this.temps)));
    this.ecrire(el.tour, 'TOUR ' + this.tour + '/' + this.tours);
    this.ecrire(el.record, 'Record  ' + formatTemps(this.record));
    const visee = this.podium[this.medailles(this.record)];
    this.ecrire(el.objectif, this.enVersus ? '1 contre 1  ' + this.rival.nom + (this.versus.manches[0] + this.versus.manches[1] ? '  ' + this.versus.manches[0] + ' – ' + this.versus.manches[1] : '') : this.rival ? 'Duel  ' + this.rival.nom + ' ' + formatTemps(this.suivi.temps) : visee ? 'Objectif  ' + visee.titre + ' ' + formatTemps(visee.temps) : 'Trois médailles');
    }
    if (el.defiSuivi && t >= this.defiProchain) {
      this.defiProchain = t + 0.25;
      const suivi = this.ecole || id !== 'recif' || genre !== 'course' ? { texte: '', etat: '' } : this.defis.suivre(this.chiffres(), this.medaillesRecif());
      if (suivi.texte + suivi.etat !== this.defiVu) {
        // Le moment où la condition est remplie se fête d'un mot : il ne reste qu'à finir la course.
        if (suivi.etat === 'bon' && this.defiVu && !this.auto && this.etat === 'course') { this.dire('Défi tenu : finis la course !', 'or', 1.6, 'moyen'); this.sons.reussi(); }
        this.defiVu = suivi.texte + suivi.etat;
        el.defiSuivi.textContent = suivi.texte; el.defiSuivi.dataset.etat = suivi.etat;
      }
    }
    this.lecon();
    this.ecrire(el.vitesse, m.vitesseMonde.toFixed(1).replace('.', ',') + ' m/s');
    el.passage.style.opacity = t < this.passage.jusqua ? 1 : 0;
    this.avancement();

    if (this.etat === 'decompte') {
      const n = Math.ceil(this.decompte);
      if (n !== this.dernierCompte && n > 0) { this.dire(String(n), 'blanc', 1.05, 'grand'); this.sons.bip(false); }
      this.dernierCompte = n;
    }
    const reste = this.message.jusqua - t;
    el.message.style.opacity = clamp01(reste * 4);
    el.qualite.style.opacity = this.qualite.jusqua > t ? 1 : 0;

    // Souffle
    const ratio = m.souffle01;
    el.jauge.style.transform = 'scaleX(' + Math.max(0.001, ratio).toFixed(3) + ')';
    const alerte = m.breath < T.breathAlert && !m.airborne;
    const etatSouffle = alerte ? 'alerte' : ratio < 0.45 ? 'bas' : 'plein';
    if (this.cache.souffle !== etatSouffle) {
      this.cache.souffle = etatSouffle;
      el.souffle.dataset.etat = etatSouffle;
      el.souffleTitre.textContent = alerte ? 'REMONTE RESPIRER' : 'SOUFFLE';
    }
    el.alerte.style.opacity = alerte ? ((1 - m.breath / T.breathAlert) * 0.55 * (0.6 + 0.4 * Math.sin(t * 12))).toFixed(3) : 0;
    if (alerte && t - this.dernierCoeur > 0.9) { this.dernierCoeur = t; this.sons.coeur(); }

    // Rythme : l'anneau se referme sur le cercle à l'instant idéal du prochain battement.
    const depuis = m.clock - m.lastKickTime;
    const montre = (this.etat === 'course' || this.etat === 'ecole') && !m.airborne && depuis < T.beatPeriod * 2;
    this.ecrire(el.etiquette, m.chain >= 2 ? '×' + m.chain : 'TOUCHE');
    if (this.cache.chaine !== m.chain) { this.cache.chaine = m.chain; el.rythme.dataset.chaine = m.chain >= 6 ? 'haute' : m.chain >= 2 ? 'oui' : 'non'; }
    el.rythme.dataset.actif = montre ? '1' : '0';
    if (montre) {
      const k = depuis / T.beatPeriod;
      const s = Math.max(0.75, 2.3 + (1 - 2.3) * k);
      el.pulsation.style.transform = 'scale(' + s.toFixed(3) + ')';
      const err = Math.abs(depuis - T.beatPeriod);
      el.pulsation.dataset.juste = err <= T.perfectWindow ? 'parfait' : err <= T.goodWindow ? 'bon' : 'loin';
    }

    // Joystick : un repère au repos, puis le joystick apparaît sous le pouce.
    const j = this.commandes.joystick;
    el.joyBase.hidden = el.joyPouce.hidden = !j.actif;
    el.joyRepos.hidden = j.actif || this.etat === 'arrivee';
    // Le troisième geste, la vrille, est présenté au départ des deux premières courses.
    const conseils = this.courses <= 2 && (this.etat === 'decompte' || (this.etat === 'course' && this.temps < 6)) ? '1' : '0';
    if (this.cache.conseils !== conseils) { this.cache.conseils = conseils; el.hud.dataset.conseils = conseils; }
    if (j.actif) {
      el.joyBase.style.transform = 'translate(' + (j.ox - j.rayon) + 'px,' + (j.oy - j.rayon) + 'px)';
      el.joyPouce.style.transform = 'translate(' + (j.px - 26) + 'px,' + (j.py - 26) + 'px)';
    }
  }

  /** Barre des trois tours (Nao la remplit, le point bleu est le fantôme) et écart en direct sous le chrono. */
  avancement() {
    if (!el.barreTours) return;
    const L = this.piste.longueur, enCourse = this.etat === 'course';
    let fait = 0, segments = this.tours;
    if (this.genre === 'course') fait = enCourse ? clamp(this.progres / L, 0, this.tours) : 0;
    else {
      // Trois segments, un par médaille : chacun se remplit du seuil d'avant jusqu'au sien.
      const s = seuils(this.mer.id, this.genre), v = this.genre === 'perles' ? this.perles : this.temps;
      segments = 3;
      fait = this.etat === 'decompte' ? 0 : v >= s[2] ? 3 : v >= s[1] ? 2 + (v - s[1]) / (s[2] - s[1]) : v >= s[0] ? 1 + (v - s[0]) / (s[1] - s[0]) : v / s[0];
    }
    const cle = Math.round(fait * 400);
    if (this.cache.barre !== cle) {
      this.cache.barre = cle;
      const barres = el.barreTours.children;
      for (let i = 0; i < segments && barres[i] && barres[i].firstChild; i++) barres[i].firstChild.style.transform = 'scaleX(' + clamp01(fait - i).toFixed(3) + ')';
    }
    const enDirect = this.enVersus && this.versus.lui && this.versus.lui.fini === null && !this.versus.lui.parti && this.versus.images.length > 0;
    const suivi = enCourse && (this.enVersus ? enDirect : this.trace && this.suivi && this.temps < this.suivi.temps);
    if (el.barreFantome.hidden !== !suivi) el.barreFantome.hidden = !suivi;
    if (suivi) el.barreFantome.style.left = (clamp01((this.enVersus ? this.versus.metresLui() : this.metresFantome(this.temps)) / (L * this.tours)) * 100).toFixed(2) + '%';
    // L'écart est rafraîchi cinq fois par seconde : assez pour le suivre, pas assez pour qu'il clignote.
    if (this.horloge < this.ecartProchain) return;
    this.ecartProchain = this.horloge + 0.2;
    const ec = enCourse ? this.ecartFantome() : null;
    const sens = ec === null ? '' : ec <= 0 ? 'avance' : 'retard';
    if (el.ecart.dataset.sens !== sens) el.ecart.dataset.sens = sens;
    if (ec !== null) this.ecrire(el.ecart, formatEcart(ec));
  }

  /** Bandeau de l'apprentissage : une consigne à la fois, avec ses pastilles de progression. */
  lecon() {
    const e = this.ecole, etape = e ? e.etape : 0;
    if (this.cache.etape !== etape) { this.cache.etape = etape; el.hud.dataset.ecole = String(etape); el.lecon.hidden = !e; }
    if (!e) return;
    const clavier = document.documentElement.dataset.commande === 'clavier';
    const texte = etape === 1 ? (clavier ? 'Dirige Nao avec les flèches' : 'Glisse le pouce gauche pour diriger Nao')
      : etape === 2 ? (!e.touche ? (clavier ? 'Appuie sur Espace' : 'Touche le bouton rond') : (clavier ? 'Rappuie pile quand l\'anneau se referme' : 'Retouche pile quand l\'anneau se referme'))
      : etape === 3 ? (clavier ? 'Flèche du haut : remonte respirer à la surface' : 'Pousse le pouce gauche vers le haut : remonte respirer')
      : 'Bravo ! En route pour 3 tours';
    this.ecrire(el.leconTexte, texte);
    this.ecrire(el.leconEtape, etape <= 3 ? 'Geste ' + etape + ' sur 3' : '');
    this.ecrire(el.leconPas, etape <= 3 ? '●'.repeat(Math.min(e.fait, e.but)) + '○'.repeat(Math.max(0, e.but - e.fait)) : '');
  }

  // ------------------------------------------------------------------ boucle
  boucle(maintenant) {
    requestAnimationFrame((t) => this.boucle(t));
    const s = maintenant / 1000;
    if (!this.dernier || document.hidden) { this.dernier = s; return; }
    const dt = Math.min(0.1, s - this.dernier);
    this.dernier = s;
    this.avancer(dt);

    // Si l'appareil peine (moins de 35 images par seconde sur deux mesures de suite), on réduit la finesse de l'image.
    // Les images très espacées (onglet en arrière-plan) ne comptent pas.
    const me = this.mesure;
    if (me.attente > 0) me.attente -= dt;
    else if (dt < 0.07) {
      me.somme += dt; me.n++;
      if (me.n >= 120) {
        me.lent = me.somme / me.n > 0.0285 ? (me.lent || 0) + 1 : 0;
        if (me.lent >= 2 && this.rendu.allegerImage()) { me.attente = 2; me.lent = 0; }
        me.somme = 0; me.n = 0;
      }
    }
  }

  /** Dit à la musique où en est la course : elle suit la chaîne, la vitesse, l'air libre, le requin et le dernier tour. */
  sonner(dt) {
    const m = this.moteur, q = this.requin, p = m.pos, enJeu = !this.demo && this.ecran === 'jeu', course = enJeu && (this.etat === 'course' || this.etat === 'ecole');
    this.sons.etat({
      mode: !enJeu ? 'menu' : this.enPause || this.reprise > 0 ? 'pause' : course ? 'course' : this.etat === 'arrivee' ? 'arrivee' : 'decompte',
      chaine: m.chain, vitesse: m.vitesseMonde, air: course && m.airborne,
      dernierTour: this.etat === 'course' && (this.genre === 'course' ? this.toursFaits >= this.tours - 1 : this.genre === 'perles' && this.temps >= CHASSE.duree - 15),
      requin: !course ? 0 : this.traqueur.actif ? clamp01(1.25 - this.traqueur.ecart / 24) : q.actif && q.etat !== 'fuite' ? clamp01(1.15 - q.distance / REQUIN.avance) : 0,
      galerie: enJeu && dansSecret(p),
    }, dt);
    this.sons.maj();
  }

  /** Fait vivre le jeu pendant dt secondes : la simulation à pas fixes, puis une image. En pause, tout attend. */
  avancer(dt) {
    this.sonner(dt);
    if (this.enPause) { this.image(0, this.alpha ?? 1); return; }
    this.horloge += dt;
    if (this.reprise > 0) {
      // Reprise après une pause : « 3, 2, 1 », puis la course repart exactement où elle s'était arrêtée.
      const n = Math.ceil(this.reprise / 0.5);
      if (n !== this.dernierRepris) { this.dernierRepris = n; this.dire(String(n), 'blanc', 0.55, 'grand'); this.sons.bip(false); }
      this.reprise -= dt;
      if (this.reprise <= 0) this.commandes.vider();
      this.image(0, this.alpha ?? 1);
      return;
    }
    this.commandes.maj(dt);
    if (!this.demo && !this.auto && this.etat !== 'arrivee') { this.carnet.jeu += dt; this.carnetSale = true; }
    this.acc += dt;
    let n = 0;
    while (this.acc >= DT && n < 6) { this.pas(); this.acc -= DT; n++; }
    if (n === 6) this.acc = 0;
    this.alpha = this.acc / DT;
    this.image(dt, this.alpha);
  }

  async demarrer() {
    this.image(DT, 1); // une première image tout de suite, sans attendre le navigateur
    requestAnimationFrame((t) => this.boucle(t));
    try {
      await this.rendu.charger();
      this.image(DT, 1);
    } catch (e) {
      el.chargement.textContent = 'Le dauphin n\'a pas pu être chargé. Recharge la page.';
      console.error(e);
      return;
    }
    this.pret = true;
    el.chargement.hidden = true;
    el.plonger.hidden = false;
    el.titre.focus({ preventScroll: true });
  }
}

// Le jeu est pensé pour le téléphone : l'interface tactile est celle par défaut.
// L'aide du clavier n'apparaît que si quelqu'un se sert vraiment d'un clavier, et disparaît au premier toucher.
const TOUCHES_JEU = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space', 'KeyQ', 'KeyA', 'KeyE'];
window.addEventListener('keydown', (e) => { if (TOUCHES_JEU.includes(e.code)) document.documentElement.dataset.commande = 'clavier'; });
window.addEventListener('pointerdown', (e) => { if (e.pointerType !== 'mouse') document.documentElement.dataset.commande = 'tactile'; }, true);

let partie = null;
try {
  partie = new Partie();
  partie.demarrer();
  window.__sillage = partie; // pour les essais
} catch (e) {
  console.error(e);
  el.chargement.textContent = 'Ce navigateur ne peut pas afficher le jeu en 3D.';
}
