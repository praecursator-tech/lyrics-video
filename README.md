# Lyrics Video

Site web simple pour transformer des textes (rap, poésie…) en vidéo sous-titrée exportable en `.mp4`, prévue pour la projection en concert.

## Utilisation

1. **Créer un lyrics-video** — depuis le menu principal.
2. Dans l'éditeur : donner un **titre**, puis pour chaque paragraphe (couplet, refrain…) saisir le **texte** et sa **durée en secondes**. Le bouton **＋ Ajouter un paragraphe** permet de gérer les changements de rythme.
3. **▶ Visualiser / Exporter la vidéo** — ouvre la page d'aperçu :
   - **▶ Aperçu** : lecture en direct du rendu (fond noir, texte blanc centré, fondu entre les segments).
   - **⬇ Exporter en .MP4** : génère un vrai fichier `1920×1080` à 30 i/s, téléchargeable.
   - **← Retour** pour revenir à l'éditeur.
4. **💾 Enregistrer** sauvegarde la chanson dans **Mes lyrics-videos** (stockage local du navigateur), où elle peut être consultée, modifiée ou supprimée.

### Découpage automatique

Chaque paragraphe est découpé en segments d'environ 140 caractères maximum, répartis uniformément sur la durée indiquée (minimum 1,5 s par segment). Les segments s'enchaînent sans coupure : à la fin de la durée totale, tout le texte a été affiché, comme un sous-titrage de film.

## Sauvegarde en ligne (token GitHub)

Sur la page d'accueil, coller un **token GitHub** (un classic token avec le scope `gist`, ou un fine-grained token autorisant les gists) puis **Enregistrer le token** :

- **☁ Sauvegarder en ligne** : enregistre toutes les chansons dans un gist privé dédié, retrouvé automatiquement aux prochaines connexions.
- **⇩ Récupérer ma sauvegarde en ligne** : fusionne le gist avec les chansons locales (la version la plus récente de chaque chanson gagne).

Le token reste dans le navigateur (localStorage) et n'est envoyé qu'à `api.github.com`.

## Déploiement (GitHub Pages)

Le site est 100 % statique, sans build ni dépendance à installer :

```bash
gh api repos/praecursator-tech/lyrics-video/pages -X POST -f "source[branch]=main" -f "source[path]=/"
```

ou via l'interface : **Settings → Pages → Deploy from a branch → main / (root)**. Le site est alors servi sur `https://praecursator-tech.github.io/lyrics-video/`.

## Compatibilité de l'export MP4

L'export utilise **WebCodecs + H.264** : Chrome, Edge et Safari récents le gèrent. Firefox ne le gère pas encore — l'aperçu fonctionne partout, mais l'export affichera un message d'erreur sur Firefox.

## Fichiers

- `index.html` — structure des quatre écrans (accueil, éditeur, bibliothèque, visualiseur)
- `style.css` — mise en page sobre (carte blanche, police système)
- `app.js` — navigation, éditeur, bibliothèque, sauvegarde locale et gist GitHub
- `video.js` — découpage en segments, rendu canvas, export MP4 (WebCodecs + mp4-muxer)
- `vendor/mp4-muxer.js` — [mp4-muxer](https://github.com/Vanilagy/mp4-muxer) v5.2.1 (vendored)
