# Architecture technique

## Socle livré en v0.1

- `packages/game-data` définit la taille de l’atelier, le capital de départ et le catalogue validé avec Zod.
- `packages/simulation` contient le monde et les commandes de construction, rotation et démolition. Il fonctionne sans navigateur.
- `apps/web` héberge le menu et les outils React, la scène de l’atelier (Phaser jusqu’en v0.31, Three.js depuis v0.32), le stockage IndexedDB et les sprites de construction. Zustand conserve l’outil, l’orientation de l’aperçu et la sélection. React et la scène lisent le même instantané du monde.
- `tests/e2e` exécute les parcours Chromium sur le site compilé. Vitest vérifie les règles et le décodage des sauvegardes.

Une commande acceptée publie un nouvel instantané. Une commande refusée conserve le précédent. Le moteur traite les commandes dans l’ordre de réception, sans horloge ni tirage aléatoire pour ce jalon. Une machine possède un identifiant croissant, un type de catalogue, une case d’ancrage, une orientation et son prix payé en centimes. La rotation avance d’un quart de tour dans le sens horaire depuis le nord et conserve l’ancrage en haut à gauche de l’emprise. Les coordonnées internes commencent à zéro, les coordonnées affichées à un.

Le format IndexedDB v1 (v0.1.0) enregistrait un atelier par identifiant avec son nom, ses dates de création et d’enregistrement, ses dimensions, son capital, ses équipements et le prochain identifiant. Le chargement vérifie aussi les limites, les collisions et la cohérence du capital. Le menu signale les enregistrements incompatibles ou illisibles et conserve les autres ateliers. La caméra et l’outil reviennent à leurs valeurs initiales au chargement.

## Logistique livrée en v0.2 (tranche 1)

- `packages/game-data` ajoute le catalogue de composants (`items.ts`), la taille des lots d’achat, l’horloge (`TIME`), les paramètres de bande (`CONVEYOR`), la capacité d’inventaire et les ports de chaque équipement.
- `packages/simulation` sépare la disposition (`machines`, modifiée seulement par les commandes) de l’état dynamique : `stocks` (unités par machine), `belts` (unités sur chaque convoyeur, la plus avancée en premier), `ledger` (achats, rebuts, dépenses d’achat), `tick` et `nextItemId`. Les inventaires vides et les bandes vides sont absents, ce qui garde une représentation canonique.
- Les ports sont définis face au nord puis pivotés avec l’emprise. Un port de sortie pousse vers un convoyeur adjacent qui ne pointe pas vers la machine. Un convoyeur livre à une entrée si sa case suivante porte un port d’entrée tourné vers lui ; sinon il alimente le convoyeur suivant, sauf si celui-ci arrive de face. Les liaisons sont calculées une fois par disposition et mises en cache.
- Une bande mesure 20 unités de longueur. Une unité occupe les positions 0 à 19 et avance d’une unité par tick, à 10 unités au moins de la précédente. À la fin de la bande, elle passe au convoyeur suivant en conservant son excédent, entre dans un stock, ou attend. La saturation remonte ainsi jusqu’au quai.
- Ordre d’un tick : convoyeurs par identifiant croissant (transfert de l’unité de tête puis avance), puis sorties des machines par identifiant croissant. Une unité déplacée pendant le tick ne bouge plus avant le tick suivant. Une machine libère d’abord le premier composant du catalogue disponible.
- `FixedStepClock` convertit le temps réel en ticks entiers (20 par seconde × vitesse 0, 1, 2 ou 5) et limite le rattrapage à 10 ticks par image. `Simulation.advance` publie un seul événement `tick` par lot ; les commandes publient `command`. Le résultat ne dépend que des commandes et du nombre de ticks, pas du découpage des lots.
- La scène (Phaser, puis Three.js depuis v0.32) redessine les équipements et les ports seulement quand la disposition change. Les unités sont interpolées entre l’état du tick précédent et l’état courant. React regroupe les rafraîchissements dus au temps (200 ms au plus) et applique immédiatement ceux des commandes.
- Le format de sauvegarde v2 ajoute l’horloge, les stocks, les bandes et le registre ; le format v3 (v0.2.1) ajoute les répartiteurs, fusionneurs et filtres. Les sauvegardes v1 et v2 sont migrées à la lecture sans réécriture de l’enregistrement d’origine. `checkIntegrity` vérifie les emprises, les capacités, l’espacement des bandes, l’unicité des unités, la conservation des composants (achetés = stockés + transportés + mis au rebut) et le capital engagé. Un atelier repris démarre en pause.

## Répartiteurs et fusionneurs (v0.2.1)

- `routers` conserve pour chaque répartiteur ou fusionneur l’unité tenue (identifiant conservé pour l’animation) et un curseur d’alternance. Le filtre d’un répartiteur est une propriété de la machine (`filter`), modifiée par la commande `configure`.
- Les liaisons décrivent, pour chaque nœud, ses entrées (convoyeurs qui pointent vers lui) et ses sorties (convoyeur ou entrée de stock). Un répartiteur accepte seulement l’arrière ; un fusionneur accepte tout sauf l’avant. Deux nœuds adjacents ne se transmettent pas d’unité.
- Les nœuds tirent : un convoyeur qui aboutit à un nœud garde son unité au bout de la bande ; pendant le tick, le nœud transmet d’abord l’unité qu’il tient, puis prend une unité en attente. Le curseur d’un répartiteur avance sur ses sorties, celui d’un fusionneur sur ses entrées, ce qui rend la répartition équitable et indépendante de l’ordre de construction.
- `build-line` construit une ligne de convoyeurs contiguë en une commande : tout est validé avant la construction, sinon rien n’est construit. Le sens de chaque tuile suit le tracé.
- Le rendu déduit la forme d’un convoyeur de ses alimentations : alimenté seulement par un côté, il est dessiné en virage et ses unités passent par ce côté. Un convoyeur sans destination porte une croix rouge.

## Production et progression (v0.3.0)

- `packages/game-data` : `production.ts` (une recette fixe par machine, tampons), `progression.ts` (jalons, paliers, éléments de départ). Les produits fabriqués ont un prix fournisseur `null` et ne peuvent pas être commandés.
- Monde : `production` (lot en cours avec ticks restants, produits finis), `progress` (bac à sable, jalons terminés, objectif, livraisons par jalon) et registre étendu (`produced`, `consumed`, `delivered`).
- Ordre d’un tick : convoyeurs, nœuds, machines de production (avancer le lot, ranger le produit fini si la sortie a de la place, démarrer un lot si toutes les entrées sont là), sorties des machines, puis validation du jalon actif s’il est complet (récompense créditée).
- Entrées : une machine de production n’accepte que les ingrédients de sa recette, dans la limite de deux lots ; la Direction n’accepte que les pièces encore nécessaires à l’objectif ; un stockage accepte tout dans sa capacité. Une machine de production ne libère que ses produits finis.
- Déblocages : `unlockedMachines` et `orderableItems` (module `progress.ts`) limitent la construction (`locked`) et les commandes. La Direction est unique (`unique`). `checkIntegrity` rejoue l’ordre des jalons et refuse un bâtiment non débloqué.
- Interface : outils filtrés par déblocage (raccourcis 1 à 9 puis 0 dans l’ordre affiché), panneau de progression, détail de production et objectif de la Direction dans l’inspecteur, voyants d’état dessinés par la scène.

## Contrat phare et modèles de production (v0.3.1)

