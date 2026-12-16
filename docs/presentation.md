# Presentation rules

Every chapter in a version 1 book has one presentation source. Use a named preset when the same printing conventions recur. For a unique design, put the rules in the chapter itself. Both paths use the same schema, font loader, measuring surface and renderer.

## Authoring

Put `"presentationVersion": 1` at book level. The following two objects show the presentation fields of individual chapters. Keep the chapter's title, sections, notes, original page, offsets and other source data alongside them.

```json
{ "preset": "maamar-teves" }
```

```json
{
  "presentation": {
    "kind": "maamar",
    "body": { "font": "VTFronk", "lineHeight": 1.145, "alignment": "justify", "lastLine": "center" },
    "footnotes": { "layout": "inline", "lineHeight": 1.16, "ratio": 0.79, "lastLine": "right", "indent": 0 },
    "openingWord": { "scale": 1.5, "verticalOffset": -0.14, "gap": 0.48, "lineHeight": 1.05 },
    "styles": {
      "title": { "font-size": "1.1em", "line-height": "1.2" },
      "maamarParagraph": { "margin-block-start": ".72em" }
    }
  }
}
```

The second example is a custom design. To reproduce an existing preset exactly, copy its resolved `rules` object from the inspection command below into `presentation`. It includes all inherited type and spacing decisions.

For a reusable variant, add a definition inside `presets` in [the catalog](../presets.json).

```json
{
  "maamar-compact-notes": {
    "extends": "maamar-teves",
    "footnotes": { "layout": "block", "ratio": 0.75 }
  }
}
```

The resolver expands parents recursively and merges individual fields, including individual CSS properties within a role. Child values win. The shared `standard` defaults fill omitted fields. A local object must provide its own `kind`. Only catalog entries can use `extends`. Invalid fields, unknown parents, cycles, mixed formats, conflicting content kinds and unsupported CSS declarations fail before pagination. Check the browser console for details.

## Inventory and inspection

Run from the repository root. The first command lists every chapter, the source of its rules, its inheritance chain, final values and generated CSS. The second isolates the second yahrzeit letter by its chapter start page.

```sh
node scripts/inspect-presentation.cjs
node scripts/inspect-presentation.cjs bosi 52
```

[The schema](../presentation.schema.json) lists all supported groups, role names, properties, ranges and enums. Its source is the same schema the runtime checks. Regenerate it after a schema change with `node -p "JSON.stringify(require('./presentation').schema,null,2)" > presentation.schema.json`.

| Group | Parameters and behavior |
| --- | --- |
| Content kind | The 15 text kinds plus image, index and divider select the appropriate structural layout and navigation. The source supplies the actual text, assets and destinations. |
| Font set | `standard` uses the common and Yiddish faces. `lahak` and `study` load additional embedded subsets. Required sets load before composition. The `faces` role supplies family stacks and fallback order. |
| Body | `scale` multiplies responsive text and note sizes or the index baseline. At 100% Aa the common text size is 92% of the smaller of 6.542% of the column and 1.625 rem. Both body and footnotes accept font, line height, indentation in em, alignment and last-line alignment. |
| Opening word | Scale and line height are ratios. Vertical offset and gap are in em. Negative offsets lift the ink. Containing the float prevents it from affecting the next paragraph. Attached superscripts keep their space after the call. |
| Headings | Star dividers, caption treatment and separate section labels are optional. Style roles distinguish primary, secondary, unreviewed and consecutive headings, captions and the space before the first paragraph. |
| Footnotes | Layout uses inline runs or individual blocks. Ratio is relative to the body. Glosses can include letters, letters and stars, or neither. Nested calls, abbreviated stars, separators, note call styling and repeated references are independent of numbering. |
| Header and footer | Hide-on-opening controls the running title. Single and three-part titles, the unreviewed notice and continuation status come from the chapter. The header uses its own style scope. |
| Correspondence | Separate roles cover the heading sequence, translation, address, dateline, signature, closing stars, annotation, annotation rule and editorial comments. |
| Index and divider | Shared structure anchors the leaders and folios on the final line. Roles set the heading, year, entry, number, seal, leader and divider typography. Whole rows are measured at the current Aa. |
| Images and manuscripts | Centering and the printed cover crop are image options. Scans are reference assets. The handwriting, key, key entries and paired grid have individual roles. The key stays selectable. |
| Pagination | Keep titles, keep signatures, orphan handling after a call and ending ornaments are independent switches. Growth, shrink and leading limits use half-percent steps. Defaults are 10, 10 and 16 steps. Large notes and carried text use height fractions of 42% and 55%. Continuation thresholds use width fractions of 60%, 35% and 75% for breaking, local expansion and justification. |
| Additional roles | `styles` maps named targets to CSS declarations. These include emphasis, quotations, source lines, bold text, superscripts and ornaments. The renderer owns the selectors. CSS units such as em are explicit here. |

