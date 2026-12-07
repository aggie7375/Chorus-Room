"""Refresh the portable index from the pinned OpenScore Git tree."""
import json
import re
import sys
import urllib.request
from pathlib import Path

REV = '38c5db510224d9facdc4b08d741fc788cfb58ea8'
url = f'https://api.github.com/repos/OpenScore/Lieder/git/trees/{REV}?recursive=1'
tree = json.loads(Path(sys.argv[1]).read_text() if len(sys.argv)>1 else urllib.request.urlopen(url).read())
assert tree['sha']==REV and not tree['truncated']
entries=[]
for row in tree['tree']:
    path=row['path']
    if not path.startswith('scores/') or not path.endswith('.mxl'): continue
    _, composer, collection, title, filename=path.split('/')
    title=re.sub(r'^\d+[a-z]?_', '', title).replace('_',' ')
    composer=' '.join(reversed(composer.replace('_',' ').split(', ')))
    entries.append(dict(title=title,composer=composer,collection=collection.replace('_',' ').strip(),path=path))
out=Path(__file__).resolve().parents[1]/'public/openscore.json'
out.write_text(json.dumps(dict(revision=REV,entries=entries),ensure_ascii=False,separators=(',',':')))
print(len(entries),'scores')
