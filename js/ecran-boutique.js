// SILLAGE - l'écran de la Boutique : le cadeau du jour et les offres du jour, sur un panneau de verre posé par-dessus le Lagon.
// L'écran est autonome : il fabrique son panneau (<section id="boutique">, ajouté à la page) et sa feuille de style,
// en réutilisant la charte d'index.html (.verre, .carte, .gros, .lien, .etiquette, .bourse, .coq, .tuile, .pastille).
// Les règles sont ailleurs : js/boutique.js (offres, cadeau) et js/garage.js (catalogue, bourse). Ici, seulement l'affichage.
// Le panneau se range à droite (en bas quand l'écran est en hauteur) pour laisser voir Nao, qui essaie l'offre qu'on touche.

import { RARETES } from './garage.js';

const STYLE = `
  /* La Boutique : un panneau à droite, Nao reste bien visible à gauche (écran en hauteur : panneau en bas, Nao en haut).
     Si le Lagon est resté affiché derrière, on voile tout comme les autres panneaux : ses boutons ne doivent pas avoir l'air de répondre. */
  #boutique { justify-content: flex-end; background: linear-gradient(270deg, rgba(4, 35, 63, 0.86) 0%, rgba(4, 35, 63, 0.6) 46%, rgba(4, 35, 63, 0) 70%); }
  #lagon:not([hidden]) ~ #boutique { background: linear-gradient(270deg, rgba(4, 35, 63, 0.9) 0%, rgba(4, 35, 63, 0.72) 46%, rgba(4, 35, 63, 0.5) 100%); }
  #boutique .carte { margin: auto 0; width: min(360px, 100%); max-width: none; max-height: 100%; padding: clamp(10px, 2.6vmin, 16px) 12px; gap: clamp(6px, 1.5vmin, 10px); text-align: left; outline: none; }
  #boutique [data-rarete="commun"] { --rarete: #d9eef6; --halo: transparent; }
  #boutique [data-rarete="rare"] { --rarete: #6fc3ff; --halo: rgba(111, 195, 255, 0.75); }
  #boutique [data-rarete="epique"] { --rarete: #cf9bff; --halo: rgba(207, 155, 255, 0.85); }
  #boutique [data-rarete="legendaire"] { --rarete: #ffb84d; --halo: rgba(255, 184, 77, 0.95); }
  #boutique .bq-haut { flex: none; position: relative; z-index: 1; display: flex; align-items: center; justify-content: space-between; gap: 10px; }
  #boutique h2 { font-size: clamp(20px, 5.6vmin, 30px); }
  #boutique .bourse { position: relative; }
  #boutique .bq-envol { position: absolute; right: 8px; top: 100%; font: 700 clamp(15px, 3.6vmin, 19px) var(--police); color: var(--or); text-shadow: 0 1px 3px rgba(4, 35, 63, 0.85); white-space: nowrap; pointer-events: none; animation: bq-envol 1s ease-out forwards; }
  @keyframes bq-envol { from { opacity: 0; transform: translateY(14px) scale(0.8); } 25% { opacity: 1; transform: translateY(4px) scale(1.1); } to { opacity: 0; transform: translateY(-16px) scale(1); } }
  /* Le milieu défile si l'écran est trop bas ; le haut (la bourse) et le pied (l'action, Fermer) restent en place. */
  #boutique .bq-corps { flex: 1 1 auto; min-height: 0; display: flex; flex-direction: column; gap: clamp(5px, 1.3vmin, 8px); margin: -4px -8px; padding: 4px 8px 12px; overflow-x: hidden; overflow-y: auto; overscroll-behavior: contain; -webkit-overflow-scrolling: touch; touch-action: pan-y; scrollbar-width: thin; scrollbar-color: rgba(170, 243, 255, 0.5) transparent;
    -webkit-mask-image: linear-gradient(180deg, #000 calc(100% - 12px), transparent); mask-image: linear-gradient(180deg, #000 calc(100% - 12px), transparent); } /* le bas s'estompe : il y a une suite à faire défiler */
  #boutique .bq-rang { flex: none; display: flex; align-items: baseline; justify-content: space-between; gap: 8px; }
  #boutique .bq-note { font-size: clamp(11px, 2.5vmin, 13px); font-weight: 500; text-align: right; opacity: 0.92; font-variant-numeric: tabular-nums; }
  /* Le calendrier des cadeaux : sept cases, celle du jour en or. */
  #boutique .bq-calendrier { flex: none; display: grid; grid-template-columns: repeat(7, 1fr); gap: clamp(3px, 0.9vmin, 5px); }
  #boutique .bq-case { position: relative; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 1px; min-width: 0; min-height: 44px; margin: 0; padding: 3px 0; color: var(--ecume); font: 600 clamp(10px, 2.3vmin, 12px) var(--police); line-height: 1.1;
    background: rgba(4, 35, 63, 0.38); border: 1.5px solid rgba(170, 243, 255, 0.4); border-radius: 12px; }
  #boutique .bq-case small { font-size: 0.9em; font-weight: 500; color: var(--lagon); }
  #boutique .bq-case b { font-size: 1.25em; font-weight: 700; color: var(--or); font-variant-numeric: tabular-nums; }
  #boutique .bq-case[data-etat="pris"] { opacity: 0.6; }
  #boutique .bq-case[data-etat="pris"] small, #boutique .bq-case[data-etat="fait"] small { color: var(--ecume); }
  #boutique .bq-case[data-etat="fait"] { border-color: var(--lagon); background: rgba(98, 230, 245, 0.18); }
  #boutique .bq-case[data-etat="jour"] { border-color: var(--or); background: rgba(255, 210, 94, 0.2); box-shadow: 0 0 0 2px rgba(255, 210, 94, 0.5), 0 0 12px rgba(255, 210, 94, 0.5); cursor: pointer; animation: bq-appel 1.3s ease-in-out infinite; }
  #boutique .bq-case[data-etat="jour"]:focus-visible { outline: 3px solid var(--or); outline-offset: 2px; }
  @keyframes bq-appel { 50% { transform: scale(1.07); box-shadow: 0 0 0 2px rgba(255, 210, 94, 0.75), 0 0 18px rgba(255, 210, 94, 0.85); } }
  /* Les offres du jour : trois tuiles, comme à la vitrine du Garage, avec leur remise et leurs deux prix. */
  #boutique .bq-offres { flex: none; display: grid; grid-template-columns: repeat(3, 1fr); gap: clamp(5px, 1.3vmin, 8px); padding-top: 6px; }
  #boutique .tuile { min-width: 0; min-height: 84px; margin: 0; padding: 12px 2px 5px; justify-content: flex-start; font-size: clamp(11px, 2.6vmin, 13px); }
  #boutique .tuile:focus-visible { outline: 3px solid var(--or); outline-offset: 2px; }
  #boutique .tuile .pastille { width: clamp(26px, 7vmin, 34px); border-color: var(--rarete, #fff); box-shadow: 0 0 0 1.5px rgba(4, 35, 63, 0.5), 0 0 9px var(--halo, transparent); }
  #boutique .bq-nom { max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  #boutique .bq-nom.bq-long { font-size: 0.9em; letter-spacing: -0.02em; } /* « Poussière d'étoiles » tient sur une ligne */
  #boutique .bq-rarete { font-size: max(9.5px, 0.82em); letter-spacing: 0.08em; text-transform: uppercase; color: var(--rarete); }
  #boutique .tuile .prix s { margin-right: 4px; color: var(--ecume); font-weight: 500; opacity: 0.7; }
  #boutique .bq-remise { position: absolute; top: -7px; left: -4px; padding: 1px 7px; border-radius: 999px; background: var(--corail); color: #fff; font: 700 11px var(--police); text-shadow: none; box-shadow: 0 2px 4px rgba(4, 35, 63, 0.45); transform: rotate(-6deg); }
  #boutique .tuile[data-achetee="1"] .bq-remise { display: none; }
  #boutique .tuile[data-achetee="1"]:not([aria-pressed="true"]) { opacity: 0.72; }
  #boutique .tuile.bq-neuve { animation: bq-neuve 0.5s ease-out; }
  @keyframes bq-neuve { 40% { transform: scale(1.08); filter: brightness(1.35); } }
  #boutique .bq-vide { grid-column: 1 / -1; margin: 0; padding: 8px 4px; text-align: center; font-size: clamp(13px, 3vmin, 16px); font-weight: 500; line-height: 1.35; }
  /* Sous les offres : la fiche de l'offre regardée (ou un mot sur le cadeau), puis le chemin du Garage. */
  #boutique .bq-bas { flex: none; display: flex; flex-direction: column; }
  #boutique .bq-fiche { margin: 0; min-height: 2.5em; font-size: clamp(12px, 2.7vmin, 14px); font-weight: 500; line-height: 1.25; }
  #boutique .bq-fiche b { font-weight: 700; color: var(--rarete, var(--or)); }
  #boutique .bq-bas .lien { position: relative; flex: none; align-self: flex-start; padding-left: 0; text-align: left; }
  #boutique .bq-pied { flex: none; display: flex; align-items: center; gap: 6px; }
  #boutique .bq-pied .lien { flex: none; padding-left: 2px; }
  #boutique .bq-pied .gros { flex: 1 1 auto; min-width: 0; align-self: auto; display: inline-flex; align-items: center; justify-content: center; gap: 6px; padding: 8px 12px; font-size: clamp(17px, 4.2vmin, 22px); white-space: nowrap; }
  @media (max-aspect-ratio: 6/5) {
    #boutique { justify-content: center; align-items: flex-end; background: linear-gradient(0deg, rgba(4, 35, 63, 0.9) 0%, rgba(4, 35, 63, 0.62) 52%, rgba(4, 35, 63, 0) 70%); }
    #lagon:not([hidden]) ~ #boutique { background: linear-gradient(0deg, rgba(4, 35, 63, 0.92) 0%, rgba(4, 35, 63, 0.74) 52%, rgba(4, 35, 63, 0.5) 100%); }
    #boutique .carte { margin: auto auto 0; width: min(430px, 100%); }
  }
  /* Téléphone couché : on serre pour que tout tienne sans défiler (le cadeau, les trois offres, la fiche et le chemin du Garage).
     Les boutons amincis gardent une zone de toucher d'au moins 44 px, grâce à un « ::after » invisible qui dépasse. */
  @media (max-height: 430px) {
    #boutique .carte { padding-top: 8px; padding-bottom: 8px; }
    #boutique .bq-corps { padding-bottom: 8px; -webkit-mask-image: linear-gradient(180deg, #000 calc(100% - 8px), transparent); mask-image: linear-gradient(180deg, #000 calc(100% - 8px), transparent); }
    #boutique .bq-case { min-height: 40px; }
    #boutique button.bq-case::after { content: ""; position: absolute; inset: -4px 0; }
    #boutique .bq-offres { padding-top: 3px; }
    #boutique .tuile { min-height: 0; padding: 7px 2px 4px; }
    #boutique .bq-bas { flex-direction: row; align-items: center; gap: 8px; }
    #boutique .bq-fiche { flex: 1 1 auto; min-width: 0; }
    #boutique .bq-bas .lien { align-self: center; max-width: 9.6em; min-height: 0; padding: 2px 0; text-align: right; line-height: 1.2; }
    #boutique .bq-bas .lien::after { content: ""; position: absolute; inset: -5px -4px -8px; }
  }
  @media (prefers-reduced-motion: reduce) { #boutique .bq-case[data-etat="jour"], #boutique .bq-envol, #boutique .tuile.bq-neuve { animation: none !important; } #boutique .bq-envol { display: none; } }
`;