- Valmont utilise le flux de livraison à la Direction. Le contrat requiert les deux jalons initiaux du palier 2. Une fois payé, il débloque le modèle gaming et le palier 3.
- Le modèle sélectionné sur une machine détermine sa recette et ses entrées. Le moteur partage les mêmes règles de capacité pour le transfert, le changement de modèle et la validation d’une sauvegarde. Le changement conserve les ingrédients compatibles et attend que la fabrication et la sortie soient vides.
- L’emballeuse accueille deux flux indépendants. Les cartons peuvent attendre sur leur convoyeur pendant que les PC testés arrivent par l’autre entrée.
- La sauvegarde v5 stocke le modèle et reprend les versions 1 à 4. Les machines existantes continuent en bureautique par défaut, y compris au milieu d’un lot. Les unités livrées dans le registre correspondent aux jalons terminés et aux livraisons partielles.

## Contrôle qualité professionnel (v0.3.2)

- Le banc de test professionnel attribue le résultat à l’ouverture du lot. Le nombre de contrôles lancés est la somme des compteurs de produits conformes et rejetés dans le registre. Tous les bancs partagent cette séquence, dans leur ordre de traitement habituel.
- La sortie rouge du banc pivote avec son emprise et transporte uniquement les rebuts. Chaque résultat a un tampon de deux unités. Un résultat attend au banc si son tampon est plein. L’emballeuse reçoit les postes conformes.
- La sauvegarde v6 reprend les formats v1 à v5. Elle conserve le résultat de tout contrôle en cours et les PC présents dans chacun des tampons. Le registre compte aussi les rebuts transportés, stockés ou mis au rebut après démolition.

## Ventes (v0.4.0)

- Une commande à la fois reçoit les PC emballés du modèle demandé. Plusieurs quais peuvent livrer au même objectif. La dernière unité solde la commande dans le même tick, l’ajoute à l’historique et crédite l’atelier.
- Le format v7 garde les conditions, les livraisons partielles et les ventes soldées. La conservation compte les unités expédiées et distingue les livraisons à la Direction.
- La trésorerie affiche les achats et recettes réels. La marge compare les recettes soldées au coût matière du catalogue, avec le coût moyen des rebuts professionnels.

## Modèle sur mesure et fournisseurs (v0.4.1)

- Le concepteur vérifie la disponibilité des pièces et la puissance de l’alimentation avec une marge de 20 %. Le processeur, la carte mère et le boîtier sont communs aux modèles de cet atelier.
- Les machines utilisent la révision active du modèle sur mesure. Une nouvelle révision peut prendre le relais après la sortie des produits précédents et la fin des commandes associées. Les reçus de vente gardent leur propre copie de la nomenclature.
- Les livraisons différées réservent la capacité du quai et débitent le capital à la commande. Elles entrent dans le stock et le registre des unités achetées au tick d’arrivée. Un quai qui attend des lots reste en place jusqu’à leur arrivée.
- Le format v8 conserve les révisions, les délais et la réservation des stocks. Les commandes standard du format v7 gardent leurs conditions.

## Interface claire, calques et mini-carte (v0.32.1)

- `styles.css` : thème clair obtenu en convertissant chaque couleur sombre (luminosité inversée, accents plus saturés), puis variables retouchées à la main (`--lime` assez foncé pour le texte, `--line`, `--panel`, `--shadow`, couleurs de catégorie `--cat-*`). Les onglets et cartes d’outils portent `data-category` pour leur couleur.
- `game/MapOverlays.tsx` : `MapTooltip` (bâtiment sous la case survolée, positionné avec `WorkshopScene.screenOfTile`), `DataViewSwitch` (store `dataView` : `none`, `power`, `production`) et `Minimap` (canevas 2D cadré sur le terrain possédé plus une parcelle ; la zone affichée vient de `viewArea`, publiée par la scène quand les coins de l’écran bougent d’un dixième de case ; un clic règle `focus`).
- La scène dessine le calque dans un groupe `data` : une plaque colorée sur le toit de chaque bâtiment, recalculée avec les voyants (à chaque nouvel état du monde ou changement de calque).
- `game/MenuBackdrop.tsx` (chargé à part avec Three.js) : une usine d’exemple construite par des commandes du moteur, dessinée avec les mêmes blocs et décor ; la caméra tourne par `CameraRig.spin`, environ 30 images par seconde, immobile sur rendu logiciel ou avec `prefers-reduced-motion`.

## Vue 3D en temps réel (v0.32.0)