The common stylesheets retain reusable structural defaults, the responsive viewport, reader controls and font files. Presentation choices use scoped rules for each chapter. The measuring page changes scope independently while composing other chapters in the background. Aa, selected alignment, screen geometry and the resolved configuration participate in pagination and cache invalidation. The reader keeps the original algorithms for word boundaries, note continuations, line fitting and the emergency overflow reduction.

### Source fields

Keep `page`, `offsets`, `running`, `title`, `tocTitle`, `lang`, `unreviewed`, `continued`, section labels, original HTML, superscripts, note labels, word anchors and folios with the text. Sheet rows retain their kinds, destinations and folio numbers. Original images, scan lists and the manuscript retain their paths and dimensions. Moving a chapter to another printed page does not select a different preset.

Unversioned files without either presentation field use the legacy adapter. The catalog's `legacy` table reproduces original book and page exceptions, including Teves captions, starred glosses and letter headings. New files should reference a preset directly. The old `style`, `inline` and `cover` fields cannot be combined with a modern presentation source.

### Phrase anchors

When the source cites words instead of printing a call, store the reference in the chapter’s `notes` array. The following example comes from LeIyuna, PDF page 88.

```json
{
  "page": 88,
  "anchor": { "section": 2, "text": "השם כמו שהוא כלול בעצמותו" },
  "html": "<p>השם כמו שהוא כלול בעצמותו: ראה בארוכה לקו״ת פינחס עז, ג.</p>"
}
```

- `page` records where the note is printed. The optional one-based `anchor.section` selects the section containing the cited text, which may be on another leaf. Omitting it searches the whole chapter.
- Supply consecutive words from one paragraph in `anchor.text`. The match ignores markup, superscripts, punctuation and vowel marks. Keep the printed wording, including abbreviations, in `html`. If several matches remain, add a one-based `anchor.occurrence` within the search scope. The composer rejects missing and ambiguous matches.
- Use only one anchor mechanism per entry. Existing `label` calls and positional `word` glosses still work. Phrase references print as separate blocks, even when numbered notes use inline runs. They add no visible marker.
- Set `continues: true` on a section when its opening paragraph continues the last paragraph of the previous section. The scan destination remains available.
- For LeIyuna, edit `scripts/iyun_sources.json` and regenerate the book. Each `phraseNotes` entry contains an `anchor` and plain `text`. The importer supplies the section number. Keep actual printed calls such as `{יא}` in the transcription.

Run `python -B tests/phrase_notes.py` with Playwright and Chromium installed. The mobile check verifies placement, split ranges and overflow at 60%, 100%, 140% and 200% Aa.

### Current assignments

Entries below are chapter starts in the source PDF. The collection contains 54 reflowable chapters with 233 sections, 15 index or divider chapters and 10 image chapters.