const TYPES = { robe: 'Robe', sillage: 'Sillage' };
// « Robe commune », « sillage commun » : l'accord ne change que pour cette rareté-là.
const ACCORDS = { commun: { robe: 'commune', sillage: 'commun' }, rare: {}, epique: {}, legendaire: {} };
const adjectif = (rayon, rarete) => (ACCORDS[rarete] && ACCORDS[rarete][rayon]) || (RARETES[rarete] ? RARETES[rarete].nom.toLowerCase() : '');

function balise(nom, classe, texte) {
  const e = document.createElement(nom);
  if (classe) e.className = classe;
  if (texte !== undefined) e.textContent = texte;
  return e;
}
function bouton(classe, texte) { const b = balise('button', classe, texte); b.type = 'button'; return b; }
function coquillage() {
  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg'), use = document.createElementNS(NS, 'use');
  svg.setAttribute('class', 'coq'); svg.setAttribute('viewBox', '0 0 24 24'); svg.setAttribute('aria-hidden', 'true');
  use.setAttribute('href', '#coquillage');
  svg.append(use);
  return svg;
}
/** « 5 h 12 », « 43 min », « moins d'une minute ». */
function duree(ms) {
  const min = Math.max(0, Math.floor(ms / 60000));
  if (min < 1) return 'moins d\'une minute';
  return min >= 60 ? Math.floor(min / 60) + ' h ' + String(min % 60).padStart(2, '0') : min + ' min';
}

