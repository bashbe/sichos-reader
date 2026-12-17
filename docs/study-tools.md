# Study tools

## Reader behavior

The library opens search across all four books. The reader's three-dot menu starts with the current book selected. Ctrl+K or Cmd+K opens the same search. The scope selector can include the whole library. Exact mode looks for consecutive normalized text, including parts of Hebrew words with prefixes. It ignores vowel marks and quote styles. Results cover selectable body text and notes, including transcripts. Image-only leaves have no searchable text.

The default mode ranks normalized text matches, shared terms and semantic similarity. It uses latent semantic analysis (LSA) on this collection. The 96-dimensional vectors are computed ahead of time. A study vocabulary connects selected Hebrew, Yiddish, French and English terms. Try “les trésors du roi”, “prayer” or “דירה בתחתונים”. The vocabulary is limited, especially for free-form questions in other languages. Results are source excerpts and can include related passages without the exact wording. Searches run on the device. No query or selection goes to a model service.

Selecting a result jumps to its word or note offset. When CSS custom highlights are available a temporary highlight identifies the target. An opening word in a nested note may share its anchor with the parent's star. The curved return arrow retraces jumps through search, chapter or section selection, index links and notes on other screens. Ordinary page turns keep that return point. Cross-book jumps carry the temporary stack through session storage. The library remains available through the menu.

To quote text, select it before tapping the three dots. With no selection the whole screen is available. The exporter measures styled text ranges in the current edition's fonts and draws them to a canvas. Selections reflow at the current column width. The image includes a PDF reference. The reader can share PNG files through the native share sheet where supported, save a PNG, or copy text or a passage link. A link targets the start of the passage and contains no selected text. PDF page numbers refer to the source file. Transcribed text should be compared with the scan before quotation.

## Offline storage

Offline reading needs a secure origin, service workers, Cache Storage and browser storage. Each book download is independent. A complete copy includes the library shell, fonts, search index, book data, scans, illustrations and original PDF. The search index includes excerpts from the whole library. Opening a complete book offline requires downloading that book. Only completed downloads receive a ready marker. A failed transfer clears the partial copy. The service worker prefers the network and handles cached PDF byte ranges offline. Removing a book leaves the reading position intact.

Browser storage is device-specific. A private window, site storage limits or clearing browser data may discard downloads. To refresh a saved edition after a revision, remove its offline copy and download it again.

## Updating the index

The static site serves the checked-in artifacts. Run the following from the repository root when content or the vocabulary changes. Node needs `linkedom` and Python needs NumPy and scikit-learn.

```sh
python -B scripts/search.py
python -B scripts/offline.py
node tests/search.cjs
python -B tests/study.py
```

The passage extractor calls the reader composer to preserve word positions. It separates nested notes from primary notes, retains exact token offsets and tracks PDF boundaries. The training script computes sublinear TF-IDF and truncated SVD with a fixed seed. The quantized term and passage vectors ship in `search-index.json`. Regenerate `offline-assets.json` after any change to the deployed files. Bump asset query versions for incompatible revisions.

The browser test uses Playwright and local Chromium with an intercepted HTTPS origin. It checks cross-language results, an exact nested reference, a word-level link, image export, return across books, and opening a fresh tab after switching the browser offline and disconnecting the fixture server. It never sends a share to another person.
