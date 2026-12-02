# Nocturia Interface

Crée l'interface complète et moderne de **Nocturia**, une plateforme web de streaming d'animés (React + Tailwind CSS), en reproduisant **fidèlement** le design des captures d'écran jointes.
---

### 1. Périmètre STRICT (TRÈS IMPORTANT)

- **UI & Navigation uniquement** : concentre-toi à **100 % sur le design, la mise en page, les animations et la navigation entre les pages**.
- **AUCUN backend / AUCUN Supabase** : ne configure pas Supabase, ne crée pas de base de données, pas de tables, pas de fonctions serveur, pas d'authentification Discord réelle et pas de lecteur streaming externe.
- **Scripts limités au strict nécessaire UI** : uniquement le routage (changement de page), l'ouverture/fermeture des modales (`Ctrl K`), le changement d'onglets, les filtres visuels et le sélecteur de thèmes de couleurs.
- **UNE seule API externe pour le test : AniList GraphQL (`https://graphql.anilist.co`)** afin d'afficher de vraies affiches, bannières, titres, notes, synopsis, épisodes et bandes-annonces sur tout le site (aucune image cassée ni faux texte).

---

### 2. Design System & Thèmes dynamiques

- **Style** : sombre cinématographique (`#09090b` / `#101012`), glassmorphism doux (`backdrop-blur-xl`, fond sombre translucide, bordures ultra fines `border-white/10`), zéro bordure blanche agressive.
- **Variables CSS dynamiques** : aucune couleur d'accentuation codée en dur (`#ff0033` ou autre). Tous les états actifs, boutons principaux, focus de formulaires, barres de progression et lueurs subtiles doivent utiliser des variables CSS (`--primary`, `--ring`, etc.) pour supporter le changement de thème en direct (**Violet néon** par défaut, **Sakura**, **Océan**, **Braise**, **Jade**, **Crépuscule**, **Glace**, **Cyber**).
- **Cohérence globale** : la barre de navigation, le bouton Rechercher (`Ctrl K`) et le bouton Son/Muet du Hero partagent exactement le même effet verre flouté (jamais de fond noir opaque).

---

### 3. Intégration légère de l'API AniList (`https://graphql.anilist.co`)

Crée un fichier `src/lib/anilist.ts` simple et propre (requêtes `POST` GraphQL publiques sans clé API) pour alimenter les interfaces :

- **Accueil** : animé en vedette (`trending[0]` avec `bannerImage` et `trailer`), _Tendances de la semaine_, _Saison en cours_, _Populaires_, _Mieux notés_.
- **Catalogue** : recherche par texte, filtres (Genre, Année, Saison, Format, Tri) et pagination.
- **Recherche rapide (`Ctrl K`)** : recherche instantanée dans AniList avec résultats cliquables.
- **Fiche Animé (`/anime/:id`)** : détails complets (bannière, affiche, titre, synopsis nettoyé en texte brut, note, studio, nombre d'épisodes, personnages, recommandations).
- Utilise des champs GraphQL valides uniquement (ex. `relationType` sur `MediaEdge`, jamais `relation`).

---

### 4. Toutes les interfaces à construire

1. **Barre de navigation flottante unique (Navbar)**
   - Une seule pilule flottante centrée (`rounded-full`, glassmorphism sombre, bordure fine).
   - Contient : Logo **Nocturia**, liens (`Accueil`, `Catalogue`, `Saison`, `Populaires`, `Jeux`, `Communauté`, `Ma Liste`), et le bouton **Rechercher** intégré (`🔍` + badge `Ctrl K` sur une seule ligne avec `whitespace-nowrap`, qui ouvre la modale de recherche et écoute `Ctrl+K` / `Cmd+K`).
   - **Pas de bouton « Se connecter »** dans la navbar.
   - Ajoute juste un petit bouton/lien discret ou un sélecteur de prévisualisation pour pouvoir tester facilement les pages `/profils` et `/connexion` pendant le développement.
2. **Page Accueil (`/`)**
   - **Hero plein écran** : bannière/trailer de l'animé en vedette, dégradé sombre vers le bas, titre, métadonnées, boutons `Regarder` et `+ Ma Liste`, bouton circulaire Son/Muet en glassmorphism.
   - **Carrousel « Reprendre la lecture »** : données de démonstration locales (3-4 animés issus d'AniList) avec badge `S1 · Ép. 4` et fine barre de progression en bas de la carte.
   - **Carrousels AniList** : _Tendances de la semaine_, _Saison en cours_, _Populaires_, _Mieux notés_ (cartes `2:3` arrondies avec note `★`, titre sur 1 ligne, genre + année).
3. **Page Catalogue (`/catalogue`)**
   - Barre de filtres en verre sombre (recherche + menus déroulants stylisés) + grille responsive d'animés AniList + pagination.
4. **Pages Saison (`/saison`) & Populaires (`/populaires`)**
   - **Saison** : onglets Hiver / Printemps / Été / Automne + Année + grille AniList.
   - **Populaires** : Top 3 mis en avant avec badges `#1`, `#2`, `#3` + grille classée.
5. **Page Fiche Animé (`/anime/:id`)**
   - En-tête immersif (bannière floutée, affiche, badges, boutons d'action) + onglets (`Épisodes`, `Personnages`, `Recommandations`).
   - **Zone Lecteur (UI pure)** : barre au-dessus avec 3 sélecteurs propres (**Saison**, **Épisode** basé sur le vrai nombre d'épisodes AniList, **Langue** `VOSTFR` / `VF`), un conteneur lecteur `16:9` arrondi (placeholder visuel prêt à recevoir une iframe plus tard) et la grille des épisodes en dessous.
6. **Page Profils « Qui regarde ? » (`/profils`)**
   - Fond plein écran avec la bande-annonce (ou bannière) de l'animé en vedette fortement floutée (`blur-xl`) + overlay sombre.
   - Logo **Nocturia**, titre `Qui regarde ?`, jusqu'à 4 cartes de profils factices (avatar, nom, badge _Principal_, icônes Modifier/Supprimer + carte `+ Ajouter`), bouton Discord _« Rejoindre le serveur Nocturia »_, et tout en bas `À LA UNE SUR NOCTURIA` + titre de l'animé en vedette.
7. **Page Connexion (`/connexion`)**
   - Fond mosaïque d'affiches AniList inclinée en diagonale avec voile sombre.
   - Carte centrale glassmorphism : titre `Ha, te revoilà !`, bouton Discord `#5865F2` (`Se connecter avec Discord`, purement visuel), séparateur `OU`, bouton `Continuer en tant qu'invité` (renvoie vers `/`).
8. **Pages Ma Liste (`/ma-liste`), Communauté (`/communaute`) & Jeux (`/jeux`)**
   - **Ma Liste** : onglets (`En cours`, `À voir`, `Terminés`, `Favoris`) + sélecteur interactif des **8 thèmes de couleur** qui change réellement la couleur du site en direct.
   - **Communauté** : carte Discord Nocturia glassmorphism + statistiques visuelles.
   - **Jeux** : cartes de mini-jeux animé (Blind Test, Quiz, Devine l'animé) dans le même style.

---

### 5. Exigences de finition

- Zéro erreur console, zéro warning React, zéro bug de débordement sur la navbar (`Ctrl K` toujours propre sur une ligne).
- Code React + Tailwind propre, modulaire et facile à exporter ensuite.

This project was built with [Lovable](https://lovable.dev).

**Live app**: https://nocturia-interface.lovable.app

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/81bec1ef-8750-4c36-a61a-3ab78cf61299).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```