/** La pastille d'un article, en fond CSS : la robe en trois couleurs (dos, flamme, ventre) avec un rappel de son motif,
    le sillage en quelques particules sur fond de nuit. La même que celle de la vitrine du Garage (js/main.js, « pastilleDe »). */
export function pastilleArticle(rayon, a) {
  const rvb = (c, alpha = 1) => 'rgba(' + c.map((v) => Math.round(v * 255)).join(',') + ',' + alpha + ')';
  const semis = (points, forme) => points.map((p) => 'radial-gradient(' + (p[3] || forme) + ' at ' + p[0] + ', ' + p[1] + ', transparent ' + p[2] + ')');
  if (rayon === 'robe') {
    const dos = rvb(a.dos), fonce = rvb(a.dosFonce), flamme = rvb(a.flamme), m = a.motif;
    const couches = ['radial-gradient(ellipse 62% 20% at 46% 50%, ' + flamme + ' 0 70%, transparent 74%)', 'linear-gradient(180deg, transparent 0 56%, ' + rvb(a.ventre) + ' 56% 100%)'];
    if (m === 1 || m === 6) couches.push(...semis([['24% 26%', flamme + ' 0 5%', '8%'], ['58% 15%', flamme + ' 0 4%', '7%'], ['80% 32%', flamme + ' 0 5%', '8%']], 'circle'));
    if (m === 2) couches.push('repeating-linear-gradient(100deg, transparent 0 13%, ' + fonce + ' 13% 21%)');
    if (m === 3) couches.push(...semis([['28% 24%', fonce + ' 0 88%', '100%', 'ellipse 17% 12%'], ['64% 14%', fonce + ' 0 88%', '100%', 'ellipse 13% 9%'], ['80% 36%', fonce + ' 0 88%', '100%', 'ellipse 11% 10%']]));
    if (m === 4) couches.push(...semis([['26% 28%', 'transparent 0 8%, ' + fonce + ' 9% 13%', '14%'], ['52% 16%', 'transparent 0 8%, ' + fonce + ' 9% 13%', '14%'], ['76% 30%', 'transparent 0 8%, ' + fonce + ' 9% 13%', '14%']], 'circle'));
    if (m === 7) couches.push('linear-gradient(110deg, transparent 36%, rgba(255,255,255,0.8) 50%, transparent 64%)');
    couches.push(m >= 5 ? 'linear-gradient(90deg, ' + fonce + ', ' + dos + ')' : 'linear-gradient(' + dos + ', ' + dos + ')');
    return couches.join(', ');
  }
  const NUIT = '#0b2f5e', g = a.genre;
  if (g === 6) return 'linear-gradient(118deg, transparent 27%, #ff5d6c 30% 36%, #ffb347 36% 42%, #ffe45e 42% 48%, #6ee7a0 48% 54%, #62b8ff 54% 60%, #b78bff 60% 66%, transparent 69%), ' + NUIT;
  if (g === 7) return semis([['70% 32%', '#ffffff 0 9%, #ffd98a 10% 15%', '28%'], ['46% 54%', '#ffd98a 0 6%', '17%'], ['27% 72%', '#ffc566 0 4%', '11%']], 'circle').join(', ') + ', ' + NUIT;
  if (g === 4) return semis([['28% 62%', '#ff8fb0 0 86%', '100%', 'ellipse 17% 9%'], ['60% 32%', '#ff7a66 0 86%', '100%', 'ellipse 9% 16%'], ['72% 70%', '#ffe3d6 0 86%', '100%', 'ellipse 15% 8%']]).join(', ') + ', ' + NUIT;
  if (g === 5) return semis([['28% 62%', '#ffffff 0 6%, rgba(205,239,255,0.4) 7% 15%', '16%'], ['60% 32%', '#ffffff 0 7%, rgba(205,239,255,0.4) 8% 17%', '18%'], ['72% 70%', '#ffffff 0 5%, rgba(205,239,255,0.4) 6% 13%', '14%']], 'circle').join(', ') + ', ' + NUIT;
  const points = g === 2 ? ['#e9ff6a', '#ffd95e', '#c8ff4a'] : g === 3 ? ['#ff8fdc', '#7cecff', '#fff7d9'] : ['#cffaff', '#ffffff', '#a9f0ff'];
  const pose = ['28% 62%', '60% 34%', '70% 70%'];
  return semis(points.map((c, i) => [pose[i], c + ' 0 ' + (g === 0 ? '13%' : '10%'), g === 0 ? '15%' : '26%']), 'circle').join(', ') + ', ' + NUIT;
}

