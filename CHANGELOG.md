# Changelog

## Refonte tycoon (branche `refonte/tycoon-pc`, non publiée)

- Nouveau point de départ : un tycoon de marque informatique. Concevoir un PC pour la bureautique ou le gaming, fixer son prix et sa série, le lancer, lire le rapport de ventes et réviser le modèle.
- Logique séparée dans `packages/tycoon` (coûts, demande, ventes jour par jour, rapport chiffré), déterministe et testée ; sauvegarde locale v1 enregistrée chaque jour de vente et vérifiée par rejeu.
- Interface en six langues ; le jeu d’usine n’est plus affiché dans cette branche (son code reste dans le dépôt). Détails et équilibrage : [docs/TYCOON.md](docs/TYCOON.md).

## 0.32.1 — Nouvelle interface claire, infobulles, calques, mini-carte et menu en 3D

- **Thème clair et coloré** : panneaux blancs aux coins arrondis et ombres douces, onglets de construction colorés par catégorie (logistique bleu, production orange, fluides turquoise, énergie jaune, aménagement violet), boutons de panneaux en pastilles, ciel et sol clairs dans la vue 3D.
- **Barre de construction en bas** sur une seule rangée qui défile, chaque carte marquée de la couleur de sa catégorie : la carte gagne de la hauteur.
- **Infobulle** au survol d’un bâtiment avec l’outil Inspecter : nom, niveau, état, débit nominal par minute, stock et consommation électrique.
- **Calques de données** (en bas à droite de la carte) : **Énergie** colore chaque bâtiment selon son alimentation (vert, ambre, rouge, sources en bleu) ; **Production** selon l’état de chaque machine (en marche, en attente, bloquée). Une légende les accompagne.
- **Mini-carte** (en bas à gauche) : le terrain, les bâtiments par catégorie et la zone affichée ; un clic y centre la vue.
- **Menu principal** : une petite usine en 3D tourne lentement en fond ; sans WebGL, l’illustration d’origine reste. Sur un rendu logiciel ou si l’animation réduite est demandée, la scène reste immobile.
- Les vues Ville et Monde passeront en 3D dans la prochaine version.

## 0.32.0 — Vue 3D en temps réel

- **L’atelier passe en 3D** : vue **isométrique** par défaut, que l’on **tourne par quarts de tour** (boutons au-dessus de la carte), ou **vue de dessus** (bouton ou touche **V**) à la même échelle que l’ancienne carte. Le choix de vue est mémorisé dans le navigateur.
- Chaque bâtiment est un bloc 3D à sa taille, de hauteur propre (centrales et fabs plus hautes, tapis à plat), avec son dessin sur le toit ; les tapis roulent, les objets circulent dessus, les convoyeurs de l’étage reposent sur des piliers. Ports, voyants d’état, tuyaux, câbles, gisements, sols, salles, parcelles à vendre et aperçus de construction sont tous dans la scène.
- Décor en 3D : route, trottoir, réverbères, champs, arbres et buissons qui changent avec les saisons, murs extérieurs de l’usine ; ombres portées quand la carte graphique le permet.
- Les commandes restent les mêmes : clic pour construire ou inspecter, glisser pour tracer, clic droit pour déplacer la vue, ZQSD/WASD, molette pour zoomer sous le pointeur, Recentrer.
- Sans WebGL, la carte l’indique au lieu de rester vide. Le jeu de bureau sait afficher la 3D même sans carte graphique (rendu logiciel, plus lent).
- Phaser est retiré au profit de Three.js 0.187.0. La refonte des menus et panneaux suivra dans une prochaine version.

## 0.31.0 — Contrats et missions, fluides et tuyaux, machines à recettes, centrales électriques

- **Contrats** (bouton « Contrats ») : chaque mois, trois offres de clients (quantité, prime de 110 à 150 % de la valeur, délai de 1 à 3 mois). Acceptez-en jusqu’à trois, puis réservez un quai d’expédition de l’atelier à un contrat dans l’inspecteur : il ne prend que l’objet du contrat, jusqu’à la quantité due. La dernière unité paie la prime ; après l’échéance, la moitié seulement. Abandonner coûte 20 % de la prime. Les offres ne portent que sur des objets que l’entreprise fabrique et **ne peut pas acheter** (pas d’achat-revente).
- **Missions** : une chaîne de commandes fixes (8 en carrière, des composants aux PC professionnels ; 5 en Classique et bac à sable, des PC), payées à la livraison complète, puis la suivante commence. Un quai réservé à « Mission en cours » les remplit.
- **Fluides et tuyaux** : eau, pétrole brut, carburant et azote ne voyagent pas sur les convoyeurs mais par **tuyau** (10 € la tuile, onglet Fluides). Un bâtiment posé sur un tuyau est raccordé à son réseau ; chaque réseau déplace jusqu’à 10 unités de chaque fluide par seconde, des pompes vers les machines, ou vers les **réservoirs** (400 unités) qui servent ensuite les machines.
- **Extraction** : pompe à eau (sources, 5 000 €), pompe à pétrole (9 000 €), tête de puits (4 000 €) sur les puits de gaz, qui ne pompe que si un **pressuriseur** alimenté (15 000 €) se trouve à 16 tuiles au plus. Nouveaux gisements : charbon, sources, pétrole, champ et puits de gaz, geyser, répartis entre les terrains de Valmont.
- **Machines à recettes** (une recette au choix par machine, dans l’inspecteur, quand aucun lot n’est en cours) : fonderie de minerai (lingots de cuivre et de fer, silicium brut), four à alliage (acier), presse universelle (fil et feuille de cuivre, tôle d’acier, boîtier plastique), poste d’assemblage (boîtier, alimentation), réacteur chimique (granulés plastiques, carburant, wafers), mélangeur (pâte à braser), conditionneuse (remplit et vide des bidons d’eau et de carburant), ligne de fabrication (module serveur, cœur de fusion), implanteur ionique (wafer dopé), fab quantique (puce quantique) et recycleur (cuivre tiré de PC rebutés, barres de combustible tirées de déchets nucléaires).
- **Centrales** : chaudière à biomasse (30 kW, granulés de bois), centrale à charbon (75 kW, charbon et eau), centrale à carburant (150 kW), centrale géothermique sur geyser (100 à 300 kW selon la pureté, ±30 % sur une minute), centrale nucléaire (1 000 kW, barres de combustible et eau, rejette des déchets à évacuer) et réacteur à fusion (500 kW et +10 % sur tout son réseau). Elles demandent l’électricité activée et brûlent tant qu’elles ont leurs combustibles.
- **Déblocage** : en carrière, quatre licences — Métallurgie (50 000 €), Chimie et fluides (80 000 €), Nucléaire (200 000 €) et Fabrication de pointe (250 000 €, avec Semi-conducteurs) ; en Classique, quatre recherches de la même chaîne ; en bac à sable, tout est ouvert.
- Nouvelle catégorie **Fluides** dans la barre de construction ; dessins originaux pour les 22 bâtiments et 24 objets ; traductions dans les six langues.
- La sauvegarde v31 enregistre contrats, missions, tuyaux, combustion des centrales, recette choisie et quai réservé. Une sauvegarde v30 reçoit le tableau d’offres de son mois, comme une nouvelle partie.

## 0.30.0 — Quai de réception Mk4 et Mk5

