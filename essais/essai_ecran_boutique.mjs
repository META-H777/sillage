// Essai de l'écran de la Boutique, sans navigateur : une fausse page (juste ce que l'écran utilise) et de vraies règles.
// On y vérifie le déroulé (ouvrir, prendre le cadeau, essayer, acheter, minuit, fermer), pas l'aspect : lui se juge à l'écran.
// Lancer : node essais/essai_ecran_boutique.mjs

// ------------------------------------------------------------------ une fausse page
class Faux {
  constructor(nom) {
    this.tagName = nom.toUpperCase(); this.enfants = []; this.parent = null; this.attributs = {}; this.dataset = {}; this.style = {};
    this.className = ''; this.id = ''; this.hidden = false; this.disabled = false; this.ecoutes = {}; this.scrollTop = 0; this.offsetWidth = 100;
    const moi = this;
    this.classList = {
      add: (c) => { if (!moi.classList.contains(c)) moi.className = (moi.className + ' ' + c).trim(); },
      remove: (c) => { moi.className = moi.className.split(/\s+/).filter((x) => x && x !== c).join(' '); },
      contains: (c) => moi.className.split(/\s+/).includes(c),
    };
  }
  get children() { return this.enfants.filter((e) => e instanceof Faux); }
  get isConnected() { let e = this; while (e.parent) e = e.parent; return e === document.racine; }
  get textContent() { return this.enfants.map((e) => (e instanceof Faux ? e.textContent : e)).join(''); }
  set textContent(t) { this.enfants.forEach((e) => { if (e instanceof Faux) e.parent = null; }); this.enfants = t === '' ? [] : [String(t)]; }
  setAttribute(k, v) { this.attributs[k] = String(v); if (k === 'class') this.className = String(v); }
  getAttribute(k) { return k in this.attributs ? this.attributs[k] : null; }
  append(...noeuds) { for (const n of noeuds) { if (n instanceof Faux) { if (n.parent) n.remove(); n.parent = this; } this.enfants.push(n instanceof Faux ? n : String(n)); } }
  replaceChildren(...noeuds) { this.textContent = ''; this.append(...noeuds); }
  remove() { if (!this.parent) return; this.parent.enfants = this.parent.enfants.filter((e) => e !== this); this.parent = null; if (document.activeElement === this || this.contains(document.activeElement)) document.activeElement = document.body; }
  contains(n) { for (let e = n; e; e = e.parent) if (e === this) return true; return false; }
  // Sélecteurs gérés : « balise », « .classe », « balise.classe », « #id ».
  correspond(sel) {
    if (sel[0] === '#') return this.id === sel.slice(1);
    const [nom, classe] = sel.split('.');
    return (!nom || this.tagName === nom.toUpperCase()) && (!classe || this.classList.contains(classe));
  }
  closest(sel) { for (let e = this; e; e = e.parent) if (e.correspond(sel)) return e; return null; }
  tous(sel, liste = []) { for (const e of this.children) { if (e.correspond(sel)) liste.push(e); e.tous(sel, liste); } return liste; }
  querySelector(sel) { return this.tous(sel)[0] || null; }
  addEventListener(type, f) { (this.ecoutes[type] = this.ecoutes[type] || []).push(f); }
  removeEventListener(type, f) { this.ecoutes[type] = (this.ecoutes[type] || []).filter((x) => x !== f); }
  /** Envoie un événement comme dans une vraie page : d'abord les écoutes « en capture » du document, puis l'élément et ses
      parents, puis le document. Un bouton éteint ou caché ne reçoit pas les clics. Renvoie faux si l'événement a été arrêté. */
  envoyer(type, donnees = {}) {
    if (type === 'click' && (this.disabled || this.hidden)) return false;
    let stop = false;
    const e = { type, target: this, stopPropagation: () => { stop = true; }, preventDefault: () => {}, ...donnees };
    for (const [f, capture] of document.ecoutes[type] || []) if (capture && !stop) f(e);
    for (let n = this; n && !stop; n = n.parent) for (const f of n.ecoutes[type] || []) f(e);
    for (const [f, capture] of document.ecoutes[type] || []) if (!capture && !stop) f(e);
    return !stop;
  }
  click() { return this.envoyer('click'); }
  focus() { if (!this.disabled) document.activeElement = this; }
}
const document = globalThis.document = {
  racine: new Faux('html'), hidden: false, ecoutes: {},
  createElement: (nom) => new Faux(nom), createElementNS: (_, nom) => new Faux(nom),
  getElementById: (id) => document.racine.tous('#' + id)[0] || null,
  addEventListener: (type, f, capture) => { (document.ecoutes[type] = document.ecoutes[type] || []).push([f, !!capture]); },
  removeEventListener: (type, f, capture) => { document.ecoutes[type] = (document.ecoutes[type] || []).filter((x) => !(x[0] === f && x[1] === !!capture)); },
};
document.head = new Faux('head'); document.body = new Faux('body');
document.racine.append(document.head, document.body);
document.activeElement = document.body;