/** L'écran de la Boutique.
    garage, boutique : les règles (js/garage.js, js/boutique.js).
    essayer(rayon, article | null) : montre un article sur Nao (null : fin de l'essayage, Nao reprend sa tenue).
    surChange() : appelé après un achat ou un cadeau (la bourse a changé).
    sons : { reussi() } pour fêter un achat ou un cadeau (le petit bruit de chaque bouton est déjà fait par le jeu).
    vibrer(ms). versGarage(rayon, id) : ouvre le Garage, sur un article s'il y en a un de regardé (sinon sans argument).
    Facultatifs : surFerme() est appelé à chaque fermeture du panneau, d'où qu'elle vienne (« Fermer », Échap, le chemin du
    Garage, ou fermer() appelé par le jeu) ; pastille(rayon, article) donne le fond CSS d'une pastille (par défaut, pastilleArticle). */
export class EcranBoutique {
  constructor({ garage, boutique, essayer, surChange, sons, vibrer, versGarage, surFerme, pastille } = {}) {
    const rien = () => {};
    this.garage = garage;
    this.boutique = boutique;
    this.essayer = essayer || rien;
    this.surChange = surChange || rien;
    this.sons = sons || {};
    this.vibrer = vibrer || rien;
    this.versGarage = versGarage || rien;
    this.surFerme = surFerme || rien;
    this.pastille = pastille || pastilleArticle;
    this.offres = [];     // les offres affichées
    this.cadeau = null;   // le cadeau affiché
    this.choisie = -1;    // le numéro de l'offre regardée (-1 : aucune)
    this.essai = null;    // le rayon de l'article que Nao essaie en ce moment
    this.resteVu = 0;     // le temps avant minuit au dernier affichage : s'il remonte, le jour a changé
    this.minuterie = 0;
    this.retour = null;   // le bouton qui avait le focus avant l'ouverture
    this.construire();
  }

