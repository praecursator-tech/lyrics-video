# Lyrics Video

Site web simple pour transformer des textes (rap, poésie…) en vidéo sous-titrée exportable en `.mp4`, prévue pour la projection en concert.

## Utilisation

1. **Créer un lyrics-video** — depuis le menu principal.
2. Dans l'éditeur : donner un **titre**, puis pour chaque paragraphe (couplet, refrain…) saisir le **texte** et sa **durée en secondes**. Le bouton **＋ Ajouter un paragraphe** permet de gérer les changements de rythme.
3. **▶ Visualiser / Exporter la vidéo** — ouvre la page d'aperçu :
   - **▶ Aperçu** : lecture en direct du rendu (fond noir, texte blanc centré, écriture progressive du texte).
   - **⬇ Exporter en .MP4** : génère un vrai fichier `1920×1080` à 30 i/s, téléchargeable.
   - **← Retour** pour revenir à l'éditeur.
4. **💾 Enregistrer** sauvegarde la chanson dans **Mes lyrics-videos** (stockage local du navigateur), où elle peut être consultée, modifiée ou supprimée.

### Écoulement continu du texte

Le texte n'est pas affiché par écrans fixes : il **s'écrit caractère après caractère, à rythme constant**, pendant toute la durée indiquée du paragraphe. Le débit est calibré paragraphe par paragraphe (longueur du texte ÷ durée) pour que le texte entier soit affiché exactement à la fin de sa durée — l'expérience du spectateur est celle d'un texte qui se débite au rythme du morceau. Quand plus de 4 lignes sont visibles, le bloc glisse vers le haut (style téléprompteur).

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
- `video.js` — timeline des paragraphes, écoulement du texte, rendu canvas, export MP4 (WebCodecs + mp4-muxer)
- `vendor/mp4-muxer.js` — [mp4-muxer](https://github.com/Vanilagy/mp4-muxer) v5.2.1 (vendored)
