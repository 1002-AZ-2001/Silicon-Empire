# Équilibrage initial

| Paramètre | Proposition |
|---|---|
| Capital initial | 25 000 € |
| Carte | 64 × 64 tuiles |
| Tuile | 32 × 32 px |
| Simulation | 20 ticks/s |
| Vitesses | pause, x1, x2, x5 |
| Assemblage initial | 30 s simulées par PC |
| Prix exemple Gaming X1 | 899 € |

## Contrats, fluides et centrales v0.31.0

| Contrats | Valeur |
|---|---|
| Offres par mois | 3 (renouvelées toutes les 5 min simulées) |
| Contrats actifs | 3 au plus |
| Prime | 110 à 150 % de la valeur de référence, arrondie à l’euro |
| Délai | 1 à 3 mois |
| Retard | 50 % de la prime |
| Abandon | 20 % de la prime |

| Centrale | Coût | Puissance | Combustibles par cycle | Cycle |
|---|---:|---:|---|---:|
| Biomasse | 1 500 € | 30 kW | 1 granulé de bois | 15 s |
| Charbon | 6 000 € | 75 kW | 1 charbon + 3 eau | 6 s |
| Carburant | 12 000 € | 150 kW | 1 carburant | 4 s |
| Géothermie | 12 000 € | 100 / 200 / 300 kW ±30 % | — | onde d’une minute |
| Nucléaire | 150 000 € | 1 000 kW | 1 barre + 20 eau | 300 s |
| Fusion | 300 000 € | 500 kW, +10 % au réseau | 1 cœur de fusion | 1 800 s |

