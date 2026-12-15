// SILLAGE - la liaison entre deux joueurs, pour le 1 contre 1.
// Les deux navigateurs se parlent en direct (WebRTC), sans serveur à nous. Seule la mise en relation passe par le service
// public et gratuit de PeerJS : il sert à se trouver grâce au code du duel, puis les positions vont d'un joueur à l'autre.
// Rien de personnel n'y est envoyé : un code tiré au hasard, et c'est tout.

const BIBLIO = 'https://cdn.jsdelivr.net/npm/peerjs@1.5.4/dist/peerjs.min.js';
const SALLE = 'sillage-1c1-';
/** Les lettres d'un code : ni I, ni L, ni O, ni 0, ni 1, qu'on confond en les recopiant. */
export const LETTRES = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

export function nouveauCode(n = 5, hasard = Math.random) {
  let c = '';
  for (let i = 0; i < n; i++) c += LETTRES[Math.floor(hasard() * LETTRES.length) % LETTRES.length];
  return c;
}
/** Ce que le joueur a tapé ou collé (un code, ou tout le lien) devient un code propre, ou rien. */
export function lireCode(texte) {
  const t = String(texte || ''), lien = /[?&]duel=([^&#]+)/i.exec(t);
  const c = (lien ? lien[1] : t).toUpperCase().split('').filter((l) => LETTRES.includes(l)).join('');
  return c.length === 5 ? c : '';
}

let chargement = null;
function chargerPeer() {
  if (window.Peer) return Promise.resolve(window.Peer);
  if (!chargement) {
    chargement = new Promise((ok, non) => {
      const s = document.createElement('script');
      s.src = BIBLIO;
      s.onload = () => (window.Peer ? ok(window.Peer) : non(new Error('biblio')));
      s.onerror = () => { chargement = null; s.remove(); non(new Error('biblio')); };
      document.head.append(s);
    });
  }
  return chargement;
}

const maintenant = () => performance.now();

/** Un fil entre deux joueurs. etat(nom, detail) : 'attente' (le duel est ouvert), 'connexion', 'lie', 'perdu', 'erreur'.
    message(m) : ce que l'autre envoie. L'hôte donne l'heure : `versHote` convertit mon horloge en la sienne. */
export class Liaison {
  constructor({ etat = () => {}, message = () => {} } = {}) {
    this.surEtat = etat; this.surMessage = message;
    this.pair = null; this.fil = null; this.hote = false; this.lie = false; this.ferme = false;
    this.decalage = 0; this.aller = Infinity; this.dernier = 0; this.veille = 0; this.delai = 0;
  }

  /** L'heure de l'hôte, en millisecondes, à cet instant. */
  heureHote() { return maintenant() + this.decalage; }
  /** Dans combien de millisecondes arrivera l'instant `h` de l'horloge de l'hôte. */
  dans(h) { return h - this.heureHote(); }

  /** Ouvre un duel : l'autre joueur le rejoindra avec ce code. */
  async ouvrir(code) {
    this.hote = true;
    if (!(await this.preparer(SALLE + code))) return;
    this.pair.on('connection', (fil) => {
      if (this.fil) { fil.on('open', () => { try { fil.send({ t: 'plein' }); } catch (_) { /* tant pis */ } setTimeout(() => fil.close(), 300); }); return; }
      this.brancher(fil);
    });
  }

  /** Rejoint le duel ouvert par l'autre joueur. */
  async rejoindre(code) {
    this.hote = false;
    this.surEtat('connexion');
    if (!(await this.preparer(null))) return;
    this.brancher(this.pair.connect(SALLE + code, { reliable: true, serialization: 'json' }));
    this.delai = setTimeout(() => { if (!this.lie) this.echouer('delai'); }, 15000);
  }

  async preparer(nom) {
    let Peer;
    try { Peer = await chargerPeer(); } catch (_) { this.echouer('biblio'); return false; }
    if (this.ferme) return false;
    return new Promise((fini) => {
      const pair = nom ? new Peer(nom, { debug: 0 }) : new Peer({ debug: 0 });
      this.pair = pair;
      let ouvert = false;
      pair.on('open', () => { ouvert = true; if (this.hote) this.surEtat('attente'); fini(!this.ferme); });
      pair.on('disconnected', () => { if (!this.ferme && !this.lie) { try { pair.reconnect(); } catch (_) { /* fermé */ } } });
      pair.on('error', (e) => {
        const type = e && e.type;
        // Une fois les deux joueurs reliés, le service de mise en relation peut tomber : le duel n'en a plus besoin.
        if (this.lie && type !== 'webrtc') return;
        this.echouer(type === 'peer-unavailable' ? 'introuvable' : type === 'unavailable-id' ? 'pris' : type === 'browser-incompatible' ? 'navigateur' : 'reseau');
        if (!ouvert) fini(false);
      });
    });
  }

  brancher(fil) {
    this.fil = fil;
    fil.on('open', () => {
      this.dernier = maintenant();
      if (this.hote) this.etablir();
      else { for (let i = 0; i < 6; i++) setTimeout(() => this.brut({ t: 'ping', a: maintenant() }), i * 180); }
      this.veille = setInterval(() => {
        if (!this.lie) return;
        this.brut({ t: 'vie' });
        if (maintenant() - this.dernier > 7000) this.perdre();
      }, 1500);
    });
    fil.on('data', (m) => {
      if (!m || typeof m !== 'object') return;
      this.dernier = maintenant();
      if (m.t === 'vie') return;
      if (m.t === 'plein') { this.echouer('plein'); return; }
      if (m.t === 'ping') { this.brut({ t: 'pong', a: m.a, h: maintenant() }); return; }
      if (m.t === 'pong') {
        // L'heure de l'hôte, corrigée du temps de trajet : on garde la mesure du trajet le plus court, la plus juste.
        const retour = maintenant(), trajet = retour - m.a;
        if (trajet < this.aller) { this.aller = trajet; this.decalage = m.h + trajet / 2 - retour; }
        if (!this.lie) this.etablir();
        return;
      }
      this.surMessage(m);
    });
    fil.on('close', () => this.perdre());
    fil.on('error', () => this.perdre());
  }

  etablir() { if (this.lie || this.ferme) return; this.lie = true; clearTimeout(this.delai); this.surEtat('lie'); }
  perdre() { if (this.ferme) return; const etait = this.lie; this.fermer(); this.surEtat(etait ? 'perdu' : 'erreur', 'reseau'); }
  echouer(raison) { if (this.ferme) return; this.fermer(); this.surEtat('erreur', raison); }

  brut(m) { try { if (this.fil && this.fil.open) this.fil.send(m); } catch (_) { /* le fil vient de tomber : la veille le verra */ } }
  envoyer(m) { if (this.lie) this.brut(m); }

  fermer() {
    if (this.ferme) return;
    this.ferme = true; this.lie = false;
    clearInterval(this.veille); clearTimeout(this.delai);
    try { if (this.fil) this.fil.close(); } catch (_) { /* déjà fermé */ }
    try { if (this.pair) this.pair.destroy(); } catch (_) { /* déjà fermé */ }
  }
}