// ------------------------------------------------------------------ l'essai
const { EcranBoutique, pastilleArticle } = await import('../js/ecran-boutique.js');
const { Boutique, prixRemise } = await import('../js/boutique.js');
const { Garage, ROBES, SILLAGES } = await import('../js/garage.js');

let rates = 0;
const verifier = (nom, ok, detail = '') => { if (!ok) rates++; console.log((ok ? 'ok    ' : 'RATÉ  ') + nom + (detail ? ' : ' + detail : '')); };

let date = new Date(2026, 11, 16, 9, 30);
const maintenant = () => new Date(date);
const lendemain = (heure = 9, minute = 30) => { date = new Date(date.getFullYear(), date.getMonth(), date.getDate() + 1, heure, minute); };
const boite = (texte = null) => { const b = { texte, ecrits: 0, lire: () => b.texte, ecrire: (t) => { b.texte = t; b.ecrits++; } }; return b; };
function monter(coquillages, robes = [], sillages = []) {
  const sg = boite(JSON.stringify({ coquillages, robes, sillages })), sb = boite();
  const garage = new Garage(sg.lire, sg.ecrire, 0), boutique = new Boutique(sb.lire, sb.ecrire, maintenant);
  const journal = [];
  const ecran = new EcranBoutique({
    garage, boutique,
    essayer: (rayon, article) => journal.push('essayer ' + rayon + ' ' + (article ? article.id : 'rien')),
    surChange: () => journal.push('change'),
    sons: { touche: () => journal.push('touche'), reussi: () => journal.push('réussi') },
    vibrer: (ms) => journal.push('vibre ' + ms),
    versGarage: (rayon, id) => journal.push('garage ' + rayon + ' ' + id),
    surFerme: () => journal.push('fermé'),
  });
  return { garage, boutique, ecran, journal, sb, section: document.getElementById('boutique') };
}
const cases = (s) => s.tous('.bq-case'), tuiles = (s) => s.tous('.tuile'), action = (s) => s.querySelector('.gros');
const notes = (s) => s.tous('.bq-note').map((n) => n.textContent);

// Les pastilles : un fond CSS pour chaque article, sans trou
const fonds = [...ROBES.map((a) => pastilleArticle('robe', a)), ...SILLAGES.map((a) => pastilleArticle('sillage', a))];
verifier('une pastille pour chaque article du catalogue', fonds.every((f) => typeof f === 'string' && f.length > 20 && !/undefined|NaN|null/.test(f) && f.split('(').length === f.split(')').length));
verifier('pas deux pastilles identiques', new Set(fonds).size === fonds.length);

// Construction. La bourse de départ est réglée pour qu'après le cadeau (+20) la moins chère des offres soit juste abordable.
const sonde = new Boutique(() => null, () => {}, maintenant).offres(new Garage(() => null, () => {}, 0));
const depart = Math.min(...sonde.map((o) => o.prix)) - 20;
let m = monter(depart);
verifier('le panneau est ajouté à la page, fermé', m.section && m.section.parent === document.body && m.section.hidden === true && m.ecran.ouvert === false);
verifier('classes de la charte : écran, voile, carte de verre', m.section.className === 'ecran voile' && !!m.section.querySelector('.carte') && m.section.querySelector('.carte').classList.contains('verre'));
verifier('une seule feuille de style', document.head.tous('style').length === 1 && document.head.tous('style')[0].textContent.includes('#boutique'));
verifier('pastille rouge : le cadeau attend', m.ecran.aNouveau === true);
m.ecran.rafraichir();
verifier('fermé : rien n\'est tiré ni écrit', m.sb.ecrits === 0 && tuiles(m.section).length === 0);

