"""Build the bounded vocal excerpts from three pinned, credited OpenScore editions."""
import json
from pathlib import Path
import zipfile
import xml.etree.ElementTree as ET

ROOT=Path(__file__).resolve().parent
sources=json.loads((ROOT/'fixtures/openscore-sources.json').read_text())
pieces=[
 ('lc6564424.mxl','mistress','O Mistress Mine',5,['where are you roaming']),
 ('lc6564767.mxl','lips','Take, O Take Those Lips Away',5,['take those lips away']),
 ('lc6564816.mxl','fairy','Fairy Lullaby',12,['philomel','lullaby'])]
for filename,slug,title,last,aliases in pieces:
    with zipfile.ZipFile(ROOT/'fixtures'/filename) as z:
        container=ET.fromstring(z.read('META-INF/container.xml'))
        score=ET.fromstring(z.read(container.find('.//{*}rootfile').get('full-path')))
    assert score.findtext('.//rights')=='OpenScore (CC0)'
    voice=next(p.get('id') for p in score.findall('part-list/score-part') if p.findtext('part-name')=='Voice')
    line=next(p for p in score.findall('part') if p.get('id')==voice)
    div=int(line.findtext('.//divisions'));tick=0;events=[]
    for m in line.findall('measure')[:last]:
        assert m.find('backup') is None
        for n in m.findall('note'):
            if n.find('grace') is not None:continue
            assert n.find('chord') is None and n.find('tie') is None
            dur=int(n.findtext('duration'))*480//div
            p=n.find('pitch')
            if p is not None:
                pitch=12*(int(p.findtext('octave'))+1)+dict(C=0,D=2,E=4,F=5,G=7,A=9,B=11)[p.findtext('step')]+int(p.findtext('alter','0'))
                lyric=n.findtext('lyric/text','');entry=dict(start=tick,duration=dur,pitch=pitch,lyric=lyric,continuation=not lyric,joinPrevious=n.findtext('lyric/syllabic') in ('end','middle'))
                if slug=='fairy':
                    entry['renderAs']={'our':'are','phil':'fill','o':'oh','mel':'mell','dy':'dee','lul':'lull','la':'lah','by':'bye'}.get(lyric.strip(',;').lower(),lyric or '-')
                events.append(entry)
            tick+=dur
    start=events[0]['start']
    for e in events:e['start']-=start
    song=dict(version=1,id=slug,normalizedTitle=title.lower().replace(',',''),title=title,aliases=aliases,ppq=480,tempoMap=[dict(tick=0,bpm=float(score.find('.//sound[@tempo]').get('tempo')))],endTick=tick-start,composer='Amy Beach',language='en',source=sources[filename],rights='OpenScore (CC0), MusicXML transcription. Music by Amy Beach, text by William Shakespeare.',edition=f'Op. 37 · vocal excerpt through m. {last}',parts=[dict(id='lead',label='Written voice',body='female',events=events)])
    dest=ROOT/'public/choir'/slug;dest.mkdir(exist_ok=True);(dest/'score.json').write_text(json.dumps(song,indent=2))
