# Kovets Reader editorial guide

Use this record of reader preferences and edition-specific decisions for every new kovetz. Start with the actual PDF, even if an earlier volume has a similar title. Write repository documentation, code comments, commit messages and reader controls in English. Keep the original language of the books, their titles, indexes and source references.

## Library

Show the original front cover and its official title in the printed language. Preserve the title hierarchy, dates and distinguishing subtitles. Match the embedded title face and verify the actual glyphs used by the browser. The Teves and Bosi LeGani covers use JNarkis Bold. The blue study edition uses BAWSZellotana Bold. Give covers a gentle 3D tilt and a slim paper edge with the binding on the right. Keep the proportions of a booklet. Tint the paper from the binding color in the library only. Keep the original file and reading pages unchanged.

## Presentation sources

Use one [preset or local presentation](docs/presentation.md) per chapter. Compare each new edition with the source before choosing an existing preset. Store reusable differences as named variants in the catalog. Keep one-off decisions in local rules. A chapter must retain its presentation when moved to a different PDF page. Keep all old book and page mappings inside the legacy adapter.

## Reading on a phone

- Set Hebrew and Yiddish right to left in one comfortable column. Keep the established mobile size even when it produces more screens than the printed book.
- Turn pages by swiping, using the arrow keys or clicking the outer margins on desktop. Reserve the bottom corners for bookmarks and the study menu. Keep the reading surface fixed in both directions. The navigation menu and settings may scroll. Measure content before displaying it and move overflow to the next page. Clipping alone can hide a line or vowel.
- Keep Aa available on reflowable text and indexes from 60% to 200%. Resetting to 100% restores the baseline for that section. Preserve the passage through resizing, rotation and changes in Aa.
- After a notification or other fullscreen exit, restore the same first word when the original screen size returns. Keep that position across intermediate browser resizes. A page turn, chapter or section jump, or Aa change takes priority. For a page containing only notes, keep the exact continuation. For an index, keep the first visible row.
- Search only the open book from the reader and all books from the library. Keep the scope automatic. In the reader, show only the section heading and the excerpt. Use the section containing the call for a footnote. Keep the book title in library results. Omit match type labels in both views. Highlight whole matching phrases in excerpts and on the page without changing the layout.
- Resume each book independently from the library. Restore Aa and alignment before measuring the passage. Save the first visible body word, note continuation, index row or image, since a screen number depends on the device. Honor links to a specific passage.
- In the interactive table of contents, indicate the current chapter with text and background colors only. Keep the same font, weight, size and spacing when the selection changes.
- Link to the original PDF at the current passage. Keep the PDF page, printed folio and screen number distinct.

## Study tools

- Keep the header height constant while placing pins. Preserve normal navigation, the contents and Aa. Place pins between letters. Record the chapter, text stream, word, grapheme and side of each pin. Keep combining marks with their letters. Check both numbered and phrase-linked notes, including starred subnotes and continuations.
- Draw highlights, dotted underlines and margin symbols independently of typesetting. Make every visible part of an annotated passage tappable, including passages without a colored highlight. Preserve printed note links. Test a new edition with `tests/study_coordinates.py`. Preserve the transcription beside a handwritten image. Keep facsimile-only pages available for whole-page sharing and bookmarks.
- Use the edition preset for quotations. Include only printed notes linked from the excerpt, with an option to remove calls and notes together. Offer a taller image for overflowing passages. Keep personal notes local and outside shared material.

## Text and type

1. Recompose the foreword (פתח דבר), index (מפתח) and contents (תוכן העניינים) as selectable, resizable letters. Preserve hierarchy, running titles, paragraph breaks, indentation and meaningful ornaments.
2. Identify the typeface, size, weight, leading and alignment at each level. Reuse the printed faces and recover embedded glyphs as needed. Verify legacy mappings, including Hebrew letters stored as Latin characters or glyph IDs.
3. Preserve quotations, commentary, lighter type, bold emphasis and vocalization. Keep letter size and weight consistent within each word. Check final letters, accented words, abbreviations and text near note calls.
4. Check the faces that draw the glyphs as well as the CSS declarations. Inspect entire words at several sizes. When a scan contains no font data, choose a compatible face from the edition and document it.

## Page-specific rules