// Ouverture
m.ecran.ouvrir();
verifier('ouvert', m.ecran.ouvert === true && m.section.hidden === false);
verifier('la bourse', m.section.querySelector('.bourse').textContent === String(depart) && m.section.querySelector('.bourse').querySelector('b').getAttribute('data-bourse') === '');
verifier('sept cases au calendrier, celle du jour est un bouton', cases(m.section).length === 7 && cases(m.section)[0].tagName === 'BUTTON' && cases(m.section)[0].dataset.etat === 'jour' && cases(m.section).slice(1).every((c) => c.tagName === 'DIV' && c.dataset.etat === 'futur'));
verifier('les montants du calendrier', cases(m.section).map((c) => c.querySelector('b').textContent).join(' ') === '20 25 30 35 40 50 100');
verifier('trois offres, avec remise, rareté et deux prix', tuiles(m.section).length === 3 && tuiles(m.section).every((t, k) => t.querySelector('.bq-remise').textContent === '−' + [40, 30, 20][k] + ' %' && t.querySelector('.bq-rarete').textContent.length > 3 && !!t.querySelector('s') && t.dataset.rarete && t.querySelector('.pastille').style.background.length > 20),
  tuiles(m.section).map((t) => t.querySelector('.bq-nom').textContent + ' ' + t.querySelector('.prix').textContent).join(', '));
verifier('un seul bouton doré', m.section.tous('.gros').length === 1);
verifier('bouton doré : prendre le cadeau', action(m.section).textContent === 'Prendre +20' && !action(m.section).disabled, action(m.section).textContent);
verifier('les notes : le jour du calendrier, le compte à rebours', notes(m.section).join(' | ') === 'Jour 1 sur 7 | Nouvelles offres dans 14 h 30', notes(m.section).join(' | '));
verifier('le focus est dans le panneau', m.section.contains(document.activeElement));
verifier('rien n\'a été fêté ni essayé à l\'ouverture', m.journal.length === 0);

// Le cadeau
action(m.section).click();
verifier('cadeau pris : 20 coquillages, fête, bourse prévenue', m.garage.coquillages === depart + 20 && m.journal.join(', ') === 'réussi, vibre 30, change', m.journal.join(', '));
verifier('la bourse affichée suit', m.section.querySelector('.bourse').querySelector('b').textContent === String(depart + 20) && m.section.querySelector('.bourse').classList.contains('saute') && !!m.section.querySelector('.bq-envol'));
verifier('la case du jour est cochée, plus de bouton au calendrier', cases(m.section)[0].dataset.etat === 'fait' && cases(m.section).every((c) => c.tagName === 'DIV') && cases(m.section)[0].querySelector('small').textContent === '✓');
verifier('plus de pastille rouge', m.ecran.aNouveau === false);
verifier('bouton doré : en attente d\'un choix', action(m.section).textContent === 'Choisis une offre' && action(m.section).disabled);
verifier('la note annonce le cadeau de demain', notes(m.section)[0] === 'Demain : +25');
verifier('le focus reste dans le panneau quand le bouton s\'éteint', m.section.contains(document.activeElement) && document.activeElement !== action(m.section));
m.journal.length = 0;

// Essayage
const offres = m.boutique.offres(m.garage);
const abordable = offres.findIndex((o) => o.prix <= m.garage.coquillages), chere = offres.findIndex((o) => o.prix > m.garage.coquillages);
verifier('l\'essai a une offre abordable et une trop chère', abordable >= 0 && chere >= 0, offres.map((o) => o.article.nom + ' ' + o.prix).join(', '));
tuiles(m.section)[chere].click();
verifier('toucher une offre : Nao l\'essaie', m.journal.join(', ') === 'essayer ' + offres[chere].rayon + ' ' + offres[chere].article.id, m.journal.join(', '));
verifier('le focus suit la tuile touchée, même refaite', (tuiles(m.section)[chere].focus(), tuiles(m.section)[chere].click(), tuiles(m.section)[chere].click(), document.activeElement === tuiles(m.section)[chere]));
m.journal.length = 1;
verifier('la tuile est choisie, la fiche la décrit', tuiles(m.section)[chere].getAttribute('aria-pressed') === 'true' && m.section.querySelector('.bq-fiche').textContent.includes(offres[chere].article.texte), m.section.querySelector('.bq-fiche').textContent);
verifier('trop chère : « Il manque N », bouton éteint', action(m.section).textContent === 'Il manque ' + (offres[chere].prix - depart - 20) && action(m.section).disabled, action(m.section).textContent);
verifier('un clic sur le bouton éteint ne fait rien', action(m.section).click() === false && m.garage.coquillages === depart + 20);
tuiles(m.section)[chere].click();
verifier('retoucher l\'offre la repose : fin de l\'essayage', m.journal[1] === 'essayer ' + offres[chere].rayon + ' rien' && tuiles(m.section)[chere].getAttribute('aria-pressed') === 'false' && action(m.section).textContent === 'Choisis une offre');
m.journal.length = 0;
tuiles(m.section)[chere].click();
tuiles(m.section)[abordable].click();
verifier('changer d\'offre : on repose l\'une avant d\'essayer l\'autre', m.journal.join(', ') === ['essayer ' + offres[chere].rayon + ' ' + offres[chere].article.id, 'essayer ' + offres[chere].rayon + ' rien', 'essayer ' + offres[abordable].rayon + ' ' + offres[abordable].article.id].join(', '), m.journal.join(', '));
verifier('abordable : « Acheter » au prix remisé', action(m.section).textContent === 'Acheter ' + offres[abordable].prix && !action(m.section).disabled, action(m.section).textContent);
verifier('toujours un seul bouton doré', m.section.tous('.gros').length === 1);

