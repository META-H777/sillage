# Sillage

Prototype jouable d'un jeu de glisse sous-marine : on pilote Nao, un jeune dauphin, de mer en mer.

Jouer : https://meta-h777.github.io/sillage/

- Téléphone : pouce gauche pour diriger, pouce droit pour battre de la queue en rythme, balayage de côté pour vriller.
- Ordinateur : flèches, barre d'espace, A / E pour vriller.
- La première partie apprend les gestes en jouant. Le « carnet de test » (écran d'arrivée) résume ce que le joueur a fait ; il reste sur l'appareil.

## L'Odyssée de Nao

Cinq mers jouables : Récif du Couchant, Baie des Lanternes, Passe des Glaces, Forêt d'Émeraude, Cité Engloutie. Chaque mer a quatre épreuves, chacune avec ses médailles de bronze, d'argent et d'or :

- Course : le contre-la-montre sur le circuit.
- Duel : battre les rivaux de la mer, un par un.
- Perles : la Chasse aux perles, une minute pour suivre le collier.
- Traque : la créature de la mer est derrière Nao, de plus en plus vite ; tenir le plus longtemps possible. Le sonar, en haut à gauche, la montre arriver.

Les médailles ouvrent les mers suivantes (3 pour la deuxième, 9 pour la troisième, 18 pour la quatrième, 28 pour la cinquième). Les coquillages gagnés en jouant s'échangent contre des robes et des sillages, au Garage ou dans les offres du jour de la Boutique ; rien ne s'achète avec de l'argent. Dans Réglages, « Toutes les mers ouvertes » sert aux testeurs.

## Le son

**Retiré du jeu pour l'instant** : ni musique, ni bruitages, ni boutons. Tout est gardé en réserve et revient en entier avec `SON = true` dans `js/main.js`.

Ce qui est en réserve : le navigateur joue tout en direct, sans fichier audio, sauf le thème du menu (`musique/menu.mp3`). Les cinq mers partagent le même tempo, 100 battements par minute, qui est le rythme de nage de Nao, et le même thème ; chacune a ses accords, ses instruments et sa salle :

- Récif du Couchant : des cloches et une corde pincée.
- Baie des Lanternes : une voix de sirène, un célesta, des gouttes d'eau.
- Passe des Glaces : des cloches de verre et de la glace qui craque.
- Forêt d'Émeraude : une flûte de roseau, un marimba, des percussions de bois et de peau.
- Cité Engloutie : un hautbois antique, une lyre, un tambour sur cadre, un gong.

`js/musiques.js` est la partition, `js/instruments.js` fabrique les instruments, `js/son.js` les joue et suit la course. `essais/mesure_son.js`, à charger dans la console du jeu, mesure le volume et l'équilibre de chaque mer.

## Essais sans affichage

`node essais/essai_nage.mjs` contrôle la nage ; les autres fichiers de `essais/` contrôlent les mers, leur faune, les épreuves, l'Odyssée, les rivaux, le garage, la boutique et la musique.

Avant chaque mise en ligne : `node essais/tamponner.mjs` marque les fichiers de `js/` de leur version, pour que personne ne reçoive la nouvelle page avec l'ancien code.
