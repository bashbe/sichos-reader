# Guide éditorial de Sichos Reader

Ce document résume les choix de lecture et les corrections demandées au fil des éditions Hei Teves, Bosi LeGani et Maamarim LeIyuna. Il distingue les préférences du lecteur des réglages techniques actuels. Pour chaque nouveau kovets, repartir de son PDF.

## Expérience de lecture

- Privilégier la lecture sur téléphone. Garder des caractères confortables sur une colonne étroite, même si le texte occupe davantage de pages que dans l’imprimé.
- Le lecteur se feuillette. La page du livre reste fixe sans défilement horizontal ou vertical. Le sommaire de navigation peut défiler. Mesurer le contenu avant de l’afficher et reporter ce qui dépasse. Vérifier les dernières lignes et les accents, car `overflow:hidden` seul peut masquer une coupure.
- Conserver le sens droite-gauche de l’hébreu et du yiddish, les paragraphes, les titres courants, les niveaux de sous-titres, les ornements utiles et le caractère typographique propre à chaque section.
- Garder le réglage Aa de 60 à 200 % sur les textes recomposés. Le retour à 100 % rétablit la taille de référence de chaque section. Après rotation ou changement de taille, conserver le passage lu.
- Maintenir un accès au PDF d’origine depuis le lecteur. Distinguer le numéro du fichier PDF, le folio imprimé et le compteur des écrans du lecteur.

## Texte, images et polices

- Composer le פתח דבר, le מפתח et le תוכן העניינים avec de vraies lettres, sélectionnables et agrandissables. Limiter les images aux couvertures, documents manuscrits, reproductions et éléments graphiques qui le justifient.
- La demande de conserver les deux premières et les deux dernières pages en image concernait **Bosi LeGani, édition Lahak de 56 pages**. Dans l’édition Seder Dach de 140 pages, la page 2 est déjà un index. Elle reste en texte.
- Identifier les polices, corps, graisses, interlignes, retraits et alignements du PDF par fonction. Réutiliser les mêmes polices et extraire au besoin les glyphes incorporés. Certaines polices anciennes codent des lettres hébraïques avec des caractères latins ou des identifiants de glyphes. Vérifier la correspondance avant de générer les WOFF2.
- Préserver les citations, la distinction entre texte courant et commentaire, les variantes maigres et grasses et les signes vocaliques. Éviter qu’un mot change de taille ou de graisse au milieu, notamment autour des finales, lettres accentuées, abréviations et appels de note.
- Contrôler les polices réellement utilisées pour dessiner les caractères. La déclaration CSS ne suffit pas à exclure une police de secours. Examiner visuellement des mots entiers, à plusieurs tailles.

## Règles par type de passage

| Élément | Décision |
| --- | --- |
| מפתח | Taille de référence portée à 140 % de l’ancien index. Laisser les intitulés revenir à la ligne. Les pointillés commencent après le dernier mot et le folio reste sur cette même dernière ligne, à gauche. Toute l’entrée ouvre sa destination. |
| תוכן העניינים | Respecter les niveaux de titres et les premières expressions en gras. Conserver les résumés en texte et leurs renvois. |
| מאמרים | Dans tous les kovets, conserver le premier mot en gras et agrandi lorsque l’imprimé le distingue. Le remonter légèrement et laisser un espace net avec le mot suivant. Si un appel lui est accolé, placer l’espace après l’appel. Garder le numéro de סעיף distinct. |
| מכתבים כלליים et si’ha des הוספות | Pour Bosi LeGani, appliquer 80 % du corps de référence, notes comprises. Cette réduction vise les lettres et la si’ha de l’annexe. Les autres maamarim gardent leur réglage. |
| Lettres du יארצייט | Garder les signatures, les adresses et les dates à leur place. Dans la deuxième lettre, les cinq commentaires non numérotés précèdent les notes éditoriales. Les appels 2 à 4 se trouvent dans ces commentaires. |
| Sources reproduites | Conserver les passages grisés, les colonnes et le manuscrit lorsqu’ils expliquent la sélection faite par l’éditeur. Signaler les limites de lecture de ces pages. |

## Notes et blancs

- Conserver les appels exposants, étoiles, lettres et numéros imprimés. Relier chaque appel à sa note. Une note peut elle-même contenir un appel. Ne pas dupliquer une note citée plusieurs fois.
- Garder le début de la note avec son appel quand la place le permet. Pour les longues notes, continuer sur l’écran suivant en préservant l’ordre et la distinction entre les niveaux. Une glose sans marque imprimée se rattache à sa phrase sans ajout d’un numéro visible.
- Vérifier les renvois hors extrait. Garder leur numéro quand le passage correspondant manque dans le PDF et documenter leur absence.
- Éviter les titres isolés et les fins de chapitre réduites à quelques mots. Les ajustements automatiques actuels modifient localement le corps par pas de 0,5 %, généralement de −5 à +5 %, et peuvent augmenter l’interligne jusqu’à 8 %. Un dernier recours réduit davantage une page en cas de débordement à fort zoom. Le réglage Aa personnel reste inchangé.
- Un grand blanc mérite un examen de la coupure, des notes et de la page suivante. Ne pas agrandir arbitrairement une lettre ou un mot pour le combler.

## Procédure pour ajouter un kovets

1. **Inventorier chaque page** du PDF. Relever les limites des sections, la pagination réelle, les blancs, les scans, les textes cachés, les notes et les changements de polices. Contrôler la présence d’une véritable image sous une éventuelle couche OCR.
2. **Choisir le traitement page par page.** Distinguer les pages à recomposer, les intertitres, les documents à reproduire et les versos réellement vides. Préserver la couverture et différencier les éditions proches dans la bibliothèque.
3. **Reconstituer l’ordre de lecture.** Vérifier les colonnes de droite à gauche, les mots coupés, les parenthèses, les chiffres et les voyelles. Séparer les en-têtes et pieds répétés. Ne réutiliser un passage d’une autre édition qu’après comparaison avec la source.
4. **Intégrer.** Ajouter une entrée dans `library.json`, le livre et ses ressources dans `books/`, les polices nécessaires et les styles limités à cette édition. Vérifier les destinations des index, y compris les renvois vers une autre partie. Renouveler les versions de cache concernées.
5. **Comparer chaque page** au rendu et répertorier les écarts. Contrôler le texte et les notes séparément. Un comptage de caractères ne vérifie ni l’ordre des mots, ni les espaces, ni la graisse des glyphes.
6. **Tester les cas difficiles.** Inclure un téléphone étroit, le paysage, une tablette ou un ordinateur et plusieurs réglages Aa, dont les extrêmes. Examiner les entrées longues, les signes au-dessus et au-dessous des lettres, les fins de page, les appels imbriqués et les pages sans texte.
7. **Livrer et tracer.** Vérifier le dépôt GitHub et la version du site séparément. Noter les pages traitées en image et les tests réellement effectués. Distinguer les contrôles de données, les épreuves typographiques et les captures du lecteur sur appareil.

## Fichiers utiles

- [Format des livres](README.md) et [exemple](books/example.json)
- [Pagination et notes](reader.js), [chapitres et sommaires](collection.js), [styles communs](reader.css)
- [Styles de Bosi LeGani](bosi.css) et [contrôles des caractères et des notes](tests/bosi_fonts.py)
- [Import Seder Dach](scripts/iyun.py), [polices](scripts/iyun_fonts.py), [styles](iyun.css) et [relevé des 140 pages](docs/iyun-pages.md)