// Achat
m.journal.length = 0;
action(m.section).click();
verifier('achat : bourse débitée du prix remisé', m.garage.coquillages === depart + 20 - offres[abordable].prix && m.garage.possede(offres[abordable].rayon, offres[abordable].article));
verifier('achat : fête, fin de l\'essayage (Nao garde l\'article), bourse prévenue', m.journal.join(', ') === 'réussi, vibre 30, essayer ' + offres[abordable].rayon + ' rien, change', m.journal.join(', '));
verifier('la tuile passe à « À toi », le bouton aussi', tuiles(m.section)[abordable].dataset.achetee === '1' && tuiles(m.section)[abordable].querySelector('.prix').textContent === 'À toi' && tuiles(m.section)[abordable].classList.contains('portee') && action(m.section).textContent === 'À toi ✓' && action(m.section).disabled);
verifier('les trois offres restent affichées', tuiles(m.section).length === 3);
verifier('le focus reste dans le panneau après l\'achat', m.section.contains(document.activeElement) && document.activeElement !== action(m.section));

// Vers le Garage
m.journal.length = 0;
tuiles(m.section)[chere].click();
m.section.tous('.lien').find((b) => b.textContent.includes('catalogue')).click();
verifier('« Tout le catalogue au Garage » : ferme, rend sa tenue à Nao, ouvre le Garage sur l\'offre regardée',
  m.ecran.ouvert === false && m.journal.slice(-3).join(', ') === 'essayer ' + offres[chere].rayon + ' rien, fermé, garage ' + offres[chere].rayon + ' ' + offres[chere].article.id, m.journal.join(', '));

// Fermer, Échap
m.journal.length = 0;
const onglet = new Faux('button'); document.body.append(onglet); onglet.focus();
m.ecran.ouvrir();
verifier('rouvert : aucune offre choisie', tuiles(m.section).every((t) => t.getAttribute('aria-pressed') === 'false'));
tuiles(m.section)[chere].click();
// Le jeu écoute le clavier sur la fenêtre : s'il recevait ces touches, il lancerait la course derrière le panneau.
let recues = [];
const jeu = (e) => recues.push(e.code);
document.addEventListener('keydown', jeu);
verifier('Entrée hors d\'un bouton du panneau n\'atteint pas le jeu', document.body.envoyer('keydown', { code: 'Enter' }) === false && onglet.envoyer('keydown', { code: 'Space' }) === false && recues.length === 0);
verifier('Entrée sur un bouton du panneau passe (le navigateur en fait un clic)', tuiles(m.section)[chere].envoyer('keydown', { code: 'Enter' }) === true);
verifier('les autres touches passent (R, M...)', document.body.envoyer('keydown', { code: 'KeyM' }) === true);
recues = [];
tuiles(m.section)[chere].envoyer('keydown', { code: 'Escape' });
verifier('Échap ferme le panneau sans réveiller le jeu, rend sa tenue à Nao et prévient le jeu', m.ecran.ouvert === false && recues.length === 0 && m.journal.slice(-2).join(', ') === 'essayer ' + offres[chere].rayon + ' rien, fermé', m.journal.slice(-2).join(', '));
document.body.envoyer('keydown', { code: 'Enter' });
verifier('panneau fermé : le clavier revient au jeu', recues.join() === 'Enter' && (document.ecoutes.keydown || []).length === 1);
document.removeEventListener('keydown', jeu);
verifier('le focus revient au bouton qui avait ouvert', document.activeElement === onglet);
m.ecran.ouvrir();
m.section.tous('.lien').find((b) => b.textContent === 'Fermer').click();
verifier('« Fermer » ferme', m.ecran.ouvert === false);
const fermetures = m.journal.filter((x) => x === 'fermé').length;
m.ecran.fermer();
verifier('fermer deux fois ne casse rien, et ne prévient qu\'une fois', m.ecran.ouvert === false && m.journal.filter((x) => x === 'fermé').length === fermetures);
verifier('le son de bouton n\'est pas rejoué par l\'écran (le jeu le fait déjà pour chaque bouton)', !m.journal.includes('touche'));

