"""Generate the quantized latent semantic index from the current reader data."""
import base64
import json
import subprocess
from pathlib import Path
import numpy as np
from sklearn.decomposition import TruncatedSVD
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.preprocessing import normalize

source = json.loads(subprocess.check_output(['node', 'scripts/passages.cjs']))
tfidf = TfidfVectorizer(analyzer=lambda row: row, min_df=2, sublinear_tf=True)
matrix = tfidf.fit_transform(source['rows'])
svd = TruncatedSVD(n_components=96, n_iter=8, random_state=17)
documents = normalize(svd.fit_transform(matrix))
terms = normalize(svd.components_.T * svd.singular_values_)


def encode(row):
    return base64.b64encode(np.rint(row * 127).astype(np.int8).tobytes()).decode()


data = dict(dim=svd.n_components, terms=[
    [t, round(float(idf), 3), encode(v)]
    for t, idf, v in zip(tfidf.get_feature_names_out(), tfidf.idf_, terms)
], passages=[p + [encode(v)] for p, v in zip(source['passages'], documents)])
Path('search-index.json').write_text(json.dumps(data, ensure_ascii=False, separators=(',', ':'))+'\n')
print(matrix.shape, 'passages × terms')
