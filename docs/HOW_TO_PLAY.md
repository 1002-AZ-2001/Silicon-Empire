# Comment jouer à Silicon Empire

Ce guide suit une partie en mode **Carrière**, le mode par défaut. Le même parcours est proposé dans le jeu par le **tutoriel**, en bas à gauche de la carte. Il peut être masqué, puis relancé avec le bouton **Tutoriel** en haut de l’écran.

## 0. Choisir son terrain

Après « Nouvelle partie », choisissez un terrain sur la carte de Valmont : sa taille, son prix et ses atouts (autoroute, rivière, gisements). L’ancien atelier reprend le terrain classique. Pendant la partie, la barre du haut passe de la vue Usine à la vue Ville (votre terrain) ou Monde (en carrière) ; dans ces vues, le fil « Monde › Ville › Usine » et un clic sur votre terrain ramènent à l’usine. Sur un terrain à gisements, posez un **extracteur** exactement sur un gisement, puis envoyez le minerai à la raffinerie qui en fait une matière première.

## 1. Créer l’entreprise

1. Dans le menu principal, saisir le nom de l’atelier, laisser **Carrière** coché, choisir l’**année de départ** (1975 par défaut), puis **Nouvelle partie**.
2. Choisir une **spécialité**. Elle est gratuite et définitive pour cette partie ; les autres s’achètent plus tard en licence.

| Spécialité | Machine | Recette | Durée | Vente au grossiste |
|---|---|---|---:|---:|
| Composants passifs | Presse à condensateurs (6 000 €) | 2 poudres céramiques + 1 feuille de cuivre → 1 bobine de condensateurs | 12 s | 140 € |
| Circuits imprimés | Graveuse de circuits (8 000 €) | 1 stratifié verre-époxy + 2 feuilles de cuivre → 1 circuit imprimé nu | 15 s | 180 € |
| Énergie | Bobineuse (9 000 €) | 2 feuilles de cuivre + 2 noyaux de ferrite → 1 transformateur | 20 s | 240 € |

## 2. Emprunter

L’entreprise démarre avec **0 €**. Ouvrir **Banque** et prendre le **prêt de démarrage** (20 000 €, 4 % d’intérêts, 24 mensualités de 866,67 €). Une mensualité est prélevée à chaque mois de jeu, soit toutes les 5 minutes simulées. Trois mensualités impayées d’affilée mènent à la **faillite** et terminent la partie. Un prêt peut être remboursé par anticipation : on ne paie alors que le capital restant dû.

## 3. Construire la première chaîne

1. **Réception** : le quai où arrivent les matières premières.
2. La **machine** de la spécialité.
3. Des **convoyeurs** de la flèche orange du quai (sortie) vers la flèche verte de la machine (entrée). Maintenir le clic gauche et glisser pour tracer une ligne ; **R** change le sens.
4. Un **raccordement au réseau** (onglet Énergie), puis un **câble** tracé jusqu’à la machine : sans courant, elle ne démarre pas.
5. Un quai d’**Expédition**, relié par convoyeur à la sortie de la machine. Il vend chaque composant reçu au grossiste.

Un seul convoyeur suffit pour tous les ingrédients : le quai envoie à la machine ce qui lui manque, dans les bonnes proportions. Les machines à plusieurs ingrédients ont aussi une deuxième entrée : un convoyeur par ingrédient évite qu’un ingrédient en trop bloque l’autre.

Pour modifier une ligne, retracez-la par-dessus : les convoyeurs déjà posés tournent pour suivre le nouveau tracé (gratuit) ou changent de niveau (vous payez la différence). Pour croiser une autre ligne, posez une **entrée de tunnel** avant elle et une **sortie de tunnel** après, dans le même sens, à 4 tuiles d’écart au plus. Ou passez par l’**étage** : tracez la ligne avec **Étage** activé (touche **E**) en commençant et en finissant sur un sol libre ; les rampes montante et descendante s’y posent seules. L’étage passe au-dessus des tapis, des murs et des portes, pas des machines.

## 4. Commander et vendre

Ouvrir **Boutique**, ajouter des lots de 10 matières premières au panier, choisir le quai de réception, puis **Commander**. Circuit Direct livre tout de suite ; Relais Fret coûte 15 % de moins mais livre en 90 secondes. Dès 5 lots d’un même produit, la boutique accorde une remise.

