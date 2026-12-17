"""List the reader assets and compute the size of each complete offline copy."""
from pathlib import Path
import json

books = json.loads(Path('library.json').read_text())
shared = ['index.html', 'read.html', 'library.json', 'presets.json', 'offline-assets.json',
          'search-index.json', 'fleuron.svg', 'grain.svg']
shared.extend(sorted(str(p) for pattern in ('*.css', '*.js', 'fonts/**/*.woff2')
                     for p in Path('.').glob(pattern) if p.name != 'sw.js'))
shared.extend(b['cover'] for b in books)
manifest = dict(shared=shared, books={})
for b in books:
    source = 'books/' + b['id'] + '.json'
    data = json.loads(Path(source).read_text())
    def images(value):
        if isinstance(value, dict):
            for item in value.values():
                yield from images(item)
        elif isinstance(value, list):
            for item in value:
                yield from images(item)
        elif isinstance(value, str) and value.startswith('books/'):
            yield value
    files = set(images(data)) | {source}
    if b['id'] == 'iyun':
        files.add('books/iyun/seal.png')
    files = sorted(files.difference(shared))
    total = sum(Path(f).stat().st_size for f in shared + files if f!='offline-assets.json')
    manifest['books'][b['id']] = dict(files=files, bytes=total)
Path('offline-assets.json').write_text(json.dumps(manifest, indent=2)+'\n')
