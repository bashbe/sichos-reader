# Kovets Reader

[Open Kovets Reader](https://kovets-reader.pages.dev/) · [Editorial guide and design decisions](EDITORIAL-GUIDE.md) · [Presets, local rules and visual tests](docs/presentation.md)

A single-column reader for Hebrew and Yiddish texts, built with HTML, CSS and JavaScript. The controls are in English and the table of contents is in Hebrew. Text and footnotes reflow when you change the text size or resize the window.

## Included readings

| Reading | Text and footnotes | Source PDF |
| --- | --- | --- |
| Chanukah, Likkutei Sichos vol. 25 · Yiddish, 8 sections | [chanukah.json](books/chanukah.json) | [Chanukah](books/chanukah.pdf) |
| Hei Teves 5747 · Complete Hebrew collection | [teves.json](books/teves.json) | [Hei Teves](books/original.pdf) |
| Bosi LeGani, 5727 and 5747 | [Chapter 17, both discourses and correspondence](books/bosi.json) | [Indexed edition](books/bosi.pdf) |
| Bosi LeGani · LeIyuna, Seder Dach | [Discourses, sources, Yiddish transcripts and studies](books/iyun.json) | [140-page edition](books/iyun.pdf) |

All readings appear in the local development library. Their covers, original PDF files and font subsets are bundled with the reader. Open **Aa** to view the source PDF at the current passage.

## Public site

Build into a fresh directory with `python scripts/build_site.py /tmp/kovets-reader-site`. From the repository root, verify the build with `(cd /tmp/kovets-reader-site && python -B "$OLDPWD/tests/public_site.py")` using Playwright and Chromium. Publish the output directory as a complete replacement for the previous site. Keep the repository and development server separate from the public files.

Chanukah is currently unpublished. Its entry in [library.json](library.json) has `"published": false`. The build omits its catalog entry, search passages, text, cover and PDF. Remove that flag and rebuild to restore it. Local reading and layout tests still use the full collection.

### Cloudflare Pages

Cloudflare Pages publishes [kovets-reader.pages.dev](https://kovets-reader.pages.dev/) automatically from `main` with branch previews disabled. It runs `python3 scripts/build_site.py dist` at the repository root with no framework preset and publishes only `dist`. The build uses only the Python standard library. Keep the top-level `404.html` so Cloudflare Pages returns HTTP 404 for missing books. This allows old bookmarks to redirect to the library. Publishing the repository root would expose unpublished texts. For manual uploads, zip the contents of the build directory with `index.html` at the archive root.

### Study activity on Cloudflare

Each public book has a stable, extensionless path from its `slug` in [library.json](library.json). Keep slugs stable when changing display titles. The reader also accepts old `read.html?book=...` links. Cloudflare Web Analytics, when enabled separately under **Workers & Pages → kovets-reader → Metrics**, can group views by path. The path alone cannot measure study duration.

The production Pages project binds **STUDY** to the Workers Analytics Engine dataset **kovets_reader_study**. Only `/study-event` invokes a Pages Function. Keep the Git integration for deployments including Functions. A static upload alone will not deploy the counter.

The reader sends a book ID and a fixed event name to its own origin without credentials or a referrer. The first complete minute counts as one study session and one minute. Later complete minutes add time. Covers, dialogs, background tabs and time beyond five minutes without a tap or keypress are excluded. Reloading starts a new opening. The estimate can miss blocked or offline events and cannot distinguish individual readers. It stores no user identifier, search, page, highlight or private note. Probe events are excluded from reports.

With Wrangler signed into the Cloudflare account, run `python3 scripts/study_report.py --serve 3000` and open [the private report](http://127.0.0.1:3000). Alternatively use `python3 scripts/study_report.py --days 7` for JSON. Use `--wrangler` to specify a local Wrangler executable. A read-only Account Analytics token in `CLOUDFLARE_API_TOKEN` with `CLOUDFLARE_ACCOUNT_ID` also works. Keep the server on localhost or behind an authenticated personal proxy. Credentials and the report stay outside the public build. Reports cover the last 24 hours, 7, 30 or 90 days. Allow several minutes for Cloudflare ingestion. Run `node tests/metrics.cjs` to check the event rules.

## Run locally

From the repository root, run `python -m http.server 8000` and open [the library](http://localhost:8000/). Use the local server so the browser can load the JSON files. No build step is required.

Open [Chanukah](http://localhost:8000/read.html?book=chanukah) or [Hei Teves](http://localhost:8000/read.html?book=teves) directly while the server is running.

## Search

Tap the magnifying glass in the upper right to search the current book or, from the library, all books. The scope follows where you open search. Enable **Exact** to limit results to the words entered. Each excerpt highlights matching phrases, including repeated occurrences. Opening a result highlights the same words in the passage or footnote.

Queries run in the browser. The first query loads the search index. After changing the books, rebuild it with `python scripts/search.py` from the repository root with Node.js, linkedom, NumPy and scikit-learn installed. Run `node tests/search.cjs` and `python -B tests/search_ui.py` to check matching and mobile navigation.

## Studying a passage

Swipe to turn pages. Desktop readers can click the outer margins or use the arrow keys. The left ribbon places a bookmark. Tap between letters, adjust with the top arrows, confirm and optionally name the bookmark. An image page can be bookmarked as a whole.

Open the pen on the right and choose **Select passage**. Place a pin just before the first letter by tapping or holding and dragging. Confirm it, navigate as usual and place the second pin just after the last letter. Only text between the pins is selected. You can place them in either order. The main text can span sections. A selection inside a printed note stays within that same note, even across a page break. **Resume selection** restores a pending pin or passage for this book.

Choose a color, add a private note, or open **Share**. A dotted underline marks text with a private note, including continuations on later pages. Tap the passage or its margin symbol to open the note. Tap a highlight to edit it. **My notebook** includes filters, search and navigation. Tap an entry to jump to it or use its side icon to edit. Entries are stored in IndexedDB for this browser and site. Export a JSON backup for each book before clearing site data or changing devices. Backups include private notes and exclude the unfinished selection. Import merges entries by ID and keeps the more recent version. Entries whose source cannot be verified remain available for manual repositioning.

Sharing produces one PNG using the edition's text styles. Choose the shape, resolution, margins, text size, alignment, paper and printed references in the preview. Switch to **Full height** if a passage exceeds the chosen format. Large images may exceed browser limits. Copy a link to open the same passage at the recipient's reading size. The link encodes book coordinates and a text checksum. Private notes stay out of links, clipboard quotations and images. Native image sharing and clipboard access depend on browser support.

Run `python -B tests/notebook.py` for the touch workflow and `python -B tests/study_coordinates.py` to verify every rendered text stream against the source.

## Resuming a book

Reopen a book from the library to return to the last passage in this browser. Each book has a separate local storage entry for its chapter, reading position, text size and alignment. The reader saves on page turns and Aa changes, even when the browser closes before the next layout. A new link to a specific PDF page or chapter takes priority. Reloading the current browser history entry preserves its position.

The saved position follows a body word, a continuation within a note, an index row or a facsimile. Screen numbers can change with the viewport. Clearing site data removes saved positions. No account is required and positions stay on this device. Run `python -B tests/resume.py` to test closing and reopening a persistent Chromium profile with Playwright.

## Returning to full screen

If the browser leaves full screen, tap the full-screen button again to return to the same page. This works within the open tab when the original viewport returns. Turning a page, selecting another passage or changing Aa establishes a new reading position.

Run `python -B tests/fullscreen.py` with Playwright and Chromium to exercise system exits, intermediate mobile viewport sizes, page turns, index rows and Aa changes.

## Add a text

1. Copy [books/example.json](books/example.json) to `books/my-book.json`. Save it as UTF-8.
2. Replace the sample text with your own. This is a complete example with one section and one footnote.

```json
{
  "presentationVersion": 1,
  "title": "My book",
  "chapters": [
    {
      "preset": "standard",
      "title": "My book",
      "tocTitle": "לימוד",
      "running": ["לקוטי", "לימוד", "שיחות"],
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

3. Append the following object to the array in [library.json](library.json). Separate entries with a comma.

```json
{
  "id": "my-book",
  "title": "My book",
  "binding": "#37634f",
  "coverTitle": {"main": "שם הספר"}
}
```

4. Refresh the library or [open the new text](http://localhost:8000/read.html?book=my-book). Select the raised number to check the footnote.

## Data format

Set `presentationVersion` to 1. Each chapter selects a `preset` from [the catalog](presets.json) or supplies its own `presentation` object. See the [complete inventory and schema](docs/presentation.md) for examples. Older books still load through a compatibility adapter.

- **Library covers** use the original front page in `cover` and a thin right binding. The binding color also tints the paper. Copy the printed title into `coverTitle.main` with optional `above` and `below` lines. Use `\n` for line breaks. The short `title` remains available for search and as a fallback. Set `coverFont` to the family used by the printed title. Rebuild the current cover subsets from the bundled PDFs with `python scripts/cover_fonts.py` using PyMuPDF, FontTools and Brotli.
- **Book ID** matches the filename without `.json`. Use lowercase English letters, digits and hyphens.
- **Chapters and sections** go in reading order. Add one entry to `chapters` for each sicha and one to `sections` for each se’if. Footnote numbering is local to each chapter.
- **Contents** use `tocTitle` for the Hebrew title of a book or chapter. Section labels default to א, ב, ג and so on. Use `"label": "יג"` to specify a section number or `"label": ""` to hide an introduction from the section list.
- **Running titles** accept a string such as `"running": "חנוכה"` or a three-item array ordered right, center, left. The reader hides the center on the opening page if it already has a `book-heading`.
- **Paragraphs** must be wrapped in `<p>…</p>`. Use `<b>…</b>` for bold text and `<p class="book-heading">…</p>` for a title. Escape double quotes inside JSON strings as `\"`.
- **Footnotes** pair an inline call such as `<sup>1</sup>` with a note whose `label` is `"1"`. Include the visible number in the note text too. Omit `notes` for chapters without footnotes. Set `footnotes.layout` to `inline` in the presentation to run consecutive notes together. Use `block` for separate notes.
- **Unnumbered references** can quote words from the passage. Use a [phrase anchor](docs/presentation.md#phrase-anchors) on the note to keep it with the cited words at every Aa setting.
- **Yiddish** chapters can use `"lang": "yi"` and `"preset": "sicha-yiddish"`.
- **Optional files** go in `books/`. Add `"cover": "books/chanukah.png"` to the library entry and `"pdf": "books/chanukah.pdf"` to the book object. Set each chapter’s `page` to its starting PDF page, counting from 1. Use a unique number for every chapter.

[books/example.json](books/example.json) is a starter template. It stays outside the library until you add an entry for it.

### Bosi LeGani

The 56-page PDF includes internal links and bookmarks without scripting. The web edition reflows pages 3, 5–36 and 39–54, with separate note identifiers for each discourse. The body and notes follow the source baseline ratios of 14.5/13 and 11.4/10. Check the printed edition for exact quotations. The text was decoded from legacy font encodings.

Pages 1, 2, 55 and 56 are images of the printed pages. Page 4 is a selectable index. Aa resizes its entries, and long entries wrap with their leaders and folios on the final line. Page 37 is a text divider. Page 38 is blank and skipped. Unnumbered letter glosses cite word offsets within the chapter. Recheck these anchors when editing the letter. The index and both summaries link to the corresponding chapters.

The reader loads the embedded font subsets from `fonts/bosi/` for this book. To regenerate them from `books/bosi.pdf`, install PyMuPDF, fonttools and Brotli and run `python scripts/bosi_fonts.py`. The glyph mappings are specific to this edition. With Playwright and Chromium installed, run `python -B tests/bosi_fonts.py --offline` or serve the repo on port 8765 and run `python tests/bosi_fonts.py`.

### Bosi LeGani · LeIyuna

Open [Seder Dach](http://localhost:8000/read.html?book=iyun) or the [detailed index](http://localhost:8000/read.html?book=iyun&p=4). The [page inventory](docs/iyun-pages.md) documents the choice of text or facsimile for every leaf, the missing references in the original excerpt and the limits of the checks.

The 41 archival pages have selectable transcriptions. Open **Aa → Scan** to compare a passage with the original. The [transcription file](scripts/iyun_sources.json) stores paragraph roles, checked note numbers in braces, and notes by PDF page. Edit that file for corrections before regenerating the book. The reader omits grey context and its notes. On page 35 the manuscript appears beside its selectable key. Tap the handwriting to enlarge it or use **Scan** to see the full printed page.

The importer requires the exact bundled PDF plus the Lahak PDF and JSON. It compares both complete discourses before reusing the text. Run from the repository root with PyMuPDF, Pillow, fonttools, Brotli and lxml installed. The importer keeps existing WebP reproductions. To rebuild those files too, move the old `books/iyun/` directory aside before running the importer.

```sh
python scripts/iyun_fonts.py
python scripts/iyun.py
npm install --prefix /tmp/iyun-test linkedom@0.18.15
NODE_PATH=/tmp/iyun-test/node_modules node tests/iyun.cjs /tmp/iyun-render.json
NODE_PATH=/tmp/iyun-test/node_modules node tests/iyun_scans.cjs
python tests/iyun_source.py /tmp/iyun-render.json
```

The tests exercise the reader’s composition code, compare character counts in the body by page and in the notes by chapter, and check font coverage. They do not measure browser layout. See the [editorial guide](EDITORIAL-GUIDE.md) for the visual checks.

#### Recheck scanned pages

The optional [OCR script](scripts/iyun_ocr.py) records the reading order and crop coordinates for 112 regions. It requires Tesseract 5, PyMuPDF, NumPy, OpenCV and the [Hebrew recognition model](https://github.com/tesseract-ocr/tessdata_best/blob/main/heb.traineddata). To rerun pages 80 and 81, place `heb.traineddata` in a model directory and run the command below. Omit the final numbers to process all 40 OCR pages.

```sh
python scripts/iyun_ocr.py /path/to/models /tmp/iyun-review 80 81
```

Compare the resulting crops, plain text and word coordinates against the source. Check superscripts, changes of ink color within a line and ambiguous abbreviations before editing the transcription. Page 35 uses the printed key next to a manuscript. The OCR script leaves that page and the edited transcription file untouched.
