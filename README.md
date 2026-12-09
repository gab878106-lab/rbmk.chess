# Pripyat Chess

**Pripyat Chess — Échecs après l’alerte** est un jeu d’échecs au thème inspiré des salles de contrôle industrielles et nucléaires soviétiques. Cette version utilise HTML, CSS, JavaScript et Electron pour fonctionner comme une application Windows.

## Télécharger l’application

Le dépôt contient le code source. Pour obtenir l’installateur `.exe` sans installer Node.js sur ton PC :

1. Ouvre l’onglet **Actions** du dépôt GitHub.
2. Sélectionne le workflow **Build Windows EXE**.
3. Clique sur **Run workflow**, puis confirme avec **Run workflow**.
4. Attends que le workflow soit terminé avec succès.
5. Ouvre l’exécution terminée et télécharge l’archive dans **Artifacts** (`Pripyat-Chess-Windows`).
6. Décompresse l’archive : elle contient `Pripyat-Chess-Setup-1.0.0.exe`.

Le workflow se lance aussi automatiquement à chaque `push` sur `main` ou `master` et à chaque publication de tag `v*`.

## Compiler localement sous Windows

Prérequis : [Node.js LTS](https://nodejs.org/) et une connexion Internet pour installer les dépendances.

```powershell
npm install
npm start
```

Pour générer l’installateur Windows 64 bits :

```powershell
npm run build:win
```

Le résultat est placé dans `release/`.

## Structure

- `index.html` : interface et styles.
- `renderer.js` : logique du jeu et moteur d’échecs.
- `main.cjs` : processus principal Electron.
- `preload.cjs` : script de préchargement Electron.
- `.github/workflows/build-windows.yml` : compilation automatique du `.exe` par GitHub Actions.

## Fonctionnalités

- Interface française et thème Pripyat.
- Parties contre l’IA ou à deux joueurs.
- Roque, prise en passant, promotion et détection des échecs et mats.
- Annulation de coups.
- Détection de nulles (répétition, règle des 50 coups et matériel insuffisant pour les cas couverts par le moteur).
- IA avec plusieurs niveaux et recherche alpha-bêta.

## À savoir

Le moteur est un moteur maison : il ne s’agit pas de Stockfish et le niveau « expert » ne correspond pas à celui d’un moteur d’échecs professionnel. Le projet est configuré pour produire un installateur Windows x64.

## Licence

Le projet est actuellement marqué `UNLICENSED` dans `package.json`. Sauf ajout ultérieur d’une licence explicite par l’auteur, le code reste propriétaire : ne pas le redistribuer ni le réutiliser sans autorisation.