- **Mk4 et Mk5** pour le quai de réception : Mk4 (8 400 €) ajoute une sortie au bout droit et garde 8 fois la place d’origine (800 unités) ; Mk5 (16 800 €) ajoute une sortie au bout gauche et garde 16 fois la place (1 600 unités). En carrière, Mk4 demande les licences Robotique et Expansion internationale, Mk5 aussi Semi-conducteurs ; en Classique, la recherche « Plateforme logistique » ; en bac à sable, tout est ouvert.
- **Sorties réservées** : chaque sortie d’un quai peut être réservée à un composant ; les autres sorties envoient tout le reste, sans répartiteur.
- **Réassort étendu** : le magasinier suit 4 articles en Mk1, puis un de plus par niveau (8 en Mk5), et garde de 1 à 5 lots de chacun en stock.
- **Déchargement prioritaire** : les livraisons économiques d’un quai Mk2 arrivent 25 % plus vite, 50 % dès Mk3. Les livraisons express restent immédiates.
- Le débit de sortie d’un quai n’a pas d’autre limite que la place sur le convoyeur : chaque sortie envoie une unité dès que le tapis a de la place. Les sorties en plus des Mk4 et Mk5 augmentent donc le débit total.
- La sauvegarde v30 enregistre les niveaux Mk4 et Mk5, les sorties réservées et les lots de réassort.

## 0.29.0 — Tampons, retrait d’objets, répartiteur intelligent et remplacement des convoyeurs

- **Tampons plus grands** : chaque entrée d’une machine garde 4 lots de son ingrédient en Mk1, 6 en Mk2 et 8 en Mk3 (2 auparavant) ; chaque sortie, y compris celle des rebuts, garde autant d’unités finies.
- **Retirer des objets d’une machine** (inspecteur, « Retirer de la machine ») : choisir l’ingrédient et la quantité, puis **Récupérer** (vers le premier quai de réception, stockage ou entrepôt du site qui a la place) ou **Revendre** (80 % du prix de la boutique, pour les objets achetés seulement).
- **Répartiteur intelligent** (500 €) : une règle par sortie — objets choisis (jusqu’à 4), tout, tout le reste (objets qu’aucune sortie ne liste), trop-plein (seulement quand les autres sorties ne peuvent pas les prendre) ou rien. Débloqué par la recherche « Routage intelligent » en Classique, inclus dans la licence Automatisation en carrière, disponible en bac à sable.
- **Poser sur un convoyeur** : un répartiteur, un fusionneur, un stockage ou une machine posé sur des convoyeurs au sol les remplace (remboursés à moitié comme une démolition, objets dessus perdus). L’aperçu indique combien de convoyeurs seront remplacés.
- La sauvegarde v29 enregistre les règles des répartiteurs intelligents et les objets revendus.

## 0.28.0 — Cadence libre, recettes alternatives, planificateur, liaisons et cartes

- Cette version réunit les travaux de deux agents : elle remplace les cadences fixes de la v0.27.0 par une cadence libre et garde son diagnostic de production, la durée des lots en cours et le compteur d’unités terminées.
- **Cadence réglable** : dans l’inspecteur, un curseur (et des préréglages 50, 75, 100, 125, 150 %) règle la vitesse d’une machine de production, d’une raffinerie ou d’un extracteur de 10 % à 100 %. Chaque **module de cadence** (3 000 €, 3 au plus, repris au même prix) relève le plafond de 50 points, jusqu’à 250 %. Le temps de lot est divisé par la cadence ; la puissance suit la cadence à la puissance 1,5 (35 % de la puissance à 50 %, 395 % à 250 %). La cadence s’applique au lot suivant.
- **Recettes alternatives** : chaque machine de composants et chaque raffinerie a une recette alternative. Celles de la presse et de la graveuse (v0.27.0) restent ouvertes dès le départ ; on débloque les autres en analysant des **prototypes** au laboratoire : chaque analyse propose deux alternatives encore verrouillées, on en garde une. Le prototype se répète, un peu plus cher à chaque fois (cartes électroniques en carrière, PC bureautiques testés en Classique, où seules les raffineries ont des alternatives). En bac à sable, tout est débloqué. Une machine vide passe d’une recette à l’autre dans l’inspecteur.
- **Taux par minute** : l’inspecteur affiche le débit nominal (niveau, cadence, pureté du gisement), la consommation de chaque ingrédient par minute et le **débit réel** mesuré sur la dernière minute.
- **Planificateur** (bouton dans la barre des panneaux) : le calculateur donne, pour un produit et un débit visé, les machines, leur cadence, les achats par minute (rebuts compris) et la puissance, avec recettes alternatives et « fabriquer plutôt qu’acheter » au choix, puis le **diagnostic du site** de la v0.27.0 (machine bloquée et fournisseur en amont, bouton **Voir** qui centre la carte dessus) ; le bilan de l’usine compare production et consommation de chaque objet, nominales et réelles.
- **Répartiteurs et fusionneurs collés à n’importe quel bord** d’un bâtiment qui reçoit des objets (machine, quai, stockage, laboratoire…) : ils l’alimentent directement, même sans port à cet endroit.
- **Deux entrées** pour les machines à plusieurs ingrédients : presse à condensateurs, graveuse, bobineuse, raffineries, fonderie de mémoire et établi d’assemblage ; trois pour la ligne CMS. Chaque ingrédient peut arriver par son propre convoyeur, sans bloquer l’autre.
- **Rampes automatiques** : une ligne tracée à l’étage pose d’elle-même une rampe montante au début et une rampe descendante à la fin quand elles tombent sur un sol libre ; les objets passent ainsi au-dessus des convoyeurs sans pose manuelle.
- **Navigation Monde › Ville › Usine** : un fil de navigation dans les vues Monde et Ville ; dans la ville, cliquer sur votre terrain (ou « Entrer dans l’usine ») ramène à l’usine ; dans le monde, cliquer deux fois sur votre siège ouvre la ville.
- **Cartes redessinées** : continents arrondis, océan en dégradé, parallèles, routes en arc animées, siège et usines signalés par un halo, légende ; la ville a son herbe, sa rivière, son autoroute, ses rues, ses maisons, ses arbres, des gisements en roches et une usine dessinée sur votre terrain.
- Correctifs : une sauvegarde faite pendant un lot ralenti (cadence sous 100 %) est de nouveau acceptée ; un changement sur un site à l’étranger compte bien comme modification de la partie.
- La sauvegarde v28 enregistre la cadence, les modules, la recette choisie, les alternatives débloquées et l’offre de prototype en attente. Les sauvegardes v27 gardent leur réglage : la cadence devient la même cadence libre (avec le module offert au-delà de 100 %) et la variante de la presse ou de la graveuse devient sa recette alternative.

## 0.27.0 — Cadences et planificateur de production

- Réglez chaque machine de production de 50 à 150 % dans l’inspecteur. Sa demande électrique s’ajuste avec la cadence. Le lot en cours garde sa durée et les suivants utilisent le nouveau réglage.
- La presse à condensateurs peut économiser de la céramique. La graveuse peut employer moins de cuivre et davantage de stratifié. Les recettes alternatives gardent le même produit et la même sortie.
- Le planificateur indique le nombre de machines Mk1, la puissance et les entrées par minute pour atteindre une cible. Il compare ces estimations au débit observé sur le site et peut mener à la machine qui manque de pièces, de courant ou de place en sortie.
- Les unités sont comptées lorsqu’elles entrent dans le tampon de sortie. Le format v27 conserve les cadences, les variantes, les durées des lots et les compteurs de chaque site. Les ateliers existants reprennent avec leurs réglages standard.

## 0.26.0 — Terrain, vues et extraction