La machine produit, le quai d’expédition vend : le capital monte. Le panneau **Ventes** montre les prix du grossiste et le total vendu.

## 5. Grandir

- **Technologies** : acheter une deuxième spécialité (20 000 €), puis l’**assemblage de cartes CMS** (40 000 €, deux spécialités requises). La ligne CMS assemble un circuit imprimé nu, deux bobines de condensateurs et un transformateur en **carte électronique**, vendue 900 €. Les composants qui manquent peuvent être achetés à la boutique, un peu plus cher que leur prix de vente.
- **Assemblage d’ordinateurs** (80 000 €) ouvre l’établi, le banc de test, l’emballeuse et les composants de PC : on rejoint alors la fabrication de PC du mode Classique et ses commandes clients.
- **Époques** : le calendrier avance d’un mois toutes les 5 minutes simulées. Chaque époque met en vente de nouvelles pièces (8 bits en 1975, 16 bits en 1983, 32 bits en 1986, 3D en 1997, 64 bits en 2005, moderne en 2017). Après la licence Ordinateurs, ouvrir **Époques** et **rééquiper les chaînes** pour suivre : vider d’abord l’établi des pièces de l’ancienne époque. Une chaîne en retard vend ses contrats 15 % moins cher par époque de retard. Le gaming arrive en 1997, le professionnel en 2005.
- **Sites à l’étranger** : chaque usine achetée dans le panneau Monde a son terrain. Choisir le site dans l’en-tête (ou « Construire sur ce site ») pour y bâtir une chaîne : les matériaux y coûtent le prix local et le quai d’expédition vend au grossiste local.
- **Routes entre sites** : sélectionner un quai d’expédition, puis choisir dans l’inspecteur le site et le quai de réception d’arrivée, et le transport. Les unités partent chaque jour ; le panneau Monde suit les transferts. Les employés travaillant sur un site sont payés au salaire local.
- **Puces maison** : la licence **Semi-conducteurs** ouvre trois fonderies (mémoire, processeurs, puces graphiques) alimentées en wafers et en substrats. Vendez les puces au grossiste, ou cochez-les dans Technologies pour qu’elles remplacent les pièces achetées dans vos PC.
- **Marketing** : dans le panneau Concurrence, lancez une campagne sur un marché (locale, nationale ou internationale) pour relever sa demande, donc son prix, pendant 3 mois. Livrez vos contrats dans le mois et évitez les rebuts : la réputation fait varier tous vos prix de −15 % à +10 %. Surveillez les événements : pénuries à la boutique, grève des fournisseurs, boom de la demande.
- **Concurrence** : des rivaux vendent sur les mêmes marchés. Vendre beaucoup d’un même produit fait baisser son prix ; un marché délaissé devient plus cher. Le panneau montre la demande, l’offre des rivaux, votre part et l’indice de prix.
- **Monde** : la licence **Expansion internationale** (100 000 €) permet d’acheter une usine dans chaque autre région. Choisir son produit, puis la vendre sur place, l’envoyer au grossiste de l’atelier ou l’envoyer à un quai de réception, par bateau (lent, bon marché) ou par avion (rapide, cher). Une usine dont le mois n’est pas payé reste à l’arrêt.
- **Énergie** : des panneaux solaires produisent le jour (plus en été), des batteries gardent le surplus pour la nuit, un onduleur prend le relais pendant une coupure. Ne dépassez pas 120 % de ce que le réseau peut fournir, sinon le disjoncteur coupe tout dix secondes. Le panneau Énergie résume chaque réseau.
- **Routeurs collés** : un répartiteur ou un fusionneur posé contre le port de sortie d’une machine la vide directement, sans convoyeur ; posé contre n’importe quel bord d’un bâtiment qui reçoit des objets, il l’alimente directement. Améliorés, les répartiteurs trient jusqu’à trois composants et les fusionneurs servent une entrée en priorité.
- **Cadence** : dans l’inspecteur, ralentissez une machine (moins de courant) ou, avec des modules de cadence, accélérez-la jusqu’à 250 % (beaucoup plus de courant). Les débits nominal et réel s’affichent par minute.
- **Recettes alternatives** : la presse et la graveuse en ont une dès le départ ; pour les autres, analysez un **prototype** au laboratoire ; choisissez une des deux recettes proposées, puis activez-la dans l’inspecteur d’une machine vide.
- **Planificateur** : indiquez un produit et un débit par minute ; il donne les machines, leur cadence, les achats et la puissance, puis le diagnostic du site (bouton **Voir** pour aller à la machine bloquée). L’onglet Bilan compare ce que l’usine produit et consomme.
- **Quai de réception** : améliorez-le jusqu’en Mk5 pour plus de sorties et de place. Réservez une sortie à un composant pour trier sans répartiteur, faites suivre jusqu’à 8 articles au magasinier avec 1 à 5 lots chacun, et profitez de livraisons économiques plus rapides.
- **Tampons et retrait** : une machine garde 4 lots par ingrédient (6 en Mk2, 8 en Mk3). Dans l’inspecteur, « Retirer de la machine » renvoie des objets vers un quai ou un stockage, ou les revend à 80 % s’ils ont été achetés.
- **Répartiteur intelligent** : choisissez pour chaque sortie des objets, « tout », « tout le reste », « trop-plein » ou « rien ». Posez-le (comme un stockage ou une machine) directement sur un convoyeur pour le remplacer.
- **Contrats et missions** : ouvrez **Contrats**, acceptez une offre, puis sélectionnez un quai d’expédition de l’atelier et choisissez le contrat (ou « Mission en cours ») dans l’inspecteur. Livrez avant l’échéance pour toucher toute la prime.
- **Fluides** : posez des **tuyaux** (onglet Fluides) sous les pompes, réservoirs, centrales et machines qui utilisent de l’eau, du pétrole, du carburant ou de l’azote. Une tête de puits ne pompe que près d’un pressuriseur alimenté.
- **Machines à recettes** : fonderie de minerai, four à alliage, presse universelle, réacteur chimique… choisissez la recette dans l’inspecteur quand la machine n’a pas de lot en cours.
- **Centrales** : biomasse, charbon (avec de l’eau), carburant, géothermie sur geyser, nucléaire (évacuez les déchets) et fusion. Elles s’ouvrent avec les licences Métallurgie, Chimie et fluides, Nucléaire et Fabrication de pointe (recherches équivalentes en Classique).
- **Statistiques** : la barre du haut montre les revenus et dépenses du mois, la production par minute et l’énergie.
- **Quais Mk2 et Mk3** : avec l’Automatisation puis la Robotique, un quai de réception gagne une sortie et double sa place à chaque niveau ; un quai d’expédition gagne une entrée et rassemble deux fois plus d’unités pour une route.
- **Personnel** : embaucher des opérateurs et les affecter aux machines de PC pour accélérer les lots.
- **Pièces** : murs, portes et mobilier créent des salles de repos, des bureaux ou des salles blanches aux effets utiles. Des **plantes vertes** dans un bureau ou une salle de repos remontent le moral à chaque paie.
- **Terrain** : cliquer une parcelle « À vendre » voisine pour l’acheter et agrandir l’atelier.

## Autres modes

- **Classique** : un atelier d’assemblage de PC avec 25 000 €, des jalons à livrer à la Direction et des contrats.
- **Bac à sable** : tout est débloqué dès le départ.

## Commandes utiles

| Action | Commande |
|---|---|
| Déplacer la caméra | ZQSD / WASD, flèches, ou glisser au clic droit |
| Zoomer | Molette |
| Vue de dessus / isométrique | V, ou le bouton grille au-dessus de la carte |
| Tourner la vue d’un quart de tour | Flèches circulaires au-dessus de la carte |
| Calques Énergie / Production | Boutons en bas à droite de la carte |
| Aller vers une zone | Clic sur la mini-carte, en bas à gauche |
| Tourner un équipement | R |
| Pause | P |
| Annuler un outil | Échap |
| Démolir (un clic, ou glisser pour une zone) | X |
| Déplacer un équipement (clic pour prendre, clic pour poser) | M |
| Inspecter | I |
| Construire à l’étage / au sol | E |
| Raccourcis des outils | 1 à 9 puis 0, dans l’ordre de la barre |
