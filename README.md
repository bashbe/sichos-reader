# Sichos Reader

Lecteur HTML, CSS et JavaScript pour l’hébreu et le yiddish. Les commandes sont en anglais et le sommaire en hébreu. Le lecteur répartit le texte et les notes sur les pages selon la taille de l’écran. Aucun framework ni compilation.

## Lancer le lecteur

À la racine du dépôt, lancez `python -m http.server 8000`, puis ouvrez [la bibliothèque](http://localhost:8000/). Le serveur HTTP permet au navigateur de charger les fichiers JSON.

## Ajouter une si’ha

1. Copiez [books/example.json](books/example.json) dans `books/hanouka.json`. Enregistrez le fichier en UTF-8.
2. Remplacez le titre, le texte et les notes. Voici un livre complet en version minimale.

```json
{
  "title": "Chanukah",
  "chapters": [
    {
      "title": "Chanukah",
      "tocTitle": "חנוכה",
      "running": ["לקוטי", "חנוכה", "שיחות"],
      "sections": [
        {
          "html": "<p>א. טקסט לדוגמה<sup>1</sup>.</p>"
        }
      ],
      "notes": [
        { "label": "1", "html": "<p>1) הערה לדוגמה.</p>" }
      ]
    }
  ]
}
```

3. Ajoutez cet objet dans le tableau de [library.json](library.json), après une virgule si une entrée existe déjà.

```json
{
  "id": "hanouka",
  "title": "Chanukah",
  "edition": "Likkutei Sichos · Vol. 25",
  "info": "Yiddish"
}
```

4. Actualisez la bibliothèque ou ouvrez [la si’ha directement](http://localhost:8000/read.html?book=hanouka). Cliquez sur le numéro en exposant pour vérifier la note.

## Repères

- `id` reprend le nom du fichier sans `.json`. Utilisez des minuscules latines, des chiffres et des tirets.
- Ajoutez un élément dans `chapters` par si’ha et un élément dans `sections` par סעיף. La numérotation des notes est propre à chaque chapitre.
- Dans un chapitre, `tocTitle` donne le titre hébreu du sommaire. Les סעיפים sont numérotés automatiquement (א, ב, ג…). Utilisez `"label": "יג"` pour reprendre une numérotation existante ou `"label": ""` pour masquer une introduction.
- Pour répéter le titre en haut de chaque page, utilisez `"running": "חנוכה"`. Pour un en-tête en trois parties, indiquez un tableau dans l’ordre droite, centre, gauche. Le centre reste vide sur la première page si elle contient déjà un titre `book-heading`.
- Entourez chaque paragraphe de `<p>…</p>`. Utilisez `<b>…</b>` pour le gras et `<p class="book-heading">…</p>` pour un titre. Échappez les guillemets doubles dans une chaîne JSON avec `\"`.
- L’appel `<sup>1</sup>` doit correspondre à la note de `label` égal à `"1"`. Écrivez aussi le numéro visible dans son texte. Sans notes, omettez `notes`.
- Pour du yiddish, ajoutez `"lang": "yi"` et `"style": "yiddish"` au chapitre. Pour afficher les notes à la suite, utilisez `"inline": true`.
- Facultatif, indiquez `"cover": "books/hanouka.png"` dans la bibliothèque et `"pdf": "books/hanouka.pdf"` à la racine du livre. Dans chaque chapitre, `page` indique la page de départ du PDF, à partir de 1. Utilisez des valeurs uniques si vous les indiquez.

Le dépôt fournit un exemple original et utilise les polices du système. Les textes, PDF et polices de la démo ne sont pas inclus.