- **Acheter son terrain d’abord** : comme dans une simulation de vie, une nouvelle partie commence sur la carte de Valmont. Cinq terrains sont à vendre, de 10 000 € à 20 000 €, avec leur taille et leurs atouts : autoroute (livraisons économiques 25 % plus rapides), rivière (électricité du réseau 25 % moins chère), gisements. L’ancien atelier garde le terrain et le capital des versions précédentes. Ce qui reste du budget de départ devient le capital ; en carrière, la ville accorde 20 000 € pour le terrain.
- **Trois vues** : Monde (la carte des régions, en carrière), Ville (votre terrain parmi ceux de Valmont, ses atouts et ses gisements) et Usine (la vue de construction), dans la barre du haut.
- **Extraction** : des gisements de minerai de cuivre, de sable de quartz et de minerai de fer, pauvres (×0,5), normaux (×1) ou riches (×2), selon le terrain. L’**extracteur** (6 000 €) se pose exactement sur un gisement et en tire une unité toutes les 3 s sur un gisement normal ; il s’améliore en Mk2 et Mk3. Trois raffineries transforment deux minerais en une matière première : **fonderie de cuivre** (feuille de cuivre), **four à céramique** (poudre céramique), **four à ferrite** (noyau de ferrite).
- Les mécaniques s’inspirent des jeux d’automatisation ; noms, recettes et chiffres sont propres à Silicon Empire.
- La sauvegarde v26 enregistre le terrain et le minerai des extracteurs. Les parties existantes restent sur l’ancien atelier.

## 0.25.0 — Énergie avancée

- **Panneaux solaires** (12 000 €, 2 × 2, 40 kW de crête) : un jour de jeu dure 10 secondes ; le soleil brille au milieu de la journée, culmine à midi, et les panneaux donnent environ quatre fois plus en juin qu’en décembre. Sur une année, ils rendent en moyenne 11 % de leur crête. Gratuits à l’usage.
- **Batteries** (10 000 €, 1 × 2, 400 kWh, 80 kW) : elles stockent le surplus d’un réseau et le rendent quand les sources ne suffisent plus (nuit, pic, coupure). **Onduleurs** (3 000 €, 60 kWh, 60 kW) : ils se rechargent de la même façon mais ne se déchargent que pendant une coupure du réseau, pour que les machines ne s’arrêtent pas.
- **Disjoncteur** : un réseau qui demande plus de 120 % de ce qu’il peut fournir (sources et batteries) pendant trois secondes fait sauter le disjoncteur ; tout le terrain reste sans courant dix secondes. En dessous, les machines ralentissent comme avant. Les ateliers existants très surchargés peuvent désormais disjoncter.
- **Panneau Énergie** (bouton dans la barre des panneaux) : chaque réseau avec sa consommation, ses sources, la part solaire, la charge des batteries et le taux de couverture, un graphique de la dernière minute et un bouton pour sélectionner une de ses machines. L’inspecteur montre la production actuelle d’un panneau et la charge d’une batterie.
- Le raccordement au réseau ne facture que ce que les sources gratuites (groupe, soleil, batteries) ne couvrent pas.
- La sauvegarde v25 enregistre la charge des batteries et l’état du disjoncteur de chaque terrain.

## 0.24.0 — Routeurs collés, améliorations et statistiques

- **Répartiteurs et fusionneurs collés aux machines** : le port de sortie d’une machine, d’un quai ou d’un stockage alimente directement un répartiteur (par l’arrière) ou un fusionneur (par l’arrière ou un côté) posé contre lui, sans convoyeur. L’inspecteur du routeur indique l’entrée raccordée.
- **Nouvelles améliorations Mk2 / Mk3** (bouton dans l’inspecteur, moitié du prix puis le prix du bâtiment) :
  - casier de stockage et entrepôt : place ×2 puis ×4, comme les quais ;
  - répartiteur : 2 puis 3 filtres (un par sortie), chacun pour un composant différent ;
  - fusionneur : une entrée prioritaire, servie dès qu’elle a une unité ;
  - laboratoire : analyse 1,5 puis 2 fois plus rapide ;
  - Direction (5 000 € puis 10 000 €) : récompenses de jalon +10 % puis +20 % ; en carrière, prix du grossiste +2 % puis +4 %.
  Elles ne changent ni la consommation ni l’usure. Disponibles avec l’Automatisation et la Robotique en carrière, avec la recherche du grand quai puis l’automatisation avancée en Classique.
- **Statistiques** dans la barre du haut : revenus, dépenses et résultat sur le dernier mois de jeu (depuis l’ouverture de la partie au plus), unités produites par minute, énergie consommée et disponible, et en carrière la réputation et la part de marché globale.
- La carte garde une hauteur minimale de 300 px au lieu de 350 px, pour que les boutons des panneaux ne passent plus sous la carte sur un écran de 720 px de haut.
- La sauvegarde v24 enregistre la liste des filtres, la priorité des fusionneurs et le bonus de la Direction ; le filtre unique des sauvegardes v23 devient le premier de la liste.

## 0.23.0 — Marketing, réputation et événements (carrière)

- **Campagnes** : dans le panneau Concurrence, choisir un marché et une portée. Locale, nationale ou internationale, la campagne coûte 5 %, 12 % ou 25 % d’un mois du marché au prix de référence (par exemple 2 100 € pour une campagne locale sur les bobines de condensateurs) et augmente la demande de 10 %, 20 % ou 35 % pendant 3 mois, ce qui relève l’indice de prix. Une campagne à la fois par marché.
- **Réputation** (0 à 100, départ à 50) : +4 pour un contrat livré dans le mois, −6 pour un contrat dont l’échéance passe, +1 par mois de ventes, −1 par PC rejeté au contrôle (5 au plus par mois). Elle module tous les prix de la carrière, de 85 % (réputation 0) à 110 % (réputation 100), en plus de l’indice du marché. Les contrats de carrière ont désormais une échéance d’un mois ; un contrat en retard reste livrable.
- **Événements**, tirés comme les guerres de prix (les mêmes dans chaque partie) :
  - pénurie : une pièce coûte 50 % de plus à la boutique pendant 2 mois ;
  - grève des fournisseurs : les livraisons non express prennent deux fois plus de temps pendant 1 mois ;
  - boom de la demande : +30 % sur un marché pendant 2 mois.
  L’atelier les annonce ; le panneau Concurrence les liste avec leur fin.
- Le tableau des marchés montre la demande du mois, campagnes et booms compris. Le bouton de commande de l’inspecteur affiche maintenant le prix local des sites et les pénuries.
- La sauvegarde v23 enregistre la réputation, les campagnes, les événements et l’échéance des contrats. Les carrières v22 démarrent à 50 de réputation, sans campagne ni événement.

## 0.22.0 — Convoyeurs à l’étage

- **Étage** : le bouton Étage de la barre de construction (touche **E**) fait poser les convoyeurs sur piliers, au niveau supérieur. Ils passent au-dessus des convoyeurs, des tunnels, des répartiteurs, des fusionneurs, des murs et des portes, jamais au-dessus des autres bâtiments ; une machine ne peut pas non plus se construire sous eux. Ils coûtent le double du convoyeur au sol du même niveau (80 €, 240 € ou 600 €) et se tracent, se raccordent, se déplacent et se démolissent comme les autres.
- **Rampes** (150 € chacune, une tuile) : la rampe montante prend les unités d’un tapis au sol et les monte à l’étage ; la rampe descendante reçoit celles d’un convoyeur de l’étage arrivant par l’arrière et les dépose devant elle, au sol. Elles roulent à la vitesse de l’express. Débloquées avec les tunnels (convoyeurs rapides en Classique, licence Automatisation en Carrière).
- **Affichage** : l’étage est toujours visible, au-dessus du sol, avec son ombre et ses piliers ; les unités qu’il porte passent par-dessus. Avec Étage activé, un clic choisit d’abord ce qui est à l’étage ; l’inspecteur indique le niveau d’un convoyeur.
- La sauvegarde v22 enregistre le niveau des convoyeurs. Les sauvegardes v21 sont relues sans changement.

## 0.21.0 — Convoyeurs souples et quais améliorables

