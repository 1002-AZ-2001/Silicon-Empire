# Roadmap et validation

## 20. Périmètre MVP
Départ proposé : 25 000 €, atelier vide, carte 64 × 64, catalogue limité, un fournisseur, commandes simples et trois catégories de PC (bureautique, gaming, professionnel). Priorité : boucle de production et vente réellement jouable.

Obligatoire : menu, nouvelle partie, caméra/zoom, grille, placement/rotation/démolition, convoyeurs, stocks, achats, Product Designer, assemblage, test, emballage, expédition, commandes, finances, pause/vitesses, sauvegarde/chargement et Docker.

Exclus : multijoueur, semi-conducteurs, histoire, employés autonomes, IA concurrente complexe, IT détaillée, réseau électrique complet, international, multisite, hors ligne et microtransactions. Ces fonctions restent dans la vision, pas dans les premières tâches.

## 21. Jalons
| Version | Livrable |
|---|---|
| Phase 0 | Dépôt, TypeScript/Phaser/React/Vite, lint, tests, types et documentation. |
| 0.1 | Menu, carte, caméra, zoom, placement, rotation, démolition, inspection et sauvegarde. |
| 0.2 | Catalogues, inventaires, convoyeurs, ports, répartiteurs, saturation et items animés. |
| 0.3 | Recettes, assembleurs, tests, emballage, quais et états machines. |
| 0.4 | Product Designer, fournisseurs, commandes, coûts, marges, tableau financier. |
| 0.5 | MVP : Docker, tutoriel, sauvegardes finalisées, tests et optimisation. |
| 0.6 | Électricité, recherche, maintenance, pannes, machines améliorées. |
| 0.7 | Employés, bureaux, prêts, marketing, réputation et événements. |
| 0.8 | Backend, comptes, sauvegardes distantes et administration. |
| 0.9 | Matières premières, PCB, RAM, stockage et composants. |
| 1.0 | CPU/GPU, recherche avancée, concurrence, IT et multisite. |
La roadmap est indicative et révisable selon les tests de gameplay.

La phase 0 et la v0.1 couvrent le socle de développement et la construction jouable.

La v0.2 est livrée en deux tranches :

- **Tranche 1 (réalisée)** : horloge à pas fixe avec pause, ×1, ×2 et ×5 ; catalogue de composants ; commande d’un lot au quai ; inventaires ; ports ; convoyeurs droits orientés, virages par enchaînement, saturation et remontée des blocages ; unités animées par interpolation ; mise au rebut comptabilisée ; sauvegarde v2 et migration v1.
- **Tranche 2 (réalisée en 0.2.1)** : répartiteurs et fusionneurs à alternance stable, filtre sur le répartiteur, tracé des convoyeurs au glisser, virages, signalement des convoyeurs sans destination.
- **Reste à faire** : insertion latérale au bon endroit de la bande (une unité qui entre par le côté d’un convoyeur droit apparaît encore à l’arrière de la bande) et transmission directe entre deux nœuds adjacents.

L’assembleur et le banc de test restent sans ports ni inventaire jusqu’à la v0.3.

**v0.3.0 (réalisée)** : production (assemblage, test, emballage), voyants d’état, Direction et progression par paliers 0 à 2, mode bac à sable. La progression reprend la mécanique des jeux d’automatisation (paliers, jalons payés en pièces, grands projets qui ouvrent les paliers suivants), avec des noms et un thème originaux.

**v0.3.1** livre le contrat phare de l’Université de Valmont. La Direction reçoit 50 PC bureautiques emballés et débloque la gamme gaming et son premier objectif au palier 3.

**v0.3.2** ouvre le palier 4 après le tournoi de Valmont. La gamme professionnelle ajoute le contrôle qualité et le tri des rebuts. L’Institut Sorel commande 10 PC professionnels conformes et emballés.

**v0.4.0** introduit le quai d’expédition, les commandes répétables et le tableau financier. Le règlement arrive à la dernière unité livrée.

**v0.4.1** ajoute la conception d’un modèle sur mesure, ses révisions et des fournisseurs aux prix et délais distincts.

**v0.5.0** ajoute le guide d’atelier, l’import et l’export JSON, et l’auto-hébergement via Docker Compose.

**v0.6.0** livre la recherche au laboratoire R&D et les machines Mk2. **v0.6.1** affiche les montants dans la monnaie de la langue ou celle choisie au menu.

