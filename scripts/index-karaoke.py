"""Index community song metadata. Lyrics and notes are fetched only after selection."""
import hashlib
import json
import sys
import urllib.request
from pathlib import Path
from urllib.parse import quote

repo='razzertronic/usdx-songs'
revision='e278c5851844b88734eaab0dcb34a3218a77e5f1'
tree=json.loads(Path(sys.argv[1]).read_text() if len(sys.argv)>1 else urllib.request.urlopen('https://api.github.com/repos/'+repo+'/git/trees/'+revision+'?recursive=1').read())
assert tree['sha']==revision
assert not tree.get('truncated')
entries=[]
for row in tree['tree']:
    path=row['path']
    if not path.lower().endswith('.txt'):continue
    folder=Path(path).parent.name
    if ' - ' not in folder:continue
    if any(word in Path(path).name.lower() for word in ('license','readme','changelog')):continue
    artist,title=folder.split(' - ',1)
    entries.append(dict(id=hashlib.sha256(path.encode()).hexdigest()[:16],title=title,artist=artist,path=path,edition=Path(path).stem,
        source='https://raw.githubusercontent.com/'+repo+'/'+tree['sha']+'/'+quote(path),
        rights='Community karaoke arrangement from '+repo+'. Source attribution retained.'))
Path('public/karaoke/index.json').write_text(json.dumps(dict(repository=repo,revision=tree['sha'],entries=entries),ensure_ascii=False,indent=2))
print(len(entries),'community karaoke entries')
print([dict(title=e['title'],artist=e['artist'],id=e['id']) for e in entries if e['title'].lower() in ('never gonna give you up','take on me','hello')])