- Tuyau : 10 € la tuile ; 10 unités par seconde de chaque fluide par réseau ; pressuriseur actif à 16 tuiles. Réservoir : 400 unités.
- Licences de carrière : Métallurgie 50 000 €, Chimie et fluides 80 000 €, Nucléaire 200 000 €, Fabrication de pointe 250 000 €.
- Références vérifiées (novembre 2026), utilisées comme ordres de grandeur seulement, noms et valeurs propres au jeu : dans *Satisfactory*, la centrale à charbon produit 75 MW pour 15 charbon et 45 m³ d’eau par minute, soit le rapport 1 : 3 repris ici ([wiki Satisfactory, Coal-Powered Generator](https://satisfactory.wiki.gg/wiki/Coal-Powered_Generator)) ; le générateur géothermique varie linéairement entre 0,5 et 1,5 fois sa moyenne sur un cycle d’une minute selon la pureté du geyser ([wiki Satisfactory, Geothermal Generator](https://satisfactory.wiki.gg/wiki/Geothermal_Generator)). Silicon Empire garde le cycle d’une minute mais limite l’écart à ±30 % pour rester lisible avec des puissances en kW.

## Quai de réception v0.30.0

| Niveau | Prix de l’amélioration | Sorties | Place | Articles en réassort | Livraisons économiques |
|---|---:|---:|---:|---:|---:|
| Mk1 | — | 1 | 100 | 4 | 90 s |
| Mk2 | 2 100 € | 2 | 200 | 5 | −25 % |
| Mk3 | 4 200 € | 3 | 400 | 6 | −50 % |
| Mk4 | 8 400 € | 4 | 800 | 7 | −50 % |
| Mk5 | 16 800 € | 5 | 1 600 | 8 | −50 % |

- Réassort : de 1 à 5 lots de 10 unités gardés pour chaque article. Recherche « Plateforme logistique » : 25 PC gaming emballés, 150 s, après Automatisation avancée et Quai agrandi.

## Tampons, revente et répartiteur intelligent v0.29.0

| Niveau | Lots par entrée | Unités par sortie |
|---|---:|---:|
| Mk1 | 4 | 4 |
| Mk2 | 6 | 6 |
| Mk3 | 8 | 8 |

- Revente depuis une machine : 80 % du prix de la boutique, au plus les unités achetées de cet objet (les objets fabriqués ou extraits ne se revendent pas).
- Répartiteur intelligent : 500 € ; recherche « Routage intelligent » (15 PC bureautiques testés, 75 s, après le jalon Contrôle des flux) en Classique, licence Automatisation en carrière. Les règles « tout le reste » et « trop-plein » reprennent le principe des répartiteurs programmables des jeux d’automatisation (par exemple [Smart Splitter](https://satisfactory.wiki.gg/wiki/Smart_Splitter) et [Programmable Splitter](https://satisfactory.wiki.gg/wiki/Programmable_Splitter) dans Satisfactory) ; noms, prix et règles exactes sont propres à Silicon Empire.
- Remplacer un convoyeur en posant un bâtiment dessus coûte le prix du bâtiment moins la moitié du prix payé pour le convoyeur.

## Cadence et recettes alternatives v0.28.0

- Cadence de 10 % à 100 %, plus 50 points par module de cadence (3 000 €, 3 au plus) : 250 % au maximum. Temps de lot divisé par la cadence. Puissance = puissance nominale × (cadence / 100)^1,5, arrondie au pour cent : 3 % à 10 %, 35 % à 50 %, 184 % à 150 %, 283 % à 200 %, 395 % à 250 %.
- Repère : dans Satisfactory, chaque fragment de puissance relève aussi la limite de 50 %, trois au plus (250 %), et la consommation suit un exposant d’environ 1,32 ([wiki du jeu, Clock speed](https://satisfactory.wiki.gg/wiki/Clock_speed), [Advanced clock speed](https://satisfactory.wiki.gg/wiki/Tutorial%3AAdvanced_clock_speed)). Silicon Empire garde le principe mais prend un exposant de 1,5 : sur-cadencer coûte plus cher, sous-cadencer économise davantage.
- v0.27.0 proposait cinq cadences fixes (50 à 150 %) avec une puissance proportionnelle ; les sauvegardes v27 gardent leur cadence, avec un module offert au-delà de 100 %.
- Prototypes : 1 200 ticks d’analyse ; 2 + n cartes électroniques en carrière, 10 + 5n PC bureautiques testés en Classique (n = prototypes déjà analysés). Chaque prototype propose deux alternatives verrouillées ; il en faut 8 en carrière et 3 en Classique pour toutes les débloquer. Les alternatives de la presse et de la graveuse sont ouvertes dès le départ.

| Machine | Recette standard | Recette alternative |
|---|---|---|
| Presse à condensateurs | 2 céramique + 1 cuivre, 12 s | 1 céramique + 2 cuivre, 15 s (ouverte) |
| Graveuse | 1 verre-époxy + 2 cuivre, 15 s | 2 verre-époxy + 1 cuivre, 12 s (ouverte) |
| Bobineuse | 2 cuivre + 2 ferrite, 20 s | 3 cuivre + 2 minerai de fer, 24 s |
| Ligne CMS | 1 circuit nu + 2 bobines + 1 transformateur, 30 s | 1 circuit nu + 4 bobines, 36 s |
| Fonderie mémoire | 1 wafer + 1 substrat, 15 s | 2 wafers, 21 s |
| Fonderie processeurs | 2 wafers + 1 substrat, 30 s | 3 wafers + 1 substrat, 24 s |
| Fonderie graphique | 2 wafers + 2 substrats, 30 s | 2 wafers + 1 substrat + 2 cuivre, 36 s |
| Fonderie de cuivre | 2 minerais, 6 s | 3 minerais, 3 s |
| Four à céramique | 2 sables, 6 s | 1 sable + 1 minerai de fer, 8 s |
| Four à ferrite | 2 minerais, 8 s | 3 minerais, 4 s |

## Terrains et extraction v0.26.0

| Terrain | Parcelles | Prix | Atouts |
|---|---:|---:|---|
| Ancien atelier | 4 | 10 000 € | — |
| Zone nord | 6 | 15 000 € | autoroute |
| Quai de la rivière | 6 | 15 000 € | rivière |
| Ancienne carrière | 4 | 14 000 € | quartz riche, cuivre et fer normaux |
| Parc d’activités | 9 | 20 000 € | autoroute, cuivre et quartz pauvres |

- Budget de départ : 10 000 € en plus du capital habituel (20 000 € de la ville en carrière). L’ancien atelier laisse donc 25 000 € en Classique, comme avant.
- Extracteur : une unité toutes les 60 ticks (3 s) sur un gisement normal, soit 20 par minute ; 10 sur un gisement pauvre, 40 sur un riche ; Mk2 ×2, Mk3 ×3. Raffineries : 2 minerais pour 1 matière première, en 6 s (cuivre, céramique) ou 8 s (ferrite).
- Inspiration : les jeux d’automatisation proposent aussi des gisements de pureté variable (par exemple ×0,5, ×1 et ×2 dans Satisfactory, selon [le wiki du jeu](https://satisfactory.wiki.gg/wiki/Resource_node)). Noms, recettes et cadences sont propres à Silicon Empire.

## Énergie v0.25.0

| Bâtiment | Prix | Capacité |
|---|---:|---|
| Panneau solaire (2 × 2) | 12 000 € | 40 kW de crête, 11 % en moyenne sur l’année |
| Batterie (1 × 2) | 10 000 € | 400 kWh, 80 kW |
| Onduleur | 3 000 € | 60 kWh, 60 kW, seulement pendant une coupure |

- Un jour de jeu dure 200 ticks (10 s) : un tick vaut 0,12 heure. Le soleil brille de 6 h à 18 h, en demi-sinusoïde ; la saison va de 25 % (décembre) à 100 % (juin) ; la météo garde 55 %. Résultat calculé : facteur de charge annuel moyen de 10,9 %, et rapport juin/décembre de 4,0.
- Repères : facteur de charge du solaire en 2023 de 8,5 % en Allemagne et 10,1 % au Royaume-Uni (Statistical Review of World Energy de l’Energy Institute, cité par [New Energy World](https://knowledge.energyinst.org/new-energy-world/article?id=139505)). Une simulation PVGIS d’une installation de 4 kWc en Allemagne donne environ 4,3 fois plus en juin qu’en décembre ([PVGIS](https://www.planeo.de/media/mediamanagment/default/pvgis-5-gridconnectedpv-50.548-9.694-undefined-crystsi-4kwp-10-38-opt-deg-0-opt-deg.pdf)) ; le rapport dépend fortement de l’inclinaison, d’environ 2,5 à 10 ([rechneronline](https://rechneronline.de/photovoltaics/compare-months.php)).
- La batterie coûte 25 € par kWh dans le jeu, bien moins que les packs lithium-ion réels (115 $ par kWh en moyenne en 2024 selon [BloombergNEF](https://about.bnef.com/insights/clean-energy/lithium-ion-battery-pack-prices-see-largest-drop-since-2017-falling-to-115-per-kilowatt-hour-bloombergnef/)), pour rester abordable avec le capital du jeu : c’est un choix d’équilibrage.
- Disjoncteur : au-delà de 120 % pendant 3 s, coupure de 10 s.

## Améliorations v0.24.0

| Bâtiment | Mk2 | Mk3 | Effet |
|---|---:|---:|---|
| Casier de stockage | 300 € | 600 € | place 40 → 80 → 160 |
| Entrepôt | 1 250 € | 2 500 € | place ×2 puis ×4 |
| Répartiteur / fusionneur | 75 € | 150 € | 2 puis 3 filtres / entrée prioritaire |
| Laboratoire | 2 500 € | 5 000 € | analyse ×1,5 puis ×2 |
| Direction | 5 000 € | 10 000 € | jalons +10 % / +20 %, grossiste en carrière +2 % / +4 % |

- Les routeurs ne limitent jamais un convoyeur : ils passent une unité par tick, alors qu’un tapis express en livre au plus 0,4 (vitesse 4 unités par tick, 10 unités d’écart entre deux pièces). Leur amélioration porte donc sur le tri, pas sur la vitesse.

## Marketing et réputation v0.23.0

| Campagne | Hausse de la demande (3 mois) | Prix (part d’un mois du marché) | Exemple : bobines de condensateurs |
|---|---:|---:|---:|
| Locale | +10 % | 5 % | 2 100 € |
| Nationale | +20 % | 12 % | 5 040 € |
| Internationale | +35 % | 25 % | 10 500 € |

- Repères : les budgets marketing représentaient en moyenne 7,7 % du chiffre d’affaires en 2024 selon l’enquête Gartner auprès des directeurs marketing ([Gartner, mai 2024](https://www.gartner.com/en/newsroom/press-releases/2024-05-13-gartner-cmo-survey-reveals-marketing-budgets-have-dropped-to-seven-point-seven-percent-of-overall-company-revenue-in-2024)). L’élasticité moyenne des ventes à la publicité est d’environ 0,12 à court terme ([Sethuraman, Tellis et Briesch, 2011](https://papers.ssrn.com/abstract=1866002)). Les hausses du jeu sont plus fortes, pour qu’une campagne se voie sur l’indice de prix : c’est un choix de jeu, pas une mesure.
- Réputation : 85 % du prix à 0, 100 % à 50, 110 % à 100 (par exemple 92 % à 25 et 105 % à 75).
- Pénurie : +50 % pendant 2 mois. Pendant la crise de 2021, certains prix de composants auraient augmenté d’environ 40 % en un trimestre (estimation de source secondaire, contestée : d’autres analyses parlent de hausses modestes des puces) ; les délais moyens de livraison ont atteint 15 semaines en février 2021 et ceux de Broadcom sont passés de 12,2 à 22,2 semaines en un an, soit presque le double ([Bloomberg, 2021](https://www.bloomberg.com/graphics/2021-semiconductors-chips-shortage/)), d’où la grève qui double les délais.
- Probabilités par mois : pénurie 6 %, grève 4 %, boom 6 % ; jamais deux événements du même type en même temps.

## Étage v0.22.0

- Convoyeur à l’étage : double du prix au sol (40 € → 80 €, 120 € → 240 €, 300 € → 600 €), pour les piliers ; même vitesse que le niveau correspondant.
- Rampe : 150 € par tuile, vitesse de l’express. Un pont minimal (rampe montante, un convoyeur à l’étage, rampe descendante) coûte 380 € avec un convoyeur simple, contre 500 € pour une paire de tunnels.

## Convoyeurs souples et quais v0.21.0

| Quai | Mk1 | Mk2 | Mk3 |
|---|---:|---:|---:|
| Réception : sorties | 1 | 2 | 3 |
| Réception : place (sans / avec grand quai) | 100 / 200 | 200 / 400 | 400 / 800 |
| Expédition : entrées | 1 | 2 | 3 |
| Expédition : unités rassemblées pour une route | 40 | 80 | 160 |
| Prix de l’amélioration (réception / expédition) | — | 2 100 € / 800 € | 4 200 € / 1 600 € |

- Amélioration : la moitié du prix du quai pour Mk2, son prix pour Mk3.
- Tunnel : 250 € par extrémité (le prix d’environ 6 tuiles de convoyeur simple) pour franchir jusqu’à 4 tuiles ; vitesse de l’express pour ne jamais ralentir une ligne.
- Remplacement d’un convoyeur par un autre niveau : prix neuf moins la moitié du prix payé, comme une démolition suivie d’une construction, mais sans perdre les unités.

## Édition de l’usine v0.20.0

- Démolition en zone : chaque équipement rembourse comme une démolition seule (la moitié du prix payé) ; les unités qu’il contient sont mises au rebut.
- Déplacement : gratuit et sans délai, contenu conservé. C’est un confort de construction : il évite de démolir (perte de la moitié du prix) pour réorganiser.
- Animation des tapis : 1 tuile par seconde à x1 pour le convoyeur simple (1 unité par tick, 20 unités par tuile, 20 ticks par seconde), 2 pour le rapide, 4 pour l’express.

## Transferts et coûts régionaux v0.19.0

| Région | Électricité industrielle (% de l’Europe de l’Ouest) |
|---|---:|
| Europe de l’Ouest, Europe de l’Est, Japon et Corée | 100 % |
| Brésil | 85 % |
| Chine | 67 % |
| Mexique | 65 % |
| Amérique du Nord, Inde | 55 % |

- Repères 2024 (AIE, cités par [Dawn](https://www.dawn.com/news/1896102/pakistans-industry-paying-double-power-costs-of-us-china-india)) : 6,3 c$/kWh aux États-Unis et en Inde, 7,7 c$ en Chine, 11,5 c$ en moyenne dans l’Union européenne. En Allemagne, le prix modélisé pour l’industrie sans réductions était de 16,77 c€/kWh en 2024 ([SMARD](https://www.smard.de/page/en/topic-article/213922/216044)). Les taux du Mexique, du Brésil, de l’Europe de l’Est, du Japon et de la Corée sont des estimations.
- Transferts : départ quotidien, au plus 40 unités par quai. Poids : PC 12 kg, boîtier 6 kg, matières premières et alimentations 2 kg, composants 1 kg (2 kg pour une bobine de condensateurs, 3 kg pour un transformateur). Exemple : 40 transformateurs de Chine vers l’atelier coûtent 36 € de fret en bateau (120 kg × 0,30 €) et 420 € en avion (120 kg × 3,50 €).
- Salaires : un opérateur à 1 000 € par mois coûte 200 € en Chine, 80 € en Inde.

## Sites constructibles v0.18.0

- Achats sur un site : prix de la boutique × taux « Matériaux » de la région (tableau de la carte du monde). Ventes au quai d’expédition d’un site : prix du grossiste × taux « Prix local ».
- Exemple en Chine : une bobine de condensateurs se vend 91 € sur place (65 % de 140 €), contre 140 € à l’atelier au prix de référence ; ses matières coûtent 59,50 € au lieu de 70 €. Le site est donc intéressant pour produire à bas coût, mais il faut encore rapatrier la production pour la vendre au prix de l’atelier (prochain volet) ou passer par la production gérée.
- L’électricité des sites s’ajoute à la facture mensuelle de l’atelier, au même tarif.

## Puces maison v0.17.0

| Puce | Fonderie | Matières | Coût des matières | Durée Mk1 | Grossiste | Boutique |
|---|---|---|---:|---:|---:|---:|
| Mémoire | 15 000 € | 1 wafer + 1 substrat | 55 € | 15 s | 60 € | 75 € |
| Processeur | 22 000 € | 2 wafers + 1 substrat | 95 € | 30 s | 160 € | 200 € |
| Puce graphique | 25 000 € | 2 wafers + 2 substrats | 110 € | 30 s | 210 € | 260 € |

- Un PC bureautique moderne avec processeur et mémoire maison coûte 70 € de pièces de moins : 220 € de processeur et de mémoire achetés contre 150 € de matières (95 € + 55 €), hors électricité et usure.
- Marchés : 200 puces mémoire, 100 processeurs et 60 puces graphiques par mois.

## Concurrence v0.16.0

| Marché | Demande / mois | Rivaux à l’entrée (part de la demande) |
|---|---:|---|
| Bobines de condensateurs | 300 | Helion 30 %, Xinhe 30 % |
| Circuits imprimés nus | 300 | Helion 25 %, Xinhe 35 % |
| Transformateurs | 240 | Helion 20 %, Kaori 25 %, Xinhe 20 % |
| Cartes électroniques | 120 | Norrland 20 %, Kaori 30 % |
| PC bureautiques | 60 | Vortek 35 %, Norrland 20 %, Xinhe 15 % |
| PC gaming | 30 | Vortek 25 %, Kaori 25 % |
| PC professionnels | 20 | Norrland 40 % |

- Indice cible = 100 + 40 × (demande − offre) / demande, borné de 60 à 130 ; l’indice du mois est la moyenne de l’ancien et de la cible.
- Exemple : 300 condensateurs demandés, 90 fournis par Helion en 1975 : la cible vaut 128 et l’indice passe à 114. Une presse Mk1 (25 bobines par mois) pèse peu ; dix presses Mk3 (750 par mois) font tomber l’indice vers 60.
- Rivaux : +10 % d’offre dès 105, −10 % sous 90, entre 5 % et 80 % de la demande. Guerres de prix : 4 à 10 % de chance par mois et par rival.

## Carte du monde v0.15.0

| Région | Ouverture | Usine | Salaires | Matériaux | Prix local | Bateau / avion | Fret bateau / avion |
|---|---:|---:|---:|---:|---:|---|---|
| Europe de l’Est | 1990 | 120 000 € | 30 % | 100 % | 75 % | 3 j (camion) / 1 j | 0,15 / 1,50 €/kg |
| Amérique du Nord | 1975 | 200 000 € | 85 % | 100 % | 105 % | 12 j / 2 j | 0,20 / 3,00 €/kg |
| Mexique | 1975 | 100 000 € | 15 % | 95 % | 70 % | 18 j / 2 j | 0,25 / 3,50 €/kg |
| Brésil | 1975 | 100 000 € | 20 % | 105 % | 70 % | 20 j / 2 j | 0,25 / 3,50 €/kg |
| Inde | 1991 | 100 000 € | 8 % | 95 % | 55 % | 25 j / 2 j | 0,25 / 3,00 €/kg |
| Chine | 1980 | 150 000 € | 20 % | 85 % | 65 % | 34 j / 3 j | 0,30 / 3,50 €/kg |
| Japon et Corée | 1975 | 250 000 € | 55 % | 90 % | 100 % | 36 j / 3 j | 0,30 / 4,00 €/kg |

- Pourcentages par rapport à l’Europe de l’Ouest. Frais fixes : 3 000 € par mois aux salaires de l’Europe de l’Ouest, multipliés par le taux de la région.
- Production mensuelle et main-d’œuvre (salaires de l’Europe de l’Ouest) : 100 bobines de condensateurs (30 €), 100 circuits nus (35 €), 80 transformateurs (40 €), 40 cartes électroniques (80 €), 30 PC bureautiques (60 €). Matériaux : matières premières au prix fournisseur, composants au prix du grossiste, pièces de PC de l’époque équipée.
- Exemple : une usine chinoise de condensateurs vendus au grossiste de l’atelier coûte 7 210 € par mois, fret compris, et rapporte 14 000 € : 6 790 € de marge. L’usine (150 000 €) est remboursée en 22 mois de jeu, soit moins de 2 heures à ×1.
- Poids : 2 kg par bobine, 1 kg par circuit ou carte, 3 kg par transformateur, 12 kg par PC emballé.

Repères (ordres de grandeur, arrondis pour le jeu) :
- Shanghai → Rotterdam : 32 jours au calendrier de Maersk, 30 à 40 jours selon les services ([Maersk, Asia–Europe](https://www.maersk.com/east-west-network/trans-suez/asia-europe), [Sino-Shipping](https://www.sino-shipping.com/de/versand-aus-china/laufzeiten/)). Shanghai → Los Angeles : 11 à 20 jours ([Flexport](https://www.flexport.com/rates/shanghai-china/los_angeles-ca-usa)). Les autres délais maritimes (Amérique du Nord, Mexique, Brésil, Inde) sont des estimations faites à partir des distances, sans source directe.
- Conteneur de 40 pieds Shanghai → Rotterdam : environ 2 100 à 4 000 $ en 2025-2026 ([Drewry WCI](https://www.drewry.co.uk/supply-chain-advisors/supply-chain-expertise/world-container-index-assessed-by-drewry)), soit quelques dizaines de centimes par kilo. Fret aérien Chine → Europe du Nord : 3,52 $/kg fin décembre 2025 ([STAT Times, données Freightos](https://www.stattimes.com/amp/air-cargo/global-air-cargo-rates-ease-after-peak-season-freightos-data-shows-1357688)).
- Salaires : la main-d’œuvre chinoise du textile est estimée à environ 7 $/h en 2024 ([preprints.org](https://www.preprints.org/manuscript/202610.0261/v1)), contre plusieurs dizaines de dollars en Europe de l’Ouest ([BLS](https://www.bls.gov/opub/ted/2009/mar/wk5/art01.htm), données anciennes). Les taux des autres régions sont des ordres de grandeur.
- Zone économique spéciale de Shenzhen approuvée le 26 août 1980 ([Wikipédia](https://en.wikipedia.org/wiki/Shenzhen_Special_Economic_Zone)) ; réformes indiennes à partir du 1er juillet 1991 ([Wikipédia](https://en.wikipedia.org/wiki/Economic_liberalisation_in_India)).

## Décor v0.14.0

| Élément | Prix | Effet |
|---|---:|---|
| Plante verte (1 × 1) | 80 € | +1 de moral par paie et par plante dans un bureau ou une salle de repos, 4 au plus |

Le bonus des plantes s’ajoute à celui des managers et de la salle de repos. Quatre plantes coûtent 320 € pour +4 de moral par mois : moins qu’un manager (+5, environ 1 500 € par mois), mais sans salaire.

## Époques v0.13.0

Un mois de calendrier dure une période de paie (5 minutes simulées, 6 000 ticks) : une année dure une heure à ×1 et 12 minutes à ×5.

| Époque | Année | Pièces du PC bureautique (prix unitaire) | Coût des pièces | Rééquipement |
|---|---:|---|---:|---:|
| Micro-ordinateurs 8 bits | 1975 | CPU 90 €, mémoire 4 Ko 130 €, disquettes 8" 110 €, carte S-100 60 €, alimentation linéaire 35 €, boîtier 45 € | 470 € | — |
| PC 16 bits | 1983 | CPU 110 €, 640 Ko 110 €, disque 10 Mo 115 €, carte ISA 8 bits 55 €, alimentation linéaire, boîtier de bureau | 470 € | 20 000 € |
| PC 32 bits | 1986 | CPU 150 €, 1 Mo 80 €, disque 40 Mo 95 €, carte ISA 16 bits 65 €, alimentation AT 35 €, boîtier tour 45 € | 470 € | 30 000 € |
| Multimédia et 3D | 1997 | CPU 160 €, 32 Mo 60 €, disque 4 Go 70 €, carte AGP 95 €, alimentation AT, boîtier tour (+ accélérateur 3D 220 € en gaming) | 465 € | 40 000 € |
| 64 bits double cœur | 2005 | CPU 170 €, 1 Go 45 €, disque 250 Go 60 €, carte PCI Express 105 €, alimentation 450 W, boîtier standard (+ carte 256 Mo 220 €) | 465 € | 50 000 € |
| Ère moderne | 2017 | Catalogue existant | 470 € | 60 000 € |

- Le coût des pièces d’un PC bureautique reste à 3 % près celui du PC moderne : le prix du contrat (650 €) garde la même marge quelle que soit l’époque. Le rééquipement est payé une fois par époque franchie.
- Obsolescence : −15 % par époque de retard sur le prix des nouveaux contrats, plancher à 40 % du prix. Un contrat de 10 PC bureautiques d’une époque de retard paie 5 525 € au lieu de 6 500 €, soit 975 € de moins : le rééquipement à 20 000 € se rembourse en une vingtaine de contrats.
- Gaming à partir de 1997 et professionnel à partir de 2005 : les modèles suivent l’arrivée des cartes 3D, puis des stations de travail 64 bits.

Repères historiques (noms de fabricants fictifs dans le jeu) :
- Altair 8800, janvier 1975 : processeur Intel 8080 à 2 MHz, bus S-100 ([Wikipédia, S-100 bus](https://en.wikipedia.org/wiki/S-100_bus), [Wikipédia, Altair 8800](https://en.wikipedia.org/wiki/Altair_8800)). Disquette 8 pouces lecture/écriture d’IBM en 1973 ([Wikipédia, History of the floppy disk](https://en.wikipedia.org/wiki/History_of_the_floppy_disk)).
- IBM PC XT, 8 mars 1983 : 8088 à 4,77 MHz, disque dur 10 Mo de série ([Wikipédia, IBM Personal Computer XT](https://en.wikipedia.org/wiki/IBM_Personal_Computer_XT)).
- Compaq Deskpro 386, septembre 1986 : premier PC à processeur 32 bits 80386, disque 40 Mo dans le modèle de base ([Wikipédia, Compaq Deskpro 386](https://en.wikipedia.org/wiki/Compaq_Deskpro_386)).
- Pentium II 233 MHz, 7 mai 1997 ([Intel, communiqué du 7 mai 1997](https://www.intel.com/pressroom/archive/releases/1997/DP050797.HTM)) ; chipset 440LX avec AGP, août 1997 ([Intel, communiqué du 25 août 1997](https://www.intel.com/pressroom/archive/releases/1997/CS082597.HTM)) ; 3dfx Voodoo, accélérateur 3D de 4 Mo, 1996.
- PCI Express sur les PC grand public avec les chipsets Intel 915/925, juin 2004 ([phys.org, juin 2004](https://phys.org/news/2004-06-intel-breakthrough-pc-technologies-digital.amp)) ; Athlon 64 X2 et Pentium D, mai 2005 ; GeForce 7800 GTX 256 Mo, 22 juin 2005 ([TechPowerUp](https://techpowerup.com/gpu-specs/geforce-7800-gtx.c127)).

## Rôles v0.12.0

| Rôle | Salaire (% opérateur) | Fréquence au vivier | Effet | Plafond |
|---|---:|---:|---|---:|
| Opérateur | 100 % | 30 % + 1er candidat | Tient une machine | — |
| Technicien | 110 % | 15 % | −2 × niveau d’usure toutes les 30 s | — |
| Magasinier | 90 % | 10 % | Réassort d’un quai (1 lot / 5 s au plus) | — |
| Chercheur R&D | 140 % | 9 % | +1 tick d’analyse par tick | 3 |
| Développeur | 130 % | 9 % | Tests −10 % | 3 |
| Concepteur | 130 % | 9 % | Améliorations −10 % | 3 |
| Manager | 150 % | 9 % | Moral +5 à la paie | 2 |
| Commercial | 120 % | 9 % | Prix de vente +5 % | 4 |

Un commercial de niveau 3 coûte environ 1 200 € par mois. Il rapporte 325 € par commande de 10 PC bureautiques (5 % de 6 500 €) et 5 % de chaque vente au grossiste : il devient rentable à partir de 4 commandes par mois, ou de 24 000 € de ventes au grossiste. Un technicien de niveau 3 retire 6 points toutes les 30 s, soit 60 points par mois de jeu. Cela compense l’usure d’une presse Mk1 qui tourne en continu (50 points par mois).

## Électricité, usure et niveaux v0.11.0

| Machine | Consommation Mk1 | Mk2 (×1,5) | Mk3 (×2) | Amélioration Mk2 | Amélioration Mk3 |
|---|---:|---:|---:|---:|---:|
| Établi d’assemblage | 10 kW | 15 kW | 20 kW | 3 000 € | 6 000 € |
| Banc de test | 8 kW | 12 kW | 16 kW | 3 500 € | 7 000 € |
| Emballeuse | 6 kW | 9 kW | 12 kW | 4 000 € | 8 000 € |
| Presse à condensateurs | 12 kW | 18 kW | 24 kW | 4 000 € | 8 000 € |
| Graveuse de circuits | 15 kW | 23 kW | 30 kW | 5 000 € | 10 000 € |
| Bobineuse | 15 kW | 23 kW | 30 kW | 5 500 € | 11 000 € |
| Ligne CMS | 30 kW | 45 kW | 60 kW | 12 000 € | 24 000 € |
| Laboratoire | 20 kW | — | — | — | — |

| Source | Prix | Puissance | Coût mensuel |
|---|---:|---:|---|
| Raccordement au réseau | 5 000 € | 150 kW | 12 € par kW consommé |
| Groupe électrogène | 8 000 € | 60 kW | 400 € |
| Câble | 5 € / tuile | — | — |

Quand un réseau mélange les deux sources, les groupes fournissent d’abord et le réseau facture le reste. Exemple : une presse et une graveuse en Mk1 (27 kW) sur le réseau coûtent 324 € par mois, contre 3 750 € de marge mensuelle ; un groupe électrogène devient rentable au-delà de 34 kW consommés en continu. L’usure arrête une machine Mk1 après 100 lots : 20 minutes simulées pour la presse, 50 minutes pour un établi d’assemblage.

## Carrière v0.10.0

| Prêt | Montant | Intérêts totaux | Mensualités | Mensualité |
|---|---:|---:|---:|---:|
| Démarrage | 20 000 € | 4 % | 24 | 866,67 € |
| Croissance | 50 000 € | 6 % | 24 | 2 208,34 € |
| Expansion | 100 000 € | 9 % | 36 | 3 027,78 € |

| Machine | Prix | Recette | Durée | Coût matières | Prix grossiste | Marge par mois |
|---|---:|---|---:|---:|---:|---:|
| Presse à condensateurs | 6 000 € | 2 céramique (25 €) + 1 cuivre (20 €) | 12 s | 70 € | 140 € | 1 750 € |
| Graveuse de circuits | 8 000 € | 1 stratifié (40 €) + 2 cuivre | 15 s | 80 € | 180 € | 2 000 € |
| Bobineuse | 9 000 € | 2 cuivre + 2 ferrite (30 €) | 20 s | 100 € | 240 € | 2 100 € |
| Ligne CMS | 25 000 € | 1 circuit nu + 2 condensateurs + 1 transformateur | 30 s | 320 € en matières | 900 € | 5 800 € |

Un mois de jeu dure 5 minutes simulées. Une première chaîne (quai de réception, machine, quai d’expédition, deux convoyeurs) coûte de 11 880 € à 14 880 € : le prêt de démarrage la finance. Une seule presse couvre deux fois sa mensualité. Les composants achetés à la boutique coûtent 30 % de plus que leur prix de vente : c’est une solution d’appoint, pas une source de profit. Les licences valent 20 000 € (spécialité), 40 000 € (CMS) et 80 000 € (ordinateurs). Ces valeurs sont des hypothèses de départ, à ajuster en jouant.

## Parcelles v0.9.1

| Achat | Prix | Total dépensé |
|---:|---:|---:|
| 1re parcelle | 10 000 € | 10 000 € |
| 2e | 15 000 € | 25 000 € |
| 3e | 20 000 € | 45 000 € |
| 6e | 35 000 € | 135 000 € |
| 12e (terrain complet) | 65 000 € | 450 000 € |

Une parcelle fait 32 × 32 tuiles : la première double presque l’espace utile pour 10 000 €, soit moins que la récompense de l’Entrepôt (10 000 €) qui ouvre l’achat. La suite sert d’objectif de long terme.

## Pièces v0.9.0

| Élément | Prix | Taille | Rôle |
|---|---:|---|---|
| Mur | 20 € | 1 × 1 | Ferme une pièce ; se trace au glisser |
| Porte | 150 € | 1 × 1 | Ferme une pièce comme un mur |
| Canapé | 400 € | 2 × 1 | 4 places en salle de repos |
| Machine à café | 600 € | 1 × 1 | Nécessaire à une salle de repos |
| Bureau de travail | 800 € | 2 × 1 | +1 candidat par vivier (3 au plus) |
| Filtre à air | 2 500 € | 1 × 1 | Avec un sol propre partout : salle blanche |
| Carrelage, parquet, sol propre | 10 €, 15 €, 40 € la tuile | — | Le sol propre est exigé en salle blanche |

Une pièce fait de 4 à 400 tuiles et ne touche pas le bord de la carte. Priorité des types : salle blanche, puis bureau, puis salle de repos. Une salle de repos de 12 tuiles avec un canapé et une machine à café coûte environ 1 500 € de murs, de porte et de mobilier (17 murs, une porte, un canapé, une machine à café). Elle couvre 4 employés. Une salle blanche autour d’un banc de test professionnel ramène les rebuts de 1 sur 8 à 1 sur 16, et jusqu’à 1 sur 64 avec la recherche et un opérateur de niveau 5. Les sols ne sont pas remboursés quand on les remplace.

## Personnel v0.8.0

| Niveau | Salaire de base / mois | Fourchette demandée | Durée d’un lot | Rebuts professionnels |
|---:|---:|---:|---:|---:|
| 1 | 600 € | 510 à 690 € | 125 % | 1 sur 8 |
| 2 | 800 € | 680 à 920 € | 110 % | 1 sur 8 |
| 3 | 1 000 € | 850 à 1 150 € | 100 % | 1 sur 8 |
| 4 | 1 300 € | 1 105 à 1 495 € | 90 % | 1 sur 12 |
| 5 | 1 700 € | 1 445 à 1 955 € | 80 % | 1 sur 16 |

Un mois dure 5 minutes simulées. Le vivier compte 5 candidats et change toutes les 3 minutes ; les niveaux 2 à 4 sortent le plus souvent. L’effectif est limité à 40. Un établi tenu par un opérateur de niveau 5 produit un PC bureautique toutes les 24 s au lieu de 30 s (12 s en Mk2). Les rebuts suivent la recherche Maîtrise de la qualité puis le niveau : 1 sur 16 devient 1 sur 32 au niveau 5.

En progression, le personnel devient obligatoire au jalon Conditionnement (récompense 12 000 €). Trois machines de production tenues par les opérateurs de base coûtent 2 400 € par mois. Hypothèse à vérifier en partie : les ventes de PC emballés, ouvertes au même jalon, couvrent cette charge.

## Boutique v0.7.0

| Lots d’un même composant dans le panier | Remise |
|---:|---:|
| 1 à 4 | 0 % |
| 5 à 9 | 5 % |
| 10 à 20 | 10 % |

La remise s’applique après le tarif du fournisseur : 10 lots de processeurs chez Relais Fret coûtent 18 000 € × 0,85 × 0,90 = 13 770 €, au lieu de 18 000 € chez Circuit Direct sans remise. Le quai de réception (100 unités, 200 après Quai agrandi) limite un panier à 10 lots, 20 avec la recherche. La plus forte remise demande donc tout le quai pour un seul composant. Le prix est arrondi au centime inférieur par ligne.

## Monnaies d’affichage v0.6.1

Toute l’économie est calculée en euros. L’interface convertit avec des taux fixes, arrondis depuis les cours de référence de la BCE de novembre 2026.

| Devise | Taux pour 1 € | Capital initial affiché | Langue par défaut |
|---|---:|---:|---|
| Euro (EUR) | 1 | 25 000 € | français, espagnol, allemand ; anglais en Irlande et à Malte |
| Dollar américain (USD) | 1,12 | 28 000 $ | anglais hors Royaume-Uni, Irlande et Malte |
| Livre sterling (GBP) | 0,83 | 20 750 £ | anglais au Royaume-Uni |
| Yuan (CNY) | 7,40 | 185 000 ¥ | chinois simplifié |
| Yen (JPY) | 178 | 4 450 000 ¥ | japonais |

Les prix ne sont pas adaptés au pouvoir d’achat local : seul l’affichage change.

## Catalogue de construction v0.1

| Équipement | Emprise au nord | Coût |
|---|---:|---:|
| Casier de stockage | 1 × 1 | 600 € |
| Établi d’assemblage | 2 × 2 | 1 800 € |
| Banc de test | 2 × 1 | 2 400 € |
| Quai de réception | 3 × 2 | 4 200 € |
| Convoyeur | 1 × 1 | 40 € |
| Répartiteur | 1 × 1 | 150 € |
| Fusionneur | 1 × 1 | 150 € |

Les coûts sont fictifs et réglables dans `packages/game-data/src/construction.ts`. Un exemplaire de chaque équipement coûte 9 000 €, laissant 16 000 € de capital. Un placement refusé ou une rotation laisse le solde intact.

Le remboursement de démolition vaut 50 % du prix effectivement payé, arrondi au centime inférieur. La différence reste une dépense de l’atelier. Pour un casier acheté à 600 €, le remboursement est de 300 € et la dépense définitive de 300 €.

## Production et progression v0.3

| Recette | Machine | Entrées | Durée |
|---|---|---|---:|
| PC bureautique assemblé | Établi d’assemblage | processeur, barrette, SSD, carte mère, alimentation, boîtier | 30 s |
| PC bureautique testé | Banc de test | PC assemblé | 10 s |
| PC bureautique emballé | Emballeuse (3 000 €) | PC testé, carton (3 €) | 8 s |

Chaque machine garde deux lots d’entrées et deux produits finis. Le PC bureautique n’utilise pas de carte graphique (GPU intégré) : 470 € de pièces.

| Palier | Jalon | Pièces à livrer | Débloque | Récompense |
|---|---|---|---|---:|
| 0 | Poste de montage | 10 boîtiers, 10 alimentations (1 000 €) | Établi d’assemblage | 1 500 € |
| 0 | Contrôle qualité | 5 PC assemblés (2 350 €) | Banc de test | 5 000 € |
| 0 | Flux maîtrisés | 10 PC testés (4 700 €) | Répartiteur, fusionneur | 7 500 € |
| 1 | Conditionnement | 20 PC testés (9 400 €) | Emballeuse, carton | 12 000 € |
| 1 | Entrepôt | 15 PC testés, 30 barrettes (8 250 €) | Entrepôt (2 500 €, 200 unités) | 10 000 € |
| 2 | Convoyeurs rapides | 20 PC emballés (9 460 €) | Convoyeur rapide (120 €) | 12 000 € |
| 2 | Subvention régionale | 30 PC emballés (14 190 €) | — | 25 000 € |

Au départ : Direction (gratuite, une seule), quai, casier, convoyeur, et les sept composants. Chaque récompense dépasse le prix des pièces demandées : un joueur qui garde de quoi acheter les pièces d’un jalon ne peut pas se bloquer. Il n’existe pas encore d’autre revenu (ventes en v0.4) : dépenser tout son capital en constructions peut bloquer la partie.

## Contrat phare et production gaming v0.3.1

| Objectif | Accès | Livraison | Coût des pièces | Récompense |
|---|---|---:|---:|---:|
| Contrat phare de l’Université de Valmont | Convoyeurs rapides et Subvention régionale terminés | 50 PC bureautiques emballés | 23 650 € | 38 000 € |
| Tournoi de Valmont | Contrat phare terminé | 20 PC gaming emballés | 14 060 € | 22 000 € |

Le contrat ouvre le palier 3. Cinquante PC correspondent à cinq lots par composant et demandent 25 minutes d’assemblage sur un seul établi à ×1. Plusieurs lignes réduisent le temps au prix d’un investissement supplémentaire.

Le modèle gaming ajoute une carte graphique 8 Go aux pièces de la recette bureautique. Il prend 45 s à assembler, 15 s à tester et 8 s à emballer. Un PC gaming emballé coûte 703 € en pièces et carton.

## Postes professionnels v0.3.2

Le tournoi de Valmont débloque le kit mémoire 32 Go (95 €) et le SSD 2 To (100 €). Ces composants remplacent la barrette 16 Go et le SSD 1 To de la recette gaming. Un poste professionnel coûte 800 € en pièces. Il prend 60 s à assembler, 20 s à tester et 8 s à emballer avec un carton à 3 €.

Le contrôle écarte chaque huitième poste à l’échelle de l’atelier. Chaque sortie possède un tampon de deux unités. Une ligne qui démarre produit ses dix premiers PC conformes à partir de onze postes assemblés. L’Institut Sorel paie 20 000 € pour ces dix produits emballés.

## Recherche et machines Mk2 v0.6.0

Le laboratoire R&D coûte 5 000 € et s’ouvre au jalon Contrôle qualité. Il n’a pas de stock propre : il n’accepte que les pièces encore attendues par le projet actif. Un seul projet reçoit des pièces à la fois ; les pièces déjà livrées à un projet mis en pause restent acquises. Une seule analyse tourne à la fois. Un nouveau projet peut recevoir ses pièces pendant l’analyse du précédent.

| Projet | Prérequis | Pièces | Coût des pièces | Analyse | Effet |
|---|---|---|---:|---:|---|
| Assemblage rapide | Flux maîtrisés | 20 PC bureautiques testés | 9 400 € | 60 s | Établi Mk2 |
| Tests automatisés | Conditionnement, Assemblage rapide | 15 PC bureautiques emballés | 7 095 € | 60 s | Banc de test Mk2 |
| Emballage continu | Tests automatisés | 25 PC bureautiques emballés | 11 825 € | 60 s | Emballeuse Mk2 |
| Quai agrandi | Entrepôt | 30 PC bureautiques testés | 14 100 € | 90 s | Quai de réception : 100 → 200 unités |
| Convoyeurs express | Contrat phare · Université de Valmont | 15 PC gaming emballés | 10 545 € | 120 s | Convoyeur express (300 €, 4 × la vitesse de base) |
| Maîtrise de la qualité | Postes de travail de l’Institut Sorel | 8 PC professionnels emballés | 6 424 € | 120 s | Rebuts professionnels : 1 sur 8 → 1 sur 16 |

| Amélioration Mk2 | Prix | Effet |
|---|---:|---|
| Établi d’assemblage | 3 000 € | Durée d’un lot divisée par deux (arrondi au tick supérieur) |
| Banc de test | 3 500 € | Idem |
| Emballeuse | 4 000 € | Idem |

Le prix de l’amélioration s’ajoute au prix payé de la machine : la démolition d’une machine Mk2 rembourse la moitié du total. Les projets ne versent pas de récompense : leur valeur est le gain de débit. Un établi Mk2 double la cadence pour 3 000 €, moins qu’un second établi (1 800 €) plus sa chaîne d’alimentation et la place qu’elle occupe. Ces valeurs sont des hypothèses de départ, à ajuster après des parties de test.

## Logistique v0.2 (tranche 1)

| Paramètre | Valeur |
|---|---:|
| Capacité du quai de réception | 100 unités |
| Capacité du casier de stockage | 40 unités |
| Vitesse d’un convoyeur | 1 tuile/s à ×1 |
| Unités par tuile de convoyeur | 2 |
| Débit d’un convoyeur | 2 unités/s à ×1 |
| Lot d’achat | 10 unités identiques |

Un répartiteur ou un fusionneur tient une seule unité à la fois et la transmet au tick suivant : il ne réduit pas le débit d’un convoyeur. Le filtre est gratuit et modifiable à tout moment. Une ligne tracée coûte 40 € par tuile.

Le quai sort par le port situé sous sa flèche. Le casier reçoit par l’arrière et sort par sa flèche. Un convoyeur coûte peu pour encourager l’essai de tracés, mais sa démolition rembourse aussi 50 %.

## Composants v0.2

| Composant | Fabricant fictif | Prix unitaire | Lot |
|---|---|---:|---:|
| Processeur 8 cœurs K8 | Arkelis | 180 € | 1 800 € |
| Carte graphique 8 Go V8 | Voltrane | 230 € | 2 300 € |
| Barrette 16 Go | Mnemora | 40 € | 400 € |
| SSD 1 To | Stratavault | 55 € | 550 € |
| Carte mère ATX B4 | Ferrolux | 95 € | 950 € |
| Alimentation 650 W | Kelvane | 55 € | 550 € |
| Boîtier standard | Carrène | 45 € | 450 € |

Un exemplaire de chaque pièce coûte 700 €, soit une marge brute indicative de 199 € pour un Gaming X1 vendu 899 €, avant main-d’œuvre, test et emballage. Ces valeurs restent à équilibrer avec la production (v0.3) et les ventes (v0.4). La commande est livrée immédiatement au quai : les délais et fournisseurs multiples arrivent en v0.4.

Les unités présentes dans un équipement démoli sont mises au rebut et comptées dans le registre, sans remboursement. Le dialogue de démolition annonce leur nombre.

Les délais de production et le calcul des marges relèvent des jalons de production et de vente.