  construire() {
    if (!document.getElementById('style-boutique')) {
      const style = balise('style');
      style.id = 'style-boutique';
      style.textContent = STYLE;
      document.head.append(style);
    }
    const ancienne = document.getElementById('boutique');
    if (ancienne) ancienne.remove();
    const section = this.section = balise('section', 'ecran voile');
    section.id = 'boutique';
    section.hidden = true;
    section.setAttribute('role', 'dialog');
    section.setAttribute('aria-modal', 'true');
    section.setAttribute('aria-label', 'Boutique');
    const el = this.el = {};
    const carte = el.carte = balise('div', 'carte verre');
    carte.tabIndex = -1;

    const haut = balise('div', 'bq-haut');
    el.bourse = balise('div', 'bourse verre');
    el.bourse.setAttribute('role', 'status');
    el.bourse.setAttribute('aria-label', 'Coquillages');
    el.total = balise('b', '', '0');
    el.total.setAttribute('data-bourse', '');
    el.bourse.append(coquillage(), el.total);
    haut.append(balise('h2', '', 'Boutique'), el.bourse);

    const corps = el.corps = balise('div', 'bq-corps');
    const rangCadeau = balise('div', 'bq-rang');
    el.noteCadeau = balise('span', 'bq-note');
    rangCadeau.append(balise('span', 'etiquette', 'Cadeau du jour'), el.noteCadeau);
    el.calendrier = balise('div', 'bq-calendrier');
    const rangOffres = balise('div', 'bq-rang');
    el.reste = balise('span', 'bq-note');
    rangOffres.append(balise('span', 'etiquette', 'Offres du jour'), el.reste);
    el.etal = balise('div', 'bq-offres');
    const bas = balise('div', 'bq-bas');
    el.fiche = balise('p', 'bq-fiche');
    el.catalogue = bouton('lien', 'Tout le catalogue au Garage');
    bas.append(el.fiche, el.catalogue);
    corps.append(rangCadeau, el.calendrier, rangOffres, el.etal, bas);

    const pied = balise('div', 'bq-pied');
    el.fermer = bouton('lien', 'Fermer');
    el.action = bouton('gros', '');
    pied.append(el.fermer, el.action);

    carte.append(haut, corps, pied);
    section.append(carte);
    document.body.append(section);

    el.fermer.addEventListener('click', () => this.fermer());
    el.action.addEventListener('click', () => this.agir());
    el.catalogue.addEventListener('click', () => {
      const o = this.offres[this.choisie];
      this.fermer();
      if (o) this.versGarage(o.rayon, o.article.id); else this.versGarage();
    });
    el.etal.addEventListener('click', (e) => {
      const t = e.target.closest && e.target.closest('.tuile');
      if (t) this.choisir(Number(t.dataset.offre));
    });
    el.calendrier.addEventListener('click', (e) => {
      if (e.target.closest && e.target.closest('button.bq-case')) this.prendre();
    });
    // Le clavier, tant que le panneau est ouvert (écouté avant le reste du jeu) : Échap ferme ; Entrée et Espace n'agissent
    // que sur un bouton du panneau, jamais sur le Lagon resté derrière (ils y lanceraient la course).
    this.auClavier = (e) => {
      if (!this.ouvert) return;
      if (e.code === 'Escape') { e.stopPropagation(); e.preventDefault(); this.fermer(); return; }
      if (e.code !== 'Enter' && e.code !== 'Space' && e.code !== 'NumpadEnter') return;
      const b = e.target && e.target.closest ? e.target.closest('button') : null;
      if (!b || !this.section.contains(b)) { e.stopPropagation(); e.preventDefault(); }
    };
    this.auRetour = () => { if (!document.hidden) this.tic(); };
  }