| Book | Preset | Chapter start pages |
| --- | --- | --- |
| Chanukah | `sicha-yiddish` | 3 |
| Hei Teves | `cover-teves` | 1 |
| Hei Teves | `foreword-teves` | 3 |
| Hei Teves | `sicha-teves` | 4, 15, 18, 48, 101 |
| Hei Teves | `maamar-teves` | 27, 83 |
| Hei Teves | `heilig-teves` | 30, 70, 86 |
| Hei Teves | `sicha-teves-caption` | 43, 76, 94 |
| Hei Teves | `sicha-teves-block-caption` | 56 |
| Hei Teves | `narrow-teves` | 57 |
| Hei Teves | `facsimile` | 99, 126 |
| Bosi LeGani | `image-lahak` | 1, 2, 55, 56 |
| Bosi LeGani | `foreword-lahak` | 3 |
| Bosi LeGani | `index-lahak` | 4 |
| Bosi LeGani | `synopsis-lahak` | 5 |
| Bosi LeGani | `maamar-lahak-glosses` | 7 |
| Bosi LeGani | `telegram` | 9, 26 |
| Bosi LeGani | `maamar-lahak` | 10, 27 |
| Bosi LeGani | `divider-lahak` | 37 |
| Bosi LeGani | `letter-general` | 39, 47 |
| Bosi LeGani | `talk-supplement` | 48 |
| Bosi LeGani | `letter-yahrzeit` | 50 |
| Bosi LeGani | `letter-yahrzeit-glosses` | 52 |
| Bosi LeGani · LeIyuna | `image-seder-dach` | 1, 139, 140 |
| Bosi LeGani · LeIyuna | `index-seder-dach` | 2, 4, 34, 74, 94, 122 |
| Bosi LeGani · LeIyuna | `foreword-seder-dach` | 3 |
| Bosi LeGani · LeIyuna | `divider-seder-dach` | 5, 15, 33, 61, 73, 93, 121 |
| Bosi LeGani · LeIyuna | `maamar-seder-dach-glosses` | 7 |
| Bosi LeGani · LeIyuna | `maamar-seder-dach` | 17, 63 |
| Bosi LeGani · LeIyuna | `archive-manuscript` | 35 |
| Bosi LeGani · LeIyuna | `archive-vilna` | 36, 39, 41, 43, 46, 49, 52, 54, 57, 77, 80, 82, 83, 87, 89 |
| Bosi LeGani · LeIyuna | `tanya` | 75 |
| Bosi LeGani · LeIyuna | `transcript` | 95, 111 |
| Bosi LeGani · LeIyuna | `commentary` | 123 |
| Bosi LeGani · LeIyuna | `study` | 127 |

## Release checks

Use a separate, unchanged checkout of the base commit and empty output directories outside Git. Install the existing source-test dependencies, Chromium, Python Playwright and Pillow. The visual suite serves local files through Playwright routing. It uses no application server. Run the existing transcription and scan tests described in the README too.

```sh
git worktree add --detach /tmp/reader-base be99dd3
node tests/presentation.cjs /tmp/reader-base
python tests/bosi_fonts.py --offline
python tests/visual.py /tmp/mobile-base --root /tmp/reader-base
python tests/visual.py /tmp/mobile-repeat --root /tmp/reader-base --before /tmp/mobile-base
python tests/visual.py /tmp/mobile-new --before /tmp/mobile-base
python tests/visual.py /tmp/mobile-old --legacy /tmp/reader-base --before /tmp/mobile-base
python tests/visual.py /tmp/mobile-local --local --before /tmp/mobile-base
python tests/responsive.py /tmp/sizes-base --root /tmp/reader-base
python tests/responsive.py /tmp/sizes-new --before /tmp/sizes-base
```

The mobile gate compares every 390 × 844 screen at 100% Aa. It uses fresh storage, real font loading, completed pagination, image decoding and two animation frames. It records text, text and note boundaries, source links, rendered rectangles, computed typography, Chromium font usage and PNG hashes. Different PNG encodings are compared as decoded RGB pixels. There is no tolerance for changed pixels. A failure saves the before, after and difference images when available. Never regenerate the baseline from the candidate.

The additional size tests compare pagination, text lengths, note ranges and overflow at 320 × 568 with 60% Aa, 844 × 390 with 140% Aa and 768 × 1024 with 200% Aa. They exercise navigation, note focus, scan and manuscript controls and return to the same reading anchor through rotation.

### Migration results

Reference commit `be99dd3`, Chromium 156.0.8078.79, 390 × 844 CSS pixels, device scale 1, justified at 100% Aa. A second reference run matched every screen. The candidate matched with named presets, with the original unversioned books and with all presets expanded into local rules.

| Book | Mobile screens | Different screens per mode | 320 × 568 | 844 × 390 | 768 × 1024 |
| --- | ---: | ---: | ---: | ---: | ---: |
| Chanukah | 20 | 0 | 10 | 81 | 48 |
| Hei Teves | 239 | 0 | 128 | 1,053 | 573 |
| Bosi LeGani | 76 | 0 | 44 | 295 | 171 |
| LeIyuna | 218 | 0 | 118 | 815 | 520 |
| Total | 553 | 0 | 300 | 2,244 | 1,312 |

The 3,856 additional layouts matched the reference boundaries and had no overflow. A first pass found a heading font difference on the second yahrzeit letter. The resolved letter preset now keeps the Heilig heading that the original CSS cascade actually rendered. The full comparison was repeated after the correction.
