# Silicon Empire — prototype tycoon de marque informatique

Branche `refonte/tycoon-pc`. Le jeu d’usine (convoyeurs, carte 3D) reste sur `main` et dans la release v0.32.1, qui servent de point de retour. Son code est encore dans le dépôt mais n’est plus affiché.

## Boucle de jeu

1. **Nouvelle partie** : 150 000 € de trésorerie, l’écran de conception d’un premier PC s’ouvre.
2. **Public** : bureautique (prix et silence) ou gaming (performances d’abord, bruit ensuite).
3. **Configuration** : nom, processeur, graphismes, refroidissement. La fiche affiche en direct le coût unitaire, les performances face à l’objectif du public, le bruit en charge face à son seuil de confort, la chaleur et l’attrait du PC pour ce public.
4. **Prix et série** : la marge unitaire, l’investissement (série + 5 000 € de lancement) et la trésorerie restante s’affichent ; le lancement débite l’investissement une fois.
5. **Vente** : 30 jours, environ 24 s à ×1 (pause, ×2, ×4). Chaque jour vend des unités entières et les encaisse aussitôt ; la partie est enregistrée après chaque jour. À la fin, les invendus partent chez un revendeur à 30 % de leur coût.
6. **Rapport** : vendus, invendus, recettes, revente, investissement et résultat ; les facteurs du résultat avec les ventes qu’ils ont coûtées ou apportées ; trois avis de clients ; une piste pour la révision suivante ; la comparaison avec la révision précédente. **Réviser ce modèle** rouvre sa fiche (même prix et même série) pour la révision suivante.

## Règles (packages/tycoon)

- `buildStats` : coût = base (mémoire, SSD, carte mère, alimentation, boîtier du catalogue de l’usine, plus 30 € d’assemblage) + pièces ; performances = somme des pièces ; chaleur = processeur + graphismes ; bruit = bruit au repos du refroidissement + 20 dB par 100 % de charge au-delà de 50 % de sa capacité.
- `fitFor` : performances / objectif du public (plafond 120 %) ; silence = 1 sous le seuil de confort, 0 au-delà de la tolérance ; attrait = pondération du public.
- `launchDemand` : acheteurs du premier jour = acheteurs/jour × attrait² × (prix de référence / prix)^élasticité. L’intérêt baisse de 3 % par jour. Les ventes cumulées sont arrondies vers le bas et plafonnées à la série : un même lancement se vend toujours de la même façon.
- `launchReport` : chaque facteur est chiffré en rejouant la vente avec ce point idéal pour le public (performances à l’objectif, silence parfait, prix de référence), dans la même série. Rupture de stock et invendus sont signalés à part.
- Sauvegarde : `localStorage` (`silicon-empire:tycoon`, format v1 validé par zod). Au chargement, la partie est rejouée depuis le début : trésorerie, jours et ventes doivent correspondre exactement, sinon la sauvegarde est refusée.

## Équilibrage initial (`packages/tycoon/src/catalog.ts`)

| Pièce | Prix | Perf. | Chaleur | Refroidissement |
|---|---:|---:|---:|---|
| Arkelis A4 | 90 € | 25 | 35 W | |
| Arkelis R8 (catalogue de l’usine) | 180 € | 45 | 65 W | |
| Arkelis X12 | 330 € | 60 | 105 W | |
| Graphismes intégrés | 0 € | 5 | 0 W | |
| Voltrane G8 (catalogue de l’usine) | 230 € | 30 | 120 W | |
| Voltrane G16 | 520 € | 45 | 220 W | |
| Ventirad d’origine | 15 € | | | 140 W, 30 dB |
| Ventirad tour | 55 € | | | 260 W, 26 dB |
| Watercooling 240 mm | 120 € | | | 360 W, 24 dB |

| Public | Acheteurs/jour | Prix de référence | Élasticité | Objectif perf. | Confort / tolérance | Poids perf. / silence |
|---|---:|---:|---:|---:|---|---|
| Bureautique | 12 | 700 € | 2 | 35 | 28 dB / +15 dB | 0,35 / 0,65 |
| Gaming | 6 | 1 400 € | 1,5 | 80 | 32 dB / +25 dB | 0,70 / 0,30 |

Scénario vérifié (tests et navigateur) : Nova G1 gaming, Arkelis R8 + Voltrane G16, 1 499 €, 100 PC.

| Révision | Refroidissement | Bruit | Coût unitaire | Vendus | Résultat |
|---|---|---:|---:|---:|---:|
| 1 | d’origine | 60,7 dB | 1 035 € | 67 | +2 196 € |
| 2 | tour | 37,9 dB | 1 075 € | 100 (épuisé jour 26) | +37 400 € |

## À éprouver en jouant

- Le bruit pèse-t-il trop ou pas assez ? Avec ces valeurs, le refroidissement d’origine sous une carte haut de gamme est presque rédhibitoire (silence 0) : le choix est peut-être trop évident.
- Le public bureautique : à 12 acheteurs/jour et 700 €, une série de 100 PC simples s’écoule vite ; le prix de référence et l’élasticité 2 rendent-ils la baisse de prix trop rentable ?
- L’attrait au carré : il sépare nettement un bon PC d’un moyen ; un exposant plus faible rendrait les compromis plus fins.
- La revente à 30 % et les 5 000 € de lancement : la prudence (petites séries) est-elle trop récompensée ?
- 30 jours de vente et 3 % de baisse d’intérêt par jour : le rythme d’un lancement (24 s à ×1) convient-il ?
- La piste du rapport ne cite que le premier facteur négatif ; faut-il en proposer deux ?

## Limites du prototype

- Un seul lancement en vente à la fois ; pas de concurrence, de réputation ni d’époques.
- Pas encore de composants conçus par la marque (premier candidat : un ventirad silencieux).
- Le code et les tests e2e du jeu d’usine ne sont plus exécutés dans cette branche (les tests unitaires de la simulation de l’usine passent toujours).