  /** Vrai tant que le panneau est à l'écran. */
  get ouvert() { return !this.section.hidden; }

  /** Vrai si le cadeau du jour attend d'être pris : de quoi poser une pastille rouge sur l'onglet. Ne change rien, n'écrit rien. */
  get aNouveau() { return this.boutique.cadeau().dispo; }

  ouvrir() {
    if (this.ouvert) { this.rafraichir(); return; }
    this.retour = document.activeElement && document.activeElement !== document.body ? document.activeElement : null;
    this.choisie = -1;
    this.section.hidden = false;
    this.rafraichir();
    this.el.corps.scrollTop = 0;
    this.viser();
    clearInterval(this.minuterie);
    this.minuterie = setInterval(() => this.tic(), 20000);
    document.addEventListener('visibilitychange', this.auRetour);
    document.addEventListener('keydown', this.auClavier, true);
  }

  fermer() {
    if (!this.ouvert) return;
    clearInterval(this.minuterie);
    this.minuterie = 0;
    document.removeEventListener('visibilitychange', this.auRetour);
    document.removeEventListener('keydown', this.auClavier, true);
    this.section.hidden = true;
    this.choisie = -1;
    this.finEssai();
    const retour = this.retour;
    this.retour = null;
    if (retour && retour.isConnected && retour.focus) { try { retour.focus({ preventScroll: true }); } catch (_) { /* tant pis */ } }
    this.surFerme();
  }

  /** Remet tout l'écran à jour (bourse, calendrier, offres, bouton). Sans effet tant que le panneau est fermé. */
  rafraichir() {
    if (!this.ouvert) return;
    this.offres = this.boutique.offres(this.garage);
    this.cadeau = this.boutique.cadeau();
    this.resteVu = this.boutique.reste();
    if (!this.offres[this.choisie]) this.choisie = -1;
    this.peindre();
  }

