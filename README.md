# Silicon Empire

*From components to an industrial empire.*

> **Branche `refonte/tycoon-pc`** : prototype d’un tycoon de marque informatique. On conçoit un PC (public, processeur, graphismes, refroidissement), on fixe son prix et sa série, on le lance et le rapport de ventes explique le résultat avant la révision suivante. Lancer avec `pnpm dev`, puis **Nouvelle partie**. Règles et équilibrage : [docs/TYCOON.md](docs/TYCOON.md). La description ci-dessous concerne le jeu d’usine de `main`.

Jeu de gestion industrielle électronique et informatique en 2D, solo et jouable dans un navigateur. En mode **Carrière**, on part de zéro : un prêt à la banque, une spécialité (composants passifs, circuits imprimés ou énergie), puis des licences pour fabriquer des cartes électroniques et enfin des ordinateurs. L’atelier fait 64 × 64 tuiles et s’agrandit par parcelles jusqu’à 128 × 128. Le mode **Classique** démarre avec 25 000 € pour assembler des PC et débloquer des équipements palier après palier ; le **bac à sable** débloque tout dès le départ.

## Langues

Français, English, Español, Deutsch, 简体中文, 日本語. Le jeu suit la langue du système au premier lancement ; le sélecteur **Langue** du menu principal permet d’en changer. Les montants s’affichent dans la monnaie de la langue (€, $, £, ¥ pour le yuan comme pour le yen) ; le sélecteur **Devise** en impose une autre.

## Apprendre à jouer

Le mode **Carrière** démarre avec un tutoriel guidé dans le jeu. Le guide écrit est dans **[Comment jouer](docs/HOW_TO_PLAY.md)**.

## Installer le jeu