- **Raccordement automatique** : une ligne de convoyeurs peut passer sur des convoyeurs existants. Ceux du même niveau tournent pour suivre la ligne, sans frais ; ceux d’un autre niveau sont remplacés sur place (prix du nouveau moins le remboursement de l’ancien). Les unités transportées restent sur le tapis. Partir du dernier convoyeur d’une ligne suffit donc à la prolonger ou à la faire tourner. Les murs et les machines bloquent toujours le tracé.
- **Tunnels** : une entrée et une sortie de tunnel (250 € chacune, logistique) font passer les unités sous tout ce qui se trouve entre elles, jusqu’à 4 tuiles, à la vitesse de l’express. L’entrée se relie à la première sortie orientée dans le même sens ; une autre entrée dans le même sens arrête la recherche. Une sortie ne reçoit rien de l’extérieur. Débloqués avec les convoyeurs rapides (Classique) ou la licence Automatisation (Carrière) ; une croix rouge signale une entrée sans sortie à portée.
- **Quais Mk2 et Mk3** : le quai de réception (2 100 € puis 4 200 €) gagne une sortie de plus à chaque niveau et deux puis quatre fois sa place (100, 200, 400 unités, recherche du grand quai comprise). Le quai d’expédition (800 € puis 1 600 €) gagne une entrée de plus et rassemble deux puis quatre fois plus d’unités pour une route (40, 80, 160). L’inspecteur montre le niveau et le bouton d’amélioration. Disponibles avec l’Automatisation et la Robotique en carrière, avec la recherche du grand quai puis l’automatisation avancée en Classique.
- Pas de changement de format de sauvegarde (v21). Une sauvegarde qui contient des tunnels ou des quais améliorés ne s’ouvre pas dans une version antérieure.
- Prochaine version : convoyeurs sur un étage au-dessus, avec rampes.

## 0.20.0 — Édition de l’usine

- **Démolition en zone** : avec l’outil Démolir, maintenir le clic gauche et glisser trace un rectangle. Tous les équipements qu’il touche sont démolis en une seule confirmation, qui indique leur nombre, le remboursement total et les unités perdues. Un clic simple démolit toujours un seul équipement. La démolition est refusée en bloc si l’un d’eux ne peut pas l’être (quai qui attend une livraison).
- **Outil Déplacer** (touche **M**) : un clic prend un équipement, **R** le fait pivoter, un second clic le pose. Le déplacement est gratuit et garde le stock, le niveau, les réglages, l’opérateur et la route. Il est refusé pendant un lot en cours, pour un quai qui attend une livraison, ou si la destination est occupée ou hors du terrain. **Échap** repose l’outil sans rien changer.
- **Nouveaux convoyeurs** : rails en acier biseauté et boulonné, bande en caoutchouc à lattes, flèches imprimées. Les tapis défilent à leur vitesse réelle (deux fois plus vite pour le rapide, quatre fois pour l’express) et s’arrêtent en pause ; les virages ont des lattes rayonnantes.
- Correction : la fenêtre de démolition ne s’ouvrait pas sur un site à l’étranger (elle cherchait l’équipement dans l’atelier) ; elle utilise maintenant le terrain affiché.
- Prochaine version : convoyeurs plus souples (raccordement automatique, ponts et tunnels, tapis surélevés) et quais améliorables (plus de ports et de capacité).

## 0.19.0 — Usines constructibles (deuxième volet)

- **Routes entre sites** : dans l’inspecteur, un quai d’expédition peut être relié à un quai de réception d’un autre site (atelier ou usine à l’étranger), par bateau ou par avion. Il rassemble alors jusqu’à 40 unités et les envoie une fois par jour, fret payé au départ.
  - Délai : la plus longue des deux étapes jusqu’à l’atelier (par exemple 34 jours en bateau ou 3 jours en avion entre l’atelier et la Chine). Fret : poids × tarif de la région la plus chère (par exemple 0,30 € ou 3,50 € par kilo pour la Chine).
  - À l’arrivée, la marchandise entre au quai de réception ; un quai plein la fait attendre, un quai démoli la fait perdre.
  - Le panneau Monde liste les transferts en cours et le fret payé.
- **Salaires régionaux** : un employé affecté à une machine d’un site est payé au taux de salaire de la région (20 % en Chine) ; les employés de l’atelier, de bureau ou sans poste restent au tarif d’origine.
- **Électricité régionale** : la facture de chaque site suit le prix industriel de sa région (55 % en Amérique du Nord et en Inde, 67 % en Chine…).
- **Personnel sur les sites** : on affecte un opérateur ou un magasinier à une machine d’un site depuis l’inspecteur du site ou le panneau Personnel, qui indique le site de chaque poste. Les techniciens réparent toutes les machines de l’entreprise.
- La sauvegarde v21 enregistre les routes des quais et les transferts en cours.

## 0.18.0 — Usines constructibles (premier volet)

- Chaque **usine achetée à l’étranger** a désormais son propre **terrain** : 4 parcelles de départ sur une carte de 128 × 128 tuiles, avec parcelles à acheter, sols, câbles et paysage, comme l’atelier.
- **Sélecteur de site** dans l’en-tête ; le bouton « Construire sur ce site » du panneau Monde y mène aussi. La carte, l’inspecteur, la barre de construction et la boutique travaillent sur le site affiché ; le titre de la carte indique le site.
- On y construit tout ce que la carrière débloque, sauf la Direction et le laboratoire, qui restent à l’atelier. Capital, licences, personnel, électricité (une seule facture) et calendriers restent communs à l’entreprise ; les identifiants des machines et des unités sont uniques sur tous les sites.
- **Prix locaux** : la boutique applique le prix des matériaux de la région (par exemple 85 % en Chine). Le quai d’expédition d’un site vend au **grossiste local** au prix de référence de la région (par exemple 65 % en Chine), sans peser sur les marchés et les rivaux de l’atelier.
- La production gérée depuis le panneau Monde continue en parallèle.
- La sauvegarde v20 enregistre les terrains des sites. Les usines déjà achetées reçoivent un terrain vide.
- Prochain volet : transfert de marchandises entre un site et l’atelier par bateau ou avion, salaires et électricité régionaux.

## 0.17.0 — Puces maison

- Licence de carrière **Semi-conducteurs** (150 000 €, après l’assemblage de cartes CMS) : wafers de silicium (40 €) et substrats de puce (15 €) à la boutique, et trois fonderies dans l’onglet Production.
  - **Fonderie de mémoire** (15 000 €, 35 kW) : 1 wafer + 1 substrat → 1 puce mémoire en 15 s.
  - **Fonderie de processeurs** (22 000 €, 50 kW) : 2 wafers + 1 substrat → 1 processeur en 30 s.
  - **Fonderie de puces graphiques** (25 000 €, 55 kW) : 2 wafers + 2 substrats → 1 puce graphique en 30 s.
  - Mk2 et Mk3 comme les autres machines de production.
- Les puces se vendent au grossiste (60 €, 160 € et 210 €), sur trois **nouveaux marchés** avec rivaux : Helion et Xinhe sur la mémoire, Norrland sur les processeurs, Kaori sur les puces graphiques. Elles s’achètent aussi à la boutique, plus cher.
- **Puces maison dans les PC** : avec les licences Semi-conducteurs et Ordinateurs, le panneau Technologies remplace le processeur, la carte graphique ou la mémoire achetés par les puces de l’entreprise dans tout ce qu’assemblent les établis, quelle que soit l’époque. L’établi doit être vide des pièces remplacées. Les contrats signés ensuite gardent cette nomenclature.
- La sauvegarde v19 enregistre les puces maison, les marchés de puces et la nomenclature des contrats. Les carrières précédentes ouvrent les marchés de puces au prix de référence.

## 0.16.0 — Concurrents