  /** Le compte à rebours avance ; à minuit, les offres et le cadeau changent sous les yeux du joueur. */
  tic() {
    if (!this.ouvert) return;
    const reste = this.boutique.reste();
    if (reste > this.resteVu) { this.choisie = -1; this.finEssai(); this.rafraichir(); return; }
    this.resteVu = reste;
    this.peindreReste();
  }

  // ------------------------------------------------------------------ gestes
  /** Toucher une offre : Nao l'essaie, le bouton doré propose de l'acheter. La retoucher la repose. */
  choisir(k) {
    const o = this.offres[k];
    if (!o) return;
    this.finEssai();
    if (this.choisie === k) this.choisie = -1;
    else {
      this.choisie = k;
      this.essai = o.rayon;
      this.essayer(o.rayon, o.article);
    }
    this.peindre();
  }

  finEssai() {
    if (!this.essai) return;
    const rayon = this.essai;
    this.essai = null;
    this.essayer(rayon, null);
  }

  /** Le bouton doré : acheter l'offre regardée, sinon prendre le cadeau du jour. */
  agir() {
    const k = this.choisie, o = this.offres[k];
    if (!o) { this.prendre(); return; }
    // Si minuit est passé depuis l'affichage, les offres ont changé : on ne vend pas autre chose que ce qui est montré.
    const vraie = this.boutique.offres(this.garage)[k];
    if (!vraie || vraie.article !== o.article || vraie.prix !== o.prix) { this.choisie = -1; this.finEssai(); this.rafraichir(); return; }
    if (!this.boutique.acheterOffre(this.garage, k)) { this.rafraichir(); return; }
    this.feter();
    this.finEssai(); // l'article est acheté et enfilé : Nao le garde, ce n'est plus un essayage
    this.surChange();
    this.rafraichir();
    const tuile = this.el.etal.children[k];
    if (tuile) tuile.classList.add('bq-neuve');
    this.sauter();
  }

  /** Prendre le cadeau du jour. */
  prendre() {
    const gain = this.boutique.prendreCadeau(this.garage);
    if (gain > 0) { this.feter(); this.surChange(); }
    this.rafraichir();
    if (gain > 0) { this.sauter(); this.envol('+' + gain); }
  }

  feter() {
    if (this.sons.reussi) this.sons.reussi();
    this.vibrer(30);
  }

  /** La bourse sursaute quand elle change. */
  sauter() {
    const b = this.el.bourse;
    b.classList.remove('saute');
    void b.offsetWidth;
    b.classList.add('saute');
  }

  /** Le gain s'envole vers la bourse. */
  envol(texte) {
    const vieux = this.el.bourse.querySelector('.bq-envol');
    if (vieux) vieux.remove();
    const e = balise('span', 'bq-envol', texte);
    e.setAttribute('aria-hidden', 'true');
    this.el.bourse.append(e);
    setTimeout(() => e.remove(), 1100);
  }

  /** Le focus reste dans le panneau, pour que le clavier n'aille pas réveiller le Lagon caché derrière. */
  viser() {
    const cible = !this.el.action.hidden && !this.el.action.disabled ? this.el.action : this.el.carte;
    try { cible.focus({ preventScroll: true }); } catch (_) { /* tant pis */ }
  }

