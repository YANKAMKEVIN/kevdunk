# Toits Brûlants

Basket **streetball arcade 3 contre 3** sur les toits d'une grande ville, jouable dans le navigateur, sur ordinateur comme sur téléphone.

**Jouer :** https://yankamkevin.github.io/kevdunk/

## Le jeu

- **Demi-terrain, règles de la rue** : un panier derrière l'arc vaut 2 points, les autres 1. Après un rebond défensif ou une interception, il faut **sortir la balle** derrière l'arc avant de marquer. 14 secondes par possession.
- **Tir à la jauge** : maintenir le bouton, relâcher dans la zone bleue. Une relâche parfaite change tout ; la gêne du défenseur, la distance et la fatigue comptent aussi. Près du cercle, c'est un **dunk**.
- **Défense** : contres (saut au bon moment), interceptions, changement de défenseur.
- **En feu** : trois paniers d'affilée et le joueur s'embrase.
- **La Tournée** : 8 toits (Garage, Laverie, Marché de nuit, Château d'eau, Gare de triage, Port, Tour Radio, Sommet), 8 crews de niveau croissant, 3 objectifs-étoiles par toit, recrutement d'un joueur chez chaque crew battu (effectif de 6), entraînement des 8 caractéristiques avec le respect gagné, puis saisons suivantes plus dures.
- **Réalisation télé** : en portrait, la caméra cadre serré et suit la balle ; sur un dunk, un contre ou le panier de la victoire, coup de zoom vers le cercle, ralenti et onde de choc au sol. Le public du toit saute en vague à chaque panier, le téléphone vibre sur vos dunks. Tout se coupe en mouvements réduits.
- **Concours de tirs** (5 chariots, ballon doré à 2 points, 60 s), **match rapide**, **13 succès**.

Commandes : ZQSD/flèches, **K/Espace** tir ou contre, **J** passe ou vol, **Maj** turbo, **L** changer, **Échap** pause. Manette et tactile (joystick dynamique + boutons) pris en charge.

![Avant / après sur mobile](docs/captures/mobile-avant-apres.webp)

## Appli Android

L'APK se télécharge depuis le téléphone : <https://github.com/yankamkevin/kevdunk/releases/latest/download/kevdunk.apk> (l'ouvrir, puis autoriser l'installation).

- Plein écran, écran toujours allumé, icône et écran de démarrage tirés de l'illustration du titre (le dunk au-dessus des toits).
- Commandes tactiles : joystick sous le pouce gauche, boutons Tir, Passe, Turbo et Changer à droite.
- Bouton retour :
  - en plein match, il met en pause, puis reprend (jamais d'abandon accidentel) ;
  - pendant le concours de tirs, il l'abandonne et ramène au menu ;
  - ailleurs, il fait comme le bouton « Retour » de l'écran ;
  - au titre, il quitte l'appli.
- Quand l'appli passe derrière, le match se met en pause, le son se coupe et la tournée est sauvegardée.
- Tout est embarqué, polices comprises : l'appli marche hors ligne.

La CI (`.github/workflows/android.yml`) construit l'APK, le fait jouer au doigt sur un émulateur Android (`e2e/android.mjs` : tournée, vrai match au joystick tactile, bouton retour, arrière-plan, paysage) puis le publie dans les Releases à chaque fusion. Signature : secrets `ANDROID_KEYSTORE_BASE64` et `ANDROID_KEYSTORE_PASSWORD`, créés par `bash mobile/creer-cle.sh`.

## Appli iOS

Le même jeu existe en appli iPhone et iPad (Capacitor), construite et lancée sur un simulateur iPhone à chaque PR (`.github/workflows/ios.yml`, `e2e/ios.mjs`).

- **Usages d'iOS** : plein écran sans barre d'état, indicateur d'accueil discret (un premier glisser du bas ne quitte pas la partie par mégarde), interface hors de l'encoche et de la barre d'accueil (`env(safe-area-inset-*)`), pas de rebond de la page. Le **glisser depuis le bord gauche** fait ce que fait le bouton retour d'Android ; l'appli ne se ferme jamais d'elle-même (règle de l'App Store). En arrière-plan, la partie se met en pause.
- **Icône et démarrage** : `npm run mobile:icones-ios` (même source que l'icône Android).
- **Version** : `npm run mobile:ios` reprend la version de `package.json` (et le numéro de build, comme le versionCode d'Android).

```bash
npm run mobile:ios      # jeu construit -> ios/ (Mac avec Xcode pour la suite)
open ios/App/App.xcodeproj
```

**Ce qu'il reste à faire de ton côté (Kevin)** : sans compte Apple Developer (99 $ par an), l'appli n'est pas signée ; elle tourne sur le simulateur mais ne s'installe ni sur un vrai iPhone, ni sur TestFlight, ni sur l'App Store. Avec le compte, il faudra créer l'identifiant `dev.kevin.kevdunk` dans App Store Connect et ajouter aux secrets du dépôt le certificat de distribution et une clé d'API App Store Connect ; la CI pourra alors publier sur TestFlight.

## Technique

- TypeScript strict, Vite, aucun moteur externe : Canvas 2D en perspective (caméra fixe, décor pré-rendu une fois → 60 i/s sur téléphone), interface DOM.
- `src/match` moteur pur et déterministe (graine) : tirs, passes, rebonds, IA ; `src/tour` tournée, recrutement, concours, succès ; `src/save` sauvegarde versionnée (migrations, somme de contrôle, copie de secours, réparation, export/import) ; `src/render`, `src/input`, `src/audio` (sons et musique synthétisés), `src/ui`.
- **Tests** (Vitest) : physique du tir, règles, matchs IA complets, économie, sauvegarde, concours et une **tournée entière simulée jusqu'à la couronne**.
- **Parcours navigateur** (Playwright) : un bot joue la tournée au clavier, recrute, entraîne, fait le concours, recharge la page pour vérifier la sauvegarde, puis rejoue sur téléphone en tactile.
- **CI bloquante** : types, lint, tests, build, parcours navigateur, puis déploiement GitHub Pages.

```bash
npm ci
npm run dev      # développement
npm run ci       # tout ce que vérifie la CI
```

Illustrations : `art/` (prompts + `generer.sh` / `integrer.sh`). Sans illustration, chaque toit a un décor procédural peint.