**v0.7.0** ajoute la boutique : catalogue, panier multi-composants, remises de volume et commande atomique vers un quai.

**v0.8.0** ajoute le personnel : vivier de candidats, affectation aux machines, salaires mensuels, moral et opérateurs exigés en progression.

**v0.9.0** ajoute les murs, les portes, les sols, le mobilier et les pièces fonctionnelles détectées automatiquement (salle blanche, bureau, salle de repos).

**v0.9.1** agrandit le terrain à 128 × 128 tuiles et vend les parcelles voisines de l’atelier.

**v0.10.0** ajoute le mode Carrière (prêt, spécialité, composants, licences, vente au grossiste) et le tutoriel guidé.

**v0.11.0** ajoute l’électricité (câbles, réseau, groupe électrogène, factures), l’usure et les réparations, le niveau Mk3, la construction triée par onglets et la recherche dans la boutique.

**v0.12.0** ajoute les rôles des employés (opérateur, technicien, magasinier avec réassort, chercheur, développeur, concepteur, manager, commercial), les postes informatiques et le menu Entreprise.

**v0.13.0** ajoute les époques en carrière : année de départ (1975, 1985, 1995, 2005 ou 2017), calendrier, six générations de pièces, rééquipement des chaînes et obsolescence.

**v0.14.0** ajoute le paysage autour de l’usine (route, champs, arbres), les saisons et la plante verte.

**v0.15.0** ajoute la carte du monde en carrière : 8 régions, une usine par région, production mensuelle aux coûts locaux, transport par bateau ou avion.

**v0.16.0** ajoute les concurrents en carrière : marchés, rivaux fictifs, indice de prix mensuel et guerres de prix.

**v0.17.0** ajoute les puces maison : licence Semi-conducteurs, fonderies de mémoire, de processeurs et de puces graphiques, marchés de puces et puces de l’entreprise dans les PC.

**v0.18.0** donne un terrain constructible à chaque usine à l’étranger (premier volet des usines constructibles).

**v0.19.0** termine les usines constructibles : routes et transferts entre sites par bateau ou avion, salaires et électricité régionaux, personnel sur les sites.

**v0.20.0** améliore l’édition : démolition de plusieurs équipements par glisser, outil Déplacer (gratuit, avec le contenu) et convoyeurs redessinés et animés.

**v0.21.0** ajoute le raccordement automatique des lignes de convoyeurs, les tunnels (entrée et sortie, jusqu’à 4 tuiles) et les quais de réception et d’expédition Mk2 et Mk3 (un port de plus et deux fois plus de place à chaque niveau).

**v0.24.0** relie directement les machines aux répartiteurs et fusionneurs, étend les améliorations Mk2/Mk3 (stockage, entrepôt, routeurs, laboratoire, Direction) et ajoute des statistiques dans la barre du haut.

**v0.26.0** fait commencer la partie par l’achat d’un terrain à Valmont, ajoute les vues Monde, Ville et Usine, et l’extraction de minerais (gisements, extracteurs, raffineries).

**v0.27.0** ajoute les cadences réglables, les recettes alternatives de la presse et de la graveuse, le débit par produit et un planificateur avec diagnostic sur le site affiché.

**Refonte tycoon (branche `refonte/tycoon-pc`)** : prototype d’un tycoon de marque informatique qui remplace, dans cette branche, le jeu d’usine. Voir [TYCOON.md](TYCOON.md). Les jalons ci-dessous décrivent le jeu d’usine de `main`.

**v0.32.1** refait l’interface en thème clair et coloré (barre de construction en bas, catégories colorées), ajoute infobulles, calques Énergie et Production, mini-carte et un menu principal avec une usine en 3D. **v0.32.2** passera les vues Ville et Monde en 3D.

**v0.32.0** remplace la carte 2D par une vue 3D en temps réel (Three.js) : isométrique tournante ou vue de dessus, bâtiments en volume, tapis animés, décor saisonnier, ombres. La refonte de l’interface suit en v0.32.x.

**v0.31.0** ajoute les contrats (tableau mensuel, quai réservé, échéance) et une chaîne de missions, les fluides par tuyau (pompes, pressuriseur, réservoirs), onze machines à recettes, six centrales électriques et quatre branches de déblocage.