  // ------------------------------------------------------------------ affichage
  peindre() {
    const el = this.el, g = this.garage, c = this.cadeau, offres = this.offres;
    const dedans = this.section.contains(document.activeElement);
    const tuileVisee = dedans ? Array.prototype.indexOf.call(el.etal.children, document.activeElement) : -1; // les tuiles vont être refaites
    el.total.textContent = g.coquillages;

    // Le calendrier : les cases déjà prises, celle du jour (à prendre, ou prise), celles qui viennent.
    el.noteCadeau.textContent = c.dispo ? 'Jour ' + c.jour + ' sur ' + c.calendrier.length : 'Demain : +' + c.demain;
    el.calendrier.replaceChildren(...c.calendrier.map((montant, i) => {
      const n = i + 1, duJour = n === c.jour, aPrendre = duJour && c.dispo;
      const k = aPrendre ? bouton('bq-case') : balise('div', 'bq-case');
      k.dataset.etat = aPrendre ? 'jour' : duJour ? 'fait' : n < c.jour ? 'pris' : 'futur';
      k.append(balise('small', '', n < c.jour || (duJour && !c.dispo) ? '✓' : 'J' + n), balise('b', '', String(montant)));
      const dit = 'Jour ' + n + ' : ' + montant + ' coquillages';
      k.setAttribute('aria-label', aPrendre ? dit + '. Prendre le cadeau.' : duJour ? dit + ', pris aujourd\'hui.' : n < c.jour ? dit + ', déjà pris.' : dit + '.');
      return k;
    }));

    // Les offres.
    el.etal.replaceChildren(...(offres.length ? offres.map((o, k) => {
      const a = o.article, t = bouton('tuile' + (o.achetee && g.porte[o.rayon] === a.id ? ' portee' : ''));
      t.dataset.offre = k;
      t.dataset.rarete = a.rarete;
      if (o.achetee) t.dataset.achetee = '1';
      t.setAttribute('aria-pressed', k === this.choisie ? 'true' : 'false');
      t.setAttribute('aria-label', a.nom + ', ' + TYPES[o.rayon].toLowerCase() + ' ' + adjectif(o.rayon, a.rarete) + (o.achetee ? ', à toi' : ', ' + o.prix + ' coquillages au lieu de ' + a.prix));
      const pastille = balise('i', 'pastille');
      pastille.style.background = this.pastille(o.rayon, a);
      const prix = balise('span', 'prix');
      if (o.achetee) { prix.classList.add('acquis'); prix.textContent = 'À toi'; }
      else prix.append(balise('s', '', String(a.prix)), coquillage(), String(o.prix));
      t.append(balise('em', 'bq-remise', '−' + o.remise + ' %'), pastille, balise('span', 'bq-nom' + (a.nom.length > 15 ? ' bq-long' : ''), a.nom), balise('span', 'bq-rarete', RARETES[a.rarete] ? RARETES[a.rarete].nom : ''), prix);
      return t;
    }) : [balise('p', 'bq-vide', 'Tu as tout acheté, bravo ! Les autres tenues ne se vendent pas : elles se méritent. Va voir au Garage.')]));

    // La fiche : l'offre regardée, sinon un mot sur le cadeau.
    const o = offres[this.choisie];
    if (o) {
      el.fiche.dataset.rarete = o.article.rarete;
      el.fiche.replaceChildren(balise('b', '', TYPES[o.rayon]), ' · ' + o.article.texte);
    } else {
      delete el.fiche.dataset.rarete;
      const gros = c.calendrier[c.calendrier.length - 1];
      el.fiche.textContent = !c.dispo ? 'Reviens demain. Si tu manques un jour, tu repars de la case 1.'
        : c.manque ? 'Tu as manqué un jour : le calendrier repart de la case 1.'
          : 'Un cadeau par jour. Le septième vaut ' + gros + ' coquillages.';
    }

    // Le bouton doré : une seule action à la fois.
    const b = el.action;
    b.hidden = false;
    b.disabled = false;
    if (o && o.achetee) { b.textContent = 'À toi ✓'; b.disabled = true; }
    else if (o && g.peutAcheter(o.rayon, o.article, o.prix)) b.replaceChildren('Acheter ', coquillage(), String(o.prix));
    else if (o) { b.replaceChildren('Il manque ', coquillage(), String(o.prix - g.coquillages)); b.disabled = true; }
    else if (c.dispo) b.replaceChildren('Prendre ', coquillage(), '+' + c.montant);
    else if (offres.length) { b.textContent = 'Choisis une offre'; b.disabled = true; }
    else b.hidden = true;

    this.peindreReste();
    // Les tuiles viennent d'être refaites, le bouton doré a pu s'éteindre : si le focus était dans le panneau, il y reste.
    const actif = document.activeElement;
    if (dedans && (!this.section.contains(actif) || (actif === b && (b.disabled || b.hidden)))) {
      const tuile = el.etal.children[tuileVisee >= 0 ? tuileVisee : this.choisie];
      try { (tuile && tuile.focus ? tuile : el.carte).focus({ preventScroll: true }); } catch (_) { /* tant pis */ }
    }
  }

  peindreReste() {
    this.el.reste.textContent = this.offres.length ? 'Nouvelles offres dans ' + duree(this.resteVu) : '';
  }
}