// Minuit pendant que le panneau est ouvert
m.ecran.ouvrir();
const avant = tuiles(m.section).map((t) => t.querySelector('.bq-nom').textContent).join(', ');
tuiles(m.section)[chere].click();
m.journal.length = 0;
lendemain(0, 1);
m.ecran.tic();
const apres = tuiles(m.section).map((t) => t.querySelector('.bq-nom').textContent).join(', ');
verifier('minuit : nouvelles offres, nouveau cadeau, essayage terminé', apres !== avant && cases(m.section)[1].tagName === 'BUTTON' && m.ecran.aNouveau && action(m.section).textContent === 'Prendre +25' && m.journal.join(', ') === 'essayer ' + offres[chere].rayon + ' rien', avant + ' → ' + apres);
verifier('la première case reste cochée, la deuxième attend', cases(m.section)[0].dataset.etat === 'pris' && cases(m.section)[1].dataset.etat === 'jour' && notes(m.section)[0] === 'Jour 2 sur 7');
cases(m.section)[1].click();
verifier('toucher la case du jour prend le cadeau aussi', m.garage.coquillages === depart + 20 - offres[abordable].prix + 25 && cases(m.section)[1].dataset.etat === 'fait');

// Minuit entre l'affichage et le clic : on ne vend pas autre chose que ce qui est montré
m.garage.gagner(5000);
m.ecran.rafraichir();
tuiles(m.section)[0].click();
const montre = action(m.section).textContent, bourse = m.garage.coquillages;
lendemain(0, 0);
action(m.section).click();
verifier('minuit avant le clic : pas d\'achat, les offres du nouveau jour s\'affichent', m.garage.coquillages === bourse && tuiles(m.section).every((t) => t.getAttribute('aria-pressed') === 'false') && action(m.section).textContent === 'Prendre +30', montre + ' → ' + action(m.section).textContent);
m.ecran.fermer();

// Joueur qui a tout acheté
const tous = (liste) => liste.filter((a) => a.prix > 0).map((a) => a.id);
m = monter(123, tous(ROBES), tous(SILLAGES));
verifier('un second écran remplace le premier (un seul panneau, une seule feuille de style)', document.body.tous('#boutique').length === 1 && document.head.tous('style').length === 1);
m.ecran.ouvrir();
verifier('joueur qui a tout : un mot à la place des offres, pas de compte à rebours', tuiles(m.section).length === 0 && !!m.section.querySelector('.bq-vide') && notes(m.section)[1] === '');
verifier('joueur qui a tout : le cadeau reste', action(m.section).textContent.startsWith('Prendre +') && !action(m.section).disabled);
action(m.section).click();
verifier('joueur qui a tout, cadeau pris : plus de bouton doré', action(m.section).hidden === true && m.section.contains(document.activeElement));
m.section.tous('.lien').find((b) => b.textContent.includes('catalogue')).click();
verifier('sans offre regardée : le Garage s\'ouvre sans article', m.journal.slice(-1)[0] === 'garage undefined undefined');

// Un écran sans rien de facultatif (ni sons, ni vibreur, ni essayage) ne casse pas
{
  const sg = boite(JSON.stringify({ coquillages: 3000 })), garage = new Garage(sg.lire, sg.ecrire, 0), boutique = new Boutique(() => null, () => {}, maintenant);
  const nu = new EcranBoutique({ garage, boutique }), s = document.getElementById('boutique');
  nu.ouvrir(); action(s).click(); tuiles(s)[0].click(); action(s).click(); nu.fermer();
  verifier('écran sans options : cadeau et achat passent quand même', garage.achats.robe.length + garage.achats.sillage.length === 1 && garage.coquillages === 3000 + boutique.cadeau().montant - prixRemise(boutique.offres(garage)[0].article.prix, 40));
}

console.log(rates ? rates + ' vérification(s) ratée(s)' : 'tout est bon');
process.exit(rates ? 1 : 0);