**Prochaines étapes choisies** : v0.32 refait l’interface (inspiration jeux de gestion urbaine, sans reprise d’éléments) avec une vue 3D en temps réel ; v0.33 ajoute un monde aléatoire par graine (relief, rivières, gisements), l’installation en trois étapes, des bâtiments de niveau 1 à 5, le trafic et une ville vivante.

**v0.30.0** porte le quai de réception jusqu’en Mk5 (5 sorties, 1 600 unités), avec sorties réservées par composant, réassort de 4 à 8 articles et jusqu’à 5 lots, et déchargement prioritaire des livraisons économiques.

**v0.29.0** agrandit les tampons des machines (4/6/8 lots selon le niveau), permet de retirer ou revendre les objets d’une machine, ajoute le répartiteur intelligent (règles par sortie, trop-plein) et le remplacement des convoyeurs par un bâtiment posé dessus.

**v0.28.0** réunit les deux versions de la cadence : cadence libre (modules de cadence), les recettes alternatives débloquées par prototypes, les taux par minute, le planificateur, les routeurs collés à tout bord d’un bâtiment, une deuxième entrée pour les machines à plusieurs ingrédients, les rampes automatiques de l’étage, et des cartes Monde et Ville redessinées avec un fil de navigation.

**v0.25.0** ajoute l’énergie avancée : panneaux solaires (jour, nuit et saisons), batteries, onduleurs, disjoncteur et panneau Énergie.

**v0.23.0** ajoute en carrière le marketing (campagnes par marché), la réputation (contrats à l’heure, rebuts) qui module les prix, et des événements (pénurie, grève des fournisseurs, boom de la demande).

**v0.22.0** ajoute l’étage : convoyeurs sur piliers au-dessus des convoyeurs, des routeurs, des murs et des portes (pas des machines), rampes montante et descendante d’une tuile, touche E pour construire à l’étage.

Ordre retenu ensuite, une version par étape : carte du monde avec usines et transport, puces (semi-conducteurs) et chaîne complète jusqu’aux ordinateurs en carrière, une carte du monde pour ouvrir des usines dans d’autres pays, conception de composants maison (CPU, GPU, RAM, carte mère), concurrents simulés sur le marché. L’électricité, la maintenance et le confort de construction suivront.

La version 0.2.0 publie la tranche 1 avec l’application de bureau (Windows, Debian, Arch, AppImage) et ses mises à jour. La version 0.2.1 publie la tranche 2.

## 22. Tests et critères d’acceptation
- Placement sur tuile libre ; refus collision, limites ou fonds insuffisants ; rotation correcte.
- Transfert valide entre ports/convoyeurs, saturation et conservation des ressources.
- Machine sans ingrédients bloquée ; sortie pleine bloquée ; consommation et résultat corrects.
- Configuration invalide refusée ; BOM et révisions préservées.
- Livraison et paiement corrects ; pas de paiement double.
- Sauvegarde/rechargement en milieu de cycle ; import invalide rejeté sans perte.
- Même état de simulation pour mêmes commandes, seed et nombre de ticks, indépendamment de la vitesse.
- Compilation, lint, tests unitaires et tests navigateur réels si disponibles.

Scénario MVP : nouvelle partie → achat → construction → configuration PC → assemblage → test → emballage → livraison → paiement → agrandissement → sauvegarde → fermeture navigateur → rechargement fidèle. Aucun recours à une modification manuelle du code ou des données.

## 23. Première mission Codex
Commencer exclusivement par phase 0 et v0.1. Inspecter les fichiers et modifications existants. Initialiser l’application TypeScript/Phaser/React/Vite et les outils de qualité. Mettre à jour les docs et définir le modèle de monde. Développer menu, nouvelle partie, carte interactive, zoom, caméra, barre de construction, aperçu de placement, machines orientables et supprimables, panneau d’inspection, sauvegardes IndexedDB, tests et build. Les machines peuvent être des entités constructibles sans production à ce stade, mais ne pas prétendre que leurs fonctions futures sont réalisées.

Vérifier les actions de construction, les coûts, les contrôles et la restauration réelle. Tester le navigateur si possible. Ne pas se limiter à un plan : implémenter dans le dépôt. Ne pas commencer les convoyeurs simulés, l’économie complète ou le backend avant validation de v0.1.

Livrer : résumé, fichiers modifiés, décisions, commandes de démarrage, résultats réels des tests, limites et prochaine étape recommandée. Aucun push ou déploiement externe sans autorisation.