| Element | Decision |
| --- | --- |
| Index | Set the baseline to 140% of the former index size. Wrap long entries. Start the dotted leader after the last word and align the folio at the left of the same final line. Make the whole entry clickable. |
| Contents | Preserve heading levels, opening phrases in bold, summaries and links to the passages. |
| Discourses | Across all books, enlarge and bold the opening word where the print distinguishes it. Raise it slightly and add a clear gap before the next word. If a call is attached, add the gap after the call. Keep the section label distinct. |
| General letters and the talk in the supplements | For the 56-page Lahak Bosi LeGani, use 80% of the normal text and note sizes. Keep the discourses at their own baseline. |
| Yahrzeit letters | Preserve signatures, addresses and dates. In the second letter, five unnumbered glosses precede the editorial notes. Calls 2 through 4 occur inside the glosses. |
| Outer leaves | Keep pages 1, 2, 55 and 56 of the Lahak edition as images. In the 140-page Seder Dach edition, page 2 contains the general index and must remain live text. Keep its cover, printer imprint and back cover intact. |

## Scans and handwritten sources

- Review every page visually. Check whether a text layer represents the ink correctly. OCR printed scans in Hebrew and compare the results with the original. Prefer an accompanying printed transcription for handwriting.
- Separate running heads, main text, marginal folios, comments and notes. Read each set of columns from right to left. Use the actual selection boundaries, including changes within a column. When the edition greys out surrounding material, include only the selected black text and its notes in the reader. Check transitions within a line, including in the footnotes. Keep the original PDF and scans intact.
- Display handwriting as an expandable image beside the selectable transcription. Keep the image with the transcription when larger text spans several screens. Indicate where OCR was used. Keep doubtful readings open for correction. Never invent missing words or assign a reference by guesswork.
- In the Seder Dach edition, the manuscript on PDF page 35 appears to the right of its printed key. The key responds to **Aa**. Pages 36–60 and 77–91 use OCR. Keep the upper right corner for the search button. Put **Scan** in **Aa** beside the original PDF link when a scan is available. The transcription is in [iyun_sources.json](scripts/iyun_sources.json).

## Footnotes and blank space

- In every maamar, justify full lines of footnotes and align the final line to the right. Start notes flush with the right margin. Separate consecutive notes with a normal space that disappears at a line break.
- Preserve superscripts, stars, letters and printed numbers. Connect calls to their notes, including calls inside notes. Keep a single copy of a note cited more than once.
- Keep the opening of a note with its call where space allows. Continue long notes on the next screen in order. Preserve the distinction between notes and subnotes.
- Look for references in separate sections, especially small type that repeats the opening words of a passage. Split entries by the quoted wording, even when OCR joins them. Preserve each printed abbreviation in the note. Link it to the full wording in the body with a [phrase anchor](docs/presentation.md#phrase-anchors). Never interleave references with body paragraphs or invent a number.
- Verify repeated phrases against the original. Check the note at several Aa settings, including a screen spanning two printed leaves. Keep the continuation of the main paragraph above all notes. Flag uncertain matches for review. Retain the numbers of out-of-excerpt calls and document the missing targets.
- Avoid isolated titles and endings of only a few words. The current composition engine adjusts local type size in 0.5% steps, generally within ±5%, and may increase leading by up to 8%. A last-resort reduction handles overflow at high zoom. Keep the reader’s Aa preference unchanged.
- For a large blank area, inspect the break, the notes and the following screen. Never stretch an individual glyph or word to fill a gap.

## Checklist for a new edition

1. Record each PDF page, printed folio, section, blank, scan, hidden text layer, font change and note boundary.
2. Select a treatment for each page. Distinguish reflowable text, dividers, genuine artwork and empty versos. Compare every reused passage with its source.
3. Check reading order, split words, punctuation, digit order and vowels. Exclude repeated running heads and footers from the body.
4. Add the edition to [library.json](library.json). Bundle its book data, source PDF, fonts and images. Scope new styles to the edition and update the affected cache versions.
5. Check every index destination, including cross-references between sections. Compare text and notes independently. Character inventories cannot verify spelling, word order, spaces or actual glyph weight.
6. Test a narrow phone, landscape orientation and a larger screen. Include minimum and maximum Aa, long entries, vowel marks, page endings, nested notes and image pages. Record any checks still pending.
7. Verify GitHub and the deployed site separately. Distinguish data checks, offline typesetting proofs and actual device screenshots in the audit.

## Implementation

- [Book format](README.md) and [starter book](books/example.json)
- [Pagination and notes](reader.js), [chapters and indexes](collection.js), [shared styles](reader.css)
- [Lahak fonts](bosi.css) and [font checks](tests/bosi_fonts.py)
- [Seder Dach importer](scripts/iyun.py), [fonts](scripts/iyun_fonts.py), [styles](iyun.css) and [140-page inventory](docs/iyun-pages.md)
