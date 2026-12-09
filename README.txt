# Pripyat Chess — version Windows

Le jeu a été séparé en HTML, CSS (dans `index.html`) et JavaScript (`renderer.js`), puis enveloppé dans Electron pour créer une application Windows.

## Construire le fichier .exe sous Windows

1. Installer **Node.js LTS** depuis https://nodejs.org/ (cocher l’ajout au PATH si demandé).
2. Extraire ce dossier dans un emplacement simple, par exemple `C:\Pripyat-Chess`.
3. Ouvrir un terminal dans ce dossier.
4. Exécuter :

```powershell
npm install
npm start
```

Cela lance l’application pour tester.

Pour fabriquer l’installateur Windows :

```powershell
npm run build:win
```

Le programme d’installation sera créé dans `release\Pripyat-Chess-Setup-1.0.0.exe`.

## Modifications incluses

- Interface originale et thème Pripyat conservés.
- Projet Electron avec isolation du contexte et Node désactivé dans l’interface.
- Bouton **Annuler** : en mode IA, revient à ton tour précédent (annule le coup de l’IA et ton coup).
- Détection de nulle par répétition trois fois, règle des 50 coups et matériel insuffisant (cas usuels).
- IA intermédiaire : profondeur 2 demi-coups ; expert : profondeur 3 demi-coups, avec élagage alpha-bêta.

## Limites à connaître

- Le code reste un moteur d’échecs maison ; ce n’est pas Stockfish et le niveau « expert » n’est pas celui d’un moteur professionnel.
- La détection du matériel insuffisant couvre les cas classiques (roi seul, roi + fou/cavalier contre roi, fous seuls sur cases de même couleur), pas toutes les subtilités théoriques possibles.
- La compilation du `.exe` doit être faite sur Windows avec Node.js et une connexion Internet lors de `npm install`. Le dossier `release` n’est pas inclus dans cette archive.
