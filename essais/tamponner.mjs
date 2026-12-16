// À lancer avant chaque mise en ligne : marque chaque fichier de js/ d'un numéro de version tiré de son contenu.
// L'hébergeur garde les fichiers dix minutes en mémoire chez le joueur : sans ce tampon, celui qui revient juste après une
// mise à jour pourrait recevoir la nouvelle page avec l'ancien code. Avec lui, un fichier modifié change d'adresse.
// La page porte une « import map » : js/recif.js → js/recif.js?v=…, valable pour tous les « import » du jeu.
// node essais/tamponner.mjs            → met la page à jour
// node essais/tamponner.mjs verifier   → dit seulement si elle est à jour (code 1 sinon)
// node essais/tamponner.mjs nue        → écrit sur la sortie la page sans tampon (pour un hébergeur qui gère lui-même ses versions)
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';

const racine = new URL('..', import.meta.url), page = new URL('index.html', racine);
const avant = readFileSync(page, 'utf8');
const DEBUT = '<!-- versions : écrit par essais/tamponner.mjs -->', FIN = '<!-- /versions -->';
const bloc = new RegExp(DEBUT.replace(/[/.]/g, '\\$&') + '[\\s\\S]*?' + FIN.replace(/[/.]/g, '\\$&') + '\\n');
const appel = /<script type="module" src="\.\/js\/main\.js(\?v=[0-9a-f]+)?"><\/script>/;
if (!appel.test(avant)) { console.error('la page n\'appelle plus js/main.js comme prévu'); process.exit(1); }

const nue = avant.replace(bloc, '').replace(appel, '<script type="module" src="./js/main.js"></script>');
if (process.argv[2] === 'nue') { process.stdout.write(nue); process.exit(0); }

const version = (f) => createHash('sha256').update(readFileSync(new URL('js/' + f, racine))).digest('hex').slice(0, 10);
const fichiers = readdirSync(new URL('js/', racine)).filter((f) => f.endsWith('.js')).sort();
const imports = Object.fromEntries(fichiers.filter((f) => f !== 'main.js').map((f) => ['./js/' + f, './js/' + f + '?v=' + version(f)]));
const carte = DEBUT + '\n<script type="importmap">' + JSON.stringify({ imports }) + '</script>\n' + FIN + '\n';
const apres = nue.replace('<script type="module" src="./js/main.js"></script>', carte + '<script type="module" src="./js/main.js?v=' + version('main.js') + '"></script>');

if (process.argv[2] === 'verifier') {
  console.log(apres === avant ? 'tampon à jour : ' + fichiers.length + ' fichiers' : 'RATÉ  tampon périmé : lancer « node essais/tamponner.mjs »');
  process.exit(apres === avant ? 0 : 1);
}
if (apres !== avant) writeFileSync(page, apres);
console.log((apres === avant ? 'déjà à jour : ' : 'page tamponnée : ') + fichiers.length + ' fichiers');
