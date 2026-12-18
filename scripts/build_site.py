"""Build the public site in a new directory, leaving the full local library intact."""
import json
import re
from pathlib import Path
import shutil
import sys

root = Path(__file__).resolve().parents[1]
out = Path(sys.argv[1]).resolve()
out.mkdir(parents=True, exist_ok=False)

catalog = json.loads((root / "library.json").read_text())
published = [book for book in catalog if book.get("published", True)]
ids = {book["id"] for book in published}
excluded = {"books/example.json"}
for book in catalog:
    if book["id"] in ids:
        continue
    path = f'books/{book["id"]}.json'
    data = json.loads((root / path).read_text())
    excluded.update((path, book.get("cover"), data.get("pdf"), f'books/{book["id"]}'))

for pattern in ("*.js", "*.css", "*.html", "*.svg", "presets.json"):
    for file in root.glob(pattern):
        shutil.copyfile(file, out / file.name)
# Cloudflare Web Analytics groups views by path and ignores query strings.
# Use root-level aliases so that assets resolve identically on every route.
paths = {}
for book in published:
    slug = book.get('slug', book['id'])
    if (not re.fullmatch(r'[a-z0-9-]+', slug) or slug in paths.values()
            or (out / (slug + '.html')).exists() or (root / slug).is_dir()
            or not re.fullmatch(r'[a-z0-9-]+', book['id'])):
        raise ValueError(f'Invalid or conflicting book path: {slug}')
    paths[book['id']] = slug

for name in ('index.html', 'read.html'):
    file = out / name
    template = file.read_text()
    marker = "data-paths='{}'"
    if template.count(marker) != 1:
        raise ValueError(f'Missing route placeholder in {name}')
    file.write_text(template.replace(marker, "data-paths='" + json.dumps(paths) + "'"))

for slug in paths.values():
    shutil.copyfile(out / 'read.html', out / (slug + '.html'))

for folder in ("fonts", "books"):
    for file in (root / folder).rglob("*"):
        path = file.relative_to(root)
        if file.is_file() and not any(p.as_posix() in excluded for p in (path, *path.parents)):
            (out / path.parent).mkdir(parents=True, exist_ok=True)
            shutil.copyfile(file, out / path)

# Only the write-only counter needs a Pages Function. Static assets and
# reading routes stay available even when the Functions quota is exhausted.
(out / '_routes.json').write_text(json.dumps({
    'version': 1, 'include': ['/study-event'], 'exclude': []
}) + '\n')

# Keep the trained vectors for the other books, but omit unpublished passages.
index = json.loads((root / "search-index.json").read_text())
index["passages"] = [row for row in index["passages"] if row[0] in ids]
(out / "search-index.json").write_text(json.dumps(index, ensure_ascii=False, separators=(",", ":")) + "\n")
(out / "library.json").write_text(json.dumps(published, ensure_ascii=False, indent=2) + "\n")