- **Marchés** de la carrière : bobines de condensateurs, circuits imprimés nus, transformateurs, cartes électroniques, et les PC bureautiques, gaming et professionnels des contrats. Chaque marché a une demande mensuelle.
- Cinq **rivaux fictifs** entrent selon l’année : Helion Microdevices et Vortek Systems (1975), Norrland Data (1983), Kaori Denki (1986), Xinhe Electronics (1990). Chacun fournit une partie de la demande de ses marchés.
- **Indice de prix** par marché, de 60 % à 130 % du prix de référence. Chaque mois, il se rapproche à moitié du niveau que permet l’offre totale (rivaux et ventes de l’entreprise) : il baisse quand le marché déborde, il monte quand il manque de produits. Les rivaux augmentent leur offre de 10 % quand l’indice atteint 105 % et la réduisent sous 90 %.
- **Guerres de prix** : certains mois, un rival inonde un de ses marchés (+30 % de la demande) ; l’atelier affiche l’annonce. Les événements sont les mêmes dans chaque partie.
- L’indice s’applique aux ventes au grossiste, aux nouveaux contrats de PC et aux marchandises des usines vendues au grossiste de l’atelier ; les ventes de l’entreprise comptent dans l’offre du mois. Les marchés locaux à l’étranger gardent le prix de référence.
- Panneau **Concurrence** : demande, offre des rivaux, part de l’entreprise le mois dernier et indice de chaque marché ; rivaux et leurs volumes ; actualités. Le panneau Ventes affiche l’indice des prix du grossiste.
- La sauvegarde v18 enregistre marchés, rivaux et actualités. Les carrières précédentes rencontrent les rivaux de leur année, aux prix de référence.

## 0.15.0 — Carte du monde

- Nouvelle licence de carrière **Expansion internationale** (100 000 €, après l’assemblage de cartes CMS) et panneau **Monde** : carte stylisée des 8 régions, liste des régions, fiche de chaque région, routes des usines vers l’atelier et expéditions en cours.
- **Une usine par région** hors Europe de l’Ouest, où se trouve l’atelier : Europe de l’Est, Amérique du Nord, Mexique, Brésil, Inde, Chine, Japon et Corée. Les régions ouvrent avec l’histoire : Chine en 1980 (zone économique spéciale de Shenzhen), Europe de l’Est en 1990, Inde en 1991 (libéralisation) ; les autres sont ouvertes dès 1975.
- Chaque région a ses **coûts** (salaires, matériaux, prix de l’usine), son **marché local** et ses **délais** : bateau (camion depuis l’Europe de l’Est) de 3 à 36 jours, avion de 1 à 3 jours. Un jour de calendrier dure 10 secondes simulées (un mois de 30 jours = 5 minutes).
- Une usine fabrique chaque mois un produit au choix : bobines de condensateurs, circuits imprimés nus, transformateurs, cartes électroniques ou, avec la licence Ordinateurs, PC bureautiques emballés aux pièces de l’époque équipée. Le mois est payé en entier (frais fixes, matériaux, main-d’œuvre, fret) ou l’usine reste à l’arrêt.
- Trois **débouchés** : le marché local, le grossiste de l’atelier à l’arrivée, ou un quai de réception de l’atelier pour alimenter les chaînes. Un quai trop plein fait attendre l’expédition ; un quai démoli renvoie la marchandise au grossiste.
- La sauvegarde v17 enregistre les usines, les expéditions et les comptes à l’étranger. Les carrières précédentes commencent sans usine à l’étranger.

## 0.14.0 — Décor et paysage

- **Paysage** autour de l’usine : un trottoir, une route à deux voies avec lampadaires et bancs, puis des champs plantés d’arbres, de sapins, de buissons, de rochers et de fleurs. Le décor est le même dans chaque partie (placement pseudo-aléatoire fixe).
- Les **parcelles pas encore achetées** deviennent des champs, sous un voile plus léger ; une parcelle achetée redevient un sol d’usine. Un **mur extérieur à fenêtres** borde l’usine du côté des parcelles voisines.
- **Saisons** : l’herbe et les arbres suivent le mois du calendrier (neige et arbres nus de décembre à février, fleurs au printemps, vert l’été, feuilles rousses à l’automne). En carrière, le mois vient du calendrier de l’époque ; ailleurs, la partie commence en janvier.
- **Plante verte** (80 €, onglet Aménagement) : chaque plante dans un bureau ou une salle de repos ajoute 1 point de moral à chaque paie, 4 au plus. Le panneau Personnel affiche ce bonus.
- Correctif : le **poste informatique** de la v0.12.0 n’apparaissait dans aucun onglet de construction et ne pouvait pas être posé. Il est maintenant dans l’onglet Aménagement.
- La caméra peut aller jusqu’à 8 tuiles au-delà du terrain pour montrer le paysage.

## 0.13.0 — Époques

- **Année de départ** de la carrière, choisie au menu : 1975, 1985, 1995, 2005 ou 2017. Le **calendrier** avance d’un mois toutes les 5 minutes simulées (une période de paie) ; la date s’affiche dans l’en-tête. Les modes Classique et Bac à sable restent à l’époque moderne.
- Six **époques** de matériel, aux noms de fabricants fictifs, inspirées de l’histoire réelle du PC :
  - 1975, micro-ordinateurs 8 bits : processeur 8 bits 2 MHz, mémoire 4 Ko, lecteur de disquettes 8 pouces, carte mère bus S-100, alimentation linéaire, boîtier de bureau ;
  - 1983, PC 16 bits : processeur 4,77 MHz, mémoire 640 Ko, disque dur 10 Mo, carte mère ISA 8 bits ;
  - 1986, PC 32 bits : processeur 16 MHz, mémoire 1 Mo, disque dur 40 Mo, carte mère ISA 16 bits, alimentation AT 200 W, boîtier tour ;
  - 1997, multimédia et 3D : processeur 233 MHz, barrette 32 Mo, disque dur 4 Go, carte mère AGP, accélérateur 3D 4 Mo ;
  - 2005, 64 bits double cœur : barrette 1 Go, disque dur 250 Go, carte mère PCI Express, carte graphique 256 Mo ;
  - 2017, ère moderne : le catalogue existant.
- 26 nouvelles pièces dans la boutique, avec leurs icônes pixel art. Les pièces d’une époque restent en vente ensuite. La boutique affiche l’année de mise en vente et trie les pièces d’une même catégorie par année. Les pièces historiques n’apparaissent qu’en carrière.
- L’établi d’assemblage prend les pièces de l’**époque équipée**. Les modèles suivent l’époque : bureautique dès 1975, gaming dès 1997, professionnel (deux barrettes et deux disques) dès 2005. Les bancs de test et les emballeuses ne changent pas.
- Panneau **Époques** : date, époque équipée, pièces et modèles de chaque époque, délai avant les suivantes. Sans licence Ordinateurs, l’entreprise suit gratuitement chaque nouvelle époque. Ensuite, **rééquiper les chaînes** coûte une licence par époque franchie (20 000 € à 60 000 €), et l’établi ne doit plus garder de pièces de l’ancienne époque.
- **Obsolescence** : tant que les chaînes ont une ou plusieurs époques de retard, les nouveaux contrats paient 15 % de moins par époque (au plus −60 %). Un message annonce chaque nouvelle époque mise en vente.
- Le panneau Ventes affiche le prix réel des contrats (commerciaux et obsolescence compris). Son calcul de l’investissement net retire aussi les factures d’électricité et le rééquipement.
- La sauvegarde v16 enregistre l’année de départ, l’époque en vente, l’époque équipée et le rééquipement payé. Les carrières précédentes passent en 2017 à l’époque moderne : elles gagnent les modèles gaming et professionnel avec la licence Ordinateurs.

## 0.12.0 — Rôles des employés et menu Entreprise