Windows, Debian/Ubuntu et Arch Linux : télécharger l’installeur sur la [page des versions](https://github.com/1002-AZ-2001/Silicon-Empire/releases/latest), puis suivre le **[tutoriel d’installation](docs/INSTALLATION.md)**. Le jeu se met à jour depuis son menu principal.

## Jouer en local

Depuis le code source, utiliser Node.js 24 et pnpm 11.25.0. La version Node utilisée pour la validation est indiquée dans `.node-version`.

```sh
pnpm install --frozen-lockfile
pnpm dev
```

Ouvrir l’adresse affichée par Vite, puis choisir **Nouvelle partie**. Les ateliers enregistrés apparaissent dans le menu. IndexedDB conserve les sauvegardes dans le profil du navigateur et pour l’adresse exacte du jeu. Garder le même port et le même nom d’hôte pour retrouver ses ateliers.

Le **Guide d’atelier**, dans la barre de construction, suit les étapes jusqu’à la première vente. Pour transférer un atelier, enregistrer la partie puis revenir au menu. Le bouton **Exporter en JSON** télécharge le fichier. **Importer une sauvegarde** crée une copie dans le profil qui ouvre ce fichier.

| Action | Commande |
|---|---|
| Construire | Choisir un équipement dans la barre basse ou avec les touches 1 à 9 et 0 (dans l’ordre de la barre), puis cliquer sur la grille |
| Poser un convoyeur | **Convoyeur** ; **R** change son sens avant la pose |
| Tracer une ligne de convoyeurs | Avec l’outil **Convoyeur**, maintenir le clic gauche et glisser ; relâcher pour construire |
| Progresser | Construire la **Direction**, y acheminer par convoyeur les pièces du jalon choisi dans **Progression** |
| Rechercher | Construire un **Laboratoire R&D**, choisir un projet dans **Recherche**, puis y acheminer ses pièces par convoyeur |
| Améliorer en Mk2 | Sélectionner un établi, un banc de test ou une emballeuse, puis **Améliorer en Mk2** dans l’inspecteur |
| Produire | Alimenter l’établi, le banc de test ou l’emballeuse par leur entrée ; leur voyant indique l’état |
| Régler la production | Dans **Inspection**, régler la cadence (curseur, préréglages, modules jusqu’à 250 %) et choisir la recette alternative débloquée |
| Trier et vider | Poser un **répartiteur intelligent** (ou un bâtiment) sur un convoyeur pour le remplacer ; **Retirer de la machine** récupère ou revend des objets |
| Dimensionner une ligne | Ouvrir **Planificateur**, choisir un produit et un débit par minute ; l’onglet Bilan compare production et consommation |
| Fabriquer des PC gaming | Livrer 50 PC bureautiques emballés pour le contrat de Valmont. Dans **Inspection**, choisir **Gaming** sur chaque machine de la ligne. En bac à sable, le modèle est disponible dès le départ |
| Fabriquer des PC professionnels | Terminer le tournoi de Valmont et sélectionner **Professionnel** pour la ligne. Raccorder la sortie rouge du banc de test à un casier ou à un entrepôt pour les rebuts |
| Vendre | Construire un **Quai d’expédition** après Conditionnement, accepter une commande dans **Ventes**, puis acheminer dix PC emballés jusqu’au quai |
| Concevoir un PC | Ouvrir **Conception de PC** après Conditionnement, choisir mémoire, stockage, graphismes et alimentation, puis sélectionner le modèle sur les trois machines de la ligne |
| Répartir ou fusionner | **Répartiteur** ou **Fusionneur** ; le filtre du répartiteur se règle dans l’inspection |
| Alimenter | Onglet **Énergie** : poser un raccordement au réseau ou un groupe électrogène, puis tracer des **câbles** jusqu’aux machines. Une machine usée se répare depuis l’inspecteur |
| Agrandir le terrain | Cliquer une parcelle encadrée « À vendre » à côté du terrain, puis **Acheter la parcelle** dans l’inspecteur (après le jalon Entrepôt en progression) |
| Aménager des pièces | **Mur** au glisser pour fermer une zone, **Porte**, puis le mobilier : canapé et café (salle de repos), bureau de travail (bureau), filtre à air sur **Sol de salle blanche** (salle blanche). Les sols se peignent au glisser |
| Entreprise | **Entreprise** : couleur et emblème, effectifs par rôle. Les rôles de bureau ont besoin d’un **poste informatique** dans un bureau |
| Embaucher | **Personnel** : embaucher un candidat, puis l’affecter à un établi, un banc de test ou une emballeuse (ou depuis l’inspecteur de la machine). En progression, ces machines exigent un opérateur après le Conditionnement |
| Commander des composants | **Boutique** : remplir le panier (lots de 10, remise dès 5 lots), choisir le quai, puis **Commander** ; ou inspecter un quai de réception et **Commander 10 unités** |
| Régler le temps | **Pause**, **×1**, **×2**, **×5** dans la barre haute ; **P** met en pause ou reprend |
| Inspecter | **Inspecter** ou **I**, puis cliquer sur l’équipement |
| Pivoter de 90° | **R** ou **Pivoter**, sur l’aperçu ou sur l’équipement inspecté |
| Démolir | **Démolir** ou **X**, cliquer sur l’équipement, puis confirmer |
| Revenir à l’inspection | **Échap** |
| Déplacer la vue | **ZQSD**, **WASD**, flèches sur la grille, ou glisser avec le bouton droit ou central |
| Zoomer | Molette sur la grille ou boutons de caméra |

Les constructions sont facturées au placement. La démolition rembourse 50 % du prix payé ; les composants qu’elle contient sont mis au rebut. Sur la grille, une flèche orange marque une sortie, une flèche verte une entrée, et une croix rouge un convoyeur qui ne mène nulle part. Le quai sort par sa flèche ; le casier reçoit par l’arrière et ressort par sa flèche. Un atelier repris démarre en pause. Utiliser **Enregistrer** pour conserver les modifications ou **Enregistrer et quitter** pour revenir au menu avec l’état sauvegardé.

Pour une ligne d’emballage, raccorder les PC testés et les cartons aux deux entrées de l’emballeuse avec des convoyeurs distincts. Le modèle peut changer quand le lot en cours a terminé, que les produits finis sont évacués et que les ingrédients restants conviennent à la nouvelle recette.

Le contrôle professionnel écarte un PC sur huit. La flèche orange alimente la ligne d’emballage avec les PC conformes. La flèche rouge évacue les rebuts. Chaque sortie peut mettre deux unités en attente.

Le quai de réception propose une livraison immédiate et un fournisseur à prix réduit avec un délai simulé de 90 secondes. Un lot en attente est débité à la commande et réserve sa place au quai.

## Auto-héberger le jeu

Depuis le dépôt, lancer `docker compose up -d --build`, puis ouvrir `http://localhost:8080`. La variable `SILICON_EMPIRE_PORT` permet de choisir le port hôte. [Documentation de déploiement](docs/DEPLOYMENT.md)

## Vérifier le projet

```sh
pnpm lint
pnpm typecheck
pnpm test
pnpm build
pnpm exec playwright install chromium
pnpm test:e2e
pnpm desktop:dist
xvfb-run -a pnpm test:desktop   # Linux, sur l’application empaquetée
```

Les tests Playwright construisent et servent la version de production sur le port local 4179. Avec un Chromium système compatible, on peut utiliser `PLAYWRIGHT_CHROMIUM_EXECUTABLE=/usr/bin/chromium pnpm test:e2e`.

## Documentation

- [Installer et lancer le jeu](docs/INSTALLATION.md)
- [Game Design Document](docs/GDD.md)
- [Architecture](docs/ARCHITECTURE.md)
- [Roadmap et validation](docs/ROADMAP.md)
- [Équilibrage](docs/GAME_BALANCE.md)
- [Déploiement](docs/DEPLOYMENT.md)
- [Instructions agents](AGENTS.md)
- [Mission Codex](CODEX_TASK.md)
- [Dossier PDF de conception initiale](docs/Silicon_Empire_Handoff.pdf)

Le nom est provisoire. Sa disponibilité commerciale n’a pas été vérifiée. Le code est distribué sous licence [GNU Affero General Public License v3](LICENSE). Les dépendances tierces gardent leurs propres licences (`apps/web/public/LICENCES-TIERCE-PARTIE.txt`).
