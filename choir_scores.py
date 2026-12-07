"""Render versioned Chorus Room scores and derive the browser lookup index."""
import hashlib
import json
import os
from pathlib import Path
import subprocess
from concurrent.futures import ThreadPoolExecutor

ROOT = Path(__file__).resolve().parent
LIB = ROOT / 'public/choir'
CLI = Path(os.getenv('CHIMERA_CLI', ROOT / 'target/release/chimera'))
BODIES = ('female','male','child')

def render(job):
    song, part, body = job
    tempo = song['tempoMap']
    if len(tempo) != 1 or tempo[0]['tick'] != 0:
        raise ValueError('This renderer requires a single tempo at tick zero')
    notes, words, tick = [], [], 0
    for e in part['events']:
        if e['start'] < tick or e['duration'] <= 0:
            raise ValueError('Expected positive monophonic events in score order')
        if e['start'] > tick:
            notes.append([0,(e['start']-tick)/song['ppq']])
        notes.append([e['pitch'],e['duration']/song['ppq']])
        if 'renderAs' in e:
            words.append(e['renderAs'])
        elif e.get('joinPrevious'):
            words[-1] += e['lyric']
        else:
            words.append('-' if e.get('continuation') else e['lyric'])
        tick = e['start'] + e['duration']
    spec = dict(bpm=tempo[0]['bpm'], lang=song['language'], t0=.3, lyrics=' '.join(words),notes=notes)
    base = LIB/song['id']/(part['id']+'-'+body)
    key = hashlib.sha256(json.dumps([spec,body,engine_key]).encode()).hexdigest()
    if all(base.with_suffix(ext).exists() for ext in ('.tele','.mp3','.key')) and base.with_suffix('.key').read_text()==key:
        return
    base.with_suffix('.json').write_text(json.dumps(spec))
    subprocess.run([CLI,'render','notes',base.with_suffix('.json'),base.with_suffix('.wav'),body,'--tele',base.with_suffix('.tele')],check=True,cwd=ROOT,stdout=subprocess.DEVNULL)
    subprocess.run(['ffmpeg','-loglevel','error','-y','-i',base.with_suffix('.wav'),'-codec:a','libmp3lame','-b:a','128k',base.with_suffix('.mp3')],check=True)
    base.with_suffix('.wav').unlink()
    base.with_suffix('.key').write_text(key)

if __name__ == '__main__':
    engine_key = hashlib.sha256(CLI.read_bytes()).hexdigest()
    songs=[json.loads(p.read_text()) for p in sorted(LIB.glob('*/score.json'),key=lambda p:(p.parent.name!='twinkle',p))]
    with ThreadPoolExecutor(max_workers=3) as pool:
        list(pool.map(render,((s,p,b) for s in songs for p in s['parts'] for b in BODIES)))
    catalog=[]
    for song in songs:
        metadata={**song,'parts':[{k:v for k,v in p.items() if k!='events'} for p in song['parts']]}
        catalog.append(metadata)
    (LIB/'catalog.json').write_text(json.dumps(catalog,indent=2))