- Chaque candidat a un **rôle**. Le premier candidat de chaque vivier est toujours un opérateur ; le salaire dépend du rôle (de 90 % à 150 % de celui d’un opérateur de même niveau) et est arrondi à l’euro.
  - **Opérateur** : tient une machine de production (comme avant).
  - **Technicien de maintenance** : retire toutes les 30 secondes 2 points d’usure par niveau de compétence à la machine la plus usée.
  - **Magasinier** : affecté à un quai de réception, il commande un lot en livraison immédiate dès qu’un article de sa liste de **réassort** (4 au plus, réglée dans l’inspecteur du quai) tombe sous 10 unités.
  - **Chercheur R&D** : chaque chercheur ajoute un tick d’analyse au laboratoire (3 au plus, soit des analyses jusqu’à 4 fois plus rapides).
  - **Développeur** : −10 % sur la durée des tests par développeur (3 au plus).
  - **Concepteur** : −10 % sur le prix des améliorations Mk2 et Mk3 par concepteur (3 au plus).
  - **Manager** : +5 de moral à chaque paie versée par manager (2 au plus).
  - **Commercial** : +5 % sur les prix des nouvelles commandes clients et du grossiste par commercial (4 au plus).
- Les rôles de bureau (chercheur, développeur, concepteur, manager, commercial) n’agissent qu’avec un **poste informatique** (1 500 €) placé dans un bureau, à raison d’un poste par personne, dans l’ordre d’embauche.
- Les rôles s’ouvrent avec la progression : magasinier à l’Entrepôt (Classique) ou à l’assemblage CMS (Carrière), chercheur avec le laboratoire, développeur au Contrôle qualité ou à l’assemblage d’ordinateurs, concepteur et commercial au Conditionnement ou à l’Automatisation (le commercial est ouvert dès le début en carrière).
- **Menu Entreprise** : couleur et emblème de l’entreprise (affichés dans l’en-tête), effectifs et effet de chaque rôle, postes informatiques disponibles.
- La sauvegarde v15 enregistre les rôles, les listes de réassort et l’identité. Les employés des versions précédentes deviennent des opérateurs ; les candidats gardent leurs noms et niveaux et reçoivent un rôle.

## 0.11.0 — Électricité, usure, Mk3 et interface triée

- **Électricité** dans les nouveaux ateliers. Les machines de production et le laboratoire consomment de 6 à 30 kW, davantage en Mk2 et Mk3. Elles prennent le courant sur le réseau de **câbles** qu’elles touchent : sur leur emprise ou juste à côté. Le câble coûte 5 € la tuile, se trace au glisser et passe sous les bâtiments et les convoyeurs ; l’outil « Retirer un câble » l’enlève.
- Sources d’énergie : **raccordement au réseau** (5 000 €, 150 kW, facturé 12 € par kW consommé et par mois) et **groupe électrogène** (8 000 €, 60 kW, 400 € de carburant par mois). Sans câble, une machine ne démarre pas ; quand la demande dépasse l’offre, les lots ralentissent dans la même proportion. Une facture impayée coupe le réseau jusqu’au paiement suivant.
- **Usure** : chaque lot use la machine (2 points en Mk1 et Mk2, 1 en Mk3). À 140 points, les lots prennent 25 % de temps en plus. À 200, la machine tombe en panne. La réparation coûte 10 % de ce que la machine a coûté.
- **Mk3** : trois fois plus rapide que Mk1, deux fois moins d’usure, double consommation. Mk2 et Mk3 s’étendent aux machines de la carrière. Classique : recherche « Automatisation avancée ». Carrière : licences « Automatisation » (Mk2, 30 000 €) puis « Robotique » (Mk3, 60 000 €).
- **Construction triée** par onglets : Tout, Logistique, Production, Énergie, Aménagement. Les outils suivent cet ordre.
- **Boutique** : barre de recherche, sans tenir compte des accents ni des majuscules, et tri par catégorie, nom ou prix.
- Le tutoriel de carrière ajoute l’étape du raccordement électrique. L’inspecteur affiche consommation, équilibre du réseau, usure et facture estimée.
- La sauvegarde v14 enregistre câbles, usure, factures et niveaux Mk3. Les ateliers précédents continuent sans électricité ni usure.

## 0.10.0 — Mode Carrière et tutoriel

- Nouveau mode **Carrière**, choisi par défaut : l’entreprise démarre avec 0 €. Les modes **Classique** (l’ancienne progression) et **Bac à sable** restent proposés dans le menu.
- Choix d’une **spécialité** de départ, gratuite : composants passifs (presse à condensateurs), circuits imprimés (graveuse) ou énergie (bobineuse). Quatre matières premières arrivent à la boutique : poudre céramique, feuille de cuivre, stratifié verre-époxy et noyau de ferrite.
- **Banque** : trois prêts (20 000 € à 4 % sur 24 mois, 50 000 € à 6 % sur 24 mois, 100 000 € à 9 % sur 36 mois). Mensualités prélevées à chaque mois de jeu, remboursement anticipé du capital restant, faillite après trois mensualités impayées d’affilée.
- Le quai d’expédition vend les composants au **grossiste**, à prix fixe : bobine de condensateurs 140 €, circuit imprimé nu 180 €, transformateur 240 €, carte électronique 900 €.
- **Technologies** : licences des autres spécialités (20 000 €), assemblage de cartes CMS (40 000 €, deux spécialités) avec la ligne CMS, puis assemblage d’ordinateurs (80 000 €) qui ouvre les machines et composants de PC.
- **Tutoriel guidé** en neuf étapes, en surimpression sur la carte, avec surbrillance du bouton ou de l’outil concerné ; masquable et relançable. Guide écrit : `docs/HOW_TO_PLAY.md`.
- Un stock relié par convoyeurs à une machine de production envoie l’ingrédient qui lui manque, en tenant compte des unités déjà en route, et n’envoie rien quand la machine n’a besoin d’aucun des articles stockés. Un seul quai peut ainsi nourrir une recette à plusieurs ingrédients sans bloquer le convoyeur.
- La barre de construction tient sur deux lignes qui défilent latéralement : les nouveaux équipements ne réduisent plus la carte.
- La trésorerie du panneau Ventes déduit aussi les salaires, le terrain, les emprunts et les licences de la construction nette.
- La sauvegarde v13 enregistre la carrière. Les ateliers précédents s’ouvrent en mode Classique ou Bac à sable, comme avant.

## 0.9.1 — Parcelles

- Le terrain fait maintenant 128 × 128 tuiles, découpé en 16 parcelles de 32 × 32. Un atelier commence avec les 4 parcelles du nord-ouest, soit le 64 × 64 des versions précédentes.
- Les parcelles non possédées sont voilées. Celles qui touchent le terrain sont encadrées et affichent leur prix. Un clic dessus ouvre la parcelle dans l’inspecteur, avec le bouton d’achat.
- Prix : 10 000 € la première parcelle, puis 5 000 € de plus à chaque achat. En progression, l’achat s’ouvre au jalon Entrepôt ; le bac à sable peut acheter dès le départ.
- Construire ou peindre un sol hors du terrain possédé est refusé avec un message dédié. La caméra se centre sur le terrain possédé.
- Le sol de béton est dessiné par motif répété : le terrain plus grand ne charge pas une texture de 4096 × 4096.
- La sauvegarde v12 enregistre les parcelles. Les ateliers précédents gardent leurs bâtiments aux mêmes coordonnées ; leurs sols sont réindexés.

## 0.9.0 — Murs, sols et pièces