- Three.js 0.187.0 (épinglé, publié le 30/10/2026) remplace Phaser. `game/workshop-scene.ts` garde la même API pour l’interface (`resetView`, `zoomBy`) et les mêmes gestes (clic, glisser au clic droit, tracé de lignes, sélection par zone, ZQSD/WASD, molette).
- `scene3d/camera.ts` : caméra orthographique (`CameraRig`). Une unité = une case, x vers l’est, z vers le sud. Vue isométrique (inclinaison `atan(1/√2)`, quatre quarts de tour) ou vue de dessus, avec exactement 32 px par case à 100 % et le nord en haut : les règles de bornage et l’échelle de l’ancienne carte 2D y sont conservées. La case sous le pointeur vient d’un rayon projeté sur le plan du sol (ou de l’étage quand on construit à l’étage).
- `scene3d/buildings.ts` : chaque bâtiment est un bloc à la taille de son emprise, hauteur par type, son dessin sur le toit (tourné avec lui), ses côtés à la couleur moyenne du dessin ; les convoyeurs sont des tapis plats dont l’impression défile (une texture par niveau et forme, décalée pour tous à la fois) ; à l’étage, sur deux piliers. Géométries et matériaux partagés.
- `scene3d/scenery.ts` : sol en béton répété, trottoir, route, réverbères, champs et arbres instanciés selon la saison, murs extérieurs de l’usine. `scene3d/assets.ts` charge toutes les images avant la première image et calcule les couleurs moyennes.
- Rendu à la demande : une image n’est dessinée que si la vue, la disposition, l’aperçu, les voyants, les unités ou les tapis ont changé. Sur un rendu logiciel (SwiftShader, llvmpipe), ni ombres ni anticrénelage. Sans WebGL, la carte affiche un message au lieu de rester vide. Le jeu de bureau active `--enable-unsafe-swiftshader` : depuis Chrome 139, Chromium ne retombe plus seul sur son rendu logiciel pour WebGL ; la fenêtre n’affiche que les pages du jeu ([Intent to Remove: SwiftShader Fallback](https://groups.google.com/a/chromium.org/g/blink-dev/c/yhFguWS_3pM)).
- État d’interface : `topView` et `viewTurn` dans le store, mémorisés dans `localStorage` (`silicon-empire:view`), lecture et écriture protégées. Les tests e2e passent en vue de dessus pour garder leurs coordonnées de cases.

## Contrats, fluides, machines à recettes et centrales (v0.31.0)

- Données (`game-data`) : `contracts.ts` (`CONTRACT_ITEMS`, `CONTRACTS`, `MISSIONS`, `maxContractReward`) ; catégorie d’objet `fluid`, `FLUIDS`/`isFluid`, `DEPOSIT_KINDS`, `DEPOSIT_MACHINES`, `FLUID_EXTRACTION`, `PIPES` ; `RECIPE_MACHINES`, `isRecipeMachine`, `recipesOf`, `recipeOf(…, recipeId)` ; `POWER_PLANTS`, `PLANT_BUFFERS`, `GEOTHERMAL` ; licences `metallurgy`, `chemistry`, `nuclear`, `advanced-fab` et recherches `*-lab` à effet `branch` (mêmes ensembles `METALLURGY`, `CHEMISTRY`, `NUCLEAR`, `FRONTIER`).
- Contrats (`simulation/contracts.ts`) : `World.contracts` (offres, actifs, mission, compteurs). `contractOffers` tire les offres du mois par un générateur congruentiel à graine fixe, parmi les objets fabricables et non commandables. `refreshContracts` au changement de mois ; `deliverToContract` dans la livraison des quais d’expédition ; commandes `accept-contract`, `abandon-contract`, `assign-contract` (`Machine.contract`, quai de l’atelier sans route). L’intégrité borne les primes et compte `paidCents` dans le plafond de capital, `penaltyCents` dans les dépenses, `delivered` dans la conservation des unités.
- Fluides : ce sont des `ItemType` ; stocks et registre inchangés, donc conservés. Les convoyeurs ne les émettent jamais. `fluids.ts` : `pipeNetworks` (en cache par liste de machines et de tuyaux), `networkOf`, `pressurized`. Le transfert a lieu une fois par seconde, avec un budget `PIPES.unitsPerSecond` par fluide et par réseau : sources vers consommateurs, sources vers réservoirs, réservoirs vers consommateurs. Commandes `lay-pipe`/`remove-pipe`.
- Centrales (`plants.ts`) : `World.burners` (ticks restants par centrale), `fuelRoom`, `plantKw`, `geothermalKw` (onde triangulaire en kW entiers, identique sur tout moteur). `powerOf` ajoute les centrales et le bonus de fusion à leur réseau.
- Machines à recettes : `Machine.recipeId` (absent = première recette), commande `choose-recipe` (sans lot en cours, stock compatible). `producersOf` propose chaque recette au planificateur.
- Web : outil tuyau (`CableTool` étendu, `isPipeTool`, `lays`), calque de tuyaux dans la scène, onglet Fluides, `ContractsPanel`, inspecteur (recette, raccordement, centrale, contrat du quai).
- Format v31 : `contracts`, `pipes`, `burners` (atelier et sites), `Machine.recipeId`, `Machine.contract`. `migrateV30` distribue le tableau d’offres du mois.

## Quai de réception Mk4 et Mk5 (v0.30.0)

- `UPGRADE_LEVELS` va jusqu’à 5 ; `UPGRADE_COSTS` est partiel par niveau, seul `receiving` a Mk4 et Mk5. `nextLevel` suit les prix définis. `upgradeUnlocked` (niveau 4 et 5) : Mk3 d’abord, puis licences `global` (et `semiconductors` pour Mk5) ou la recherche `dock-hub`. Ports de niveau 4 et 5 dans `MACHINES.receiving`.
- `RECEIVING_LEVELS` (articles en réassort, part du délai économique gagnée), `RESTOCK_MAX_LOTS`. `leadTicksOf(monde, fournisseur, quai)`. `Machine.restockLots`, `Machine.outputFilters` (un composant ou `null` par sortie, `dockOutputs`) ; commandes `set-restock` (avec `lots`) et `set-output-filter`. Les liaisons portent `filter`/`reserved` par sortie ; l’émission les respecte.
- Format v30 : niveaux 4 et 5, `restockLots`, `outputFilters`.

## Tampons, retrait, répartiteur intelligent et remplacement (v0.29.0)

- Données : `PRODUCTION.buffer` par niveau, `inputBatches(level)`, `outputCapacity(level)` ; `inputRoom`/`fitsInputStock` prennent le niveau de la machine. `BUYBACK_PERCENT`. `smart-splitter`, `isSplitter`, `SMART_MODES`, `SMART_ITEMS_PER_OUTPUT` ; recherche `smart-routing`, licence `automation`.
- Monde : commande `take-out` (vers le premier `receiving`/`storage`/`warehouse` du terrain qui a la place, ou revente avec `ledger.refunded`, limitée aux unités achetées ; `buybackValue`, `refundedCents` entrent dans le plafond de capital). `Machine.rules` (trois `SmartRule`) et commande `set-rules` (`validSmartRules`). `smartOutput` choisit la sortie : règles correspondantes à tour de rôle, puis trop-plein. `conveyorsReplacedBy` : `checkBuild` et `build` démolissent d’abord les convoyeurs au sol sous l’emprise (`demolish-many`), en une seule commande.
- Format v29 : `rules`, `ledger.refunded`.

## Cadence, alternatives, planificateur et liaisons (v0.28.0)

- Données : `CLOCK`, `maxClock`, `clockPowerPercent` (racine carrée, identique sur tous les moteurs), `isClockable`, `ALTERNATE_RECIPES` (une par `ComponentMachine`), `REFINERS`, `PROTOTYPE`/`PROTOTYPES`, `perMinute`, `TICKS_PER_MINUTE`. `recipeOf(…, ore, alternate)`. Deuxième (troisième) port d’entrée des machines à plusieurs ingrédients.
- Monde : `Machine.clock`, `modules`, `alternate` ; commandes `set-clock`, `set-modules` (prix ajouté à `paidCents`, rendu au retrait), `set-recipe` (machine vide, stock compatible), `choose-alternate`. `machineRecipe(monde, machine)` remplace les appels à `recipeOf` qui dépendent d’une machine. `batchTicks` divise par la cadence, `powerUse` la multiplie par `clockPowerPercent`.
- Recherche : `ResearchState.alternates` et `offer` ; le projet répétable `prototype` (`ProjectId`) a un coût croissant (`projectCost`) et, à la fin de l’analyse, `finishAnalysis` dépose l’offre (`prototypeOffer`, déterministe). L’intégrité rejoue l’offre et compte les pièces de chaque prototype dans le bilan des unités.
- Liaisons : `receiverOf(…, anyEdge)` — les sorties des routeurs entrent dans un bâtiment qui a au moins une entrée par n’importe quel bord. `build-line` avec `ramps` pose `ramp-up`/`ramp-down` aux extrémités sur sol libre (`lineRamps`, `rampedLineCost`), en une seule commande atomique.
- `planner.ts` : `producersOf`, `planProduction` (besoins récursifs, machines entières et cadence, achats, kW), `factoryBalance`, `nominalRate`. `rates.ts` : `RateMeter`, tenu par `Simulation.rates` hors sauvegarde, compte les lots terminés sur les 1 200 derniers ticks.
- Repris de la v0.27.0 : la durée d’un lot est fixée au démarrage (`batch.duration`, que l’intégrité utilise comme borne), le compteur `finished` de chaque terrain (débit réel par produit du bilan), `diagnoseProduction` (`production-planning.ts`) et `inspectMachine` (sélection et centrage de la carte via `focus`). `sameContents` compare aussi les terrains des sites. `FREE_ALTERNATES` : presse et graveuse.
- Format v28 : `migrateV27` convertit `cadence` en `clock` (+ un module au-delà de 100 %) et `alternateRecipe` en `alternate`.
- Interface : inspecteur (débits avec rebuts, curseur et préréglages de cadence, modules, recette), `PlannerPanel` (calculateur, diagnostic, bilan), carte de prototype dans `ResearchPanel`, `ViewTrail`, `map-art.ts` (courbes de Catmull-Rom, arcs, dispersion déterministe) pour les cartes Monde et Ville.

## Terrain, vues et extraction (v0.26.0)

- Données : `PLOTS` (parcelles de départ, prix, atouts, gisements, place sur la carte de la ville), `plotBudget`, `PLOT_EFFECTS` ; minerais `ORES`, puretés `PURITIES`, `EXTRACTION` ; `extractor` et trois raffineries dans `COMPONENT_RECIPES`. `recipeOf(…, ore)` donne la recette de l’extracteur.
- `world.plot` (absent = ancien atelier) ; `createWorld(mode, { plot })` paie le terrain sur le budget. `initialParcelsOf` remplace les parcelles de départ fixes (prix des parcelles suivantes, connexité). `depositsOf`/`depositAt` ; l’extracteur porte `ore` et `purity` (construction et déplacement sur un gisement seulement, erreur `no-deposit`), et `batchTicks` tient compte de la pureté. Autoroute dans `leadTicksOf`, rivière dans `monthlyPowerBill`. L’intégrité vérifie le terrain, les extracteurs et le capital (budget et prix du terrain).
- Interface : `PlotPicker` (après « Nouvelle partie »), `TownMap`/`TownPanel` (vue Ville), sélecteur de vue Monde/Ville/Usine dans l’en-tête, gisements dessinés sous les bâtiments. Format v26.

## Énergie avancée (v0.25.0)

- Données : `solar-panel` (source de crête), `STORAGE_UNITS` (batterie, onduleur `cutOnly`), `ENERGY` (durée du jour, hiver, météo, disjoncteur).
- `power.ts` : `topologyOf` (réseaux de câbles, mis en cache sur machines, câbles et coupure) puis `powerOf` calcule l’équilibre de l’instant (`solarPercent(tick)`, décharge des batteries, disjoncteur ouvert = ratio 0) avec un cache par tick et par état d’énergie. `advanceEnergy` (appelé en fin de `stepLayout`) charge les batteries avec le surplus, retire ce qu’elles ont donné (`HOURS_PER_TICK` = 0,12 h) et fait avancer le disjoncteur.
- `world.energy` (`charges` en Wh par batterie, `overloadTicks`, `trippedUntil`) est une clé de terrain (`SITE_LAYOUT_KEYS`). L’intégrité vérifie les charges et les compteurs. Format v25 ; `migrateV24` donne un état vide à chaque terrain.
- Interface : `EnergyPanel` (réseaux, graphique de la dernière minute échantillonné côté client), lignes d’énergie dans l’inspecteur.

## Routeurs collés, améliorations et statistiques (v0.24.0)

- Liaisons : une sortie de machine peut viser un routeur (`outputs[].router`) ; l’émission place l’unité dans le routeur s’il est vide. `RouterLinks.fed` indique les entrées alimentées par un convoyeur ou une machine.
- `UTILITY_UPGRADES` (quais, stockage, entrepôt, routeurs, laboratoire, Direction) et `UTILITY_LEVELS` (filtres, vitesse d’analyse, bonus de jalon et de grossiste). `CAPACITY_UPGRADES` multiplie la place par `DOCK_CAPACITY_FACTOR` dans `holdCapacity`. `powerUse` ignore le niveau de ces bâtiments. `bestLevel(monde, type)` donne le meilleur niveau construit.
- Répartiteur : `filters` (au plus `filterSlots`, composants distincts) ; commande `configure` avec `slot`. Fusionneur : `priority` (`MERGER_INPUTS`), commande `set-priority` (Mk2 au moins). Le bonus de jalon est compté dans `progress.rewardBonusCents` (plafond de capital, au plus 20 % des récompenses).
- `stats.ts` : `companyAccounts` (revenus et dépenses nettes depuis le départ), `unitsMade`, `powerTotals`, `overallShare`. `StatsBar` échantillonne chaque seconde simulée et garde un mois en mémoire (non sauvegardé).
- Format v24 : `filters`, `priority`, `rewardBonusCents` ; `migrateV23` convertit `filter`.

## Marketing et réputation (v0.23.0)

- `packages/game-data/src/marketing.ts` : `CAMPAIGN_SIZES`, `CAMPAIGNS`, `MARKETING` (durées, réputation, événements, pièces exposées aux pénuries), `campaignCost`, `marketReferenceCents`, `reputationPercent`.
- `CompetitionState` gagne `reputation`, `campaigns`, `events`, `marketingSpentCents` et `rejectsSeen`. `advanceCompetition` tire les événements après les guerres de prix (même générateur, donc mêmes événements dans chaque partie), calcule la demande avec `marketDemand` (campagne et boom), puis met à jour la réputation (mois de ventes, rebuts produits depuis la dernière clôture, passés par `advanceCareer`).
- Prix : `marketPercent` et `contractPrice` multiplient l’indice par `reputationPercent` ; `validSaleTerms` élargit ses bornes en conséquence. Boutique : `purchaseLineCost(ligne, région, pièces en pénurie)`, `scarceItems`, `leadTicksOf` (grève). L’intégrité tolère un délai de livraison doublé.
- Contrats : `SaleOrder.dueTick` (carrière, `MARKETING.contractTicks`) et `late`. Le pas de l’atelier marque le retard une fois (−6) ; la livraison complète avant l’échéance donne +4.
- Commande `launch-campaign` (`checkCampaign`) ; le prix entre dans le capital engagé (`marketingSpentCents`). Format v23 ; `migrateV22` initialise la réputation à 50 et compte les rebuts déjà produits.

## Étage (v0.22.0)

- `Placement.elevated` (convoyeurs seulement, `checkElevated` : rampes débloquées, sinon `not-elevatable`). `layersOf` : sol, étage, ou les deux pour une rampe (`ramp-up`, `ramp-down`, `isRamp`). `clashes` remplace l’intersection simple dans `checkFootprint` : deux bâtiments se gênent s’ils partagent un niveau, ou si un élément de l’étage seul surplombe autre chose qu’un bâtiment bas (`isLowBuilding` : tapis, routeurs, murs, portes). `buildCost` double le prix d’un convoyeur à l’étage (`ELEVATED.costFactor`).
- `machineAt(monde, tuile, étage)` choisit le niveau préféré ; `conveyorUnder`, `lineTileCost`, `lineCost` et `checkLine` prennent `elevated`. `build-line` accepte `elevated`.
- Liaisons : `computeLinks` tient une grille par niveau. Un convoyeur de l’étage et le haut d’une rampe montante visent l’étage (`upperReceiverOf` : convoyeur de l’étage, ou rampe descendante prise par l’arrière) ; une rampe descendante vise le sol devant elle ; `receiverOf` accepte une rampe montante comme un convoyeur et refuse une rampe descendante. Les rampes roulent à `ELEVATED.rampSpeed`. `previewTarget` prend le niveau.
- Intégrité : une case par niveau, et aucun pilier sur une case occupée par un bâtiment non bas. Format v22 : `elevated` des machines (atelier et sites) ; `migrateV21` ne change rien d’autre.
- Interface : `upper` dans l’état des contrôles (`toggleUpper`, touche E, bouton Étage), `buildsUpstairs` ; la scène dessine l’étage dans des calques au-dessus du sol (ombre et piliers, tapis, unités, alertes).

## Convoyeurs souples et quais (v0.21.0)

- `build-line` : `conveyorUnder` trouve le convoyeur déjà posé sur une tuile du tracé ; il garde son identifiant (donc son tapis) et prend le type et le sens de la ligne. `lineTileCost`/`lineCost(monde, tuiles, type)` : 0 pour un même niveau, prix neuf moins `demolitionRefund` pour un autre niveau. `checkLine` ignore ce convoyeur dans `checkFootprint`.
- Tunnels : types `tunnel-entrance` et `tunnel-exit` (`TUNNEL`, `isTunnel`, `isBelt`). Dans `computeLinks`, ce sont des tapis : la cible d’une entrée est la sortie trouvée par `tunnelExit` (même sens, au plus `TUNNEL.maxGap` tuiles entre elles, arrêt sur une autre entrée), celle d’une sortie est la tuile devant elle. `receiverOf` refuse d’alimenter une sortie depuis l’extérieur. L’intégrité accepte des unités sur tout `isBelt`.
- Quais : `UPGRADE_COSTS` couvre `receiving` et `shipping` ; un port de catalogue peut porter `level` (présent à partir de ce niveau), filtré par `portsOf`. `holdCapacity(progression, recherche, machine)` remplace les capacités fixes (stock, `dockSpace`, rassemblement d’une route, intégrité) : capacité × `DOCK_CAPACITY_FACTOR[niveau]`. `upgradeUnlocked` : licence en carrière, recherche `dock-capacity` puis `mk3` en Classique.

## Édition de l’usine (v0.20.0)

- Commandes `demolish-many` (liste d’identifiants sans doublon, appliquée en bloc : le premier refus annule tout) et `move` (`checkMove` : lot en cours, livraisons attendues, emprise libre en ignorant l’équipement lui-même). Les deux sont des commandes de site. Le déplacement ne touche que `x`, `y` et `rotation` : stock, production, niveau, filtres, routes et affectations restent attachés à l’identifiant.
- Contrôles : `demolition` (liste), `area` (rectangle en cours) et `moving` (équipement pris et orientation). `machinesIn` sélectionne les équipements dont l’emprise touche le rectangle. La scène trace le rectangle pendant le glisser de l’outil Démolir et le fantôme de l’équipement déplacé avec sa validité.
- Convoyeurs : feuilles de 8 images (`*-belt.png`, `*-turn-belt.png`) ; la scène fait défiler chaque niveau à sa vitesse (`CONVEYOR_SPEEDS`, vitesse de jeu), plafonnée à moins d’une demi-période par image pour éviter l’effet de recul. Les virages sont calculés à partir des images droites (rayon = position transversale, angle = position longitudinale). Aucun changement de format de sauvegarde.

## Transferts et coûts régionaux (v0.19.0)

- `packages/simulation/src/transfers.ts` : `Route` (`machine.route` d’un quai d’expédition), `world.transfers` (liste, prochain identifiant, fret payé), `transferDays`, `transferCost`, `MAX_TRANSFER_TICKS`. Commande `set-route` (au niveau de l’entreprise, avec le site de départ ; `checkRoute`).
- `stepLayout` : un quai relié garde les unités reçues ; chaque jour (`TRANSFER.dispatchTicks`), il les envoie si le fret peut être payé ; les transferts arrivés au terrain de destination entrent au quai, attendent s’il est plein ou sont mis au rebut si le quai a disparu. L’intégrité compte les unités en route et le fret.
- `regionalPayroll` remplace la paie : chaque employé au taux de la région de sa machine (`placeOfMachine`). La facture d’un site est multipliée par `powerPercent`. `assign` et le contrôle du personnel cherchent les machines de tous les sites (`allMachines`).
- Format v21 : `route` des machines, `transfers`.

## Sites constructibles (v0.18.0)

- `packages/simulation/src/sites.ts` : `world.sites` (région, machines, stocks, convoyeurs, routeurs, production, sols, parcelles, câbles). `siteView(world, region)` donne le monde vu depuis un site (champ `region`), et `withSite` y remet le terrain et les données communes. Le moteur tourne inchangé sur ces vues.
- `step` fait avancer chaque site (`stepLayout(vue, false)`), puis l’atelier avec les calendriers de l’entreprise (`stepLayout(monde, true)`). Les livraisons sont traitées par le terrain du quai. La facture d’électricité additionne les sites.
- Commande `at-site` (`SITE_COMMAND_KINDS`) : construction, lignes, sols, parcelles, câbles, réparations, réglages, achats, améliorations. `HOME_ONLY_MACHINES` : Direction et laboratoire. `regionalMaterialPercent` règle les prix des achats ; `localWholesalePrice` et `sellLocally` gèrent les ventes locales.
- Intégrité : contrôles globaux, puis `checkLayout` pour l’atelier et chaque site (identifiants uniques partagés, capital engagé et unités détenues additionnés). Un site par usine, dans l’ordre d’achat.
- Interface : `site` dans l’état des contrôles ; la scène, l’inspecteur, la barre de construction et la boutique reçoivent la vue du site. Format v20 : `sites` ; la migration v19 crée un terrain vide par usine.

## Puces maison (v0.17.0)

- Données : objets `silicon-wafer`, `chip-substrate`, `chip-ram`, `chip-cpu`, `chip-gpu` ; machines `ram-fab`, `cpu-fab`, `gpu-fab` (recettes dans `COMPONENT_RECIPES`) ; licence `semiconductors` ; marchés `chip-*`.
- `HOUSE_CHIPS` et `withHouseChips` : `recipeOf(type, modèle, design, époque, puces)` remplace, pour l’établi seulement, chaque pièce de catégorie processeur, carte graphique ou mémoire par la puce maison. `saleOffer` reçoit les puces et marque `chips` sur le contrat ; `validSaleTerms` les vérifie.
- `career.houseChips` (ordre de `HOUSE_CHIPS`), commande `set-house-chips` (`checkHouseChips` : licences, liste valide, stock des établis compatible). `chipsOf(progress)` est passé avec `eraOf(progress)` à chaque calcul de recette ; le cache des liaisons logistiques en dépend.
- Format v19 : `houseChips`, marchés de puces, `chips` des contrats. La migration v17 crée une concurrence limitée aux marchés de v0.16.0 ; la migration v18 ajoute les marchés de puces et l’offre d’entrée des rivaux qui les servent.

## Concurrence (v0.16.0)

- `packages/game-data/src/competition.ts` : `MARKET_IDS`, `MARKET_DEMAND`, `RIVALS` (nom fictif, année d’entrée, parts, agressivité), `COMPETITION`.
- `packages/simulation/src/competition.ts` : `career.competition` (indices, rivaux, ventes du mois et du mois précédent, prochain mois, actualités). `advanceCompetition` est appelé par `advanceCareer` au premier tick de chaque mois ; tirages pseudo-aléatoires par mois (mulberry32). `recordSale` compte les ventes au grossiste, les unités livrées des contrats et les marchandises des usines vendues à l’atelier.
- `wholesalePrice(item, bonus, index)`, `contractPrice(world, prix, modèle)` et `homePrice` appliquent l’indice. `validSaleTerms` accepte des contrats de 60 % à 130 % du catalogue (hors modèle sur mesure).
- Interface : `apps/web/src/ui/CompetitionPanel.tsx`. Format v18 : `career.competition` ; la migration v17 crée la concurrence de l’année en cours.

## Carte du monde (v0.15.0)

- `packages/game-data/src/regions.ts` : `REGIONS` (ouverture, prix, taux, délais, fret, position sur la carte), `PRODUCT_LINES`, `PRODUCT_INPUTS`, `ABROAD`. Licence `global`.
- `packages/simulation/src/abroad.ts` : `progress.career.abroad` (usines, expéditions, dépenses, recettes, unités importées). `advanceAbroad` est appelé par `step` après les échéances : production mensuelle payée en entier ou usine à l’arrêt, expéditions arrivées vendues au grossiste ou livrées à un quai (`DockAccess`), attente si le quai manque de place. Les coûts et prix (`unitCost`, `monthlyCost`, `homePrice`, `localPrice`) suivent l’époque équipée.
- Commandes `buy-factory` (`checkFactory`) et `set-subsidiary` (`checkSubsidiary`). Intégrité : régions ouvertes et uniques, réglages valides, expéditions dans les délais, dépenses au moins égales au prix des usines ; le capital plafond compte les recettes à l’étranger, le capital engagé les dépenses, la conservation des unités les importations.
- Interface : `apps/web/src/ui/WorldPanel.tsx` (carte SVG stylisée, fiche de région, réglages, expéditions). Format v17 : `career.abroad` ; la migration v16 ajoute un état vide.

## Décor et paysage (v0.14.0)

- `apps/web/src/game/landscape.ts` : décor purement visuel, hors simulation. Une couronne de 8 tuiles autour du terrain (trottoir, route, champs) et des champs sur les parcelles non achetées. Les décors sont placés par un bruit pseudo-aléatoire de la tuile (`decorAt`) ; depuis v0.32, `scene3d/scenery.ts` les dessine en formes 3D instanciées, colorées selon la saison. La saison vient du mois : `careerDate` en carrière, `tick / CALENDAR.monthTicks` ailleurs. Le paysage est redessiné quand la saison ou les parcelles changent.
- Meuble `plant` (`FURNITURE`) : `roomsOf` compte les plantes ; `plantMorale` s’ajoute au moral des managers à la paie (`ROOMS.plantMorale`, `ROOMS.maxPlantMorale`). Pas de nouveau format de sauvegarde : le type de bâtiment s’ajoute à l’énumération existante.

## Époques (v0.13.0)

- `packages/game-data/src/eras.ts` : `ERA_IDS`, `ERAS` (année, prix du rééquipement, pièces, modèles), `START_YEARS`, `CALENDAR`, `dateAt`, `eraOfYear`, `obsolescence`, `eraAssembly`. `recipeOf(type, model, design, era)` prend les pièces de l’époque pour l’établi ; les autres machines gardent leur recette. `saleOffer(model, design, era)` calcule le coût des pièces de l’époque et marque `era` sur les contrats historiques.
- `progress.career` ajoute `startYear`, `released` (dernière époque en vente, déduite du tick), `era` (époque équipée) et `retoolCents`. `advanceCareer` met `released` à jour ; sans licence Ordinateurs, `era` suit `released`. `eraOf(progress)` vaut `modern` hors carrière.
- Commande `adopt-era` (`checkEra`) : époque en vente, plus récente, licence Ordinateurs, fonds, stock des établis compatible. Le capital engagé compte `retoolCents`. `contractPrice` applique bonus commercial et obsolescence ; `validSaleTerms` accepte un contrat historique jusqu’au plancher d’obsolescence.
- `orderableItems` : en carrière, la licence Ordinateurs ouvre les pièces de toutes les époques en vente ; ailleurs, les pièces historiques (`ERA_ITEMS`) ne sont jamais proposées. Le cache des liaisons logistiques dépend aussi de l’époque.
- Format v16 : champs d’époque de la carrière et `era` optionnel des contrats ; la migration v15 place les carrières en 2017, à l’époque moderne.

## Rôles et entreprise (v0.12.0)

- `Person.role` (`ROLES`, `packages/game-data/src/staff.ts`). Les rôles des candidats viennent d’une suite pseudo-aléatoire distincte de celle des noms et niveaux, pondérée par `ROLE_WEIGHTS`, avec un opérateur au premier rang. Les identifiants et noms des viviers ne changent donc pas.
- `packages/simulation/src/company.ts` : `equippedEmployees` (rôles de bureau servis en postes informatiques de bureau dans l’ordre d’embauche), effets (`upgradeCost`, `salesBonusPercent`, `developerPercent`, `researchBoost`, `managerMorale`, `technicianRepairs`, `restockItem`) et `roleUnlocked`.
- `assign` vérifie le poste selon le rôle (`postAccepts`). La commande `set-restock` règle la liste d’un quai ; `step` fait commander le magasinier toutes les 100 ticks et réparer les techniciens toutes les 600 ticks. Les commandes clients acceptent un prix entre le tarif du catalogue et le tarif majoré du bonus commercial maximal.
- Commande `brand` et `world.company`. Format v15 : `role`, `restock`, `company` ; la migration v14 tire à nouveau les candidats restants avec leur rôle.

## Électricité et usure (v0.11.0)

- `world.utilities` (activé pour les nouveaux ateliers, `createWorld(mode, { utilities: true })`), `world.cables` (tuiles triées) et `world.wear` (usure par machine). `packages/simulation/src/power.ts` calcule les réseaux par union-find : les câbles adjacents se rejoignent, et une machine relie tous les réseaux qu’elle touche. Le résultat est mis en cache par disposition, câbles et coupure.
- `productionTicks` combine niveau, opérateur, usure et part de courant reçue, ou renvoie `null` (pas de courant, panne). Chaque lot terminé ajoute l’usure du niveau. `advanceUtilities` paie la facture mensuelle en entier ou coupe le réseau.
- Commandes `lay-cable`, `remove-cable`, `repair`, et `upgrade` vers le niveau suivant (`UPGRADE_COSTS`, `upgradeUnlocked(…, level)`). Le capital engagé compte factures et réparations.
- Format v14 : `utilities`, `cables`, `wear`, `level` 2 ou 3. Les anciens ateliers sont migrés avec l’électricité désactivée.

## Carrière (v0.10.0)

- `progress.career` (`packages/simulation/src/career.ts`) garde la spécialité, les licences dans l’ordre d’achat, les prêts, les montants empruntés et remboursés, les mensualités manquées, la faillite, la prochaine échéance et les ventes au grossiste. Les règles d’accès (`unlockedMachines`, `orderableItems`, `modelUnlocked`) lisent ces licences ; les jalons ne servent pas en carrière.
- Commandes `choose-specialty`, `take-loan`, `repay-loan`, `buy-tech`. Une entreprise en faillite est figée : `step` renvoie le même monde et toute commande est refusée.
- Le quai d’expédition accepte en carrière les articles qui ont un prix de gros (`MARKET_PRICES`). Les unités vendues entrent dans la conservation (`marketShipped`) et le capital plafond inclut les emprunts et les ventes ; le capital engagé inclut les remboursements et les licences.
- Alimentation à la demande : quand le convoyeur de sortie d’un stock mène, d’un convoyeur à l’autre, à une machine de production, le stock envoie l’ingrédient au plus fort manque (place dans la machine moins les unités en route), ou rien. La chaîne de convoyeurs est mise en cache par disposition.
- Format v13 : `progress.career` optionnel. Le tutoriel est dérivé de l’état du monde (`apps/web/src/ui/Tutorial.tsx`) ; seul son masquage est gardé dans `localStorage`, par atelier.

## Parcelles (v0.9.1)

- `WORKSHOP.columns` et `rows` valent 128. `world.parcels` liste les parcelles possédées (numérotées ligne par ligne sur une grille de 4 × 4). `packages/simulation/src/land.ts` fournit `parcelOf`, `parcelBounds`, `ownsTile`, `ownsFootprint`, `parcelForSale` (voisine du terrain), `parcelPrice` et `landSpent`.
- `checkFootprint` et `checkFloor` refusent hors terrain (`not-owned`). La commande `buy-parcel` vérifie `landUnlocked` (bac à sable ou jalon Entrepôt), la contiguïté et le capital. L’intégrité exige des parcelles triées, contiguës et contenant le départ, des bâtiments et des sols sur le terrain possédé, et compte `landSpent` dans le capital engagé.
- Format v12 : `columns`/`rows` à 128 et `parcels`. La migration v11 → v12 garde les coordonnées des bâtiments et réindexe les sols (`y × 64 + x` → `y × 128 + x`).
- Rendu : le béton est un `TileSprite` d’un motif de 8 × 8 tuiles ; un voile couvre les parcelles non possédées et les parcelles à vendre portent leur prix. Un clic hors terrain sélectionne la parcelle (`selectedParcel`).

## Pièces (v0.9.0)

- Murs, portes et meubles sont des machines sans ports ni stock. Le tracé `build-line` accepte les murs (`LineType`). Les sols forment une couche à part, `world.floors` (index de tuile → revêtement), modifiée par la commande `paint-floor` ; le béton nu n’est pas enregistré.
- `roomsOf(world)` (`packages/simulation/src/rooms.ts`) remplit les zones libres délimitées par les murs et les portes et écarte celles qui touchent le bord de la carte. Le résultat est mis en cache par disposition et par sols. Un meuble compte s’il est entièrement dans la pièce.
- Effets : `rejectionFor` ajoute la salle blanche au rythme des rebuts. `advanceStaff` reçoit les effets à la demande : `staffRested` (places assises ≥ effectif) choisit les variations de moral, `poolSizeOf` la taille du prochain vivier. `candidatesFor(pool, size)` tire toujours les mêmes premiers candidats : les identifiants restent ceux de la v0.8.0.
- Format v11 : `floors`. L’intégrité vérifie les index et les revêtements.

## Personnel (v0.8.0)

- `StaffState` (`packages/simulation/src/staff.ts`) garde les employés, les candidats restants du vivier courant, le numéro du vivier, le total versé et les ticks de la prochaine paie et du prochain vivier. `candidatesFor(pool)` tire les candidats avec un générateur déterministe (mulberry32) ; l’intégrité vérifie que les candidats restants viennent bien de ce tirage.
- Commandes `hire`, `fire` (indemnité débitée) et `assign` (l’ancien opérateur de la machine est libéré ; la démolition libère aussi). `batchTicks(recipe, machine, skill)` applique Mk2 puis le niveau ; `operatorRejection` ajuste le rythme des rebuts.
- `step` : une machine sans opérateur ne démarre pas de lot quand `staffRequired(progress)` ; à la fin du tick, `advanceStaff` renouvelle le vivier puis verse la paie. La paie est entière ou nulle. Quand le jalon du personnel est atteint, `assignBaseOperators` crée les opérateurs de base.
- Le capital comptabilisé inclut `staff.paidCents`. Le format v10 ajoute `staff` ; la migration v9 → v10 crée un vivier à partir du tick sauvegardé puis applique `withRequiredStaff`.

## Boutique (v0.7.0)

- La commande `purchase { id, lines }` achète plusieurs lignes `{ item, supplier, lots }` pour un quai. `checkPurchase` valide tout avant d’appliquer : quai existant, lignes non vides, lots entiers de 1 à `PURCHASE.maxLots`, composants débloqués, capital et place (`dockSpace` déduit le stock et les lots attendus). La commande `order` historique passe par le même chemin avec une ligne d’un lot.
- `purchaseLineCost` applique le tarif du fournisseur puis `volumeDiscount(lots)` et arrondit au centime inférieur. Les lots différés restent des `PendingDelivery` d’un lot chacun : le format v9, l’intégrité et la réservation au quai ne changent pas.
- Le panier (`cart`) vit dans le magasin Zustand de l’interface ; il n’est pas sauvegardé. Le panneau `ShopPanel` ne fait que composer les lignes et appeler `checkout`.

## Recherche et machines Mk2 (v0.6.0)

- `ResearchState` (`packages/simulation/src/research.ts`) garde le projet actif, les pièces livrées par projet, l’analyse en cours et les projets terminés dans l’ordre. Les effets sont lus dans le catalogue `RESEARCH` (`packages/game-data/src/research.ts`) : déblocage de bâtiment, amélioration Mk2, capacité du quai, rythme des rebuts.
- Un laboratoire accepte une unité seulement si le projet actif en a encore besoin. La livraison est comptée dans `ledger.delivered`, comme pour la Direction. En fin de tick, l’analyse avance si au moins un laboratoire existe, puis le projet actif complet démarre son analyse si aucune n’est en cours.
- `upgrade` passe une machine de production au niveau 2 et ajoute le prix au montant payé. `batchTicks` divise la durée d’un lot par `MK2.speed` au démarrage du lot.
- `checkIntegrity` rejoue l’ordre des recherches terminées, vérifie les niveaux et inclut le coût des projets terminés ou en analyse dans les livraisons. Le format v9 ajoute `research` et `level`. La migration v8 → v9 crée un état de recherche vide.

## Langues (v0.2.3)

- `apps/web/src/i18n/fr.ts` est le dictionnaire de référence ; son type `Messages` impose les mêmes clés et signatures aux autres langues (`en`, `es`, `de`, `zh`, `ja`). Les phrases variables sont des fonctions, ce qui place les valeurs selon la grammaire de chaque langue.
- `useI18n()` donne le dictionnaire courant et des formateurs `Intl` (euros, dates). Un magasin Zustand garde la langue ; `setLocale` la mémorise dans `localStorage` et met à jour `<html lang>`. Au premier lancement, la langue vient de `navigator.languages`, sinon l’anglais.
- Les données de jeu ne contiennent plus de noms affichés : équipements et composants sont nommés dans les dictionnaires. Les messages de retour des commandes sont des fonctions du dictionnaire, évaluées à l’affichage : ils suivent un changement de langue.
- Le processus principal de l’application de bureau n’envoie que des codes (`UpdateError`, `InstallFailure`), traduits par le menu.
- Les tests navigateur fixent la langue (`fr-FR`) ; d’autres scénarios vérifient le changement de langue et la détection automatique.
- Monnaies (v0.6.1) : `apps/web/src/i18n/currency.ts` définit cinq devises, leurs taux fixes et leur nombre de décimales (ISO 4217). Le moteur et les sauvegardes restent en centimes d’euro ; seule la fonction `money()` du traducteur convertit, puis formate avec `Intl.NumberFormat`. Le choix `auto` suit la langue (et la région du système pour l’anglais) ; un autre choix est mémorisé dans `localStorage`. Les noms des devises viennent de `Intl.DisplayNames`.

## Application de bureau (v0.2)

- `apps/desktop/main.cts` crée la fenêtre Electron et sert `dist/` sous l’origine privilégiée `app://silicon-empire`. Une origine fixe garde les sauvegardes IndexedDB entre lancements et mises à jour ; `file://` ne le garantit pas. Le gestionnaire refuse les chemins hors de `dist/`.
- La page reste isolée : `contextIsolation`, `sandbox`, pas d’intégration Node. La navigation hors de l’origine est bloquée ; seuls les liens vers la page des releases s’ouvrent dans le navigateur du système. Une seule instance tourne à la fois pour éviter deux écritures concurrentes dans les sauvegardes.
- `apps/desktop/preload.cts` expose `window.siliconDesktop` (`DesktopBridge`, typé dans `bridge.d.ts`) : version, état de mise à jour, vérification, téléchargement, installation. Le menu React n’affiche les commandes de mise à jour que si ce pont existe.
- Pour les paquets `.deb` et `.pacman`, l’installation n’utilise pas celle d’`electron-updater` (`pkexec --disable-internal-agent bash -c …` synchrone, puis `pacman -Sy` en cas d’échec). `apps/desktop/system-install.cts` lit `resources/package-type`, lance `/usr/bin/pkexec` avec `/usr/bin/pacman -U` ou `/usr/bin/apt-get install` sans shell et de façon asynchrone, puis redémarre le jeu. En cas d’échec, l’état `manual` transmet la raison (codes 126 et 127 de `pkexec`) et la commande à exécuter dans un terminal. L’AppImage et Windows gardent l’installation d’`electron-updater`.
- `electron-updater` lit les releases GitHub publiques (`app-update.yml` généré par electron-builder). Téléchargement et installation n’ont lieu que sur demande (`autoDownload` et `autoInstallOnAppQuit` désactivés). Les messages d’erreur sont résumés avant affichage.
- `electron-builder.yml` produit l’installeur NSIS, l’AppImage, le `.deb` et le paquet pacman. Les dépendances système Debian et Arch sont listées explicitement : celles proposées par défaut pour pacman désignent des paquets retirés ou renommés d’Arch.
- Seul `electron-updater` est une dépendance d’exécution ; le reste du jeu est empaqueté par Vite. `tests/desktop` lance l’application Linux empaquetée avec Playwright, vérifie l’origine, l’isolement et la persistance d’une sauvegarde entre deux lancements.

Versions épinglées : Electron 45.2.3, electron-builder 26.18.0, electron-updater 6.8.11. [Mises à jour automatiques electron-builder](https://www.electron.build/docs/features/auto-update)

La v0.1 utilise Node.js 24, pnpm 11.25.0, Phaser 3.90, React 19.3, Vite 7.3 et TypeScript 5.9. Le manifeste épingle les versions exactes. [Prérequis de Vite](https://github.com/vitejs/vite/blob/v7.3.8/docs/guide/index.md) · [Caméra Phaser 3.90](https://github.com/phaserjs/phaser/blob/v3.90.0/src/cameras/2d/Camera.js) · [Versions des navigateurs Playwright](https://playwright.dev/docs/browsers)

## 14. Stack et principes
| Technologie | Rôle |
|---|---|
| TypeScript | Simulation et logique métier |
| Three.js | Rendu 3D de l’atelier, caméra, sélection des cases (Phaser 2D jusqu’en v0.31) |
| React + Vite | Interfaces et compilation |
| Zustand | État UI, pas la vérité du monde |
| Zod | Validation des catalogues et sauvegardes |
| IndexedDB | Persistance locale |
| Vitest + Playwright | Tests unitaires et navigateur |
| Web Workers | Optimisation éventuelle |
| Node.js + Fastify + SQLite | Backend futur |
| Docker + Compose, Caddy | Hébergement et HTTPS |

Choisir des versions stables compatibles après lecture des documentations officielles ; verrouiller les dépendances. Pas de service cloud obligatoire. Pas de serveur applicatif imposé au MVP. Le frontend est servi statiquement.

Flux : interaction → commande validée → simulation → événements/snapshots → rendu Three.js et UI React. Le moteur est indépendant du DOM, du rendu et du stockage. Une seule source de vérité ; React ne doit pas actualiser toutes ses vues à chaque frame. Les données (catalogues, recettes, paramètres) sont découplées du code d’interface. Prévoir une abstraction de persistance et un passage possible vers un Web Worker sans l’imposer prématurément.

## 15. Structure indicative du dépôt
```
silicon-empire/
  apps/web/src/
    game/{scenes,renderer,camera,input}/
    ui/{components,panels,menus,hooks}/
    stores/  persistence/
  apps/web/public/assets/
    machines/  items/  tiles/  icons/  audio/
  packages/simulation/src/
    world/  entities/  systems/  logistics/
    production/  economy/  time/
  packages/simulation/tests/
  packages/game-data/{items,machines,recipes,technologies}/
  packages/shared/src/
  tests/e2e/
  docs/
  AGENTS.md  README.md  CHANGELOG.md
  Dockerfile  compose.yml  .env.example
  package.json
```
Le backend `apps/api` sera ajouté lorsque nécessaire. Ne pas créer artificiellement des dossiers vides ; la structure s’adapte à la taille du code. Le dépôt livré à ce stade contient uniquement les spécifications et instructions, pas encore les applications.

## 16. Moteur de simulation
Configuration cible pour la simulation de production : carte 64 × 64, tuiles 32 pixels, 20 ticks/s en x1, pause/x1/x2/x5, rendu cible 60 FPS. Horloge à pas fixe indépendante du framerate, limitation du rattrapage des ticks pour éviter un blocage. Temps en ticks, prix en centimes entiers, identifiants stables, positions entières, orientation sérialisée. Générateur pseudo-aléatoire seedé dont l’état est sauvegardé.

Systèmes : World, Construction, Inventory, Logistics, Production, Economy, Contract, Time ; Power, Maintenance et Research ensuite. Ordre stable documenté ; tests sans navigateur, actions validées au même endroit et résultats reproductibles à entrées égales. Éviter un ECS complexe sans besoin démontré.

Performance : mesurer avant d’optimiser. Culling caméra, atlas de textures, pooling de sprites, indexation spatiale, mises à jour différentielles, systèmes actifs seulement, publications UI regroupées, workers si utile. Objectif progressif : centaines de machines et milliers de convoyeurs/items, à valider par profilage.

## 17. Sauvegardes
IndexedDB conserve plusieurs ateliers. Le joueur peut enregistrer, reprendre, supprimer après confirmation, exporter et importer depuis le menu. La v0.5 utilise le format v8, qui contient l’identité de l’atelier, ses dates et le monde de simulation, y compris les lots en cours, les révisions vendues et les livraisons en attente. Import et lecture locale partagent la vérification de cohérence et les migrations. L’import attribue un nouvel identifiant et utilise une insertion IndexedDB qui échoue en cas de collision. Le guide lit les mêmes données du monde pour reprendre au bon endroit après un chargement.

Futur : persistance serveur et reprise multi-appareils via API. Les sauvegardes locales sont modifiables ; acceptable en solo, insuffisant pour la compétition. Le multijoueur compétitif exigerait un serveur faisant autorité.

## 18. Déploiement et sécurité
La v0.5 se lance avec `docker compose up -d --build`. Une image multi-étape copie les fichiers web compilés dans une image Caddy. Compose publie le port HTTP et vérifie la disponibilité de la page d’accueil. Les ateliers sont stockés dans le profil du navigateur. [Guide de déploiement](DEPLOYMENT.md)

Navigateur → reverse proxy Caddy → frontend. Domaine configurable, pas de domaine privé en dur. Plus tard : Node/Fastify, API REST, SQLite, comptes, administration, sauvegardes distantes, volume `/data`, endpoint de santé, même origine frontend/API si possible.

Sécurité serveur future : validation d’entrée, hachage des mots de passe, requêtes SQL paramétrées, limitation de débit, contrôle d’accès par utilisateur, cookies sécurisés, secrets hors Git via environnement, conteneurs non privilégiés, ports minimaux, exports et journalisation. Ne pas exposer les services administratifs inutilement. Pas de microtransactions ni dépendance à un service payant pour jouer.

## 19. Références techniques
- Three.js : https://threejs.org/docs/ (caméra orthographique : https://threejs.org/docs/pages/OrthographicCamera.html) ; Phaser (jusqu’en v0.31) : https://docs.phaser.io/
- React : https://react.dev/ ; TypeScript : https://www.typescriptlang.org/ ; Vite : https://vite.dev/
- IndexedDB : https://developer.mozilla.org/en-US/docs/Web/API/IndexedDB_API
- Docker : https://docs.docker.com/ ; GitHub CLI : https://cli.github.com/
- Codex : https://chatgpt.com/codex
Les références sont des points de départ ; les versions exactes seront vérifiées au démarrage du développement.