- Nouveaux éléments de construction : mur (20 €, tracé au glisser comme un convoyeur), porte (150 €), canapé (400 €, 2 × 1), machine à café (600 €), bureau de travail (800 €, 2 × 1) et filtre à air (2 500 €).
- Sols peints au glisser, sous les machines : carrelage (10 € la tuile), parquet (15 €) et sol de salle blanche (40 €). Le béton nu retire un revêtement gratuitement.
- Une zone entourée de murs et de portes, qui ne touche pas le bord de la carte et fait de 4 à 400 tuiles, devient une pièce. Son type dépend du mobilier :
  - **salle blanche** : un filtre à air et le sol de salle blanche sur toutes les tuiles. Les bancs de test entièrement à l’intérieur écartent deux fois moins de PC professionnels ;
  - **bureau** : chaque bureau de travail ajoute un candidat aux prochains viviers, trois au plus ;
  - **salle de repos** : un canapé et une machine à café. Chaque canapé assoit 4 employés. Si tout le personnel a une place, une paie versée donne +20 de moral au lieu de +10, et une paie manquée retire 25 au lieu de 40.
- Les pièces sont teintées et nommées sur la carte. L’inspecteur d’un meuble indique sa pièce et son effet ; le panneau Personnel résume les places assises et les candidats en plus.
- En progression, murs, portes, sols, canapé, café et bureau s’ouvrent au Conditionnement, le filtre à air au tournoi de Valmont.
- La sauvegarde v11 enregistre les sols. Les ateliers précédents reprennent sur béton nu.

## 0.8.0 — Personnel

- Le panneau **Personnel** propose cinq candidats fictifs avec un niveau de 1 à 5 et un salaire demandé entre 85 % et 115 % du salaire de leur niveau. Le vivier se renouvelle toutes les 3 minutes simulées ; il est identique dans toutes les parties.
- Un employé s’affecte à un établi, un banc de test ou une emballeuse, depuis le panneau ou l’inspecteur de la machine. Son niveau fixe la durée des lots, de 125 % (niveau 1) à 80 % (niveau 5). Aux niveaux 4 et 5, le contrôle professionnel écarte 1,5 et 2 fois moins de postes.
- Les salaires sont prélevés toutes les 5 minutes simulées. Une paie versée augmente le moral ; une paie impossible le baisse de 40 points, et l’employé part à 0. Le licenciement coûte une demi-mensualité.
- En progression, après le jalon Conditionnement, une machine de production sans opérateur termine son lot puis s’arrête et affiche « Sans opérateur ». À ce jalon, la Direction affecte un opérateur de niveau 2 à chaque machine de production déjà construite. Le bac à sable n’exige jamais d’opérateur.
- La sauvegarde v10 enregistre le personnel, le vivier et le calendrier de paie. Les ateliers v1 à v9 reprennent sans employés ; ceux qui ont passé le Conditionnement en progression reçoivent les opérateurs de base.
- Les boutons des panneaux forment une barre sous les indicateurs de l’en-tête : l’atelier ne déborde plus de l’écran.

## 0.7.0 — Boutique de composants

- Le bouton **Boutique** ouvre le catalogue des composants, filtrable par catégorie, avec le prix unitaire et le prix du lot de 10 chez le fournisseur choisi. Les composants verrouillés indiquent le jalon qui les débloque.
- Le panier regroupe plusieurs composants et plusieurs lots, jusqu’à 20 lots par composant. Il reste rempli quand on ferme la boutique.
- Remise de volume par composant : −5 % dès 5 lots, −10 % dès 10 lots. Elle se cumule avec le tarif de Relais Fret.
- La commande vise un quai de réception choisi. Tout le panier passe ou rien ne passe : capital, place libre au quai et composants débloqués sont vérifiés d’un coup. Les lots de Relais Fret réservent leur place jusqu’à leur arrivée.
- La commande d’un lot depuis l’inspecteur du quai reste disponible. Le format de sauvegarde ne change pas.

## 0.6.1 — Monnaies

- Les montants s’affichent dans la monnaie de la langue : euro en français, espagnol et allemand, dollar ou livre en anglais selon la région du système (euro pour l’Irlande et Malte), yuan en chinois, yen en japonais.
- Le sélecteur **Devise** du menu principal impose une autre monnaie parmi euro, dollar américain, livre sterling, yuan et yen. Ce choix reste sur l’appareil.
- La conversion utilise des taux fixes arrondis depuis les cours de référence de la BCE de novembre 2026 : 1 € = 1,12 $ = 0,83 £ = 7,40 ¥ (CNY) = 178 ¥ (JPY). Le yen s’affiche sans décimales.
- Le moteur compte toujours en centimes d’euro : une sauvegarde reste identique quelle que soit la langue ou la devise.
- Le menu principal passe sur deux lignes sur les écrans étroits.

## 0.6.0 — Laboratoire R&D et machines Mk2

- Le laboratoire R&D (5 000 €, 2 × 2 tuiles) s’ouvre au jalon Contrôle qualité. Il reçoit par convoyeur les pièces du projet choisi dans le panneau **Recherche**.
- Six projets : Assemblage rapide, Tests automatisés, Emballage continu, Quai agrandi, Convoyeurs express et Maîtrise de la qualité. Une fois les pièces reçues, l’analyse dure de 60 à 120 secondes simulées et ne progresse que si un laboratoire est en place.
- Les établis, bancs de test et emballeuses passent en Mk2 sur place depuis l’inspecteur. Une machine Mk2 fabrique deux fois plus vite. L’amélioration coûte 3 000 €, 3 500 € ou 4 000 € et la démolition rembourse la moitié du total payé.
- Le convoyeur express (300 €) avance quatre fois plus vite que le convoyeur de base. Le quai agrandi stocke 200 unités. La maîtrise de la qualité réduit les rebuts professionnels à un poste sur seize.
- En bac à sable, le laboratoire, le convoyeur express et les améliorations Mk2 sont disponibles d’emblée. Les bonus de quai et de qualité passent par la recherche, sans prérequis de jalon.
- La sauvegarde v9 enregistre la recherche et le niveau des machines. Les ateliers v1 à v8 reprennent sans recherche, avec des machines Mk1.

## 0.5.0 — Guide d’atelier, sauvegardes portables et Docker

- Le guide d’atelier suit les étapes de la construction du quai de réception au règlement de la première commande client.
- Export JSON et import sous forme de copie depuis le menu principal. Les fichiers sont vérifiés et les anciens formats sont migrés à la lecture.
- Un conteneur Caddy sert le jeu compilé. Docker Compose permet de le lancer sur un port configurable.

## 0.4.1 — Conception de PC et fournisseurs

- Conception d’un PC avec mémoire, SSD, graphismes et alimentation configurables. La puissance requise inclut une marge de 20 %.
- Les machines de production et les commandes clients utilisent la révision validée. L’historique garde le nom, les pièces et le tarif des modèles vendus.
- Relais Fret facture 15 % de moins et livre après 90 secondes simulées. Circuit Direct livre immédiatement au prix catalogue.
- Les lots en attente réservent leur place au quai. Le format v8 enregistre le modèle et les livraisons réservées.

## 0.4.0 — Expédition et ventes

- Le quai d’expédition, débloqué par le jalon Conditionnement, reçoit les PC emballés pour les commandes clients répétables.
- Une commande immobilise son tarif et est payée en une fois à la dernière livraison. Les livraisons partielles restent dans la sauvegarde.
- Le panneau Ventes affiche les revenus, les subventions, les achats, la construction nette et la marge estimée aux coûts matière de référence.
- Les sauvegardes v1 à v6 reprennent au format v7.

## 0.3.2 — Postes professionnels et contrôle qualité

- Le tournoi de Valmont ouvre le palier 4, la gamme professionnelle, le kit mémoire de 32 Go et le SSD de 2 To.
- Le contrôle professionnel écarte un PC sur huit. Les PC conformes sortent par la flèche orange, les rebuts par la flèche rouge. Chaque sortie possède son propre tampon.
- L’Institut Sorel verse 20 000 € contre 10 PC professionnels conformes et emballés.
- La sauvegarde v6 lit les ateliers des versions précédentes et conserve les contrôles en cours, les rebuts et les modèles choisis.

## 0.3.1 — Contrat de Valmont et gamme gaming

- Le contrat de l’Université de Valmont demande 50 PC bureautiques emballés après les deux jalons initiaux du palier 2. La livraison complète verse 38 000 € et ouvre le palier 3.
- Les trois machines de production peuvent fabriquer la gamme gaming. L’assemblage ajoute une carte graphique par PC. Le tournoi de Valmont récompense la livraison de 20 PC gaming emballés.
- L’emballeuse possède deux entrées pour recevoir les PC testés et les cartons par des convoyeurs distincts.
- Le changement de modèle conserve les stocks compatibles et attend la fin du lot en cours et l’évacuation des produits finis.
- La sauvegarde v5 mémorise le modèle de chaque machine. Les anciens ateliers reprennent leur production bureautique en cours.

## 0.3.0 — Production et progression par paliers

- Progression inspirée des jeux d’automatisation : une **Direction** reçoit par convoyeur les pièces demandées par des **jalons**. Chaque jalon terminé débloque des équipements ou des composants et verse une récompense en capital, toujours supérieure au prix des pièces demandées.
- Palier 0 (Poste de montage, Contrôle qualité, Flux maîtrisés) à terminer dans l’ordre ; il ouvre les paliers 1 (Conditionnement, Entrepôt) et 2 (Convoyeurs rapides, Subvention régionale), dont les jalons se font dans n’importe quel ordre. Les livraisons d’un jalon sont gardées quand l’objectif change.
- Production réelle : l’établi assemble un PC bureautique en 30 s à partir de six composants ; le banc de test le contrôle en 10 s ; la nouvelle emballeuse le conditionne en 8 s avec un carton. Entrées consommées d’un coup au démarrage, produit fini retenu si la sortie est pleine, voyants d’état sur la grille.
- Nouveaux équipements : emballeuse, entrepôt (200 unités), convoyeur rapide (2 tuiles par seconde), Direction. Nouveaux articles : carton d’emballage et PC bureautique assemblé, testé puis emballé.
- Nouvelle partie en progression par défaut, ou en **bac à sable** (tout débloqué). Les ateliers des versions précédentes s’ouvrent en bac à sable.
- Une machine libère d’abord l’article dont elle a le plus en stock : un quai qui contient plusieurs composants les envoie en alternance, ce qui évite de bloquer un assembleur.
- Sauvegarde v4 (production, progression, registre étendu) et migration des versions 1 à 3. Conservation vérifiée : achetés + produits = détenus + rebut + consommés + livrés.
- Interface et nouveaux textes dans les six langues ; panneau de progression, détail de production et objectif de la Direction dans l’inspecteur.

## 0.2.3 — Langues

- Interface disponible en français, anglais, espagnol, allemand, chinois simplifié et japonais : menus, atelier, équipements, composants, messages d’erreur et mises à jour.
- Au premier lancement, le jeu suit la langue du système ou du navigateur, sinon l’anglais. Le sélecteur du menu principal change la langue ; le choix est mémorisé sur l’appareil.
- Montants et dates au format de la langue choisie ; les prix restent en euros.
- Dictionnaires typés sans dépendance : une traduction manquante fait échouer la vérification des types. Les noms affichés ne sont plus stockés dans les données de jeu.
- L’application de bureau transmet des codes d’état de mise à jour, traduits par l’interface.

## 0.2.2 — Mises à jour Linux sans agent polkit

- Paquets `.deb` et `.pacman` : le jeu installe lui-même la mise à jour par `pkexec`, sans shell et sans bloquer l’interface. Il ne lance plus `pacman -Sy`, une synchronisation partielle déconseillée sous Arch.
- Si les droits administrateur ne peuvent pas être obtenus (par exemple sans agent d’authentification polkit, `pkexec` quitte avec le code 127), le jeu explique la cause et propose la commande exacte à copier dans un terminal, ainsi que l’ouverture du dossier de la mise à jour.
- Après une installation réussie, le jeu redémarre sur la nouvelle version.
- Tutoriel : agents polkit par distribution et procédure pour les versions 0.2.0 et 0.2.1 déjà installées.

## 0.2.1 — Répartiteurs, fusionneurs et tracé des convoyeurs

- Répartiteur (150 €) : reçoit par l’arrière et distribue à tour de rôle à gauche, devant et à droite, en sautant les sorties non raccordées ou pleines.
- Filtre du répartiteur : un composant choisi part toujours sur une sortie choisie et attend si elle est bloquée ; les autres composants alternent sur les sorties restantes.
- Fusionneur (150 €) : prend à tour de rôle les unités qui attendent à gauche, à l’arrière et à droite, et les envoie devant.
- Tracé des convoyeurs au glisser : le sens suit le tracé, les virages se font seuls, longueur et coût affichés avant de relâcher. La ligne est construite en une fois ou refusée entière.
- Virages dessinés en coude ; croix rouge au bout d’un convoyeur qui ne mène nulle part ou fait face à un autre, sur la grille et pendant la pose.
- Sauvegarde v3 avec état des répartiteurs et fusionneurs ; migration des sauvegardes v0.1.0 et v0.2.0.
- Tests du moteur (alternance, filtre, équité du fusionneur, lignes, rebut) et parcours Chromium de tri complet.

## 0.2.0 — Logistique et application de bureau

- Horloge de simulation à pas fixe (20 ticks/s), pause, ×1, ×2, ×5, touche **P** et temps simulé affiché.
- Catalogue de sept composants de fabricants fictifs et commande d’un lot de 10 unités au quai de réception, débitée du capital.
- Inventaires du quai (100 unités) et du casier (40 unités), ports d’entrée et de sortie pivotés avec l’équipement et dessinés sur la grille.
- Convoyeur constructible (40 €) : transport orienté, 2 unités par tuile, saturation et blocage propagé en amont, unités animées par interpolation.
- Démolition : composants contenus mis au rebut, annoncés dans le dialogue et comptés dans le registre.
- Sauvegarde v2 avec unités en transit et migration des sauvegardes v0.1.0. Contrôle de cohérence, dont la conservation des composants. Atelier repris en pause.
- Tests du moteur (ports, achats, transport, saturation, rebut, déterminisme, horloge), du format v2 et un parcours Chromium complet avec rechargement.
- Application de bureau Electron : installeur Windows (NSIS), paquets Debian (.deb) et Arch (pacman), AppImage. Le jeu est servi depuis une origine fixe pour conserver les sauvegardes entre lancements et mises à jour.
- Mises à jour dans le menu principal : vérification au lancement, téléchargement puis installation au redémarrage, sur demande du joueur.
- Numéro de version affiché dans le menu, tiré de `package.json`.
- Workflow de publication : à chaque version non taguée sur `main`, tests, construction des paquets Windows et Linux, test de lancement de l’application Linux, puis release avec empreintes SHA-256.
- Tutoriel d’installation et de mise à jour (`docs/INSTALLATION.md`).
- Licence du projet : GNU AGPL v3 (`LICENSE`).

## 0.1.0 — Construction de l’atelier

- Socle TypeScript strict, React, Phaser et Vite avec dépendances verrouillées, ESLint, Vitest et Playwright.
- Menu français, grille de 64 × 64 tuiles, déplacements de caméra et zoom centré sur le pointeur.
- Quatre équipements aux sprites originaux, aperçu d’emprise, placement validé, rotation et inspection.
- Capital initial de 25 000 €, débit exact à la construction et remboursement de 50 % après confirmation de la démolition.
- Sauvegardes manuelles versionnées dans IndexedDB, reprise et suppression par atelier.
- Tests du moteur et du format de sauvegarde, scénarios Chromium sur le site compilé.

## Handoff initial

- Vision, design, architecture, roadmap, équilibrage et déploiement documentés.
- Instructions de développement et mission v0.1 préparées pour Codex.
